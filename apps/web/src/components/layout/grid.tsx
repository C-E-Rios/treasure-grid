"use client"

import React from "react"
import {
  getIconComponentByImageId,
  getMysteryIcon,
} from "@/components/layout/image-mapping"
import { Skeleton } from "@/components/ui/skeleton"
import { motion, AnimatePresence } from "framer-motion"
import { useAccount } from "wagmi"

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
  pendingRevealIndex: number | null
  gridWidth?: number
}

const colors = [
  "bg-blue-500",
  "bg-purple-500",
  "bg-pink-500",
  "bg-red-500",
  "bg-orange-500",
  "bg-yellow-500",
  "bg-green-500",
  "bg-teal-500",
  "bg-cyan-500",
  "bg-indigo-500",
  "bg-violet-500",
  "bg-fuchsia-500",
]

const colorRGB = [
  "59, 130, 246", // blue-500
  "168, 85, 247", // purple-500
  "219, 39, 119", // pink-500
  "239, 68, 68", // red-500
  "249, 115, 22", // orange-500
  "234, 179, 8", // yellow-500
  "34, 197, 94", // green-500
  "20, 184, 166", // teal-500
  "6, 182, 212", // cyan-500
  "99, 102, 241", // indigo-500
  "139, 92, 246", // violet-500
  "232, 121, 249", // fuchsia-500
]

// Utility function to get color based on index
const getColor = (index: number) => colors[index % colors.length]

// Utility function to check for adjacent matches
const hasAdjacentMatch = (
  gridState: Square[],
  index: number,
  gridWidth: number,
) => {
  if (!gridState[index].revealed) return false
  const row = Math.floor(index / gridWidth)
  const col = index % gridWidth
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

// Function to determine square classes
const getSquareClasses = (
  square: Square,
  index: number,
  isMatch: boolean,
  revealing: boolean,
) => {
  const baseClasses =
    "relative aspect-square cursor-pointer overflow-hidden rounded-xl shadow-lg"
  if (square.revealed) {
    return isMatch
      ? `${baseClasses} border-2 border-yellow-400 bg-yellow-500`
      : `${baseClasses} border border-purple-500`
  } else if (revealing) {
    return `${baseClasses} ${getColor(index)} border-2 border-gray-400 border-dashed`
  } else {
    return `${baseClasses} ${getColor(index)} border border-gray-700`
  }
}

const GameGrid = React.memo(
  ({
    gridState,
    loadingGrid,
    handleSquareClick,
    isMinting,
    mintingWallet,
    pendingRevealIndex,
    gridWidth = 6,
  }: GameGridProps) => {
    const { address } = useAccount()

    return (
      <div className="relative">
        {isMinting && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="-top-8 absolute right-0 left-0 text-center text-gray-500 text-sm"
          >
            {mintingWallet === address ? (
              <span>You are revealing a square...</span>
            ) : (
              <span>
                {mintingWallet
                  ? `Wallet ${mintingWallet.substring(0, 6)}...${mintingWallet.substring(mintingWallet.length - 4)} is revealing a square...`
                  : "A player is revealing a square..."}
              </span>
            )}
          </motion.div>
        )}

        <div className="relative mx-auto max-w-5xl">
          {/* Loading Skeleton */}
          {loadingGrid && (
            <Skeleton className="absolute inset-0 z-10 h-full w-full bg-opacity-50" />
          )}

          {/* Grid Container */}
          <motion.div
            className={`grid grid-cols-3 gap-5 transition-opacity duration-300 md:grid-cols-6 ${
              isMinting ? "opacity-50" : "opacity-100"
            }`}
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            layout
          >
            {gridState.map((square, index) => {
              const IconComponent = square.revealed
                ? getIconComponentByImageId(square.imageId)
                : getMysteryIcon()
              const isMatch = hasAdjacentMatch(gridState, index, gridWidth)
              const revealing = index === pendingRevealIndex && !square.revealed

              return (
                <motion.div
                  key={index}
                  className={getSquareClasses(
                    square,
                    index,
                    isMatch,
                    revealing,
                  )}
                  onClick={() => (!isMinting ? handleSquareClick(index) : null)}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && !isMinting) {
                      handleSquareClick(index)
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-disabled={isMinting}
                  whileHover={
                    !square.revealed && !isMinting
                      ? {
                          scale: 1.05,
                          boxShadow: `0 0 15px rgba(${colorRGB[index % colorRGB.length]}, 0.5)`,
                          borderColor: `rgb(${colorRGB[index % colorRGB.length]})`,
                          filter: "brightness(1.2)",
                        }
                      : {}
                  }
                  whileTap={
                    !square.revealed && !isMinting
                      ? {
                          scale: 0.95,
                          boxShadow: `0 0 8px rgba(${colorRGB[index % colorRGB.length]}, 0.3)`,
                          filter: "brightness(0.9)",
                        }
                      : {}
                  }
                  initial={{ opacity: 1, scale: 1 }}
                  animate={
                    revealing
                      ? {
                          scale: [1, 1.05, 1],
                          transition: {
                            duration: 0.6,
                            repeat: Number.POSITIVE_INFINITY,
                            repeatType: "loop",
                          },
                        }
                      : {}
                  }
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                >
                  {/* Overlays */}
                  {!square.revealed && (
                    <div className="absolute inset-0 bg-black bg-opacity-10 backdrop-blur-[1px] backdrop-filter" />
                  )}
                  <div className="pointer-events-none absolute inset-0 shadow-inner" />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white to-transparent opacity-10" />

                  {/* Icon Container */}
                  <div className="relative flex h-full w-full items-center justify-center">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={square.revealed ? "revealed" : "hidden"}
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        transition={{ duration: 0.2 }}
                        style={{
                          transform: square.revealed
                            ? "rotateY(180deg)"
                            : "rotateY(0deg)",
                        }}
                        className="flex items-center justify-center"
                      >
                        {revealing ? (
                          <motion.div
                            className="text-white"
                            transition={{
                              duration: 1,
                              repeat: Number.POSITIVE_INFINITY,
                              ease: "linear",
                            }}
                          >
                            <IconComponent size={100} />
                          </motion.div>
                        ) : (
                          <IconComponent
                            size={100}
                            className={
                              square.revealed
                                ? "text-white drop-shadow-lg"
                                : "text-white opacity-90"
                            }
                          />
                        )}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </motion.div>
              )
            })}
          </motion.div>
        </div>
      </div>
    )
  },
)

GameGrid.displayName = "GameGrid"

export default GameGrid
