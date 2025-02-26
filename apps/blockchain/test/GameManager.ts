import { ethers } from "hardhat"
import { expect } from "chai"

describe("GameManager Contract", function () {
  let gameManager: any
  let addr1: any

  beforeEach(async function () {
    const GameManager = await ethers.getContractFactory("GameManager")
    ;[addr1] = await ethers.getSigners() // Only keep addr1

    // Deploy a new GameManager contract for each test
    gameManager = await GameManager.deploy()
  })

  it("Should allow a player to reveal a square", async function () {
    const index = 0 // Example index
    const cost = await gameManager.getRevealCost(addr1.address) // Get the cost for revealing

    // Player reveals a square
    await gameManager.connect(addr1).revealSquare(index, { value: cost })

    // Check if the square is revealed
    const square = await gameManager.grid(index)
    expect(square.revealed).to.be.true
  })

  // Add more tests as needed to cover other functionalities
})
