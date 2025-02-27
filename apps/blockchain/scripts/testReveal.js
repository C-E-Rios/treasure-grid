const { ethers } = require("hardhat")

async function testDirectReveal() {
  const [signer] = await ethers.getSigners() // Use a test wallet
  console.log("Testing from:", signer.address)

  const gameManager = await ethers.getContractAt(
    "GameManager",
    "0xbdd3a31Cd73bf3fC57FEb0369bC14eaebfE61245",
    signer,
  )

  // Get reveal cost
  const cost = await gameManager.getRevealCost(signer.address)
  console.log("Reveal cost:", ethers.formatEther(cost), "ETH")

  // Try revealing square 0 without a signature (or with a dummy one)
  const dummySignature = "0x" + "0".repeat(130) // 65 bytes (130 hex chars)
  try {
    const tx = await gameManager.revealSquare(0, dummySignature, {
      value: cost,
    })
    await tx.wait()
    console.log("Unexpected success:", tx.hash) // Shouldn’t reach here
  } catch (error) {
    console.error("Expected failure:", error.message) // Should fail with "Invalid signature"
  }
}

testDirectReveal()
