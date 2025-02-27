import { ethers } from "hardhat"

async function main() {
  // Get the signer
  const [deployer] = await ethers.getSigners()
  console.log("Deploying from account:", await deployer.getAddress())

  // Get balance using provider
  const balance = await ethers.provider.getBalance(deployer.address)
  console.log("Account balance:", ethers.formatEther(balance), "ETH")

  // Get the contract factory with signer
  const GameManager = await ethers.getContractFactory("GameManager", deployer)

  // Prepare the deployment transaction
  const deployTx = await GameManager.getDeployTransaction()

  // Try to estimate gas without a limit first
  let deploymentGasEstimate: bigint
  try {
    deploymentGasEstimate = await deployer.estimateGas(deployTx)
    console.log("Initial gas estimate:", deploymentGasEstimate.toString())
  } catch (error: any) {
    console.log(
      "Initial gas estimation failed (might need static call):",
      error.message,
    )

    // If estimation fails, try with a high gas limit
    deploymentGasEstimate = await deployer.estimateGas({
      ...deployTx,
      gasLimit: ethers.parseUnits("5000000", "wei"), // 5M gas as a high initial ceiling
    })
    console.log(
      "Estimated gas with high limit:",
      deploymentGasEstimate.toString(),
    )
  }

  // Get fee data
  const feeData = await ethers.provider.getFeeData()
  const gasPrice = feeData.gasPrice
  if (!gasPrice) {
    throw new Error("Could not fetch gas price from provider")
  }

  // Calculate cost with buffer (20% extra)
  const gasWithBuffer = (deploymentGasEstimate * 120n) / 100n
  const estimatedCost = ethers.formatEther(gasWithBuffer * gasPrice)
  console.log("Gas estimate with 20% buffer:", gasWithBuffer.toString())
  console.log("Estimated deployment cost with buffer:", estimatedCost, "ETH")

  // Deploy with calculated gas limit
  console.log("Deploying GameManager with calculated gas limit...")
  const gameManager = await GameManager.deploy({
    gasLimit: gasWithBuffer,
    gasPrice: gasPrice,
  })

  // Wait for deployment to complete
  const deploymentTx = await gameManager.waitForDeployment()
  const address = await gameManager.getAddress()

  // Get actual gas used
  const deployTransaction = deploymentTx.deploymentTransaction()
  if (!deployTransaction) {
    throw new Error("Deployment transaction not found")
  }
  const receipt = await ethers.provider.getTransactionReceipt(
    deployTransaction.hash,
  )
  console.log("Actual gas used:", receipt?.gasUsed.toString())
  console.log("GameManager deployed to:", address)
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Full error details:", error)
    process.exit(1)
  })
