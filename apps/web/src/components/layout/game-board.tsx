"use client"

import { Suspense } from "react"
import React, { useEffect, useState } from "react"
import { useAccount } from "wagmi"
import { useSearchParams, useRouter } from "next/navigation"
import { toast } from "sonner"
import { Trophy, Coins, Star, Info } from "lucide-react" // Added Info icon
import Image from "next/image"

// Assuming your UI components are structured like this:
import { ConnectWallet } from "@/components/ui/connect-wallet" // Your existing component
import { ConnectTwitter } from "@/components/ui/connect-twitter" // Your existing component
import { TwitterStatus } from "@/components/ui/twitter-status" // Your existing component
import { WinNotification } from "@/components/ui/win-notification" // Your existing component
import { RevealCost } from "@/components/ui/reveal-cost" // Your existing component
// import Logo from "@/components/ui/Logo" // Using the updated Logo component

import ThreeJsGame from "@/components/layout/game" // The new Three.js game component
import { useGrid } from "@/hooks/useGrid" // Your existing hook
import { GAME_MANAGER_ADDRESS } from "@/lib/constants" // Your existing constants
import { gameManagerABI } from "@/lib/contractABI" // Your existing ABI

const GRID_SIZE = 36 // 6x6 grid
const GRID_WIDTH = 6

const GameBoardContent: React.FC = () => {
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
    handleSquareClick, // This will be passed to ThreeJsGame
    pendingRevealIndex, // This will be passed to ThreeJsGame
    isMinting, // This will contribute to an 'isInteracting' prop for ThreeJsGame
    mintingWallet,
    resetMintingState, // Potentially called after ThreeJsGame win sequence
    showWinNotification,
    setShowWinNotification,
    isTwitterConnected,
    checkTwitterConnection,
    isUserAllowed,
    // winningLine, // Assuming useGrid provides this for win condition logic
  } = useGrid(GRID_SIZE)

  useEffect(() => {
    const auth = searchParams.get("auth")
    const username = searchParams.get("username")

    if (auth === "success" && username) {
      toast.success(`Twitter account @${username} connected successfully!`)
      router.replace("/") // Use router.push("/") or router.replace("/") as appropriate
      checkTwitterConnection()
    }
  }, [searchParams, router, checkTwitterConnection])

  useEffect(() => {
    fetchGrid()
    fetchPrizePool()
  }, [fetchGrid, fetchPrizePool, address])

  // Callback for ThreeJsGame when its internal win animations are complete
  const handleThreeJsWinSequenceComplete = (amountWon: number) => {
    // The winAmount should already be set by useGrid after a successful reveal/win.
    // This callback is mainly to sync the WinNotification display.
    console.log(
      "ThreeJsGame win sequence complete. Showing notification for amount:",
      amountWon,
    )
    setShowWinNotification(true)
    // Potentially trigger costRefreshTrigger or other state resets here if needed
  }

  const isGameInteractionDisabled = isMinting || loadingGrid

  return (
    <div className="relative text-foreground">
      {/* All starfield rendering logic has been removed. */}

      {/* HEADER */}
      <header className="relative z-10 w-full border-primary/30 border-b bg-black/30 p-4 backdrop-blur-sm">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Wallet & Twitter Section */}
          <div className="flex flex-col items-center gap-2 md:items-start">
            <ConnectWallet />
            {address && !isTwitterConnected ? (
              <ConnectTwitter onConnected={checkTwitterConnection} />
            ) : isTwitterConnected ? (
              <TwitterStatus />
            ) : (
              <div className="font-mono text-muted-foreground text-xs">
                Connect wallet to link Twitter/X
              </div>
            )}
          </div>

          {/* Prize Pool - Center */}
          <div className="flex flex-col items-center justify-center">
            <div className="mb-2 flex items-center">
              <Trophy
                className="mr-2 animate-pulse text-accent"
                size={20}
                style={{ filter: "drop-shadow(0 0 5px currentColor)" }}
              />
              <span className="font-bold text-accent text-sm uppercase tracking-wider">
                Prize Pool
              </span>
            </div>
            <p
              className="font-bold text-2xl text-accent"
              style={{ textShadow: "0 0 8px currentColor" }}
            >
              {prizePool} ETH
            </p>
            <p className="font-mono text-muted-foreground text-sm">
              {isBoardFull
                ? "Board full! Next reveal resets."
                : `${
                    gridState.filter((s) => s.revealed).length
                  } / ${GRID_SIZE} revealed`}
            </p>
          </div>

          {/* Reveal Cost - Right */}
          <div className="flex items-center justify-center md:justify-end">
            <div className="rounded-md border border-primary/50 bg-card/50 p-3 shadow-[0_0_15px_var(--primary)]">
              <RevealCost
                gameManagerAddress={GAME_MANAGER_ADDRESS}
                gameManagerABI={gameManagerABI}
                refreshTrigger={costRefreshTrigger}
                isMinting={isMinting}
                mintingWallet={mintingWallet}
              />
            </div>
          </div>
        </div>

        {/* Status Messages */}
        {!address && (
          <div className="mt-4 bg-accent/20 p-3 text-center">
            <p className="flex items-center justify-center text-accent text-sm uppercase">
              <Star className="mr-2" size={16} />
              Connect Wallet to Play
              <Star className="ml-2" size={16} />
            </p>
          </div>
        )}
        {address && !isTwitterConnected && (
          <div className="mt-4 bg-yellow-500/20 p-3 text-center">
            <p className="flex items-center justify-center text-sm text-yellow-400 uppercase">
              <Info className="mr-2" size={16} />
              Connect Twitter/X to Play
            </p>
          </div>
        )}
        {address && isTwitterConnected && !isUserAllowed && (
          <div className="mt-4 bg-destructive/20 p-3 text-center">
            <p className="text-destructive text-sm uppercase">
              Account Not Authorized For Gameplay
            </p>
          </div>
        )}
      </header>

      {/* MAIN GAME AREA */}
      <main className="relative w-full">
        {address && isTwitterConnected && isUserAllowed ? (
          <div className="p-4">
            <div className="relative mx-auto max-w-7xl">
              <div className="relative h-[900px] w-full overflow-hidden rounded-lg">
                <ThreeJsGame
                  gridState={gridState}
                  loadingGrid={loadingGrid}
                  onCardClick={handleSquareClick}
                  isInteracting={isGameInteractionDisabled}
                  pendingRevealIndex={pendingRevealIndex}
                  onWinSequenceComplete={handleThreeJsWinSequenceComplete}
                  winAmount={Number(winAmount)}
                  gridWidth={GRID_WIDTH}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-[400px] items-center justify-center p-8">
            <div className="text-center">
              <h2 className="mb-4 font-bold text-2xl text-primary">
                Ready to Play?
              </h2>
              <p className="text-muted-foreground">
                Connect your wallet and Twitter to start revealing cards
              </p>
            </div>
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 bg-black/30 p-6 text-center backdrop-blur-sm">
        <div className="font-mono text-muted-foreground text-sm">
          tonto.fun © {new Date().getFullYear()}
        </div>
      </footer>

      <WinNotification
        prize={Number(winAmount)}
        isOpen={showWinNotification}
        onClose={() => {
          setShowWinNotification(false)
          resetMintingState()
        }}
      />
    </div>
  )
}

const GameBoard: React.FC = () => {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-black/30 text-white">Loading Game...</div>}>
      <GameBoardContent />
    </Suspense>
  )
}

export default GameBoard
