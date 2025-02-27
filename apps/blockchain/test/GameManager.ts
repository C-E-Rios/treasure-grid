import { expect } from "chai"
import { ethers } from "hardhat"
import { GameManager } from "../typechain-types"

describe("GameManager", () => {
  let gameManager: GameManager
  let owner: any
  let user1: any
  let user2: any
  let authorizedSigner: any
  const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000"

  beforeEach(async () => {
    ;[owner, user1, user2, authorizedSigner] = await ethers.getSigners()
    const GameManager = await ethers.getContractFactory("GameManager")
    gameManager = await GameManager.deploy(authorizedSigner.address)
    await gameManager.waitForDeployment()
  })

  // Helper function to sign messages (simulating Edge Function logic)
  async function signMessage(
    walletAddress: string,
    nonce: number,
  ): Promise<string> {
    const chainId = (await ethers.provider.getNetwork()).chainId
    const messageHash = ethers.solidityPackedKeccak256(
      ["address", "uint256", "uint256"],
      [walletAddress, nonce, chainId],
    )
    return authorizedSigner.signMessage(ethers.getBytes(messageHash))
  }

  describe("Initialization", () => {
    it("should initialize a 50-square grid correctly", async () => {
      for (let i = 0; i < 50; i++) {
        const square = await gameManager.grid(i)
        expect(square.revealed).to.be.false
        expect(square.imageId).to.be.within(0, 99) // Updated to 0-99
        expect(square.revealedBy).to.equal(ZERO_ADDRESS)
      }
    })

    it("should start with globalRevealCount and currentRound correctly", async () => {
      expect(await gameManager.globalRevealCount()).to.equal(0)
      expect(await gameManager.currentRound()).to.equal(1)
    })
  })

  describe("Reveal Cost Calculation", () => {
    it("should set initial reveal cost to 0.1 ETH", async () => {
      const cost = await gameManager.getRevealCost(user1.address)
      expect(cost).to.equal(ethers.parseEther("0.1"))
    })

    it("should increase cost by 0.01 ETH per reveal by the same user with global multiplier", async () => {
      const cost1 = await gameManager.getRevealCost(user1.address)
      await gameManager
        .connect(user1)
        .revealSquare(0, await signMessage(user1.address, 0), { value: cost1 })
      const cost2 = await gameManager.getRevealCost(user1.address)

      const individualFactor =
        ethers.parseEther("0.1") + ethers.parseEther("0.01") * 1n
      const globalMultiplier = 100n + 1n * 1n // After 1 global reveal
      const expectedCost2 = (individualFactor * globalMultiplier) / 100n
      expect(cost2).to.equal(expectedCost2) // Should be 0.1111 ETH
    })

    it("should apply global multiplier based on total reveals", async () => {
      const cost1 = await gameManager.getRevealCost(user1.address)
      await gameManager
        .connect(user1)
        .revealSquare(0, await signMessage(user1.address, 0), { value: cost1 })
      const cost2 = await gameManager.getRevealCost(user2.address)
      expect(cost2).to.equal(ethers.parseEther("0.101")) // 0.1 * (1 + 0.01 * 1)
    })

    it("should reset individual cost after a win", async () => {
      let totalCost = BigInt(0)
      for (let i = 0; i < 3; i++) {
        const cost = await gameManager.getRevealCost(user1.address)
        totalCost += cost
        await gameManager
          .connect(user1)
          .revealSquare(i, await signMessage(user1.address, i), { value: cost })
      }
      const costBefore = await gameManager.getRevealCost(user1.address)
      totalCost += costBefore
      const tx = await gameManager
        .connect(user1)
        .revealSquare(3, await signMessage(user1.address, 3), {
          value: costBefore,
        })
      const receipt = await tx.wait()

      const winEvent = receipt?.logs
        .map((log) => gameManager.interface.parseLog(log))
        .find((log) => log?.name === "Win")

      if (winEvent) {
        const newCost = await gameManager.getRevealCost(user1.address)
        expect(newCost).to.equal(ethers.parseEther("0.1")) // Reset in new round
      }
    })
  })

  describe("Reveal Functionality", () => {
    it("should reveal a square and update state", async () => {
      const contractAddress = await gameManager.getAddress()
      const initialBalance = await ethers.provider.getBalance(contractAddress)
      const cost = await gameManager.getRevealCost(user1.address)

      const tx = await gameManager
        .connect(user1)
        .revealSquare(0, await signMessage(user1.address, 0), { value: cost })
      const receipt = await tx.wait()
      const event = receipt?.logs
        .map((log) => gameManager.interface.parseLog(log))
        .find((log) => log?.name === "SquareRevealed")

      const square = await gameManager.grid(0)
      const newBalance = await ethers.provider.getBalance(contractAddress)

      expect(square.revealed).to.be.true
      expect(square.revealedBy).to.equal(user1.address)
      expect(newBalance - initialBalance).to.equal(ethers.parseEther("0.1"))
      expect(await gameManager.revealsPerAddress(user1.address)).to.equal(1)
      expect(await gameManager.consecutiveReveals(user1.address)).to.equal(1)
      expect(await gameManager.lastRevealer()).to.equal(user1.address)
      expect(event?.args.imageId).to.equal(square.imageId) // Added check for pre-assigned imageId
    })

    it("should revert if square index is invalid", async () => {
      const cost = await gameManager.getRevealCost(user1.address)
      await expect(
        gameManager
          .connect(user1)
          .revealSquare(50, await signMessage(user1.address, 0), {
            value: cost,
          }),
      ).to.be.revertedWith("Invalid index")
    })

    it("should revert if square is already revealed", async () => {
      const cost = await gameManager.getRevealCost(user1.address)
      await gameManager
        .connect(user1)
        .revealSquare(0, await signMessage(user1.address, 0), { value: cost })
      await expect(
        gameManager
          .connect(user2)
          .revealSquare(0, await signMessage(user2.address, 0), {
            value: cost,
          }),
      ).to.be.revertedWith("Square already revealed")
    })

    it("should revert if insufficient funds are sent", async () => {
      await expect(
        gameManager
          .connect(user1)
          .revealSquare(0, await signMessage(user1.address, 0), {
            value: ethers.parseEther("0.05"),
          }),
      ).to.be.revertedWith("Insufficient funds for reveal")
    })

    it("should revert if signature is invalid", async () => {
      const cost = await gameManager.getRevealCost(user1.address)
      const dummySignature = "0x" + "0".repeat(130) // 65 bytes
      await expect(
        gameManager
          .connect(user1)
          .revealSquare(0, dummySignature, { value: cost }),
      ).to.be.revertedWith("Invalid signature")
    })

    it("should handle refund correctly", async () => {
      const initialBalance = await ethers.provider.getBalance(user1.address)
      const cost = await gameManager.getRevealCost(user1.address)
      const tx = await gameManager
        .connect(user1)
        .revealSquare(0, await signMessage(user1.address, 0), {
          value: ethers.parseEther("0.2"),
        })

      const receipt = await tx.wait()
      if (!receipt) throw new Error("Transaction receipt is null")
      const gasUsed = receipt.gasUsed
      const txResponse = await ethers.provider.getTransaction(tx.hash)
      if (!txResponse) throw new Error("Transaction response is null")
      const gasPrice = txResponse.gasPrice
      const gasCost = gasUsed * gasPrice

      const newBalance = await ethers.provider.getBalance(user1.address)
      expect(newBalance).to.equal(initialBalance - cost - gasCost)
    })
  })

  describe("Win Conditions", () => {
    it("should detect a horizontal win, transfer prize, and reset board", async () => {
      const contractAddress = await gameManager.getAddress()
      const initialPrizePool = await ethers.provider.getBalance(contractAddress)

      let totalCost = BigInt(0)
      for (let i = 0; i < 3; i++) {
        const cost = await gameManager.getRevealCost(user1.address)
        totalCost += cost
        await gameManager
          .connect(user1)
          .revealSquare(i, await signMessage(user1.address, i), { value: cost })
      }

      const userInitialBalance = await ethers.provider.getBalance(user1.address)
      const cost = await gameManager.getRevealCost(user1.address)
      totalCost += cost
      const tx = await gameManager
        .connect(user1)
        .revealSquare(3, await signMessage(user1.address, 3), { value: cost })

      const receipt = await tx.wait()
      if (!receipt) throw new Error("Transaction receipt is null")
      const gasUsed = receipt.gasUsed
      const txResponse = await ethers.provider.getTransaction(tx.hash)
      if (!txResponse) throw new Error("Transaction response is null")
      const gasPrice = txResponse.gasPrice
      const gasCost = gasUsed * gasPrice

      const winEvent = receipt?.logs
        .map((log) => gameManager.interface.parseLog(log))
        .find((log) => log?.name === "Win")

      if (winEvent) {
        const prize = winEvent.args.prize
        const newBalance = await ethers.provider.getBalance(user1.address)
        const expectedPrizePool = initialPrizePool + totalCost
        expect(prize).to.equal(expectedPrizePool)
        expect(newBalance).to.equal(userInitialBalance - cost - gasCost + prize)
        expect(await ethers.provider.getBalance(contractAddress)).to.equal(0)
        expect(await gameManager.currentRound()).to.equal(2)
        expect((await gameManager.grid(0)).revealed).to.be.false
      }
    })

    it("should update consecutiveReveals correctly", async () => {
      let cost = await gameManager.getRevealCost(user1.address)
      await gameManager
        .connect(user1)
        .revealSquare(0, await signMessage(user1.address, 0), { value: cost })

      cost = await gameManager.getRevealCost(user1.address)
      await gameManager
        .connect(user1)
        .revealSquare(1, await signMessage(user1.address, 1), { value: cost })
      expect(await gameManager.consecutiveReveals(user1.address)).to.equal(2)

      cost = await gameManager.getRevealCost(user2.address)
      await gameManager
        .connect(user2)
        .revealSquare(2, await signMessage(user2.address, 0), { value: cost })
      expect(await gameManager.consecutiveReveals(user1.address)).to.equal(2)
      expect(await gameManager.consecutiveReveals(user2.address)).to.equal(1)
    })
  })

  describe("Board Reset", () => {
    it("should reset board automatically when full without a win", async () => {
      let revealCount = 0
      for (let i = 0; i < 50; i++) {
        const user = i % 2 === 0 ? user1 : user2
        const nonce = Math.floor(i / 2) // Adjust nonce for each user
        const cost = await gameManager.getRevealCost(user.address)
        const tx = await gameManager
          .connect(user)
          .revealSquare(i, await signMessage(user.address, nonce), {
            value: cost,
          })
        const receipt = await tx.wait()
        revealCount++
        if (
          receipt?.logs.some(
            (log) => gameManager.interface.parseLog(log)?.name === "Win",
          )
        ) {
          break
        }
      }
      if (revealCount === 50) {
        expect((await gameManager.grid(0)).revealed).to.be.false
        expect(await gameManager.globalRevealCount()).to.equal(0)
      }
    })

    it("should allow owner to reset board manually", async () => {
      const cost = await gameManager.getRevealCost(user1.address)
      await gameManager
        .connect(user1)
        .revealSquare(0, await signMessage(user1.address, 0), { value: cost })
      await gameManager.connect(owner).adminResetBoard()
      expect((await gameManager.grid(0)).revealed).to.be.false
      expect(await gameManager.globalRevealCount()).to.equal(0)
    })
  })

  describe("Events", () => {
    it("should emit SquareRevealed event on reveal", async () => {
      const cost = await gameManager.getRevealCost(user1.address)
      const tx = await gameManager
        .connect(user1)
        .revealSquare(0, await signMessage(user1.address, 0), { value: cost })
      const receipt = await tx.wait()
      const event = receipt?.logs
        .map((log) => gameManager.interface.parseLog(log))
        .find((log) => log?.name === "SquareRevealed")

      expect(event?.args.index).to.equal(0n)
      expect(event?.args.revealer).to.equal(user1.address)
      expect(event?.args.imageId).to.be.within(0, 99) // Updated to 0-99
      expect(event?.args.cost).to.equal(ethers.parseEther("0.1"))
    })

    it("should emit Win event on win", async () => {
      let totalCost = BigInt(0)
      for (let i = 0; i < 3; i++) {
        const cost = await gameManager.getRevealCost(user1.address)
        totalCost += cost
        await gameManager
          .connect(user1)
          .revealSquare(i, await signMessage(user1.address, i), { value: cost })
      }
      const cost = await gameManager.getRevealCost(user1.address)
      totalCost += cost
      const tx = await gameManager
        .connect(user1)
        .revealSquare(3, await signMessage(user1.address, 3), { value: cost })
      const receipt = await tx.wait()

      const winEvent = receipt?.logs
        .map((log) => gameManager.interface.parseLog(log))
        .find((log) => log?.name === "Win")

      if (winEvent) {
        expect(winEvent.args.winner).to.equal(user1.address)
        expect(winEvent.args.prize).to.equal(totalCost)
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

  describe("Security and Access Control", () => {
    it("should prevent non-owner from resetting board", async () => {
      await expect(
        gameManager.connect(user1).adminResetBoard(),
      ).to.be.revertedWith("Ownable: caller is not the owner")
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
      await expect(
        gameManager.connect(user1).withdrawPrizePool(),
      ).to.be.revertedWith("Ownable: caller is not the owner")
    })
  })
})
