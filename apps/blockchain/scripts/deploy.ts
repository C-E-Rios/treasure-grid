import { ethers } from "hardhat"
import * as dotenv from "dotenv"

dotenv.config()

async function main() {
  const [deployer] = await ethers.getSigners()
  console.log("Deploying from:", await deployer.getAddress())
  console.log(
    "Account balance:",
    ethers.formatEther(await ethers.provider.getBalance(deployer.address)),
    "ETH",
  )

  const authorizedSigner = process.env.AUTHORISED_WALLET_ADDRESS
  if (!authorizedSigner) {
    throw new Error("AUTHORISED_WALLET_ADDRESS not set in .env")
  }
  console.log("Authorized signer:", authorizedSigner)

  const GameManager = await ethers.getContractFactory("GameManager", deployer)

  console.log("Deploying GameManager...")
  const deployTx = await GameManager.getDeployTransaction(authorizedSigner)
  let gasEstimate: bigint
  try {
    gasEstimate = await deployer.estimateGas(deployTx)
  } catch (error: any) {
    console.log("Initial gas estimation failed:", error.message)
    gasEstimate = await deployer.estimateGas({
      ...deployTx,
      gasLimit: ethers.parseUnits("5000000", "wei"),
    })
  }
  console.log("Gas estimate:", gasEstimate.toString())

  const feeData = await ethers.provider.getFeeData()
  const gasPrice = feeData.gasPrice
  if (!gasPrice) throw new Error("Could not fetch gas price")

  const gasWithBuffer = (gasEstimate * 120n) / 100n
  const estimatedCost = ethers.formatEther(gasWithBuffer * gasPrice)
  console.log("Gas with 20% buffer:", gasWithBuffer.toString())
  console.log("Estimated cost:", estimatedCost, "ETH")

  const gameManager = await GameManager.deploy(authorizedSigner, {
    gasLimit: gasWithBuffer,
    gasPrice,
  })

  const deploymentTx = await gameManager.waitForDeployment()
  const address = await gameManager.getAddress()
  const receipt = await ethers.provider.getTransactionReceipt(
    deploymentTx.deploymentTransaction()?.hash ?? "",
  )
  console.log("Actual gas used:", receipt?.gasUsed.toString() ?? "0")
  console.log("GameManager deployed to:", address)
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Error:", error.message)
    process.exit(1)
  })
