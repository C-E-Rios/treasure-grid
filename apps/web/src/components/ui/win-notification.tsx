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
  prize: string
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
      <DrawerContent className="bottom-[40vh] mx-auto max-h-[60vh] max-w-md">
        <div className="mx-auto w-full max-w-sm">
          <DrawerHeader>
            <DrawerTitle className="text-center font-bold text-3xl text-green-600">
              Congratulations!
            </DrawerTitle>
            <div className="mx-auto my-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-10 w-10 text-green-600"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
          </DrawerHeader>

          <div className="px-4 pb-4 text-center">
            <p className="mb-2 text-xl">You won the prize!</p>
            <p className="mb-6 font-bold text-3xl text-green-600">
              {prize} ETH
            </p>
          </div>

          <DrawerFooter>
            <Button
              onClick={onClose}
              className="w-full bg-green-600 hover:bg-green-700"
            >
              Awesome!
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
