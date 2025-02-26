import { useAccount, usePublicClient } from "wagmi"
import { useState, useEffect, useCallback } from "react"
import { formatEther } from "viem"

interface RevealCostProps {
  gameManagerAddress: string
  gameManagerABI: any
  refreshTrigger?: number // Optional prop to trigger refresh
}

export function RevealCost({
  gameManagerAddress,
  gameManagerABI,
  refreshTrigger = 0,
}: RevealCostProps) {
  const { address } = useAccount()
  const publicClient = usePublicClient()
  const [cost, setCost] = useState<string>("0")
  const [loading, setLoading] = useState(false)
  const [reveals, setReveals] = useState<number>(0)
  const BASE_COST = 0.1 // ETH

  // Use useCallback to memoize the fetch function
  const fetchRevealCost = useCallback(async () => {
    if (!publicClient || !address) {
      setCost("0")
      return
    }

    setLoading(true)
    try {
      console.log("Fetching reveal cost for address:", address)

      // First, let's check how many reveals this address has made
      try {
        const revealsCount = (await publicClient.readContract({
          address: gameManagerAddress as `0x${string}`,
          abi: gameManagerABI,
          functionName: "revealsPerAddress",
          args: [address],
        })) as bigint

        setReveals(Number(revealsCount))
        console.log(`Address ${address} has made ${revealsCount} reveals`)
      } catch (error) {
        console.error("Error fetching reveals count:", error)
      }

      // Now get the actual cost
      const revealCost = (await publicClient.readContract({
        address: gameManagerAddress as `0x${string}`,
        abi: gameManagerABI,
        functionName: "getRevealCost",
        args: [address],
      })) as bigint

      const formattedCost = formatEther(revealCost)
      console.log(`Reveal cost for ${address}: ${formattedCost} ETH`)
      setCost(formattedCost)
    } catch (error) {
      console.error("Error fetching reveal cost:", error)
      // Calculate a fallback cost based on the BASE_COST formula in the contract
      if (reveals > 0) {
        // BASE_COST + ((BASE_COST * reveals) / 10)
        const calculatedCost = BASE_COST + (BASE_COST * reveals) / 10
        console.log(
          `Using calculated fallback cost: ${calculatedCost} ETH based on ${reveals} reveals`,
        )
        setCost(calculatedCost.toFixed(4))
      } else {
        setCost(BASE_COST.toString()) // Default BASE_COST
      }
    } finally {
      setLoading(false)
    }
  }, [publicClient, address, gameManagerAddress, gameManagerABI, reveals])

  // Calculate the cost breakdown for display
  const getCostBreakdown = () => {
    if (reveals === 0) return `Base cost: ${BASE_COST} ETH`

    const baseCost = BASE_COST
    const increaseFactor = (BASE_COST * reveals) / 10
    const totalCost = baseCost + increaseFactor

    return (
      <>
        Base cost: {BASE_COST} ETH
        <br />+ Reveal penalty ({reveals} reveals): {increaseFactor.toFixed(4)}{" "}
        ETH
        <br />= Total: {totalCost.toFixed(4)} ETH
      </>
    )
  }

  // Fetch on mount and when dependencies change
  useEffect(() => {
    fetchRevealCost()
  }, [fetchRevealCost, refreshTrigger])

  // Add an additional effect to force refresh when the trigger changes
  useEffect(() => {
    if (refreshTrigger > 0) {
      console.log("Cost refresh triggered:", refreshTrigger)
      fetchRevealCost()
    }
  }, [refreshTrigger, fetchRevealCost])

  if (!address) {
    return (
      <div className="rounded-lg bg-blue-50 p-3 text-center shadow-sm">
        <p className="text-gray-600 text-sm">
          Connect wallet to see reveal cost
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-lg bg-blue-50 p-3 text-center shadow-sm">
      <h3 className="mb-1 font-medium">Cost to Reveal</h3>
      {loading ? (
        <p className="text-gray-600 text-sm">Loading...</p>
      ) : (
        <div>
          <p className="font-bold text-blue-600 text-lg">{cost} ETH</p>
          <div className="mt-2 border-blue-100 border-t px-2 pt-2 text-left text-gray-600 text-xs">
            {getCostBreakdown()}
          </div>
        </div>
      )}
    </div>
  )
}
