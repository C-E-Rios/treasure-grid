"use client"

import React, { useState, useEffect } from "react"
import { createClient } from "@supabase/supabase-js"
import { useAccount, usePublicClient } from "wagmi"
import { createPublicClient, http, webSocket } from "viem"
import { hardhat, sepolia } from "viem/chains"

import GameGrid from "@/components/layout/grid"
import { ConnectWallet } from "@/components/ui/connect-wallet"
import { WinNotification } from "@/components/ui/win-notification"
import { RevealCost } from "@/components/ui/reveal-cost"
import { useGrid } from "@/hooks/useGrid"
import { GAME_MANAGER_ADDRESS } from "@/lib/constants"
import { gameManagerABI } from "@/lib/contractABI"
import { Database } from "@/types/supabase"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: true, autoRefreshToken: true },
    realtime: {
      params: { eventsPerSecond: 10 },
    },
  },
)

const wsClient = createPublicClient({
  chain: sepolia,
  transport: webSocket(
    "wss://eth-sepolia.g.alchemy.com/v2/8UfAx1vheOTclES_YaMIKdj4m22FuTm3",
  ),
})

const GRID_SIZE = 50
const GRID_WIDTH = 10

const GameBoard: React.FC = () => {
  const { address } = useAccount()
  const publicClient = usePublicClient()
  const [activePlayers, setActivePlayers] = useState<number>(0)
  const [showWinNotification, setShowWinNotification] = useState<boolean>(false)

  const {
    gridState,
    loadingGrid,
    prizePool,
    isBoardFull,
    winAmount,
    costRefreshTrigger,
    fetchGrid,
    fetchPrizePool,
    handleSquareClick,
    isMinting,
    mintingWallet,
    resetMintingState,
  } = useGrid(GRID_SIZE, GRID_WIDTH)

  useEffect(() => {
    console.log("Supabase URL:", process.env.NEXT_PUBLIC_SUPABASE_URL)
    console.log(
      "Supabase Key:",
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.slice(0, 10) + "...",
    )

    fetchGrid()
    fetchPrizePool()

    const sessionChannel = supabase
      .channel("active_sessions")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "active_sessions" },
        async (payload) => {
          console.log("Received Realtime payload:", payload)
          try {
            const { count } = await supabase
              .from("active_sessions")
              .select("x_id", { count: "exact" })
            setActivePlayers(count || 0)
          } catch (error) {
            console.error("Error fetching active players:", error)
          }
        },
      )
      .subscribe((status, error) => {
        console.log("Realtime subscription status:", status)
        if (status === "SUBSCRIBED") {
          console.log("Successfully subscribed to active_sessions")
        } else if (status === "CLOSED" || status === "CHANNEL_ERROR") {
          console.error(
            "Realtime subscription failed with status:",
            status,
            "Error:",
            error?.message || "No error message provided",
          )
        }
      })

    const addUserSession = async () => {
      const { data } = await supabase.auth.getUser()
      const user = data?.user
      console.log("User ID:", user?.id, "Wallet Address:", address)
      if (user?.id && address) {
        const { error } = await supabase
          .from("active_sessions")
          .insert({ x_id: user.id, wallet_address: address })
        if (error) console.error("Error adding session:", error.message)
      } else {
        console.warn("No user or wallet address available for session")
      }
    }
    addUserSession()

    const unwatchSquareRevealed = wsClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      eventName: "SquareRevealed",
      onLogs: (logs) => {
        console.log("SquareRevealed event:", logs)
        fetchGrid()
        fetchPrizePool()
      },
      pollingInterval: 500,
    })

    const unwatchWin = wsClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      eventName: "Win",
      onLogs: (logs) => {
        console.log("Win event:", logs)
        fetchGrid()
        fetchPrizePool()
        setShowWinNotification(true)
      },
      pollingInterval: 500,
    })

    const unwatchBoardReset = wsClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      eventName: "BoardReset",
      onLogs: (logs) => {
        console.log("BoardReset event:", logs)
        fetchGrid()
        fetchPrizePool()
      },
      pollingInterval: 500,
    })

    const intervalId = setInterval(() => {
      fetchPrizePool()
    }, 10000)

    return () => {
      console.log("Cleaning up useEffect...")
      sessionChannel.unsubscribe()
      const removeUserSession = async () => {
        const { data } = await supabase.auth.getUser()
        const user = data?.user
        if (user?.id) {
          const { error } = await supabase
            .from("active_sessions")
            .delete()
            .eq("x_id", user.id)
          if (error) console.error("Error removing session:", error.message)
        }
      }
      removeUserSession()
      unwatchSquareRevealed()
      unwatchWin()
      unwatchBoardReset()
      clearInterval(intervalId)
    }
  }, [fetchGrid, fetchPrizePool, address])

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 p-4">
      {/* Global minting overlay */}
      {isMinting && <Skeleton className="fixed inset-0 z-50 bg-transparent" />}

      <ConnectWallet />
      <h1 className="mb-8 font-bold text-3xl text-white">Treasure Grid Game</h1>

      <div className="mb-4 flex flex-col items-center gap-4 md:flex-row">
        <div className="text-center">
          <p className="font-semibold text-white text-xl">
            Prize Pool: {prizePool} ETH
          </p>
          <p className="mt-1 text-gray-300 text-sm">
            {isBoardFull
              ? "Board is full! Next reveal will reset the board."
              : `${gridState.filter((s) => s.revealed).length} of ${GRID_SIZE} squares revealed`}
          </p>
          <p className="mt-1 text-gray-300 text-sm">
            Active Players: {activePlayers}
          </p>
        </div>

        <RevealCost
          gameManagerAddress={GAME_MANAGER_ADDRESS}
          gameManagerABI={gameManagerABI}
          refreshTrigger={costRefreshTrigger}
        />
      </div>

      <GameGrid
        gridState={gridState}
        loadingGrid={loadingGrid}
        handleSquareClick={handleSquareClick}
        isMinting={isMinting}
        mintingWallet={mintingWallet}
        gridWidth={GRID_WIDTH}
      />

      {isMinting && (
        <div className="mt-4">
          <Button
            variant="outline"
            onClick={() => resetMintingState()}
            className="text-xs"
          >
            Reset Minting State (If Stuck)
          </Button>
        </div>
      )}

      <WinNotification
        prize={winAmount}
        isOpen={showWinNotification}
        onClose={() => setShowWinNotification(false)}
      />
    </div>
  )
}

export default GameBoard
