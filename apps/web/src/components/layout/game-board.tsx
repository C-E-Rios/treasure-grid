import React, { useEffect } from "react"
import { useAccount } from "wagmi"
import { useSearchParams, useRouter } from "next/navigation"
import { toast } from "sonner"

import GameGrid from "./grid"
import { ConnectWallet } from "@/components/ui/connect-wallet"
import { ConnectTwitter } from "@/components/ui/connect-twitter"
import { TwitterStatus } from "@/components/ui/twitter-status"
import { WinNotification } from "@/components/ui/win-notification"
import { RevealCost } from "@/components/ui/reveal-cost"
import { useGrid } from "@/hooks/useGrid"
import { GAME_MANAGER_ADDRESS } from "@/lib/constants"
import { gameManagerABI } from "@/lib/contractABI"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"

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

  // Handle authentication success
  useEffect(() => {
    const auth = searchParams.get("auth")
    const username = searchParams.get("username")

    if (auth === "success" && username) {
      toast.success(`Twitter account @${username} connected successfully!`)

      // Remove the query parameters from the URL
      router.replace("/")

      // Refresh the Twitter connection status
      checkTwitterConnection()
    }
  }, [searchParams, router, checkTwitterConnection])

  useEffect(() => {
    fetchGrid()
    fetchPrizePool()
  }, [fetchGrid, fetchPrizePool, address])

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 p-4">
      {isMinting && <Skeleton className="fixed inset-0 z-50 bg-transparent" />}

      <div className="mb-8 flex flex-col items-center gap-4">
        <ConnectWallet />
        <ConnectTwitter onConnected={checkTwitterConnection} />
      </div>

      <h1 className="mb-2 font-bold text-3xl text-white">Treasure Grid Game</h1>
      <div className="mb-6">
        <TwitterStatus />
      </div>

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
        </div>

        <RevealCost
          gameManagerAddress={GAME_MANAGER_ADDRESS}
          gameManagerABI={gameManagerABI}
          refreshTrigger={costRefreshTrigger}
        />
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
        <GameGrid
          gridState={gridState}
          loadingGrid={loadingGrid}
          handleSquareClick={handleSquareClick}
          isMinting={isMinting}
          mintingWallet={mintingWallet}
          pendingRevealIndex={pendingRevealIndex}
          gridWidth={GRID_WIDTH}
        />
      )}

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
