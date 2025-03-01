"use client"

import React, {
  useMemo,
  useRef,
  useState,
  useEffect,
  forwardRef,
  createRef,
} from "react"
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
  "37, 99, 235",
  "147, 51, 234",
  "219, 39, 119",
  "220, 38, 38",
  "234, 88, 12",
  "202, 138, 4",
  "22, 163, 74",
  "13, 148, 136",
  "8, 145, 178",
  "79, 70, 229",
  "124, 58, 237",
  "217, 70, 239",
]
const getColorByImageId = (imageId: number): string =>
  colors[imageId % colors.length]
const getRgbByImageId = (imageId: number): string =>
  colorRGB[imageId % colorRGB.length]
const getRandomColor = (seed: number): string =>
  colors[(seed * 13) % colors.length]
const getRandomRgb = (seed: number): string =>
  colorRGB[(seed * 13) % colorRGB.length]

// Check for adjacent matches
const hasAdjacentMatch = (
  gridState: Square[],
  index: number,
  gridWidth: number,
): boolean => {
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
  return adjacentPositions.some(({ r, c }) => {
    const newRow = row + r
    const newCol = col + c
    if (
      newRow < 0 ||
      newRow >= Math.ceil(gridState.length / gridWidth) ||
      newCol < 0 ||
      newCol >= gridWidth
    )
      return false
    const adjacentIndex = newRow * gridWidth + newCol
    const adjacentSquare = gridState[adjacentIndex]
    return (
      adjacentSquare.revealed &&
      adjacentSquare.imageId === gridState[index].imageId
    )
  })
}

const computeMatches = (gridState: Square[], gridWidth: number): boolean[] =>
  gridState.map((_, index) => hasAdjacentMatch(gridState, index, gridWidth))

const Square = React.memo(
  forwardRef<
    HTMLDivElement,
    {
      square: Square
      index: number
      onClick: (index: number) => void
      isMinting: boolean
      pendingRevealIndex: number | null
      isMatch: boolean
    }
  >(
    (
      { square, index, onClick, isMinting, pendingRevealIndex, isMatch },
      ref,
    ) => {
      const IconComponent = square.revealed
        ? getCharacterImageComponentById(square.imageId)
        : getMysteryIcon()
      const revealing = index === pendingRevealIndex && !square.revealed
      const colorClass = square.revealed
        ? getColorByImageId(square.imageId)
        : getRandomColor(index)
      const rgbColor = square.revealed
        ? getRgbByImageId(square.imageId)
        : "default"
      const borderColor = square.revealed
        ? isMatch
          ? `rgb(${rgbColor})`
          : "#ffffff"
        : "#111827"
      const glowEffect =
        isMatch && square.revealed
          ? `0 0 10px rgba(${rgbColor}, 0.8), 0 0 20px rgba(${rgbColor}, 0.5)`
          : "none"

      return (
        <motion.div
          ref={ref}
          className={`relative aspect-square cursor-pointer overflow-hidden rounded-lg shadow-md ${colorClass} noise-texture`}
          style={{ borderStyle: "solid", borderColor, boxShadow: glowEffect }}
          onClick={() => (!isMinting ? onClick(index) : null)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !isMinting)
              onClick(index)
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
          }}
          transition={{
            borderWidth: revealing
              ? {
                  repeat: Number.POSITIVE_INFINITY,
                  repeatType: "loop",
                  duration: 1,
                }
              : { duration: 0.3 },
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
  ),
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
    const gridRef = useRef<HTMLDivElement>(null)
    const squareRefs = useMemo(
      () =>
        Array(gridState.length)
          .fill(null)
          .map(() => createRef<HTMLDivElement>()),
      [gridState.length],
    )
    const [lines, setLines] = useState<
      { x1: number; y1: number; x2: number; y2: number; color: string }[]
    >([])

    interface Direction {
      dr: number
      dc: number
      name: "right" | "bottom" | "bottom-right" | "bottom-left"
    }

    const calculateLine = (
      p1: DOMRect,
      p2: DOMRect,
      gridRect: DOMRect,
      direction: Direction["name"],
    ): { x1: number; y1: number; x2: number; y2: number } => {
      let x1: number
      let y1: number
      let x2: number
      let y2: number
      switch (direction) {
        case "right":
          x1 = p1.right - gridRect.left
          y1 = (p1.top + p1.bottom) / 2 - gridRect.top
          x2 = p2.left - gridRect.left
          y2 = y1
          break
        case "bottom":
          x1 = (p1.left + p1.right) / 2 - gridRect.left
          y1 = p1.bottom - gridRect.top
          x2 = x1
          y2 = p2.top - gridRect.top
          break
        case "bottom-right":
          x1 = p1.right - gridRect.left
          y1 = p1.bottom - gridRect.top
          x2 = p2.left - gridRect.left
          y2 = p2.top - gridRect.top
          break
        case "bottom-left":
          x1 = p1.left - gridRect.left
          y1 = p1.bottom - gridRect.top
          x2 = p2.right - gridRect.left
          y2 = p2.top - gridRect.top
          break
      }
      return { x1, y1, x2, y2 }
    }

    useEffect(() => {
      const updateLines = () => {
        if (!gridRef.current) return
        const gridRect = gridRef.current.getBoundingClientRect()
        const positions = squareRefs
          .map((ref) => ref.current?.getBoundingClientRect())
          .filter((rect): rect is DOMRect => !!rect)

        if (positions.length !== gridState.length) {
          console.warn("Not all square refs are assigned")
          return
        }

        const topGroups = groupCloseValues(positions.map((p) => p.top))
        const leftGroups = groupCloseValues(positions.map((p) => p.left))
        const rowIndices = positions.map((p) => {
          const distances = topGroups.map((tg) => Math.abs(p.top - tg))
          return distances.indexOf(Math.min(...distances))
        })
        const colIndices = positions.map((p) => {
          const distances = leftGroups.map((lg) => Math.abs(p.left - lg))
          return distances.indexOf(Math.min(...distances))
        })

        const gridMap: { [row: number]: { [col: number]: number } } = {}
        positions.forEach((_, i) => {
          const row = rowIndices[i]
          const col = colIndices[i]
          if (!gridMap[row]) gridMap[row] = {}
          gridMap[row][col] = i
        })

        const directions: Direction[] = [
          { dr: 0, dc: 1, name: "right" },
          { dr: 1, dc: 0, name: "bottom" },
          { dr: 1, dc: 1, name: "bottom-right" },
          { dr: 1, dc: -1, name: "bottom-left" },
        ]

        const newLines = gridState.reduce<
          { x1: number; y1: number; x2: number; y2: number; color: string }[]
        >((lines, _, i) => {
          const row = rowIndices[i]
          const col = colIndices[i]
          if (row === -1 || col === -1) return lines

          directions.forEach(({ dr, dc, name }) => {
            const newRow = row + dr
            const newCol = col + dc
            const j = gridMap[newRow]?.[newCol]
            if (j !== undefined && meetsCriteria(i, j)) {
              const p1 = positions[i]
              const p2 = positions[j]
              const { x1, y1, x2, y2 } = calculateLine(p1, p2, gridRect, name)
              const color = `rgba(${getRgbByImageId(gridState[i].imageId)}, 0.8)`
              lines.push({ x1, y1, x2, y2, color })
            }
          })
          return lines
        }, [])

        setLines(newLines)
      }

      updateLines()
      const handleResize = () => updateLines()
      window.addEventListener("resize", handleResize)
      return () => window.removeEventListener("resize", handleResize)
    }, [gridState, squareRefs])

    const meetsCriteria = (i: number, j: number): boolean => {
      const sq1 = gridState[i]
      const sq2 = gridState[j]
      return sq1.revealed && sq2.revealed && sq1.imageId === sq2.imageId
    }

    const groupCloseValues = (values: number[], threshold = 10): number[] => {
      const sorted = [...values].sort((a, b) => a - b)
      return sorted
        .reduce<number[][]>((groups, value, index) => {
          const lastGroup = groups[groups.length - 1]
          if (
            index === 0 ||
            value - lastGroup[lastGroup.length - 1] >= threshold
          ) {
            groups.push([value])
          } else {
            lastGroup.push(value)
          }
          return groups
        }, [])
        .map((group) => group.reduce((sum, val) => sum + val, 0) / group.length)
    }

    return (
      <div ref={gridRef} className="relative mx-auto max-w-5xl">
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
              ref={squareRefs[index]}
            />
          ))}
        </div>
        <svg
          className="pointer-events-none absolute top-0 left-0 h-full w-full"
          style={{ zIndex: 1 }}
        >
          {lines.map((line, idx) => (
            <line
              key={idx}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke={line.color}
              strokeWidth={3}
              strokeLinecap="round"
            />
          ))}
        </svg>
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
