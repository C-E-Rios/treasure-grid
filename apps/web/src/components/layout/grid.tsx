"use client"

import React from "react"
import {
  getIconComponentByImageId,
  getMysteryIcon,
} from "@/components/layout/image-mapping"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { useAccount } from "wagmi"

// Define the Square type locally
interface Square {
  revealed: boolean
  imageId: number
  revealedBy: string
}

export interface GameGridProps {
  gridState: Square[]
  loadingGrid: boolean
  handleSquareClick: (index: number) => void
  isMinting: boolean
  mintingWallet: string | null
  gridWidth?: number // Make it optional with a default value
}

const GameGrid = React.memo(
  ({
    gridState,
    loadingGrid,
    handleSquareClick,
    isMinting,
    mintingWallet,
    gridWidth = 8, // Default to 8 if not provided
  }: GameGridProps) => {
    const { address } = useAccount()

    // Check if a square has an adjacent match
    const hasAdjacentMatch = (index: number) => {
      if (!gridState[index].revealed) return false

      const row = Math.floor(index / gridWidth)
      const col = index % gridWidth

      // Check all 8 adjacent positions (horizontal, vertical, diagonal)
      const adjacentPositions = [
        { r: -1, c: -1 },
        { r: -1, c: 0 },
        { r: -1, c: 1 },
        { r: 0, c: -1 },
        { r: 0, c: 1 },
        { r: 1, c: -1 },
        { r: 1, c: 0 },
        { r: 1, c: 1 },
      ]

      return adjacentPositions.some((pos) => {
        const newRow = row + pos.r
        const newCol = col + pos.c

        // Check if position is within grid bounds
        if (
          newRow < 0 ||
          newRow >= Math.ceil(gridState.length / gridWidth) ||
          newCol < 0 ||
          newCol >= gridWidth
        ) {
          return false
        }

        const adjacentIndex = newRow * gridWidth + newCol
        const adjacentSquare = gridState[adjacentIndex]

        return (
          adjacentSquare.revealed &&
          adjacentSquare.imageId === gridState[index].imageId &&
          adjacentSquare.revealedBy === gridState[index].revealedBy
        )
      })
    }

    return (
      <div className="relative">
        {/* Display minting status */}
        {isMinting && (
          <div className="-top-8 absolute right-0 left-0 text-center text-gray-500 text-sm">
            {mintingWallet === address ? (
              <span>You are revealing a square...</span>
            ) : (
              <span>
                {mintingWallet
                  ? `Wallet ${mintingWallet.substring(0, 6)}...${mintingWallet.substring(mintingWallet.length - 4)} is revealing a square...`
                  : "A player is revealing a square..."}
              </span>
            )}
          </div>
        )}

        <div className="relative">
          {loadingGrid && (
            <Skeleton className="absolute inset-0 z-10 h-full w-full bg-opacity-50" />
          )}
          <div
            className={`grid gap-2 transition-opacity duration-300 ${
              isMinting ? "opacity-50" : "opacity-100"
            }`}
            style={{
              gridTemplateColumns: `repeat(${gridWidth}, minmax(0, 1fr))`,
            }}
          >
            {gridState.map((square, index) => {
              // Get the appropriate icon component based on square state
              const IconComponent = square.revealed
                ? getIconComponentByImageId(square.imageId)
                : getMysteryIcon()

              // Determine if this square has an adjacent match
              const isMatch = hasAdjacentMatch(index)

              return (
                <div
                  key={index}
                  className={`flex h-16 w-16 cursor-pointer items-center justify-center rounded-md transition-all duration-300 sm:h-20 sm:w-20 ${
                    square.revealed
                      ? isMatch
                        ? "bg-blue-200 shadow-md"
                        : "bg-white shadow-md"
                      : "bg-blue-100 hover:bg-blue-200"
                  }`}
                  onClick={() => (isMinting ? null : handleSquareClick(index))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      if (!isMinting) handleSquareClick(index)
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-disabled={isMinting}
                >
                  <IconComponent size={40} className="text-blue-500" />
                </div>
              )
            })}
          </div>
        </div>
      </div>
    )
  },
)

export default GameGrid
