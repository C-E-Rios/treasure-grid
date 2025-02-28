"use client"

import React, { useMemo } from "react"
import { motion } from "framer-motion"
import { Skeleton } from "@/components/ui/skeleton"
import {
  getCharacterImageComponentById,
  getMysteryIcon,
} from "@/components/layout/image-mapping"

interface Square {
  revealed: boolean
  imageId: number
  revealedBy: string
}

interface GameGridProps {
  gridState: Square[]
  loadingGrid: boolean
  handleSquareClick: (index: number) => void
  isMinting: boolean
  pendingRevealIndex: number | null
  gridWidth: number
  matches: boolean[]
}

interface GridWrapperProps {
  gridState: Square[]
  loadingGrid: boolean
  handleSquareClick: (index: number) => void
  isMinting: boolean
  pendingRevealIndex: number | null
  gridWidth?: number
}

const colors = [
  "bg-blue-600",
  "bg-purple-600",
  "bg-pink-600",
  "bg-red-600",
  "bg-orange-600",
  "bg-yellow-600",
  "bg-green-600",
  "bg-teal-600",
  "bg-cyan-600",
  "bg-indigo-600",
  "bg-violet-600",
  "bg-fuchsia-600",
]
const colorRGB = [
  "37, 99, 235", // blue
  "147, 51, 234", // purple
  "219, 39, 119", // pink
  "220, 38, 38", // red
  "234, 88, 12", // orange
  "202, 138, 4", // yellow
  "22, 163, 74", // green
  "13, 148, 136", // teal
  "8, 145, 178", // cyan
  "79, 70, 229", // indigo
  "124, 58, 237", // violet
  "217, 70, 239", // fuchsia
]
const getColorByImageId = (imageId: number) => colors[imageId % colors.length]
const getRgbByImageId = (imageId: number) => colorRGB[imageId % colorRGB.length]
const getRandomColor = (seed: number) => colors[(seed * 13) % colors.length]
const getRandomRgb = (seed: number) => colorRGB[(seed * 13) % colorRGB.length]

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

const computeMatches = (gridState: Square[], gridWidth: number) =>
  gridState.map((_, index) => hasAdjacentMatch(gridState, index, gridWidth))

const Square = React.memo(
  ({
    square,
    index,
    onClick,
    isMinting,
    pendingRevealIndex,
    isMatch,
  }: {
    square: Square
    index: number
    onClick: (index: number) => void
    isMinting: boolean
    pendingRevealIndex: number | null
    isMatch: boolean
  }) => {
    const IconComponent = square.revealed
      ? getCharacterImageComponentById(square.imageId)
      : getMysteryIcon()
    const revealing = index === pendingRevealIndex && !square.revealed
    const colorClass = square.revealed
      ? getColorByImageId(square.imageId)
      : getRandomColor(index)
    const rgbColor = square.revealed
      ? getRgbByImageId(square.imageId)
      : getRandomRgb(index)

    const borderColor = revealing
      ? "#bbbbbb"
      : square.revealed
        ? "#ffffff"
        : "#111827"

    return (
      <motion.div
        className={`relative aspect-square cursor-pointer overflow-hidden rounded-lg shadow-md ${colorClass} noise-texture`}
        style={{
          borderStyle: "solid",
          borderColor: borderColor,
        }}
        onClick={() => (!isMinting ? onClick(index) : null)}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !isMinting) onClick(index)
        }}
        role="button"
        tabIndex={0}
        aria-disabled={isMinting}
        whileHover={
          !square.revealed && !isMinting ? { filter: "brightness(1.2)" } : {}
        }
        whileTap={!square.revealed && !isMinting ? { scale: 0.98 } : {}}
        initial={{ opacity: 1, scale: 1 }}
        animate={{
          borderWidth: revealing ? [6, 4, 6] : square.revealed ? 3 : 1,
          boxShadow:
            isMatch && square.revealed
              ? `0 0 10px rgba(${rgbColor}, 0.5)`
              : "none",
        }}
        transition={{
          borderWidth: revealing
            ? {
                repeat: Number.POSITIVE_INFINITY,
                repeatType: "loop",
                duration: 1,
              }
            : { duration: 0.3 },
          boxShadow: { duration: 0.3 },
        }}
      >
        {square.revealed && (
          <div className="absolute inset-0 z-0 rounded-lg bg-black opacity-20" />
        )}
        <div className="relative z-10 flex h-full w-full items-center justify-center">
          {revealing ? (
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1.3 }}
              transition={{ duration: 0.6 }}
              className="text-white drop-shadow-lg"
            >
              <IconComponent size={90} />
            </motion.div>
          ) : (
            <IconComponent
              size={90}
              className={
                square.revealed
                  ? "text-white drop-shadow-lg"
                  : "text-white opacity-80"
              }
            />
          )}
        </div>
        {square.revealed && isMatch && (
          <div
            className="pointer-events-none absolute inset-0 z-20 rounded-lg"
            style={{ background: `rgba(${rgbColor}, 0.2)` }}
          />
        )}
      </motion.div>
    )
  },
)

Square.displayName = "Square"

const GameGrid = React.memo(
  ({
    gridState,
    loadingGrid,
    handleSquareClick,
    isMinting,
    pendingRevealIndex,
    matches,
  }: GameGridProps) => {
    return (
      <div className="relative">
        <div className="relative mx-auto max-w-5xl">
          {loadingGrid && (
            <Skeleton className="absolute inset-0 z-10 h-full w-full bg-opacity-50" />
          )}
          <div
            className="grid grid-cols-3 gap-4 rounded-2xl bg-gray-900 p-6 shadow-lg md:grid-cols-6"
            style={{ opacity: isMinting ? 0.5 : 1 }}
          >
            {gridState.map((square, index) => (
              <Square
                key={index}
                square={square}
                index={index}
                onClick={handleSquareClick}
                isMinting={isMinting}
                pendingRevealIndex={pendingRevealIndex}
                isMatch={matches[index]}
              />
            ))}
          </div>
        </div>
      </div>
    )
  },
)
GameGrid.displayName = "GameGrid"

const GridWrapper = ({
  gridState,
  loadingGrid,
  handleSquareClick,
  isMinting,
  pendingRevealIndex,
  gridWidth = 6,
}: GridWrapperProps) => {
  const matches = useMemo(
    () => computeMatches(gridState, gridWidth),
    [gridState, gridWidth],
  )

  return (
    <GameGrid
      gridState={gridState}
      loadingGrid={loadingGrid}
      handleSquareClick={handleSquareClick}
      isMinting={isMinting}
      pendingRevealIndex={pendingRevealIndex}
      gridWidth={gridWidth}
      matches={matches}
    />
  )
}

export default GridWrapper
