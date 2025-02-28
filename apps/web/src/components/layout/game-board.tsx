"use client"

import React, { useEffect } from "react"
import { useAccount } from "wagmi"
import { useSearchParams, useRouter } from "next/navigation"
import { toast } from "sonner"
import { Trophy, Coins } from "lucide-react"

import GridWrapper from "./grid"
import { ConnectWallet } from "@/components/ui/connect-wallet"
import { ConnectTwitter } from "@/components/ui/connect-twitter"
import { TwitterStatus } from "@/components/ui/twitter-status"
import { WinNotification } from "@/components/ui/win-notification"
import { RevealCost } from "@/components/ui/reveal-cost"
import { useGrid } from "@/hooks/useGrid"
import { GAME_MANAGER_ADDRESS } from "@/lib/constants"
import { gameManagerABI } from "@/lib/contractABI"

const GRID_SIZE = 36
const GRID_WIDTH = 6

const GameBoard: React.FC = () => {
  const { address } = useAccount()
  const searchParams = useSearchParams()
  const router = useRouter()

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
    pendingRevealIndex,
    isMinting,
    mintingWallet,
    resetMintingState,
    showWinNotification,
    setShowWinNotification,
    isTwitterConnected,
    checkTwitterConnection,
    isUserAllowed,
  } = useGrid(GRID_SIZE)

  useEffect(() => {
    const auth = searchParams.get("auth")
    const username = searchParams.get("username")

    if (auth === "success" && username) {
      toast.success(`Twitter account @${username} connected successfully!`)
      router.replace("/")
      checkTwitterConnection()
    }
  }, [searchParams, router, checkTwitterConnection])

  useEffect(() => {
    fetchGrid()
    fetchPrizePool()
  }, [fetchGrid, fetchPrizePool, address])

  return (
    <div className="min-h-screen bg-gray-900 p-4 text-white">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 rounded-xl bg-gray-900 p-5 shadow-lg">
          <div className="flex flex-1 justify-center pb-5">
            <ConnectWallet />
          </div>

          <div className="flex flex-1 justify-center">
            {address && !isTwitterConnected ? (
              <ConnectTwitter onConnected={checkTwitterConnection} />
            ) : isTwitterConnected ? (
              <TwitterStatus />
            ) : (
              <div className="py-2 text-gray-400 text-sm">
                Connect your wallet to link Twitter
              </div>
            )}
          </div>
        </div>

        <div className="mb-6 rounded-xl bg-gray-900 p-4 shadow-lg">
          <div className="flex flex-col items-center justify-center gap-6 md:flex-row">
            <div className="flex flex-1 flex-col items-center justify-center">
              <div className="mb-2 flex items-center">
                <Trophy className="mr-2 text-yellow-500" size={20} />
                <span className="font-bold text-lg">Prize Pool</span>
              </div>
              <div className="text-center">
                <p className="font-bold text-2xl text-yellow-400">
                  {prizePool} ETH
                </p>
                <p className="mt-1 text-gray-400 text-sm">
                  {isBoardFull
                    ? "Board is full! Next reveal will reset the board."
                    : `${gridState.filter((s) => s.revealed).length} of ${GRID_SIZE} squares revealed`}
                </p>
              </div>
            </div>

            <div className="hidden h-20 w-px bg-gray-800 md:block" />

            <div className="flex flex-1 flex-col items-center justify-center">
              <div className="mb-2 flex items-center">
                <Coins className="mr-2 text-cyan-500" size={20} />
                <span className="font-bold text-lg">Cost to Reveal</span>
              </div>
              <RevealCost
                gameManagerAddress={GAME_MANAGER_ADDRESS}
                gameManagerABI={gameManagerABI}
                refreshTrigger={costRefreshTrigger}
              />
            </div>
          </div>
        </div>

        {!address && (
          <div className="mb-8 rounded-lg bg-blue-900/30 p-4 text-center">
            <p className="mb-2 text-white">Connect your wallet to play</p>
          </div>
        )}

        {address && !isTwitterConnected && (
          <div className="mb-8 rounded-lg bg-blue-900/30 p-4 text-center">
            <p className="mb-2 text-white">
              Connect your Twitter/X account to play
            </p>
          </div>
        )}

        {address && isTwitterConnected && !isUserAllowed && (
          <div className="mb-8 rounded-lg bg-blue-900/30 p-4 text-center">
            <p className="mb-2 text-white">
              You are not allowed to play this game
            </p>
          </div>
        )}

        {address && isTwitterConnected && isUserAllowed && (
          <GridWrapper
            gridState={gridState}
            loadingGrid={loadingGrid}
            handleSquareClick={handleSquareClick}
            isMinting={isMinting}
            pendingRevealIndex={pendingRevealIndex}
            gridWidth={GRID_WIDTH}
          />
        )}

        <footer className="mt-12 text-center text-gray-600 text-sm">
          <div>Grid Game © {new Date().getFullYear()}</div>
        </footer>
      </div>

      <WinNotification
        prize={winAmount}
        isOpen={showWinNotification}
        onClose={() => setShowWinNotification(false)}
      />
    </div>
  )
}

export default GameBoard
