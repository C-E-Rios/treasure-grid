"use client"

import React from "react"
import characters from "@/lib/characters.json"

export type GameIconComponent = React.FC<{ className?: string; size?: number }>

export const getCharacterImageComponentById = (
  imageId: number,
): React.FC<{ className?: string; size?: number }> => {
  const character = characters[imageId]
  if (!character) return () => <div>Unknown Character</div>

  return ({ className, size = 80 }) => (
    <div className={`flex flex-col items-center justify-center ${className}`}>
      <div
        className="relative mb-2 overflow-hidden border-2 border-border"
        style={{
          width: size,
          height: size,
          boxShadow: "4px 4px 0px rgba(0, 0, 0, 0.5)",
          imageRendering: "pixelated",
        }}
      >
        <img
          src={`/character-icons/${imageId}.jpg`}
          alt={character.username}
          className="pixelated h-full w-full object-cover"
          style={{
            imageRendering: "pixelated",
            filter: "contrast(1.2) brightness(0.9)",
          }}
        />

        <div className="pixel-pattern-dots pointer-events-none absolute inset-0" />
      </div>
      <div
        className="pixel-text text-center font-medium text-foreground text-xs tracking-wide"
        style={{
          maxWidth: size * 1.5,
        }}
      >
        @{character.username}
      </div>
    </div>
  )
}

export const getMysteryIcon = (): GameIconComponent => {
  return ({ className, size = 80 }) => (
    <div className={`flex items-center justify-center ${className}`}>
      <div
        className="flex items-center justify-center border-2 border-border bg-secondary"
        style={{
          width: size,
          height: size,
          boxShadow: "4px 4px 0px rgba(0, 0, 0, 0.5)",
          imageRendering: "pixelated",
        }}
      >
        <div
          className="relative mb-2 overflow-hidden"
          style={{
            width: size,
            height: size,
          }}
        >
          <img
            src={`/character-icons/anon.jpeg`}
            alt="Unknown"
            className="pixelated h-full w-full object-cover"
            style={{
              imageRendering: "pixelated",
              filter: "brightness(0.8) contrast(1.2)",
            }}
          />
          <div className="pixel-pattern-grid pointer-events-none absolute inset-0" />

          {/* Pixel Art Question Mark Overlay */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="pixel-text text-center font-bold text-2xl text-white">
              ?
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
