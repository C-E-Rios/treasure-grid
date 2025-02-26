// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract GameManager is Ownable, ReentrancyGuard {
    // **Grid Constants**
    uint256 public constant GRID_SIZE = 50;  // Total number of squares (10x5 grid)
    uint256 public constant GRID_WIDTH = 10; // Width of the grid (number of columns)
    uint256 public constant GRID_HEIGHT = 5; // Height of the grid (number of rows)
    uint8 public constant NUM_IMAGES = 3;    // Number of different image types

    // **Pricing Constants**
    uint256 public constant BASE_COST = 0.1 ether;              // Base cost for first reveal
    uint256 public constant INCREASE_PER_REVEAL = 0.01 ether;  // Increase per subsequent reveal
    uint256 public constant GLOBAL_INCREASE_NUMERATOR = 101;   // Represents 1.01x multiplier
    uint256 public constant GLOBAL_INCREASE_DENOMINATOR = 100;

    // **Struct Definition**
    struct Square {
        bool revealed;
        uint8 imageId;
        address revealedBy;
    }

    // **State Variables**
    Square[GRID_SIZE] public grid;
    uint256 public globalRevealCount;
    uint256 public prizePool;
    mapping(address => uint256) public consecutiveReveals;
    address public lastRevealer;
    mapping(address => uint256) public revealsPerAddress;                  // Total reveals across all rounds
    uint256 public currentRound = 1;                                       // Current game round
    mapping(uint256 => mapping(address => uint256)) public revealsPerRound; // Reveals per player per round

    // **Events**
    event SquareRevealed(uint256 index, address revealer, uint8 imageId, uint256 cost);
    event SquareReset(uint256 index, uint8 newImageId);
    event Win(address winner, uint256 prize, uint256[] winningSquares);
    event BoardReset();

    // **Constructor**
    constructor() Ownable(msg.sender) {
        for (uint256 i = 0; i < GRID_SIZE; i++) {
            uint8 randomImageId = uint8(
                uint256(keccak256(abi.encodePacked(block.timestamp, i))) % NUM_IMAGES
            );
            grid[i] = Square(false, randomImageId, address(0));
        }
        globalRevealCount = 0;
    }

    // **Cost Calculation Function**
    function getRevealCost(address revealer) public view returns (uint256) {
        uint256 reveals = revealsPerRound[currentRound][revealer];
        uint256 individualFactor = reveals == 0 ? BASE_COST : BASE_COST + (INCREASE_PER_REVEAL * reveals);
        
        // Linear approximation: 1 + (0.01 * globalRevealCount)
        uint256 globalMultiplier = GLOBAL_INCREASE_DENOMINATOR + ((GLOBAL_INCREASE_NUMERATOR - GLOBAL_INCREASE_DENOMINATOR) * globalRevealCount);
        uint256 cost = (individualFactor * globalMultiplier) / GLOBAL_INCREASE_DENOMINATOR;
        
        return cost;
    }

    // **Random Image Assignment (Internal)**
    function assignRandomImage(uint256 index) internal view returns (uint8) {
        uint256 random = uint256(
            keccak256(
                abi.encodePacked(
                    blockhash(block.number - 1),
                    block.timestamp,
                    index
                )
            )
        );
        return uint8(random % NUM_IMAGES);
    }

    // **Reveal Square Function (Modified to Reset Entire Board on Win)**
    function revealSquare(uint256 index) external payable nonReentrant {
        require(index < GRID_SIZE, "Invalid index");
        require(!grid[index].revealed, "Square already revealed");

        uint256 cost = getRevealCost(msg.sender);
        require(msg.value >= cost, "Insufficient funds for reveal");

        Square storage square = grid[index];
        prizePool += cost;

        uint8 image = assignRandomImage(index);
        square.imageId = image;
        square.revealed = true;
        square.revealedBy = msg.sender;

        if (lastRevealer == msg.sender) {
            consecutiveReveals[msg.sender] += 1;
        } else {
            consecutiveReveals[msg.sender] = 1;
        }
        lastRevealer = msg.sender;

        globalRevealCount += 1;
        revealsPerRound[currentRound][msg.sender] += 1;
        revealsPerAddress[msg.sender] += 1;

        emit SquareRevealed(index, msg.sender, image, cost);

        uint256[] memory winningSquares = checkWin(index);
        bool boardFull = isBoardFull();

        if (winningSquares.length > 0) {
            uint256 prize = prizePool;
            prizePool = 0;
            globalRevealCount = 0;
            (bool success, ) = payable(msg.sender).call{value: prize}("");
            require(success, "Prize transfer failed");
            resetBoard(); // Reset entire board on win
            emit Win(msg.sender, prize, winningSquares);
            currentRound += 1;
        } else if (boardFull) {
            resetBoard();
        }

        if (msg.value > cost) {
            (bool refundSuccess, ) = payable(msg.sender).call{value: msg.value - cost}("");
            if (!refundSuccess) {
                // Excess remains in contract
            }
        }
    }

    // **Check if Board is Full**
    function isBoardFull() public view returns (bool) {
        for (uint256 i = 0; i < GRID_SIZE; i++) {
            if (!grid[i].revealed) {
                return false;
            }
        }
        return true;
    }

    // **Reset Board**
    function resetBoard() internal {
        for (uint256 i = 0; i < GRID_SIZE; i++) {
            Square storage square = grid[i];
            square.revealed = false;
            square.imageId = assignRandomImage(i);
            square.revealedBy = address(0);
            // emit SquareReset(i, square.imageId); // Commented out for gas savings
        }
        globalRevealCount = 0;
        emit BoardReset();
    }

    // **Helper Function to Check Line**
    function checkLine(uint256[] memory indices, uint8 img) internal view returns (bool) {
        for (uint256 i = 0; i < indices.length; i++) {
            if (indices[i] >= GRID_SIZE || !grid[indices[i]].revealed || grid[indices[i]].imageId != img) {
                return false;
            }
        }
        return true;
    }

    // **Check Win Condition**
    function checkWin(uint256 index) internal view returns (uint256[] memory) {
        uint256 row = index / GRID_WIDTH;
        uint256 col = index % GRID_WIDTH;
        uint8 img = grid[index].imageId;

        uint256[] memory line = new uint256[](3);

        // Horizontal Checks
        if (col >= 2) {
            line[0] = index - 2; line[1] = index - 1; line[2] = index;
            if (checkLine(line, img)) return line;
        }
        if (col >= 1 && col <= GRID_WIDTH - 2) {
            line[0] = index - 1; line[1] = index; line[2] = index + 1;
            if (checkLine(line, img)) return line;
        }
        if (col <= GRID_WIDTH - 3) {
            line[0] = index; line[1] = index + 1; line[2] = index + 2;
            if (checkLine(line, img)) return line;
        }

        // Vertical Checks
        if (row >= 2) {
            line[0] = index - 2 * GRID_WIDTH; line[1] = index - GRID_WIDTH; line[2] = index;
            if (checkLine(line, img)) return line;
        }
        if (row >= 1 && row <= GRID_HEIGHT - 2) {
            line[0] = index - GRID_WIDTH; line[1] = index; line[2] = index + GRID_WIDTH;
            if (checkLine(line, img)) return line;
        }
        if (row <= GRID_HEIGHT - 3) {
            line[0] = index; line[1] = index + GRID_WIDTH; line[2] = index + 2 * GRID_WIDTH;
            if (checkLine(line, img)) return line;
        }

        // Diagonal Checks: Top-Left to Bottom-Right
        if (row >= 2 && col >= 2) {
            line[0] = index - 2 * (GRID_WIDTH + 1); line[1] = index - (GRID_WIDTH + 1); line[2] = index;
            if (checkLine(line, img)) return line;
        }
        if (row >= 1 && row <= GRID_HEIGHT - 2 && col >= 1 && col <= GRID_WIDTH - 2) {
            line[0] = index - (GRID_WIDTH + 1); line[1] = index; line[2] = index + (GRID_WIDTH + 1);
            if (checkLine(line, img)) return line;
        }
        if (row <= GRID_HEIGHT - 3 && col <= GRID_WIDTH - 3) {
            line[0] = index; line[1] = index + (GRID_WIDTH + 1); line[2] = index + 2 * (GRID_WIDTH + 1);
            if (checkLine(line, img)) return line;
        }

        // Diagonal Checks: Top-Right to Bottom-Left
        if (row >= 2 && col <= GRID_WIDTH - 3) {
            line[0] = index - 2 * (GRID_WIDTH - 1); line[1] = index - (GRID_WIDTH - 1); line[2] = index;
            if (checkLine(line, img)) return line;
        }
        if (row >= 1 && row <= GRID_HEIGHT - 2 && col >= 1 && col <= GRID_WIDTH - 2) {
            line[0] = index - (GRID_WIDTH - 1); line[1] = index; line[2] = index + (GRID_WIDTH - 1);
            if (checkLine(line, img)) return line;
        }
        if (row <= GRID_HEIGHT - 3 && col >= 2) {
            line[0] = index; line[1] = index + (GRID_WIDTH - 1); line[2] = index + 2 * (GRID_WIDTH - 1);
            if (checkLine(line, img)) return line;
        }

        return new uint256[](0);
    }

    // **Admin Reset Board (Owner Only)**
    function adminResetBoard() public onlyOwner {
        resetBoard();
    }

    // **Withdraw Prize Pool**
    function withdrawPrizePool() external onlyOwner {
        uint256 amount = prizePool;
        prizePool = 0;
        (bool success, ) = payable(owner()).call{value: amount}("");
        require(success, "Withdrawal failed");
    }

    // **Receive Ether Function**
    receive() external payable {
        prizePool += msg.value;
    }
}