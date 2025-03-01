"use client"

import { useAccount, usePublicClient } from "wagmi"
import { useState, useEffect, useCallback } from "react"
import { formatEther } from "viem"
import { Coins } from "lucide-react"
import { useTwitterHandle } from "@/hooks/useTwitterHandle"

interface RevealCostProps {
  gameManagerAddress: string
  gameManagerABI: any
  refreshTrigger?: number
  isMinting: boolean
  mintingWallet: string | null
}

export function RevealCost({
  gameManagerAddress,
  gameManagerABI,
  refreshTrigger = 0,
  isMinting,
  mintingWallet,
}: RevealCostProps) {
  const { address } = useAccount()
  const publicClient = usePublicClient()
  const [cost, setCost] = useState<string>("0")
  const [loading, setLoading] = useState(false)
  const [reveals, setReveals] = useState<number>(0)
  const BASE_COST = 0.1

  const { twitterHandle, isLoading: isTwitterHandleLoading } = useTwitterHandle(
    address ?? null,
  )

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
    if (reveals === 0) return `BASE COST: ${BASE_COST} ETH`

    const baseCost = BASE_COST
    const increaseFactor = (BASE_COST * reveals) / 10
    const totalCost = baseCost + increaseFactor

    return (
      <>
        BASE COST: {BASE_COST} ETH
        <br />+ REVEAL PENALTY ({reveals}): {increaseFactor.toFixed(4)} ETH
        <br />= TOTAL: {totalCost.toFixed(4)} ETH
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

  return (
    <div className="pixel-borders flex flex-1 flex-col items-center justify-center border-2 border-primary p-4">
      {isMinting && mintingWallet && twitterHandle && (
        <>
          <div className="mb-2 flex items-center">
            <div className="flex items-center">
              <Coins
                className="pixelated mr-2 text-accent"
                size={20}
                style={{ imageRendering: "pixelated" }}
              />
              <span className="pixel-text font-bold text-sm uppercase">
                MINTING IN PROGRESS
              </span>
            </div>
          </div>

          <div className="text-center">
            <p className="pixel-text font-bold text-accent text-xl">
              @{twitterHandle}
            </p>
            <p className="pixel-text font-bold text-primary text-xs">
              {mintingWallet.slice(0, 6)}...
              {mintingWallet.slice(-4)}
            </p>
          </div>
        </>
      )}

      {!isMinting && (
        <>
          <div className="mb-2 flex items-center">
            <div className="flex items-center">
              <Coins
                className="pixelated mr-2 text-accent"
                size={20}
                style={{ imageRendering: "pixelated" }}
              />
              <span className="pixel-text font-bold text-sm uppercase">
                COST TO REVEAL
              </span>
            </div>
          </div>

          <div className="text-center">
            {loading ? (
              <p className="pixel-text animate-pulse text-primary-foreground text-sm">
                LOADING...
              </p>
            ) : (
              <div>
                <p className="pixel-text font-bold text-accent text-xl">
                  {cost} ETH
                </p>
                <div className="pixel-text mt-1 text-primary-foreground text-xs uppercase">
                  {getCostBreakdown()}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
