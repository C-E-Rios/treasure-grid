"use client"

import GameGrid from "@/components/layout/grid"
import { ConnectWallet } from "@/components/ui/connect-wallet"
import { WinNotification } from "@/components/ui/win-notification"
import { RevealCost } from "@/components/ui/reveal-cost"

import { useState, useEffect, useCallback } from "react"
import { useAccount, usePublicClient, useWalletClient } from "wagmi"
import { formatEther } from "viem"

// Grid configuration - should match contract settings
const GRID_SIZE = 50
const GRID_WIDTH = 10
const GRID_HEIGHT = 5

interface Square {
  revealed: boolean
  imageId: number
  revealedBy: string
}

// Update this to match your local Hardhat node deployment address
const gameManagerAddress = "0x8A791620dd6260079BF849Dc5567aDC3F2FdC318"

// Minimal ABI for our GameManager contract functions
const gameManagerABI = [
  {
    inputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    name: "grid",
    outputs: [
      { internalType: "bool", name: "revealed", type: "bool" },
      { internalType: "uint8", name: "imageId", type: "uint8" },
      { internalType: "address", name: "revealedBy", type: "address" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "revealer", type: "address" }],
    name: "getRevealCost",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "uint256", name: "index", type: "uint256" }],
    name: "revealSquare",
    outputs: [],
    stateMutability: "payable",
    type: "function",
  },
  {
    inputs: [],
    name: "prizePool",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [],
    name: "isBoardFull",
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "", type: "address" }],
    name: "revealsPerAddress",
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
  {
    anonymous: false,
    inputs: [
      {
        indexed: true,
        internalType: "address",
        name: "winner",
        type: "address",
      },
      {
        indexed: false,
        internalType: "uint256",
        name: "prize",
        type: "uint256",
      },
      {
        indexed: false,
        internalType: "uint256[]",
        name: "winningSquares",
        type: "uint256[]",
      },
    ],
    name: "Win",
    type: "event",
  },
]

export default function Home() {
  const { address } = useAccount()
  const publicClient = usePublicClient()
  const { data: walletClient } = useWalletClient()

  const [gridState, setGridState] = useState<Square[]>(
    Array(GRID_SIZE).fill({
      revealed: false,
      imageId: 0,
      revealedBy: "0x0000000000000000000000000000000000000000",
    }),
  )
  const [loadingGrid, setLoadingGrid] = useState(false)
  const [prizePool, setPrizePool] = useState<string>("")
  const [isBoardFull, setIsBoardFull] = useState<boolean>(false)

  // Win notification state
  const [showWinNotification, setShowWinNotification] = useState(false)
  const [winAmount, setWinAmount] = useState<string>("0")

  // Add a refresh trigger for the RevealCost component
  const [costRefreshTrigger, setCostRefreshTrigger] = useState(0)

  // Fetch all squares from the contract using Promise.all for parallel requests
  const fetchGrid = useCallback(async () => {
    if (!publicClient) return

    setLoadingGrid(true)
    try {
      const gridPromises = Array.from({ length: GRID_SIZE }, (_, i) =>
        publicClient.readContract({
          address: gameManagerAddress,
          abi: gameManagerABI,
          functionName: "grid",
          args: [i],
        }),
      )

      const results = await Promise.all(gridPromises)

      // Log the raw results to see their structure
      console.log("Raw contract results:", results)

      // Handle the results based on their actual structure
      const grid = results.map((result: any) => {
        // Check if result is an array (tuple return from Solidity)
        if (Array.isArray(result)) {
          return {
            revealed: Boolean(result[0]),
            imageId: Number(result[1]),
            revealedBy: result[2],
          }
        }
        // Check if result is an object with properties
        else if (result && typeof result === "object") {
          return {
            revealed: Boolean(result.revealed),
            imageId: Number(result.imageId),
            revealedBy: result.revealedBy,
          }
        }
        // Fallback to default values
        else {
          console.warn("Unexpected result format:", result)
          return {
            revealed: false,
            imageId: 0,
            revealedBy: "0x0000000000000000000000000000000000000000",
          }
        }
      })

      console.log("Processed grid:", grid)
      setGridState(grid)

      // Count revealed squares for debugging
      const revealedCount = grid.filter((square) => square.revealed).length
      console.log(`Revealed squares: ${revealedCount} out of ${GRID_SIZE}`)
    } catch (error) {
      console.error("Error fetching grid:", error)
      // If there's an error, initialize with empty grid
      setGridState(
        Array(GRID_SIZE).fill({
          revealed: false,
          imageId: 0,
          revealedBy: "0x0000000000000000000000000000000000000000",
        }),
      )
    } finally {
      setLoadingGrid(false)
    }
  }, [publicClient])

  // Function to fetch prize pool
  const fetchPrizePool = useCallback(async () => {
    if (!publicClient) return

    try {
      const prize = await publicClient.readContract({
        address: gameManagerAddress,
        abi: gameManagerABI,
        functionName: "prizePool",
      })

      // Convert from wei to ETH for display using viem
      const prizeInEth = formatEther(prize as bigint)
      console.log(`Current prize pool: ${prizeInEth} ETH`)
      console.log(`Prize pool raw value: ${prize} wei`)
      setPrizePool(prizeInEth)

      // Also check if board is full
      const boardFull = await publicClient.readContract({
        address: gameManagerAddress,
        abi: gameManagerABI,
        functionName: "isBoardFull",
      })

      console.log(`Is board full: ${boardFull}`)
      setIsBoardFull(boardFull as boolean)
    } catch (error) {
      console.error("Error fetching prize pool:", error)
    }
  }, [publicClient])

  // Handle a square click: get the reveal cost, then write to the contract.
  const handleSquareClick = async (index: number) => {
    if (!walletClient || !publicClient || !address) return

    // Don't try to reveal already revealed squares
    if (gridState[index]?.revealed) {
      console.log("Square already revealed")
      return
    }

    try {
      // Store the current prize pool value before the transaction
      const currentPrizePool = (await publicClient.readContract({
        address: gameManagerAddress,
        abi: gameManagerABI,
        functionName: "prizePool",
      })) as bigint

      const currentPrizePoolEth = formatEther(currentPrizePool)
      console.log(
        `Current prize pool before reveal: ${currentPrizePoolEth} ETH`,
      )

      // Read the reveal cost for the caller.
      let cost: bigint
      try {
        cost = (await publicClient.readContract({
          address: gameManagerAddress,
          abi: gameManagerABI,
          functionName: "getRevealCost",
          args: [address],
        })) as bigint

        console.log(`Reveal cost: ${formatEther(cost)} ETH`)
      } catch (costError) {
        console.error("Error getting reveal cost:", costError)
        // If there's an overflow error, we can try with a default value
        cost = BigInt("100000000000000000") // Default to 0.1 ETH
        console.log(`Using default reveal cost: ${formatEther(cost)} ETH`)
      }

      // Add a small buffer to the gas (10% more)
      const gasEstimate = await publicClient.estimateContractGas({
        address: gameManagerAddress,
        abi: gameManagerABI,
        functionName: "revealSquare",
        args: [BigInt(index)],
        value: cost,
        account: address,
      })

      console.log(`Estimated gas: ${gasEstimate}`)

      // Write the transaction to reveal the square.
      const tx = await walletClient.writeContract({
        address: gameManagerAddress,
        abi: gameManagerABI,
        functionName: "revealSquare",
        args: [BigInt(index)],
        value: cost,
        gas: gasEstimate + gasEstimate / BigInt(10), // Add 10% buffer
      })

      console.log(`Transaction submitted: ${tx}`)

      // Wait for the transaction to be confirmed.
      const receipt = await publicClient.waitForTransactionReceipt({ hash: tx })
      console.log("Transaction confirmed:", receipt)

      // Refresh the grid state after the transaction.
      await fetchGrid()
      await fetchPrizePool()

      // Explicitly trigger a refresh of the reveal cost
      console.log("Triggering cost refresh after transaction")
      setCostRefreshTrigger((prev) => prev + 1)

      // Check if prize pool is now zero (indicating a win)
      const newPrizePool = (await publicClient.readContract({
        address: gameManagerAddress,
        abi: gameManagerABI,
        functionName: "prizePool",
      })) as bigint

      const newPrizePoolEth = formatEther(newPrizePool)
      console.log(`Prize pool after reveal: ${newPrizePoolEth} ETH`)

      // If prize pool was non-zero before and is now zero, we won!
      if (currentPrizePool > BigInt(0) && newPrizePool === BigInt(0)) {
        console.log(`You won ${currentPrizePoolEth} ETH!`)
        setWinAmount(currentPrizePoolEth)
        setShowWinNotification(true)
      }

      // Update the prize pool display
      setPrizePool(newPrizePoolEth)
    } catch (error) {
      console.error("Error revealing square:", error)
      // Log more detailed error information
      if (error instanceof Error) {
        console.error("Error details:", error.message)
        // Try to extract more information from the error
        const errorString = error.toString()
        console.error("Full error:", errorString)
      }
    }
  }

  // Set up initial data fetching and event listeners
  useEffect(() => {
    if (publicClient) {
      fetchGrid()
      fetchPrizePool()

      // Set up an interval to refresh the prize pool regularly
      const intervalId = setInterval(() => {
        fetchPrizePool()
      }, 10000) // Refresh every 10 seconds

      return () => {
        clearInterval(intervalId) // Clean up interval on unmount
      }
    }
  }, [publicClient, fetchGrid, fetchPrizePool])

  return (
    <main>
      <ConnectWallet />
      <div className="flex min-h-screen flex-col items-center justify-center bg-gray-100 p-4">
        <h1 className="mb-8 font-bold text-3xl">Treasure Grid Game</h1>

        <div className="mb-4 flex flex-col items-center justify-center gap-4 md:flex-row">
          <div className="text-center">
            <p className="font-semibold text-xl">Prize Pool: {prizePool} ETH</p>
            <p className="mt-1 text-sm">
              {isBoardFull
                ? "Board is full! Next reveal will reset the board."
                : `${gridState.filter((s) => s.revealed).length} of ${GRID_SIZE} squares revealed`}
            </p>
          </div>

          <RevealCost
            gameManagerAddress={gameManagerAddress}
            gameManagerABI={gameManagerABI}
            refreshTrigger={costRefreshTrigger}
          />
        </div>

        {loadingGrid ? (
          <div>Loading grid...</div>
        ) : (
          <GameGrid
            grid={gridState}
            onSquareClick={handleSquareClick}
            gridWidth={GRID_WIDTH}
          />
        )}

        {/* Win notification using Drawer */}
        <WinNotification
          prize={winAmount}
          isOpen={showWinNotification}
          onClose={() => setShowWinNotification(false)}
        />
      </div>
    </main>
  )
}
