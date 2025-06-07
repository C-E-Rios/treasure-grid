"use client"

import { useEffect } from "react"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
} from "@/components/ui/drawer"
import { Button } from "@/components/ui/button"
import confetti from "canvas-confetti"

interface WinNotificationProps {
  prize: number
  isOpen: boolean
  onClose: () => void
}

function randomInRange(min: number, max: number) {
  return Math.random() * (max - min) + min
}

export function WinNotification({
  prize,
  isOpen,
  onClose,
}: WinNotificationProps) {
  // Trigger confetti effect when the drawer opens
  useEffect(() => {
    if (isOpen) {
      // Create a confetti celebration
      const duration = 3000
      const animationEnd = Date.now() + duration
      const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 }

      const interval = setInterval(() => {
        const timeLeft = animationEnd - Date.now()

        if (timeLeft <= 0) {
          return clearInterval(interval)
        }

        const particleCount = 50 * (timeLeft / duration)

        // Since particles fall down, start a bit higher than random
        confetti({
          ...defaults,
          particleCount,
          origin: { x: randomInRange(0.1, 0.3), y: randomInRange(0, 0.2) },
        })
        confetti({
          ...defaults,
          particleCount,
          origin: { x: randomInRange(0.7, 0.9), y: randomInRange(0, 0.2) },
        })
      }, 250)

      return () => clearInterval(interval)
    }
  }, [isOpen])

  return (
    <Drawer open={isOpen} onOpenChange={onClose}>
      <DrawerContent className="mx-auto max-h-[60vh] max-w-md rounded-none border-2 border-primary bg-card shadow-[0_0_20px_var(--primary)]">
        <div className="mx-auto w-full max-w-sm">
          <DrawerHeader>
            <DrawerTitle
              className="text-center font-bold text-accent text-xl"
              style={{ textShadow: "0 0 8px var(--accent)" }}
            >
              CONGRATULATIONS!
            </DrawerTitle>
            <div className="mx-auto my-4 flex h-16 w-16 items-center justify-center border-2 border-accent bg-secondary shadow-[0_0_10px_var(--accent)]">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-10 w-10 text-accent"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                style={{ filter: "drop-shadow(0 0 5px var(--accent))" }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={3}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
          </DrawerHeader>

          <div className="px-4 pb-4 text-center">
            <p className="mb-2 text-foreground text-sm">YOU WON THE PRIZE!</p>
            <p
              className="mb-6 font-bold text-accent text-xl"
              style={{ textShadow: "0 0 8px var(--accent)" }}
            >
              {prize} ETH
            </p>
          </div>

          <DrawerFooter>
            <Button
              onClick={onClose}
              className="w-full bg-accent text-accent-foreground shadow-[0_0_15px_var(--accent)] transition-all hover:brightness-125"
            >
              AWESOME!
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
