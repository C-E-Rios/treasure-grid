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
        className="relative mb-2 overflow-hidden rounded-full"
        style={{
          width: size,
          height: size,
          boxShadow:
            "0 4px 15px rgba(0, 0, 0, 0.3), inset 0 0 0 2px rgba(255, 255, 255, 0.2)",
        }}
      >
        <img
          src={`/character-icons/${imageId}.jpg`}
          alt={character.username}
          className="h-full w-full object-cover"
        />

        <div className="pointer-events-none absolute inset-0" />
      </div>
      <div
        className="text-center font-medium text-sm text-white tracking-wide"
        style={{
          textShadow: "0 2px 4px rgba(0, 0, 0, 0.5)",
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
        className="flex items-center justify-center rounded-full bg-gray-800"
        style={{
          width: size,
          height: size,
          boxShadow:
            "0 4px 15px rgba(0, 0, 0, 0.3), inset 0 2px 4px rgba(255, 255, 255, 0.1), inset 0 -4px 8px rgba(0, 0, 0, 0.2)",
        }}
      >
        <div
          className="relative mb-2 overflow-hidden rounded-full"
          style={{
            width: size,
            height: size,
            boxShadow:
              "0 4px 15px rgba(0, 0, 0, 0.3), inset 0 0 0 2px rgba(255, 255, 255, 0.2)",
          }}
        >
          <img
            src={`/character-icons/anon.jpeg`}
            alt="Unknown"
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0" />
        </div>
      </div>
    </div>
  )
}
