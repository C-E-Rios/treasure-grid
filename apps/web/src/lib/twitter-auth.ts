import { createClient } from "@supabase/supabase-js"
import { Database } from "@/types/supabase"

export type TwitterProfile = {
  id: string
  username: string
  name: string
  created_at: string
  followers_count: number
}

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: true, autoRefreshToken: true },
  },
)

export async function checkTwitterConnection(walletAddress: string): Promise<{
  connected: boolean
  isAllowed?: boolean
  username?: string | null
}> {
  try {
    const { data, error } = await supabase
      .from("active_sessions")
      .select("x_handle, is_allowed")
      .eq("wallet_address", walletAddress)
      .maybeSingle()

    if (error) {
      console.error("Supabase query error:", error)
      return { connected: false }
    }

    if (!data) {
      return { connected: false }
    }

    return {
      connected: true,
      isAllowed: data.is_allowed,
      username: data.x_handle,
    }
  } catch (error) {
    console.error("Error checking Twitter connection:", error)
    return { connected: false }
  }
}

export async function disconnectTwitter(
  walletAddress: string,
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from("active_sessions")
      .delete()
      .eq("wallet_address", walletAddress)

    if (error) {
      console.error("Supabase delete error:", error)
      return false
    }
    return true
  } catch (error) {
    console.error("Error disconnecting Twitter:", error)
    return false
  }
}
