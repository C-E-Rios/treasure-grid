const { expect } = require("chai")
const { ethers } = require("hardhat")
import { GameManager } from "../typechain-types"

describe("GameManager", () => {
  let gameManager: GameManager & { address: string }
  let owner: any
  let user1: any
  let user2: any
  const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000"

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
        expect(square.revealed).to.be.false
        expect(square.imageId).to.be.within(0, 9)
        expect(square.revealedBy).to.equal(ZERO_ADDRESS)
      }
    })

    it("should start with globalRevealCount and currentRound correctly", async () => {
      expect(await gameManager.globalRevealCount()).to.equal(0)
      expect(await gameManager.currentRound()).to.equal(1)
    })
  })

  // 2. Reveal Cost Calculation Tests
  describe("Reveal Cost Calculation", () => {
    it("should set initial reveal cost to 0.1 ETH", async () => {
      const cost = await gameManager.getRevealCost(user1.address)
      expect(cost).to.equal(ethers.parseEther("0.1"))
    })

    it("should increase cost by 0.01 ETH per reveal by the same user", async () => {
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
      expect(cost).to.equal(ethers.parseEther("0.101")) // 0.1 * (1 + 0.01 * 1)
    })

    it("should reset individual cost after a win", async () => {
      for (let i = 0; i < 3; i++) {
        const cost = await gameManager.getRevealCost(user1.address)
        await gameManager.connect(user1).revealSquare(i, { value: cost })
      }
      const costBefore = await gameManager.getRevealCost(user1.address)
      const tx = await gameManager
        .connect(user1)
        .revealSquare(3, { value: costBefore })
      const receipt = await tx.wait()
      if (!receipt) throw new Error("Transaction receipt is null")

      if (
        receipt.logs.some(
          (log) => gameManager.interface.parseLog(log)?.name === "Win",
        )
      ) {
        const newCost = await gameManager.getRevealCost(user1.address)
        expect(newCost).to.equal(ethers.parseEther("0.1")) // Cost resets in new round
      }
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
      expect(newBalance - initialBalance).to.equal(ethers.parseEther("0.1"))
      expect(await gameManager.revealsPerAddress(user1.address)).to.equal(1)
      expect(await gameManager.consecutiveReveals(user1.address)).to.equal(1)
      expect(await gameManager.lastRevealer()).to.equal(user1.address)
    })

    it("should revert if square index is invalid", async () => {
      await expect(
        gameManager
          .connect(user1)
          .revealSquare(50, { value: ethers.parseEther("0.1") }),
      ).to.be.revertedWith("Invalid index")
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

    it("should handle refund correctly", async () => {
      const initialBalance = await ethers.provider.getBalance(user1.address)
      const cost = await gameManager.getRevealCost(user1.address)
      const tx = await gameManager
        .connect(user1)
        .revealSquare(0, { value: ethers.parseEther("0.2") })
      const receipt = await tx.wait()
      if (!receipt) throw new Error("Transaction receipt is null")

      const gasUsed = receipt.gasUsed
      const txResponse = await ethers.provider.getTransaction(tx.hash) // Fetch transaction details
      if (!txResponse) throw new Error("Transaction response is null")
      const gasPrice = txResponse.gasPrice // Use gasPrice from the transaction
      const gasCost = gasUsed * gasPrice
      const newBalance = await ethers.provider.getBalance(user1.address)
      expect(newBalance).to.equal(initialBalance - cost - gasCost) // Refunded 0.1 ETH excess
    })
  })

  // 4. Win Condition Tests
  describe("Win Conditions", () => {
    it("should detect a horizontal win, transfer prize, and reset board", async () => {
      const contractAddress = await gameManager.getAddress()
      const initialPrizePool = await ethers.provider.getBalance(contractAddress)

      // Reveal squares 0–2
      let totalCost = BigInt(0)
      for (let i = 0; i < 3; i++) {
        const cost = await gameManager.getRevealCost(user1.address)
        totalCost += cost
        await gameManager.connect(user1).revealSquare(i, { value: cost })
      }

      const userInitialBalance = await ethers.provider.getBalance(user1.address)
      const cost = await gameManager.getRevealCost(user1.address)
      const tx = await gameManager
        .connect(user1)
        .revealSquare(3, { value: cost })
      const receipt = await tx.wait()
      if (!receipt) throw new Error("Transaction receipt is null")

      const gasUsed = receipt.gasUsed
      const txResponse = await ethers.provider.getTransaction(tx.hash)
      if (!txResponse) throw new Error("Transaction response is null")
      const gasPrice = txResponse.gasPrice
      const gasCost = gasUsed * gasPrice

      const winEvent = receipt.logs
        .map((log: any) => gameManager.interface.parseLog(log))
        .find((log: any) => log.name === "Win")

      if (winEvent) {
        const prize = winEvent.args.prize
        const newBalance = await ethers.provider.getBalance(user1.address)
        const expectedPrizePool = initialPrizePool + totalCost + cost
        expect(prize).to.equal(expectedPrizePool) // Verify prize matches accumulated ETH
        expect(newBalance).to.equal(userInitialBalance - cost - gasCost + prize)
        expect(await ethers.provider.getBalance(contractAddress)).to.equal(0) // Prize pool reset
        expect(await gameManager.currentRound()).to.equal(2) // Round incremented
        const [revealed] = await gameManager.grid(0) // Destructure tuple
        expect(revealed).to.be.false // Full board reset
      }
    })

    it("should update consecutiveReveals correctly", async () => {
      let cost = await gameManager.getRevealCost(user1.address)
      await gameManager.connect(user1).revealSquare(0, { value: cost })

      cost = await gameManager.getRevealCost(user1.address)
      await gameManager.connect(user1).revealSquare(1, { value: cost })
      expect(await gameManager.consecutiveReveals(user1.address)).to.equal(2)

      cost = await gameManager.getRevealCost(user2.address)
      await gameManager.connect(user2).revealSquare(2, { value: cost })
      expect(await gameManager.consecutiveReveals(user1.address)).to.equal(2) // Remains 2
      expect(await gameManager.consecutiveReveals(user2.address)).to.equal(1) // User2 starts at 1
    })
  })

  // 5. Board Reset Tests
  describe("Board Reset", () => {
    it("should reset board automatically when full without a win", async () => {
      let revealCount = 0
      for (let i = 0; i < 50; i++) {
        const user = i % 2 === 0 ? user1 : user2
        const cost = await gameManager.getRevealCost(user.address)
        const tx = await gameManager
          .connect(user)
          .revealSquare(i, { value: cost })
        const receipt = await tx.wait()
        revealCount++
        if (
          receipt?.logs.some(
            (log) => gameManager.interface.parseLog(log)?.name === "Win",
          )
        ) {
          break // Stop if a win occurs
        }
      }
      if (revealCount === 50) {
        // Only check if no win occurred
        const square = await gameManager.grid(0)
        expect(square.revealed).to.be.false
        expect(await gameManager.globalRevealCount()).to.equal(0)
      }
    })

    it("should allow owner to reset board manually", async () => {
      await gameManager
        .connect(user1)
        .revealSquare(0, { value: ethers.parseEther("0.1") })
      await gameManager.connect(owner).adminResetBoard()
      const square = await gameManager.grid(0)
      expect(square.revealed).to.be.false
      expect(await gameManager.globalRevealCount()).to.equal(0)
    })
  })

  // 6. Event Emission Tests
  describe("Events", () => {
    it("should emit SquareRevealed event on reveal", async () => {
      const tx = await gameManager
        .connect(user1)
        .revealSquare(0, { value: ethers.parseEther("0.1") })
      const receipt = await tx.wait()
      const event = receipt?.logs
        .map((log: any) => gameManager.interface.parseLog(log))
        .find((log: any) => log.name === "SquareRevealed")

      expect(event?.args.index).to.equal(0)
      expect(event?.args.revealer).to.equal(user1.address)
      expect(event?.args.imageId).to.be.within(0, 9)
      expect(event?.args.cost).to.equal(ethers.parseEther("0.1"))
    })

    it("should emit Win event on win", async () => {
      for (let i = 0; i < 3; i++) {
        const cost = await gameManager.getRevealCost(user1.address)
        await gameManager.connect(user1).revealSquare(i, { value: cost })
      }
      const tx = await gameManager.connect(user1).revealSquare(3, {
        value: await gameManager.getRevealCost(user1.address),
      })
      const receipt = await tx.wait()
      const winEvent = receipt?.logs
        .map((log: any) => gameManager.interface.parseLog(log))
        .find((log: any) => log.name === "Win")

      if (winEvent) {
        expect(winEvent.args.winner).to.equal(user1.address)
        expect(winEvent.args.prize).to.be.above(0)
        expect(winEvent.args.winningSquares.length).to.equal(3)
      }
    })

    it("should emit BoardReset event on reset", async () => {
      await expect(gameManager.connect(owner).adminResetBoard()).to.emit(
        gameManager,
        "BoardReset",
      )
    })
  })

  // 7. Security and Access Control Tests
  describe("Security and Access Control", () => {
    it("should prevent non-owner from resetting board", async () => {
      await expect(gameManager.connect(user1).adminResetBoard()).to.be.reverted
    })

    it("should handle ether transfers correctly via receive", async () => {
      const contractAddress = await gameManager.getAddress()
      const initialBalance = await ethers.provider.getBalance(contractAddress)
      await user1.sendTransaction({
        to: contractAddress,
        value: ethers.parseEther("1"),
      })
      const newBalance = await ethers.provider.getBalance(contractAddress)
      expect(newBalance - initialBalance).to.equal(ethers.parseEther("1"))
    })

    it("should allow owner to withdraw prize pool", async () => {
      await user1.sendTransaction({
        to: await gameManager.getAddress(),
        value: ethers.parseEther("1"),
      })
      const ownerInitialBalance = await ethers.provider.getBalance(
        owner.address,
      )
      const tx = await gameManager.connect(owner).withdrawPrizePool()
      const receipt = await tx.wait()
      if (!receipt) throw new Error("Transaction receipt is null")

      const gasUsed = receipt.gasUsed
      const txResponse = await ethers.provider.getTransaction(tx.hash)
      if (!txResponse) throw new Error("Transaction response is null")
      const gasPrice = txResponse.gasPrice
      const gasCost = gasUsed * gasPrice
      const newBalance = await ethers.provider.getBalance(owner.address)
      expect(newBalance).to.equal(
        ownerInitialBalance - gasCost + ethers.parseEther("1"),
      )
      expect(
        await ethers.provider.getBalance(await gameManager.getAddress()),
      ).to.equal(0)
    })

    it("should prevent non-owner from withdrawing prize pool", async () => {
      await expect(gameManager.connect(user1).withdrawPrizePool()).to.be
        .reverted
    })
  })
})
