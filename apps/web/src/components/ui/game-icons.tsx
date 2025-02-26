"use client"

// Base SVG wrapper with common props
interface SVGIconProps {
  className?: string
  size?: number
}

// Treasure Chest Icon
export const TreasureChestIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    width={size}
    height={size}
    className={className}
  >
    <rect width="100" height="100" fill="#f9d77e" opacity="0.3" />
    <rect x="20" y="40" width="60" height="35" fill="#8b4513" />
    <rect x="20" y="40" width="60" height="5" fill="#a0522d" />
    <rect x="25" y="45" width="50" height="25" fill="#ffd700" />
    <rect x="45" y="35" width="10" height="10" fill="#a0522d" />
  </svg>
)

// Gem Icon
export const GemIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    width={size}
    height={size}
    className={className}
  >
    <rect width="100" height="100" fill="#e6f7ff" opacity="0.3" />
    <polygon points="50,20 80,50 50,80 20,50" fill="#1e90ff" />
    <polygon points="50,30 70,50 50,70 30,50" fill="#00bfff" />
    <polygon points="50,40 60,50 50,60 40,50" fill="#e6f7ff" />
  </svg>
)

// Coin Icon
export const CoinIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    width={size}
    height={size}
    className={className}
  >
    <rect width="100" height="100" fill="#fff2cc" opacity="0.3" />
    <circle cx="50" cy="50" r="35" fill="#ffd700" />
    <circle cx="50" cy="50" r="30" fill="#ffcc00" />
    <text
      x="50"
      y="65"
      fontSize="40"
      textAnchor="middle"
      fill="#8b4513"
      fontWeight="bold"
    >
      $
    </text>
  </svg>
)

// Key Icon
export const KeyIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    width={size}
    height={size}
    className={className}
  >
    <rect width="100" height="100" fill="#f5f5f5" opacity="0.3" />
    <circle
      cx="35"
      cy="40"
      r="15"
      fill="#c0c0c0"
      stroke="#696969"
      strokeWidth="2"
    />
    <rect x="35" y="40" width="40" height="8" fill="#c0c0c0" />
    <rect x="65" y="35" width="8" height="18" fill="#c0c0c0" />
    <rect x="73" y="40" width="8" height="8" fill="#c0c0c0" />
  </svg>
)

// Potion Icon
export const PotionIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    width={size}
    height={size}
    className={className}
  >
    <rect width="100" height="100" fill="#f0e6ff" opacity="0.3" />
    <path d="M40,30 L40,50 C40,70 60,70 60,50 L60,30 Z" fill="#9966cc" />
    <rect x="38" y="25" width="24" height="5" fill="#8b4513" />
    <path d="M45,50 C45,60 55,60 55,50 Z" fill="#cc99ff" />
  </svg>
)

// Sword Icon
export const SwordIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    width={size}
    height={size}
    className={className}
  >
    <rect width="100" height="100" fill="#e6e6e6" opacity="0.3" />
    <rect x="45" y="25" width="10" height="50" fill="#c0c0c0" />
    <polygon points="35,75 65,75 50,90" fill="#696969" />
    <rect x="40" y="20" width="20" height="5" fill="#696969" />
  </svg>
)

// Mystery Icon (for unrevealed squares)
export const MysteryIcon: React.FC<SVGIconProps> = ({
  className = "",
  size = 100,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    width={size}
    height={size}
    className={className}
  >
    <rect width="100" height="100" fill="#f0f0f0" />
    <text
      x="50"
      y="65"
      fontSize="60"
      textAnchor="middle"
      fill="#a0a0a0"
      fontWeight="bold"
    >
      ?
    </text>
  </svg>
)

// Default/Fallback Icon
export const DefaultIcon: React.FC<SVGIconProps & { id: number }> = ({
  className = "",
  size = 100,
  id,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 100 100"
    width={size}
    height={size}
    className={className}
  >
    <rect width="100" height="100" fill="#e6e6fa" opacity="0.3" />
    <circle cx="50" cy="50" r="30" fill="#9370db" />
    <text
      x="50"
      y="60"
      fontSize="30"
      textAnchor="middle"
      fill="white"
      fontWeight="bold"
    >
      {id}
    </text>
  </svg>
)
