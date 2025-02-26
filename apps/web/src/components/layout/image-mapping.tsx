"use client"

import React from "react"
import {
  TreasureChestIcon,
  GemIcon,
  CoinIcon,
  KeyIcon,
  PotionIcon,
  SwordIcon,
  DefaultIcon,
  MysteryIcon,
} from "@/components/ui/game-icons"

// Type for our icon mapping
export type GameIconComponent = React.FC<{ className?: string; size?: number }>

// Map imageIds to their corresponding SVG components
export const getIconComponentByImageId = (
  imageId: number,
): GameIconComponent => {
  switch (imageId) {
    case 0:
      return TreasureChestIcon
    case 1:
      return GemIcon
    case 2:
      return CoinIcon
    case 3:
      return KeyIcon
    case 4:
      return PotionIcon
    case 5:
      return SwordIcon
    default:
      return (props) => <DefaultIcon id={imageId} {...props} />
  }
}

// Get the mystery icon for unrevealed squares
export const getMysteryIcon = (): GameIconComponent => MysteryIcon
