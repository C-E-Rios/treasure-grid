import { useEffect, useState } from "react"
import { createClient } from "@supabase/supabase-js"
import { Database } from "@/types/supabase"

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: true, autoRefreshToken: true },
  },
)

export function useTwitterHandle(address: string | null) {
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
          .maybeSingle()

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

  return { twitterHandle, isLoading }
}
