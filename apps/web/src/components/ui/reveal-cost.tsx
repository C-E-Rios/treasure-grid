"use client"

import { useAccount, usePublicClient } from "wagmi"
import { useState, useEffect, useCallback } from "react"
import { formatEther } from "viem"

interface RevealCostProps {
  gameManagerAddress: string
  gameManagerABI: any
  refreshTrigger?: number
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
  const BASE_COST = 0.1

  const fetchRevealCost = useCallback(async () => {
    if (!publicClient || !address) {
      setCost("0")
      return
    }

    setLoading(true)
    try {
      try {
        const revealsCount = (await publicClient.readContract({
          address: gameManagerAddress as `0x${string}`,
          abi: gameManagerABI,
          functionName: "revealsPerAddress",
          args: [address],
        })) as bigint

        setReveals(Number(revealsCount))
      } catch (error) {
        console.error("Error fetching reveals count:", error)
      }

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

      if (reveals > 0) {
        const calculatedCost = BASE_COST + (BASE_COST * reveals) / 10
        console.log(
          `Using calculated fallback cost: ${calculatedCost} ETH based on ${reveals} reveals`,
        )
        setCost(calculatedCost.toFixed(4))
      } else {
        setCost(BASE_COST.toString())
      }
    } finally {
      setLoading(false)
    }
  }, [publicClient, address, gameManagerAddress, gameManagerABI, reveals])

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

  useEffect(() => {
    fetchRevealCost()
  }, [fetchRevealCost, refreshTrigger])

  useEffect(() => {
    if (refreshTrigger > 0) {
      console.log("Cost refresh triggered:", refreshTrigger)
      fetchRevealCost()
    }
  }, [refreshTrigger, fetchRevealCost])

  if (!address) {
    return (
      <div className="text-center">
        <p className="text-gray-400 text-sm">
          Connect wallet to see reveal cost
        </p>
      </div>
    )
  }

  return (
    <div className="text-center">
      {loading ? (
        <p className="text-gray-400 text-sm">Loading...</p>
      ) : (
        <div>
          <p className="font-bold text-2xl text-cyan-400">{cost} ETH</p>
          <div className="mt-1 text-gray-400 text-xs">{getCostBreakdown()}</div>
        </div>
      )}
    </div>
  )
}
