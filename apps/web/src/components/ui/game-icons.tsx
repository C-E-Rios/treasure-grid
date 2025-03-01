"use client"

// Base SVG wrapper with common props
interface SVGIconProps {
  className?: string
  size?: number
}

// Treasure Chest Icon - Pixel Art Style
export const TreasureChestIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    width={size}
    height={size}
    className={`pixelated ${className}`}
    style={{ imageRendering: "pixelated" }}
  >
    {/* Pixel Art Style Grid */}
    <rect width="16" height="16" fill="none" />

    {/* Chest Body */}
    <rect x="2" y="7" width="12" height="7" fill="#8b4513" />

    {/* Chest Top Border */}
    <rect x="2" y="6" width="12" height="1" fill="#a0522d" />

    {/* Gold Inside */}
    <rect x="3" y="8" width="10" height="5" fill="#ffd700" />

    {/* Lock/Clasp */}
    <rect x="7" y="5" width="2" height="2" fill="#a0522d" />

    {/* Pixel Details */}
    <rect x="4" y="9" width="1" height="1" fill="#ffcc00" />
    <rect x="6" y="10" width="1" height="1" fill="#ffcc00" />
    <rect x="11" y="9" width="1" height="1" fill="#ffcc00" />
    <rect x="9" y="11" width="1" height="1" fill="#ffcc00" />
  </svg>
)

// Gem Icon - Pixel Art Style
export const GemIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    width={size}
    height={size}
    className={`pixelated ${className}`}
    style={{ imageRendering: "pixelated" }}
  >
    {/* Pixel Art Style Grid */}
    <rect width="16" height="16" fill="none" />

    {/* Diamond Shape */}
    <rect x="7" y="3" width="2" height="1" fill="#1e90ff" />
    <rect x="6" y="4" width="4" height="1" fill="#1e90ff" />
    <rect x="5" y="5" width="6" height="1" fill="#1e90ff" />
    <rect x="4" y="6" width="8" height="1" fill="#1e90ff" />
    <rect x="3" y="7" width="10" height="2" fill="#1e90ff" />
    <rect x="4" y="9" width="8" height="1" fill="#1e90ff" />
    <rect x="5" y="10" width="6" height="1" fill="#1e90ff" />
    <rect x="6" y="11" width="4" height="1" fill="#1e90ff" />
    <rect x="7" y="12" width="2" height="1" fill="#1e90ff" />

    {/* Shine */}
    <rect x="7" y="5" width="1" height="1" fill="#e6f7ff" />
    <rect x="6" y="6" width="1" height="1" fill="#e6f7ff" />
    <rect x="8" y="8" width="1" height="1" fill="#e6f7ff" />
  </svg>
)

// Coin Icon - Pixel Art Style
export const CoinIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    width={size}
    height={size}
    className={`pixelated ${className}`}
    style={{ imageRendering: "pixelated" }}
  >
    {/* Pixel Art Style Grid */}
    <rect width="16" height="16" fill="none" />

    {/* Coin Shape */}
    <rect x="6" y="3" width="4" height="1" fill="#ffd700" />
    <rect x="5" y="4" width="6" height="1" fill="#ffd700" />
    <rect x="4" y="5" width="8" height="6" fill="#ffd700" />
    <rect x="5" y="11" width="6" height="1" fill="#ffd700" />
    <rect x="6" y="12" width="4" height="1" fill="#ffd700" />

    {/* Dollar Sign */}
    <rect x="8" y="5" width="1" height="6" fill="#8b4513" />
    <rect x="7" y="5" width="1" height="1" fill="#8b4513" />
    <rect x="7" y="8" width="1" height="1" fill="#8b4513" />
    <rect x="7" y="10" width="1" height="1" fill="#8b4513" />
    <rect x="9" y="6" width="1" height="1" fill="#8b4513" />
    <rect x="9" y="9" width="1" height="1" fill="#8b4513" />
  </svg>
)

// Key Icon - Pixel Art Style
export const KeyIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    width={size}
    height={size}
    className={`pixelated ${className}`}
    style={{ imageRendering: "pixelated" }}
  >
    {/* Pixel Art Style Grid */}
    <rect width="16" height="16" fill="none" />

    {/* Key Handle */}
    <rect x="3" y="6" width="4" height="4" fill="#c0c0c0" />
    <rect x="4" y="5" width="2" height="1" fill="#c0c0c0" />
    <rect x="4" y="10" width="2" height="1" fill="#c0c0c0" />
    <rect x="2" y="7" width="1" height="2" fill="#c0c0c0" />
    <rect x="7" y="7" width="1" height="2" fill="#c0c0c0" />

    {/* Key Shaft */}
    <rect x="7" y="8" width="6" height="1" fill="#c0c0c0" />

    {/* Key Teeth */}
    <rect x="10" y="6" width="1" height="2" fill="#c0c0c0" />
    <rect x="12" y="6" width="1" height="2" fill="#c0c0c0" />

    {/* Keyhole */}
    <rect x="4" y="7" width="2" height="2" fill="#696969" />
  </svg>
)

// Potion Icon - Pixel Art Style
export const PotionIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    width={size}
    height={size}
    className={`pixelated ${className}`}
    style={{ imageRendering: "pixelated" }}
  >
    {/* Pixel Art Style Grid */}
    <rect width="16" height="16" fill="none" />

    {/* Bottle */}
    <rect x="6" y="5" width="4" height="1" fill="#8b4513" />
    <rect x="6" y="6" width="4" height="2" fill="#9966cc" />
    <rect x="5" y="8" width="6" height="5" fill="#9966cc" />

    {/* Bottle Neck */}
    <rect x="7" y="3" width="2" height="2" fill="#9966cc" />

    {/* Liquid Surface */}
    <rect x="6" y="8" width="4" height="1" fill="#cc99ff" />

    {/* Bubbles */}
    <rect x="7" y="10" width="1" height="1" fill="#cc99ff" />
    <rect x="9" y="11" width="1" height="1" fill="#cc99ff" />
  </svg>
)

// Sword Icon - Pixel Art Style
export const SwordIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    width={size}
    height={size}
    className={`pixelated ${className}`}
    style={{ imageRendering: "pixelated" }}
  >
    {/* Pixel Art Style Grid */}
    <rect width="16" height="16" fill="none" />

    {/* Blade */}
    <rect x="8" y="1" width="1" height="10" fill="#c0c0c0" />
    <rect x="7" y="2" width="1" height="9" fill="#c0c0c0" />
    <rect x="9" y="2" width="1" height="9" fill="#a0a0a0" />

    {/* Handle */}
    <rect x="7" y="11" width="3" height="1" fill="#8b4513" />
    <rect x="8" y="12" width="1" height="3" fill="#8b4513" />

    {/* Guard */}
    <rect x="5" y="11" width="2" height="1" fill="#696969" />
    <rect x="10" y="11" width="2" height="1" fill="#696969" />
  </svg>
)

// Mystery Icon - Pixel Art Style
export const MysteryIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    width={size}
    height={size}
    className={`pixelated ${className}`}
    style={{ imageRendering: "pixelated" }}
  >
    {/* Pixel Art Style Grid */}
    <rect width="16" height="16" fill="none" />

    {/* Question Mark */}
    <rect x="6" y="4" width="4" height="1" fill="#ffffff" />
    <rect x="5" y="5" width="1" height="1" fill="#ffffff" />
    <rect x="10" y="5" width="1" height="2" fill="#ffffff" />
    <rect x="9" y="7" width="1" height="1" fill="#ffffff" />
    <rect x="8" y="8" width="1" height="1" fill="#ffffff" />
    <rect x="8" y="10" width="1" height="2" fill="#ffffff" />
  </svg>
)

// Default/Fallback Icon - Pixel Art Style
export const DefaultIcon: React.FC<SVGIconProps & { id: number }> = ({
  className = "",
  size = 100,
  id,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    width={size}
    height={size}
    className={`pixelated ${className}`}
    style={{ imageRendering: "pixelated" }}
  >
    {/* Pixel Art Style Grid */}
    <rect width="16" height="16" fill="none" />

    {/* Circle Border */}
    <rect x="6" y="3" width="4" height="1" fill="#ffffff" />
    <rect x="5" y="4" width="1" height="1" fill="#ffffff" />
    <rect x="10" y="4" width="1" height="1" fill="#ffffff" />
    <rect x="4" y="5" width="1" height="6" fill="#ffffff" />
    <rect x="11" y="5" width="1" height="6" fill="#ffffff" />
    <rect x="5" y="11" width="1" height="1" fill="#ffffff" />
    <rect x="10" y="11" width="1" height="1" fill="#ffffff" />
    <rect x="6" y="12" width="4" height="1" fill="#ffffff" />

    {/* Number - Using Pixel Format */}
    {id < 10 ? (
      // Single digit
      <>
        <rect x="7" y="6" width="2" height="1" fill="#ffffff" />
        <rect x="8" y="7" width="1" height="2" fill="#ffffff" />
        <rect x="7" y="9" width="2" height="1" fill="#ffffff" />
      </>
    ) : (
      // Double digit representation
      <>
        <rect x="6" y="7" width="1" height="3" fill="#ffffff" />
        <rect x="9" y="7" width="1" height="3" fill="#ffffff" />
        <rect x="7" y="7" width="2" height="1" fill="#ffffff" />
        <rect x="7" y="9" width="2" height="1" fill="#ffffff" />
      </>
    )}
  </svg>
)
