import { ethers } from "hardhat"

async function main() {
  const GameManager = await ethers.getContractFactory("GameManager")
  const gameManager = await GameManager.deploy()
  await gameManager.waitForDeployment()

  const address = await gameManager.getAddress()
  console.log(`GameManager deployed to: ${address}`)
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
