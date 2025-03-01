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

// Constants
const GRID_SIZE = 36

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

// Pixel Art Color Palette - using hard-coded vibrant colors
const pixelColors = [
  "#f6757a", // primary (red)
  "#5a6ee1", // primary dark (blue)
  "#54a5c4", // ring (cyan)
  "#c78640", // accent (orange)
  "#99e550", // chart-2 (green)
  "#df7126", // chart-3 (dark orange)
  "#e43b44", // destructive (bright red)
  "#9e2835", // chart-5 (burgundy)
]

const pixelColorRGB = [
  "246, 117, 122", // primary (red)
  "90, 110, 225", // primary dark (blue)
  "84, 165, 196", // ring (cyan)
  "199, 134, 64", // accent (orange)
  "153, 229, 80", // chart-2 (green)
  "223, 113, 38", // chart-3 (dark orange)
  "228, 59, 68", // destructive (bright red)
  "158, 40, 53", // chart-5 (burgundy)
]

const getColorByImageId = (imageId: number): string =>
  pixelColors[imageId % pixelColors.length]
const getRgbByImageId = (imageId: number): string =>
  pixelColorRGB[imageId % pixelColorRGB.length]
const getRandomColor = (seed: number): string =>
  pixelColors[(seed * 13) % pixelColors.length]
const getRandomRgb = (seed: number): string =>
  pixelColorRGB[(seed * 13) % pixelColorRGB.length]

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

      // Get color values - using hard-coded colors for reliable rendering
      const squareColor = square.revealed
        ? getColorByImageId(square.imageId)
        : getRandomColor(index)
      const rgbColor = square.revealed
        ? getRgbByImageId(square.imageId)
        : getRandomRgb(index)
      // More vibrant border colors
      const borderColor = square.revealed
        ? isMatch
          ? `rgb(${rgbColor})`
          : "#555555" // Darker border for non-matching revealed squares
        : `hsl(${(index * 20) % 360}, 70%, 60%)` // Colorful borders for unrevealed squares
      const glowEffect =
        isMatch && square.revealed
          ? `0 0 10px rgba(${rgbColor}, 0.8), 0 0 20px rgba(${rgbColor}, 0.5)`
          : "none"

      // Handle different animation states based on square status
      const getAnimationProps = () => {
        if (revealing) {
          // Revealing animation (when being clicked)
          return {
            animate: {
              borderWidth: ["2px", "6px", "2px", "6px"],
              borderColor: [borderColor, "#ffffff", borderColor, "#ffffff"],
              scale: [1, 1.05, 1, 1.05],
            },
            transition: {
              duration: 0.8,
              repeat: Number.POSITIVE_INFINITY,
              repeatType: "loop" as const,
              ease: "linear" as const,
            },
          }
        } else if (square.revealed && isMatch) {
          // Pulsing animation for adjacent matching squares
          return {
            animate: {
              borderWidth: "3px",
              boxShadow: [
                `0 0 5px rgba(${rgbColor}, 0.6)`,
                `0 0 15px rgba(${rgbColor}, 0.8)`,
                `0 0 5px rgba(${rgbColor}, 0.6)`,
              ],
              scale: [1, 1.02, 1],
              filter: "brightness(1.1)",
            },
            transition: {
              boxShadow: {
                duration: 2,
                repeat: Number.POSITIVE_INFINITY,
                repeatType: "reverse" as const,
                ease: "easeInOut" as const,
              },
              scale: {
                duration: 2,
                repeat: Number.POSITIVE_INFINITY,
                repeatType: "reverse" as const,
                ease: "easeInOut" as const,
              },
            },
          }
        } else if (square.revealed) {
          // Regular revealed square (no pulsing) - darkened
          return {
            animate: {
              borderWidth: "3px",
              boxShadow: "none",
              scale: 1,
              filter: "brightness(0.7)", // Darken non-matching revealed squares
            },
            transition: {
              duration: 0.3,
            },
          }
        } else {
          // Unrevealed square - more colorful
          return {
            animate: {
              borderWidth: "2px",
              boxShadow: "none",
              scale: 1,
              filter: "brightness(1)",
            },
            transition: {
              duration: 0.3,
            },
          }
        }
      }

      const animationProps = getAnimationProps()

      return (
        <motion.div
          ref={ref}
          className="pixelated relative aspect-square cursor-pointer overflow-hidden"
          style={{
            backgroundColor: squareColor,
            borderWidth: "2px",
            borderStyle: "solid",
            borderColor,
          }}
          onClick={() => (!isMinting ? onClick(index) : null)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !isMinting)
              onClick(index)
          }}
          role="button"
          tabIndex={0}
          aria-disabled={isMinting}
          whileHover={
            !square.revealed && !isMinting
              ? {
                  filter: "brightness(1.3) saturate(1.2)",
                  scale: 1.05,
                  borderColor: "#ffffff",
                }
              : {}
          }
          whileTap={
            !square.revealed && !isMinting
              ? { scale: 0.95, filter: "brightness(0.9)" }
              : {}
          }
          initial={{ opacity: 1, scale: 1 }}
          animate={animationProps.animate}
          transition={animationProps.transition}
        >
          {square.revealed && (
            <div
              className={`absolute inset-0 z-0 ${isMatch ? "pixel-pattern-dots opacity-20" : "bg-black opacity-30"}`}
            />
          )}
          <div className="relative z-10 flex h-full w-full items-center justify-center">
            {revealing ? (
              <motion.div
                initial={{ scale: 0.8, opacity: 0.5 }}
                animate={{
                  scale: [0.8, 1.2, 0.9, 1.3],
                  opacity: [0.5, 1, 0.7, 1],
                }}
                transition={{
                  duration: 1.2,
                  repeat: Number.POSITIVE_INFINITY,
                  repeatType: "loop",
                  ease: "easeInOut",
                }}
                className="text-white drop-shadow-lg"
              >
                <IconComponent size={90} />
              </motion.div>
            ) : (
              <IconComponent
                size={90}
                className={
                  square.revealed
                    ? isMatch
                      ? "text-white drop-shadow-lg"
                      : "text-white opacity-70" // Reduce opacity of non-matching revealed icons
                    : "text-white opacity-80"
                }
              />
            )}
          </div>
          {square.revealed && isMatch && (
            <motion.div
              className="pixel-pattern-grid pointer-events-none absolute inset-0 z-20"
              style={{ background: `rgba(${rgbColor}, 0.2)` }}
              animate={{
                opacity: [0.2, 0.5, 0.2],
              }}
              transition={{
                duration: 2,
                repeat: Number.POSITIVE_INFINITY,
                repeatType: "reverse" as const,
                ease: "easeInOut" as const,
              }}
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

    // Track the previous pendingRevealIndex to detect when a reveal completes
    const prevPendingRevealIndexRef = useRef<number | null>(pendingRevealIndex)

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

    // Detect when a reveal completes and update lines
    useEffect(() => {
      // If pendingRevealIndex was set but is now null (reveal completed)
      if (
        prevPendingRevealIndexRef.current !== null &&
        pendingRevealIndex === null
      ) {
        // Use requestAnimationFrame to ensure DOM has updated
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            // Double RAF for extra safety
            updateLines()
          })
        })
      }
      prevPendingRevealIndexRef.current = pendingRevealIndex
    }, [pendingRevealIndex])

    // Update lines when matches array changes
    useEffect(() => {
      requestAnimationFrame(() => {
        updateLines()
      })
    }, [matches])

    // Original effect for grid changes and resize handling
    useEffect(() => {
      updateLines()
      const handleResize = () => updateLines()
      window.addEventListener("resize", handleResize)
      return () => window.removeEventListener("resize", handleResize)
    }, [gridState, squareRefs])

    return (
      <div ref={gridRef} className="relative mx-auto max-w-5xl">
        {loadingGrid && (
          <Skeleton className="absolute inset-0 z-10 h-full w-full bg-opacity-50" />
        )}
        <motion.div
          className="pixel-pattern-grid grid grid-cols-3 gap-4 rounded-none border-2 border-border bg-card p-6 shadow-lg md:grid-cols-6"
          style={{
            opacity: isMinting ? 0.5 : 1,
            boxShadow: "4px 4px 0px rgba(0, 0, 0, 0.5)",
          }}
          initial={{ boxShadow: "4px 4px 0px rgba(0, 0, 0, 0.5)" }}
          animate={{
            boxShadow: [
              "4px 4px 0px rgba(0, 0, 0, 0.5)",
              "6px 6px 0px rgba(0, 0, 0, 0.4)",
              "4px 4px 0px rgba(0, 0, 0, 0.5)",
            ],
          }}
          transition={{
            boxShadow: {
              duration: 2,
              repeat: Number.POSITIVE_INFINITY,
              repeatType: "reverse",
              ease: "easeInOut",
            },
          }}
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
        </motion.div>
        <svg
          className="pointer-events-none absolute top-0 left-0 h-full w-full"
          style={{ zIndex: 1 }}
        >
          {lines.map((line, idx) => (
            <motion.line
              key={idx}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke={line.color}
              strokeWidth={6}
              strokeLinecap="square"
              strokeDasharray="6 3"
              className="pixelated"
              style={{
                imageRendering: "pixelated",
                filter: "drop-shadow(0 0 2px rgba(255,255,255,0.5))",
              }}
              initial={{ opacity: 0, pathLength: 0 }}
              animate={{
                opacity: 1,
                pathLength: 1,
                strokeDashoffset: [0, -18, -36],
                stroke: [
                  line.color,
                  line.color.replace("0.8", "1.0"),
                  line.color,
                ],
              }}
              transition={{
                opacity: { duration: 0.3 },
                pathLength: { duration: 0.5, ease: "easeOut" },
                strokeDashoffset: {
                  repeat: Number.POSITIVE_INFINITY,
                  duration: 1.5,
                  ease: "linear",
                },
                stroke: {
                  repeat: Number.POSITIVE_INFINITY,
                  duration: 2,
                  ease: "easeInOut",
                },
              }}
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

  if (loadingGrid) {
    return (
      <div className="pixel-borders theme-primary rounded-none border-2 border-chart-4 bg-card p-4">
        <div className="pixel-text mb-2 animate-pulse text-center text-chart-4 text-xs">
          LOADING GRID...
        </div>
        <div
          className="mx-auto grid gap-4"
          style={{
            gridTemplateColumns: `repeat(${gridWidth}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: GRID_SIZE }).map((_, i) => (
            <Skeleton
              key={i}
              className="pixelated aspect-square w-full rounded-none border-2 border-border bg-secondary"
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="pixel-borders theme-primary relative overflow-hidden rounded-none border-2 border-chart-4 bg-card p-4">
      <div className="pixel-text rainbow-pixel-text mb-2 text-center text-xs">
        CLICK A SQUARE TO REVEAL WHAT&apos;S HIDDEN
      </div>
      <div className="pixel-pattern-dots absolute inset-0 z-0 opacity-5" />
      <div className="relative z-10">
        <GameGrid
          gridState={gridState}
          loadingGrid={loadingGrid}
          handleSquareClick={handleSquareClick}
          isMinting={isMinting}
          pendingRevealIndex={pendingRevealIndex}
          gridWidth={gridWidth}
          matches={matches}
        />
      </div>
    </div>
  )
}

export default GridWrapper
