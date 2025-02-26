// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract GameManager is Ownable, ReentrancyGuard {
    // **Grid Constants**
    uint256 public constant GRID_SIZE = 50;  // Total number of squares (10x5 grid)
    uint256 public constant GRID_WIDTH = 10; // Width of the grid (number of columns)
    uint256 public constant GRID_HEIGHT = 5; // Height of the grid (number of rows)
    uint8 public constant NUM_IMAGES = 10;    // Number of different image types

    // **Pricing Constants**
    uint256 public constant BASE_COST = 0.1 ether;              // Base cost for first reveal
    uint256 public constant INCREASE_PER_REVEAL = 0.01 ether;  // 10% increase per subsequent reveal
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
        // Use reveals in the current round for cost calculation
        uint256 reveals = revealsPerRound[currentRound][revealer];
        uint256 individualFactor = reveals == 0 ? BASE_COST : BASE_COST + (INCREASE_PER_REVEAL * reveals);

        // Apply global multiplier based on total reveals
        uint256 cost = individualFactor;
        for (uint256 i = 0; i < globalRevealCount; i++) {
            cost = (cost * GLOBAL_INCREASE_NUMERATOR) / GLOBAL_INCREASE_DENOMINATOR;
        }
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

    // **Reveal Square Function**
    function revealSquare(uint256 index) external payable nonReentrant {
        require(index < GRID_SIZE, "Invalid index");
        require(!grid[index].revealed, "Square already revealed");

        uint256 cost = getRevealCost(msg.sender);
        require(msg.value >= cost, "Insufficient funds for reveal");

        prizePool += msg.value;

        uint8 image = assignRandomImage(index);
        grid[index].imageId = image;
        grid[index].revealed = true;
        grid[index].revealedBy = msg.sender;

        if (lastRevealer == msg.sender) {
            consecutiveReveals[msg.sender] += 1;
        } else {
            consecutiveReveals[msg.sender] = 1;
        }
        lastRevealer = msg.sender;

        globalRevealCount += 1;
        revealsPerRound[currentRound][msg.sender] += 1; // Increment per-round reveal count
        revealsPerAddress[msg.sender] += 1;             // Increment total reveal count

        emit SquareRevealed(index, msg.sender, image, cost);

        uint256[] memory winningSquares = checkWin(index);
        bool boardFull = isBoardFull();

        if (winningSquares.length > 0) {
            uint256 prize = prizePool;
            prizePool = 0;
            globalRevealCount = 0;
            (bool success, ) = payable(msg.sender).call{value: prize}("");
            require(success, "Prize transfer failed");
            for (uint256 i = 0; i < winningSquares.length; i++) {
                uint256 idx = winningSquares[i];
                grid[idx].revealed = false;
                grid[idx].imageId = assignRandomImage(idx);
                grid[idx].revealedBy = address(0);
                emit SquareReset(idx, grid[idx].imageId);
            }
            emit Win(msg.sender, prize, winningSquares);
            currentRound += 1; // Advance round to reset costs for all players
        } else if (boardFull) {
            resetBoard(); // Board reset without changing round
        }

        if (msg.value > cost) {
            payable(msg.sender).transfer(msg.value - cost);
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

    // **Reset Board (Internal)**
    function resetBoard() internal {
        for (uint256 i = 0; i < GRID_SIZE; i++) {
            grid[i].revealed = false;
            grid[i].imageId = assignRandomImage(i);
            grid[i].revealedBy = address(0);
            emit SquareReset(i, grid[i].imageId);
        }
        globalRevealCount = 0;
        emit BoardReset();
    }

    // **Helper Function to Check Winning Line**
    function isWinningLine(
        uint256 a,
        uint256 b,
        uint256 c,
        uint8 img
    ) internal view returns (bool) {
        if (a >= GRID_SIZE || b >= GRID_SIZE || c >= GRID_SIZE) {
            return false;
        }
        return
            grid[a].revealed &&
            grid[b].revealed &&
            grid[c].revealed &&
            grid[a].imageId == img &&
            grid[b].imageId == img &&
            grid[c].imageId == img;
    }

    // **Check Win Condition**
    function checkWin(uint256 index) internal view returns (uint256[] memory) {
        uint256 row = index / GRID_WIDTH;
        uint256 col = index % GRID_WIDTH;
        uint8 img = grid[index].imageId;

        // **Horizontal Checks**
        if (col >= 2 && isWinningLine(index - 2, index - 1, index, img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index - 2;
            winningIndices[1] = index - 1;
            winningIndices[2] = index;
            return winningIndices;
        }
        if (col >= 1 && col <= GRID_WIDTH - 2 && isWinningLine(index - 1, index, index + 1, img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index - 1;
            winningIndices[1] = index;
            winningIndices[2] = index + 1;
            return winningIndices;
        }
        if (col <= GRID_WIDTH - 3 && isWinningLine(index, index + 1, index + 2, img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index;
            winningIndices[1] = index + 1;
            winningIndices[2] = index + 2;
            return winningIndices;
        }

        // **Vertical Checks**
        if (row >= 2 && isWinningLine(index - 2 * GRID_WIDTH, index - GRID_WIDTH, index, img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index - 2 * GRID_WIDTH;
            winningIndices[1] = index - GRID_WIDTH;
            winningIndices[2] = index;
            return winningIndices;
        }
        if (row >= 1 && row <= GRID_HEIGHT - 2 && isWinningLine(index - GRID_WIDTH, index, index + GRID_WIDTH, img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index - GRID_WIDTH;
            winningIndices[1] = index;
            winningIndices[2] = index + GRID_WIDTH;
            return winningIndices;
        }
        if (row <= GRID_HEIGHT - 3 && isWinningLine(index, index + GRID_WIDTH, index + 2 * GRID_WIDTH, img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index;
            winningIndices[1] = index + GRID_WIDTH;
            winningIndices[2] = index + 2 * GRID_WIDTH;
            return winningIndices;
        }

        // **Diagonal Checks: Top-Left to Bottom-Right**
        if (row >= 2 && col >= 2 && isWinningLine(index - 2 * (GRID_WIDTH + 1), index - (GRID_WIDTH + 1), index, img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index - 2 * (GRID_WIDTH + 1);
            winningIndices[1] = index - (GRID_WIDTH + 1);
            winningIndices[2] = index;
            return winningIndices;
        }
        if (row >= 1 && row <= GRID_HEIGHT - 2 && col >= 1 && col <= GRID_WIDTH - 2 && isWinningLine(index - (GRID_WIDTH + 1), index, index + (GRID_WIDTH + 1), img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index - (GRID_WIDTH + 1);
            winningIndices[1] = index;
            winningIndices[2] = index + (GRID_WIDTH + 1);
            return winningIndices;
        }
        if (row <= GRID_HEIGHT - 3 && col <= GRID_WIDTH - 3 && isWinningLine(index, index + (GRID_WIDTH + 1), index + 2 * (GRID_WIDTH + 1), img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index;
            winningIndices[1] = index + (GRID_WIDTH + 1);
            winningIndices[2] = index + 2 * (GRID_WIDTH + 1);
            return winningIndices;
        }

        // **Diagonal Checks: Top-Right to Bottom-Left**
        if (row >= 2 && col <= GRID_WIDTH - 3 && isWinningLine(index - 2 * (GRID_WIDTH - 1), index - (GRID_WIDTH - 1), index, img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index - 2 * (GRID_WIDTH - 1);
            winningIndices[1] = index - (GRID_WIDTH - 1);
            winningIndices[2] = index;
            return winningIndices;
        }
        if (row >= 1 && row <= GRID_HEIGHT - 2 && col >= 1 && col <= GRID_WIDTH - 2 && isWinningLine(index - (GRID_WIDTH - 1), index, index + (GRID_WIDTH - 1), img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index - (GRID_WIDTH - 1);
            winningIndices[1] = index;
            winningIndices[2] = index + (GRID_WIDTH - 1);
            return winningIndices;
        }
        if (row <= GRID_HEIGHT - 3 && col >= 2 && isWinningLine(index, index + (GRID_WIDTH - 1), index + 2 * (GRID_WIDTH - 1), img)) {
            uint256[] memory winningIndices = new uint256[](3);
            winningIndices[0] = index;
            winningIndices[1] = index + (GRID_WIDTH - 1);
            winningIndices[2] = index + 2 * (GRID_WIDTH - 1);
            return winningIndices;
        }

        return new uint256[](0);
    }

    // **Admin Reset Board (Owner Only)**
    function adminResetBoard() public onlyOwner {
        resetBoard();
    }

    // **Receive Ether Function**
    receive() external payable {
        prizePool += msg.value;
    }
}
