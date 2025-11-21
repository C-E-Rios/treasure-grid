"use client"

import { useState, useEffect, Suspense } from "react"
import { useAccount } from "wagmi"
import { useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { createClient } from "@supabase/supabase-js"
import { Database } from "@/types/supabase"
import { toast } from "sonner"
import { checkTwitterConnection, disconnectTwitter } from "@/lib/twitter-auth"

// Initialize Supabase client
const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: true, autoRefreshToken: true },
  },
)

interface ConnectTwitterProps {
  onConnected?: () => void
}

function ConnectTwitterContent({ onConnected }: ConnectTwitterProps) {
  const { address, isConnected } = useAccount()
  const [isTwitterConnected, setIsTwitterConnected] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [twitterUsername, setTwitterUsername] = useState<string | null>(null)
  const searchParams = useSearchParams()

  // Check for auth success from URL parameters
  useEffect(() => {
    const auth = searchParams.get("auth")
    const username = searchParams.get("username")

    if (auth === "success" && username) {
      setIsTwitterConnected(true)
      setTwitterUsername(username)
      toast.success("Twitter account connected successfully!")

      if (onConnected) {
        onConnected()
      }
    }
  }, [searchParams, onConnected])

  // Check if Twitter is already connected for this wallet
  useEffect(() => {
    if (!address) return

    const checkConnection = async () => {
      try {
        const { connected, username } = await checkTwitterConnection(address)
        setIsTwitterConnected(connected)
        setTwitterUsername(username || null)
      } catch (error) {
        console.error("Error checking Twitter connection:", error)
        setIsTwitterConnected(false)
      }
    }

    checkConnection()
  }, [address])

  const handleTwitterConnect = async () => {
    if (!address) {
      toast.error("Please connect your wallet first")
      return
    }

    setIsLoading(true)

    try {
      // Call the API to initiate Twitter OAuth
      const response = await fetch(`/api/auth/twitter?wallet=${address}`)

      if (!response.ok) {
        throw new Error("Failed to initiate Twitter authentication")
      }

      const data = await response.json()

      // Redirect to Twitter for authentication
      window.location.href = data.url
    } catch (error) {
      console.error("Error connecting Twitter:", error)
      toast.error("Failed to connect Twitter account")
      setIsLoading(false)
    }
  }

  const handleDisconnect = async () => {
    if (!address) return

    setIsLoading(true)

    try {
      const success = await disconnectTwitter(address)

      if (!success) {
        throw new Error("Failed to disconnect Twitter account")
      }

      setIsTwitterConnected(false)
      setTwitterUsername(null)
      toast.info("Twitter account disconnected")
    } catch (error) {
      console.error("Error disconnecting Twitter:", error)
      toast.error("Failed to disconnect Twitter account")
    } finally {
      setIsLoading(false)
    }
  }

  if (!isConnected) {
    return null
  }

  return (
    <div className="flex flex-col items-center gap-2">
      {isTwitterConnected ? (
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-2 text-foreground">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-secondary"
              style={{ filter: "drop-shadow(0 0 5px var(--secondary))" }}
            >
              <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
            </svg>
            <span>Connected as @{twitterUsername}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDisconnect}
            disabled={isLoading}
            className="border-destructive/70 bg-transparent text-destructive shadow-[0_0_10px_var(--destructive)] transition-all hover:bg-destructive hover:text-destructive-foreground"
          >
            {isLoading ? "Disconnecting..." : "Disconnect Twitter"}
          </Button>
        </div>
      ) : (
        <Button
          onClick={handleTwitterConnect}
          disabled={isLoading}
          className="bg-secondary text-secondary-foreground shadow-[0_0_15px_var(--secondary)] transition-all hover:brightness-125"
        >
          {isLoading ? "Connecting..." : "Connect Twitter"}
        </Button>
      )}
    </div>
  )
}

export function ConnectTwitter(props: ConnectTwitterProps) {
  return (
    <Suspense fallback={<Button disabled className="bg-secondary/50 text-secondary-foreground">Loading...</Button>}>
      <ConnectTwitterContent {...props} />
    </Suspense>
  )
}
