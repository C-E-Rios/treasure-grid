// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract GameManager {
    // Grid constants
    uint256 public constant GRID_SIZE = 50;  // Total number of squares (5x1 grid)
    uint256 public constant GRID_WIDTH = 10; // Width of the grid (number of columns)
    uint256 public constant GRID_HEIGHT = 5; // Height of the grid (number of rows)
    uint8 public constant NUM_IMAGES = 10;   // Number of different image types
    
    // Pricing constants (scaled by 1e18 for precision)
    uint256 public constant BASE_COST = 0.1 ether;
    uint256 public constant GLOBAL_INCREASE_NUMERATOR = 101; // represents 1.01
    uint256 public constant GLOBAL_INCREASE_DENOMINATOR = 100;
    uint256 public constant SPAM_PENALTY_NUMERATOR = 110; // represents 1.10
    uint256 public constant SPAM_PENALTY_DENOMINATOR = 100;

    struct Square {
        bool revealed;
        uint8 imageId;
        address revealedBy;
    }

    // The grid: squares start unrevealed. Image IDs are assigned upon reveal.
    Square[GRID_SIZE] public grid;

    // Total reveals since last win/reset (used for global cost calculation)
    uint256 public globalRevealCount;
    // Accumulated prize pool (sum of all reveal payments)
    uint256 public prizePool;

    // Track consecutive reveals per player
    mapping(address => uint256) public consecutiveReveals;
    address public lastRevealer;

    // Maximum number of reveals per address
    uint256 public constant MAX_REVEALS_PER_ADDRESS = 25;
    
    // Mapping to track reveals per address
    mapping(address => uint256) public revealsPerAddress;

    // Events
    event SquareRevealed(
        uint256 index,
        address revealer,
        uint8 imageId,
        uint256 cost
    );
    event SquareReset(uint256 index, uint8 newImageId);
    event Win(address winner, uint256 prize, uint256[] winningSquares);
    event BoardReset();

    constructor() {
        // Initialize the grid with random imageIds
        for (uint256 i = 0; i < GRID_SIZE; i++) {
            // Generate a random imageId between 0 and NUM_IMAGES-1
            uint8 randomImageId = uint8(uint256(keccak256(abi.encodePacked(block.timestamp, i))) % NUM_IMAGES);
            grid[i] = Square(false, randomImageId, address(0));
        }
        globalRevealCount = 0;
    }

    // Helper function for fixed-point exponentiation: computes (baseNum/baseDenom)^exponent.
    function power(
        uint256 baseNum,
        uint256 baseDenom,
        uint256 exponent
    ) internal pure returns (uint256 num, uint256 denom) {
        num = 1;
        denom = 1;
        for (uint256 i = 0; i < exponent; i++) {
            num *= baseNum;
            denom *= baseDenom;
        }
    }

    // Calculate the current reveal cost for the caller.
    function getRevealCost(address revealer) public view returns (uint256) {
        // Start with base cost
        uint256 cost = BASE_COST;
        
        // Get the number of reveals for this address
        uint256 reveals = revealsPerAddress[revealer];
        
        // If the user has already revealed squares, increase the cost
        // But make sure we don't overflow
        if (reveals > 0 && reveals < MAX_REVEALS_PER_ADDRESS) {
            // Increase by 10% for each previous reveal
            // This is a safer calculation that won't overflow
            cost = BASE_COST + ((BASE_COST * reveals) / 10);
        }
        
        return cost;
    }

    // Internal function to assign a random image using blockhash-based randomness.
    function assignRandomImage(uint256 index) internal view returns (uint8) {
        // Note: This method is vulnerable to miner manipulation.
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

    // Reveal a square by index. Caller must send enough ETH for the current cost.
    function revealSquare(uint256 index) external payable {
        require(index < GRID_SIZE, "Invalid index");
        require(!grid[index].revealed, "Square already revealed");

        uint256 cost = getRevealCost(msg.sender);
        require(msg.value >= cost, "Insufficient funds for reveal");

        // Add the reveal payment to the prize pool.
        prizePool += msg.value;

        // Immediately assign a random image and mark the square as revealed.
        uint8 image = assignRandomImage(index);
        grid[index].imageId = image;
        grid[index].revealed = true;
        grid[index].revealedBy = msg.sender;

        // Update consecutive reveal tracking.
        if (lastRevealer == msg.sender) {
            consecutiveReveals[msg.sender] += 1;
        } else {
            consecutiveReveals[msg.sender] = 1;
        }
        lastRevealer = msg.sender;

        globalRevealCount += 1;

        // Increment the reveals counter for this address
        revealsPerAddress[msg.sender]++;

        emit SquareRevealed(index, msg.sender, image, cost);

        // Check for a win condition with the newly revealed square.
        uint256[] memory winningSquares = checkWin(index);
        
        // Check if the board is full after this reveal
        bool boardFull = isBoardFull();
        
        if (winningSquares.length > 0) {
            // Handle win condition
            uint256 prize = prizePool;
            prizePool = 0;
            globalRevealCount = 0; // Reset global multiplier.

            // Reset the winning squares with new random images and clear revealedBy.
            for (uint256 i = 0; i < winningSquares.length; i++) {
                uint256 idx = winningSquares[i];
                grid[idx].revealed = false;
                grid[idx].imageId = assignRandomImage(idx);
                grid[idx].revealedBy = address(0);
                emit SquareReset(idx, grid[idx].imageId);
            }

            // Transfer the prize pool to the winner.
            payable(msg.sender).transfer(prize);
            emit Win(msg.sender, prize, winningSquares);
        } 
        else if (boardFull) {
            // If the board is completely full with no win, perform a full board reset.
            // The prize pool remains for the next round
            resetBoard();
        }

        // Return any excess payment
        if (msg.value > cost) {
            payable(msg.sender).transfer(msg.value - cost);
        }
    }

    // Helper to determine if all squares on the board are revealed.
    function isBoardFull() public view returns (bool) {
        for (uint256 i = 0; i < GRID_SIZE; i++) {
            if (!grid[i].revealed) {
                return false;
            }
        }
        return true;
    }

    // Resets the entire board, assigning new random images and marking all squares as unrevealed.
    // Also resets the global reveal count.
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

    // Check if revealing the square at "index" completes a winning line (3 in a row).
    // For a 5x1 grid, we'll consider 3 consecutive same images as a win.
    function checkWin(
        uint256 index
    ) internal view returns (uint256[] memory winningIndices) {
        uint8 img = grid[index].imageId;
        uint256[3] memory candidate;
        bool winFound = false;

        // For a single row, we only need to check horizontal matches
        // Check if this is part of 3 consecutive same images
        
        // Case 1: index is the leftmost of 3
        if (index <= GRID_SIZE - 3) {
            if (
                grid[index + 1].revealed &&
                grid[index + 2].revealed &&
                grid[index + 1].imageId == img &&
                grid[index + 2].imageId == img
            ) {
                candidate = [index, index + 1, index + 2];
                winFound = true;
            }
        }
        
        // Case 2: index is the middle of 3
        if (!winFound && index >= 1 && index <= GRID_SIZE - 2) {
            if (
                grid[index - 1].revealed &&
                grid[index + 1].revealed &&
                grid[index - 1].imageId == img &&
                grid[index + 1].imageId == img
            ) {
                candidate = [index - 1, index, index + 1];
                winFound = true;
            }
        }
        
        // Case 3: index is the rightmost of 3
        if (!winFound && index >= 2) {
            if (
                grid[index - 2].revealed &&
                grid[index - 1].revealed &&
                grid[index - 2].imageId == img &&
                grid[index - 1].imageId == img
            ) {
                candidate = [index - 2, index - 1, index];
                winFound = true;
            }
        }

        if (winFound) {
            winningIndices = new uint256[](3);
            winningIndices[0] = candidate[0];
            winningIndices[1] = candidate[1];
            winningIndices[2] = candidate[2];
            return winningIndices;
        }

        // No win found
        winningIndices = new uint256[](0);
        return winningIndices;
    }

    // Get all revealed squares
    function getRevealedSquares() public view returns (Square[] memory) {
        // Count revealed squares
        uint256 revealedCount = 0;
        for (uint256 i = 0; i < GRID_SIZE; i++) {
            if (grid[i].revealed) {
                revealedCount++;
            }
        }
        
        // Create array of revealed squares
        Square[] memory revealed = new Square[](revealedCount);
        uint256 currentIndex = 0;
        
        // Fill array
        for (uint256 i = 0; i < GRID_SIZE; i++) {
            if (grid[i].revealed) {
                revealed[currentIndex] = grid[i];
                currentIndex++;
            }
        }
        
        return revealed;
    }

    // Public function to manually reset the board (for testing/admin)
    function adminResetBoard() public {
        resetBoard();
    }
}
