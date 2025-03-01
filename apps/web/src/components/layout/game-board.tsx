"use client"

import React, { useEffect, useState } from "react"
import { useAccount } from "wagmi"
import { useSearchParams, useRouter } from "next/navigation"
import { toast } from "sonner"
import { Trophy, Coins, Star } from "lucide-react"
import Image from "next/image"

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

// Create random star positions for background effect
const generateStars = (count: number) => {
  return Array.from({ length: count }).map(() => ({
    top: `${Math.random() * 100}%`,
    left: `${Math.random() * 100}%`,
    delay: Math.random() * 3,
  }))
}

const GameBoard: React.FC = () => {
  const { address } = useAccount()
  const searchParams = useSearchParams()
  const router = useRouter()
  // Generate stars for background
  const [stars] = useState(() => generateStars(25))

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
    <div className="relative min-h-screen p-4 text-foreground">
      {/* Star background effect */}
      {stars.map((star, index) => (
        <div
          key={index}
          className="star-pixel absolute"
          style={{
            top: star.top,
            left: star.left,
            animationDelay: `${star.delay}s`,
          }}
        />
      ))}

      <div className="mx-auto max-w-6xl">
        <div className="pixel-borders theme-primary mb-8 rounded-none border-2 border-primary bg-card p-5">
          <div className="mb-4 flex justify-center">
            <div className="relative h-[65px] w-[250px]">
              <Image
                src="/logo/tonto-fun-logo.svg"
                alt="tonto.fun"
                width={250}
                height={65}
                className="pixelated hover:animate-[hover_2s_ease-in-out_infinite]"
                priority
              />
            </div>
          </div>
          <div className="flex flex-1 justify-center pb-5">
            <ConnectWallet />
          </div>

          <div className="flex flex-1 justify-center">
            {address && !isTwitterConnected ? (
              <ConnectTwitter onConnected={checkTwitterConnection} />
            ) : isTwitterConnected ? (
              <TwitterStatus />
            ) : (
              <div className="py-2 text-muted-foreground text-xs">
                Connect your wallet to link Twitter
              </div>
            )}
          </div>
        </div>

        <div className="pixel-borders theme-accent mb-8 rounded-none border-2 border-accent bg-card p-4">
          <div className="flex flex-col items-center justify-center gap-6 md:flex-row">
            <div className="flex flex-1 flex-col items-center justify-center">
              <div className="mb-2 flex items-center">
                <Trophy className="mr-2 animate-pulse text-accent" size={24} />
                <span className="pixel-text font-bold text-accent text-sm">
                  PRIZE POOL
                </span>
              </div>
              <div className="text-center">
                <p className="pixel-text font-bold text-2xl text-accent">
                  {prizePool} ETH
                </p>
                <p className="mt-1 text-accent-foreground text-xs">
                  {isBoardFull
                    ? "Board is full! Next reveal will reset."
                    : `${gridState.filter((s) => s.revealed).length} of ${GRID_SIZE} squares revealed`}
                </p>
              </div>
            </div>

            <div className="hidden h-20 w-px bg-accent opacity-30 md:block" />

            <RevealCost
              gameManagerAddress={GAME_MANAGER_ADDRESS}
              gameManagerABI={gameManagerABI}
              refreshTrigger={costRefreshTrigger}
              isMinting={isMinting}
              mintingWallet={mintingWallet}
            />
          </div>
        </div>

        {!address && (
          <div className="pixel-borders theme-info mb-8 rounded-none border-2 border-chart-1 bg-card p-4 text-center">
            <p className="pixel-text flex items-center justify-center text-foreground text-sm">
              <Star className="mr-2 text-chart-1" size={18} />
              CONNECT WALLET TO PLAY
              <Star className="ml-2 text-chart-1" size={18} />
            </p>
          </div>
        )}

        {address && !isTwitterConnected && (
          <div className="pixel-borders theme-warning mb-8 rounded-none border-2 border-chart-3 bg-card p-4 text-center">
            <p className="pixel-text text-foreground text-sm">
              CONNECT TWITTER/X TO PLAY
            </p>
          </div>
        )}

        {address && isTwitterConnected && !isUserAllowed && (
          <div className="pixel-borders theme-danger mb-8 rounded-none border-2 border-destructive bg-card p-4 text-center">
            <p className="pixel-text text-foreground text-sm">
              YOU ARE NOT ALLOWED TO PLAY
            </p>
          </div>
        )}

        {address && isTwitterConnected && isUserAllowed && (
          <div className="relative">
            <div className="-inset-1 absolute bg-gradient-to-r from-primary via-accent to-chart-2 opacity-75 blur" />
            <div className="relative">
              <GridWrapper
                gridState={gridState}
                loadingGrid={loadingGrid}
                handleSquareClick={handleSquareClick}
                isMinting={isMinting}
                pendingRevealIndex={pendingRevealIndex}
                gridWidth={GRID_WIDTH}
              />
            </div>
          </div>
        )}

        <footer className="mt-12 text-center text-muted-foreground text-xs">
          <div className="pixel-text mt-8">
            tonto.fun © {new Date().getFullYear()}
          </div>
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
