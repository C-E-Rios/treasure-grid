"use client"

import { useEffect, useState } from "react"
import { useAccount } from "wagmi"
import { createClient } from "@supabase/supabase-js"
import { Database } from "@/types/supabase"
import { Badge } from "@/components/ui/badge"

// Initialize Supabase client
const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: true, autoRefreshToken: true },
  },
)

export function TwitterStatus() {
  const { address } = useAccount()
  const [twitterHandle, setTwitterHandle] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (!address) {
      setTwitterHandle(null)
      setIsLoading(false)
      return
    }

    const fetchTwitterHandle = async () => {
      setIsLoading(true)
      try {
        const { data } = await supabase
          .from("active_sessions")
          .select("x_handle")
          .eq("wallet_address", address)
          .single()

        setTwitterHandle(data?.x_handle || null)
      } catch (error) {
        console.error("Error fetching Twitter handle:", error)
        setTwitterHandle(null)
      } finally {
        setIsLoading(false)
      }
    }

    fetchTwitterHandle()

    // Subscribe to changes in the active_sessions table
    const subscription = supabase
      .channel("twitter_connection_changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "active_sessions",
          filter: `wallet_address=eq.${address}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            setTwitterHandle(null)
          } else {
            setTwitterHandle((payload.new as any)?.x_id || null)
          }
        },
      )
      .subscribe()

    return () => {
      subscription.unsubscribe()
    }
  }, [address])

  if (isLoading) {
    return (
      <Badge variant="outline" className="animate-pulse">
        Loading...
      </Badge>
    )
  }

  if (!twitterHandle) {
    return null
  }

  return (
    <Badge className="bg-blue-500 hover:bg-blue-600">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="mr-1"
      >
        <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
      </svg>
      @{twitterHandle}
    </Badge>
  )
}
