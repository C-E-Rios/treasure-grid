"use client"

import {
  getIconComponentByImageId,
  getMysteryIcon,
} from "@/components/layout/image-mapping"

interface Square {
  revealed: boolean
  imageId: number
  revealedBy: string
}

interface GameGridProps {
  grid: Square[]
  onSquareClick: (index: number) => void
  gridWidth?: number
}

const GameGrid = ({ grid, onSquareClick, gridWidth = 10 }: GameGridProps) => {
  // Check if a square has an adjacent match
  const hasAdjacentMatch = (index: number) => {
    if (!grid[index].revealed) return false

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
        newRow >= Math.ceil(grid.length / gridWidth) ||
        newCol < 0 ||
        newCol >= gridWidth
      ) {
        return false
      }

      const adjacentIndex = newRow * gridWidth + newCol
      const adjacentSquare = grid[adjacentIndex]

      return (
        adjacentSquare.revealed &&
        adjacentSquare.imageId === grid[index].imageId &&
        adjacentSquare.revealedBy === grid[index].revealedBy
      )
    })
  }

  return (
    <div
      className="grid gap-2"
      style={{
        gridTemplateColumns: `repeat(${gridWidth}, minmax(0, 1fr))`,
      }}
    >
      {grid.map((square, index) => {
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
            onClick={() => onSquareClick(index)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                onSquareClick(index)
              }
            }}
          >
            <IconComponent size={40} className="text-blue-500" />
          </div>
        )
      })}
    </div>
  )
}

export default GameGrid
