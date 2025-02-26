const { expect } = require("chai")
const { ethers } = require("hardhat")
import { GameManager } from "../typechain-types"

describe("GameManager", () => {
  let gameManager: GameManager & { address: string }
  let owner: any
  let user1: any
  let user2: any
  const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000"

  // Setup before each test
  beforeEach(async () => {
    ;[owner, user1, user2] = await ethers.getSigners()
    const GameManager = await ethers.getContractFactory("GameManager")
    gameManager = await GameManager.deploy()
  })

  // 1. Grid Initialization Tests
  describe("Initialization", () => {
    it("should initialize a 50-square grid correctly", async () => {
      for (let i = 0; i < 50; i++) {
        const square = await gameManager.grid(i)
        expect(square.revealed).to.be.false // Square should be unrevealed
        expect(square.imageId).to.be.within(0, 9) // Image ID between 0 and 9
        expect(square.revealedBy).to.equal(ZERO_ADDRESS) // No revealer yet
      }
    })
  })

  // 2. Reveal Cost Calculation Tests
  describe("Reveal Cost Calculation", () => {
    it("should set initial reveal cost to 0.1 ETH", async () => {
      const cost = await gameManager.getRevealCost(user1.address)
      expect(cost).to.equal(ethers.parseEther("0.1"))
    })

    it("should increase cost by 0.011 ETH per reveal by the same user", async () => {
      await gameManager
        .connect(user1)
        .revealSquare(0, { value: ethers.parseEther("0.1") })
      const cost = await gameManager.getRevealCost(user1.address)
      expect(cost).to.equal(ethers.parseEther("0.1111"))
    })

    it("should apply global multiplier based on total reveals", async () => {
      await gameManager
        .connect(user1)
        .revealSquare(0, { value: ethers.parseEther("0.1") })
      const cost = await gameManager.getRevealCost(user2.address)
      expect(cost).to.be.above(ethers.parseEther("0.1")) // Global reveal count increases cost
    })
  })

  // 3. Reveal Functionality Tests
  describe("Reveal Functionality", () => {
    it("should reveal a square and update state", async () => {
      const contractAddress = await gameManager.getAddress()
      const initialBalance = await ethers.provider.getBalance(contractAddress)

      await gameManager
        .connect(user1)
        .revealSquare(0, { value: ethers.parseEther("0.1") })
      const square = await gameManager.grid(0)
      const newBalance = await ethers.provider.getBalance(contractAddress)

      expect(square.revealed).to.be.true
      expect(square.revealedBy).to.equal(user1.address)
      expect(newBalance - initialBalance).to.equal(ethers.parseEther("0.1")) // Prize pool updated
    })

    it("should revert if square is already revealed", async () => {
      await gameManager
        .connect(user1)
        .revealSquare(0, { value: ethers.parseEther("0.1") })
      await expect(
        gameManager
          .connect(user2)
          .revealSquare(0, { value: ethers.parseEther("0.1") }),
      ).to.be.revertedWith("Square already revealed")
    })

    it("should revert if insufficient funds are sent", async () => {
      await expect(
        gameManager
          .connect(user1)
          .revealSquare(0, { value: ethers.parseEther("0.05") }),
      ).to.be.revertedWith("Insufficient funds for reveal")
    })
  })

  // 4. Win Condition Tests
  describe("Win Conditions", () => {
    it("should detect a horizontal win and transfer prize pool", async () => {
      // Prize pool balance
      const prizePoolBefore = await ethers.provider.getBalance(
        await gameManager.getAddress(),
      )

      // Simulate revealing squares 0-3
      for (let i = 0; i < 4; i++) {
        const cost = await gameManager.getRevealCost(user1.address)
        await gameManager.connect(user1).revealSquare(i, { value: cost })
      }

      // Get user's initial balance
      const initialBalance = await ethers.provider.getBalance(user1.address)
      const finalCost = await gameManager.getRevealCost(user1.address)

      // Reveal the 5th square and track gas
      const tx = await gameManager
        .connect(user1)
        .revealSquare(4, { value: finalCost })
      const receipt = await tx.wait()
      if (!receipt) throw new Error("Transaction receipt is null")

      // Calculate gas cost
      const gasUsed = receipt.gasUsed
      const gasPrice = receipt.gasPrice
      const gasCost = gasUsed * gasPrice // Use native bigint multiplication

      // Get user's new balance
      const newBalance = await ethers.provider.getBalance(user1.address)

      // Calculate expected balance after gas and cost
      const expectedBalanceAfterGas = initialBalance - gasCost - finalCost

      // Assert the new balance is higher (due to prize)
      expect(newBalance).to.be.above(expectedBalanceAfterGas)
    })
  })

  // 5. Board Reset Tests
  describe("Board Reset", () => {
    it("should reset board automatically when full without a win", async () => {
      for (let i = 0; i < 50; i++) {
        const user = i % 2 === 0 ? user1 : user2 // Alternate between user1 and user2
        const cost = await gameManager.getRevealCost(user.address)
        await gameManager.connect(user).revealSquare(i, { value: cost })
      }
      const square = await gameManager.grid(0)
      expect(square.revealed).to.be.false // Board reset
    })

    it("should allow owner to reset board manually", async () => {
      await gameManager.connect(owner).adminResetBoard()
      const square = await gameManager.grid(0)
      expect(square.revealed).to.be.false // Board reset
    })
  })

  // 6. Event Emission Tests
  describe("Events", () => {
    it("should emit SquareRevealed event on reveal", async () => {
      await expect(
        gameManager
          .connect(user1)
          .revealSquare(0, { value: ethers.parseEther("0.1") }),
      )
        .to.emit(gameManager, "SquareRevealed")
        .withArgs(0, user1.address, 0, ethers.parseEther("0.1"))
    })

    it("should emit BoardReset event on admin reset", async () => {
      await expect(gameManager.connect(owner).adminResetBoard()).to.emit(
        gameManager,
        "BoardReset",
      )
    })
  })

  // 7. Security and Access Control Tests
  describe("Security and Access Control", () => {
    it("should prevent non-owner from resetting board", async () => {
      await expect(
        gameManager.connect(user1).adminResetBoard(),
      ).to.be.revertedWith("Ownable: caller is not the owner")
    })

    it("should handle ether transfers correctly", async () => {
      const contractAddress = await gameManager.getAddress()
      const initialBalance = await ethers.provider.getBalance(contractAddress)

      await user1.sendTransaction({
        to: contractAddress,
        value: ethers.parseEther("1"),
      })
      const newBalance = await ethers.provider.getBalance(contractAddress)
      expect(newBalance - initialBalance).to.equal(ethers.parseEther("1"))
    })
  })
})
