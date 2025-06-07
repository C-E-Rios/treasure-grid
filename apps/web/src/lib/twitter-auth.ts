import { createClient } from "@supabase/supabase-js"
import { Database } from "@/types/supabase"
import crypto from "node:crypto"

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

const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID!
const TWITTER_CLIENT_SECRET = process.env.TWITTER_CLIENT_SECRET!
const TWITTER_CALLBACK_URL = process.env.TWITTER_CALLBACK_URL!
const TWITTER_SCOPES = process.env.TWITTER_SCOPES!

export function generateState(): string {
  return crypto.randomBytes(32).toString("hex")
}

function generateCodeVerifier(): string {
  return crypto.randomBytes(32).toString("hex")
}

function generateCodeChallenge(verifier: string): string {
  return crypto
    .createHash("sha256")
    .update(verifier)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "")
}

export function getTwitterAuthUrl(
  state: string,
  walletAddress: string,
): string {
  const codeVerifier = generateCodeVerifier()
  const codeChallenge = generateCodeChallenge(codeVerifier)

  const params = new URLSearchParams({
    response_type: "code",
    client_id: TWITTER_CLIENT_ID,
    redirect_uri: TWITTER_CALLBACK_URL,
    scope: TWITTER_SCOPES,
    state: `${state}:${walletAddress}`,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  })

  console.log("Auth URL params:", {
    client_id: TWITTER_CLIENT_ID,
    redirect_uri: TWITTER_CALLBACK_URL,
    code_challenge: codeChallenge.substring(0, 10) + "...",
    state_prefix: state.substring(0, 10) + "...",
  })

  return `https://twitter.com/i/oauth2/authorize?${params.toString()}&code_verifier=${encodeURIComponent(codeVerifier)}`
}

export async function getTwitterAccessToken(
  code: string,
  codeVerifier: string,
): Promise<{
  access_token: string
  refresh_token: string
  expires_in: number
}> {
  const params = new URLSearchParams({
    code,
    grant_type: "authorization_code",
    client_id: TWITTER_CLIENT_ID,
    redirect_uri: TWITTER_CALLBACK_URL,
    code_verifier: codeVerifier,
  })

  console.log("Token request params:", {
    code: code.substring(0, 10) + "...",
    client_id: TWITTER_CLIENT_ID,
    redirect_uri: TWITTER_CALLBACK_URL,
  })

  try {
    const authHeader = Buffer.from(
      `${TWITTER_CLIENT_ID}:${TWITTER_CLIENT_SECRET}`,
    ).toString("base64")

    console.log("Making token request to Twitter API")

    const response = await fetch("https://api.twitter.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${authHeader}`,
        "User-Agent": "TreasureGridApp/1.0",
      },
      body: params.toString(),
    })

    const responseText = await response.text()
    console.log("Token response status:", response.status)
    console.log(
      "Token response headers:",
      Object.fromEntries(response.headers.entries()),
    )

    let responseData: any
    try {
      responseData = JSON.parse(responseText)
      console.log("Token response data:", {
        ...responseData,
        access_token: responseData.access_token ? "[REDACTED]" : undefined,
        refresh_token: responseData.refresh_token ? "[REDACTED]" : undefined,
      })
    } catch (e) {
      console.error("Failed to parse response as JSON:", responseText)
      throw new Error("Invalid response from Twitter API")
    }

    if (!response.ok) {
      throw new Error(
        `Failed to get access token: ${responseData.error_description || responseData.error || JSON.stringify(responseData.errors) || "Unknown error"}`,
      )
    }

    return responseData
  } catch (error) {
    console.error("Token request failed:", error)
    throw error
  }
}

export async function getTwitterProfile(
  accessToken: string,
): Promise<TwitterProfile> {
  try {
    console.log(
      "Fetching Twitter profile with token:",
      accessToken.substring(0, 10) + "...",
    )

    const response = await fetch(
      "https://api.twitter.com/2/users/me?user.fields=id,name,username,created_at,public_metrics",
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    )

    console.log("Profile response status:", response.status)
    console.log(
      "Profile response headers:",
      Object.fromEntries(response.headers.entries()),
    )

    const responseText = await response.text()
    let responseData: any

    try {
      responseData = JSON.parse(responseText)
      console.log("Profile response data:", responseData)
    } catch (e) {
      console.error("Failed to parse profile response as JSON:", responseText)
      throw new Error("Invalid response from Twitter API when fetching profile")
    }

    if (!response.ok) {
      throw new Error(
        `Failed to get user profile: ${responseData.detail || responseData.title || JSON.stringify(responseData) || "Unknown error"}`,
      )
    }

    if (
      !responseData.data ||
      !responseData.data.id ||
      !responseData.data.username
    ) {
      console.error("Invalid profile data structure:", responseData)
      throw new Error("Twitter API returned invalid profile data")
    }

    return {
      id: responseData.data.id,
      username: responseData.data.username,
      name: responseData.data.name,
      created_at: responseData.data.created_at,
      followers_count: responseData.data.public_metrics.followers_count,
    }
  } catch (error) {
    console.error("Profile request failed:", error)
    throw error
  }
}

export function isTwitterAccountAllowed(profile: TwitterProfile): boolean {
  // TEMPORARILY DISABLED FOR DEVELOPMENT - ALWAYS ALLOW
  return true

  /* Original logic - re-enable when needed:
  const creationDate = new Date(profile.created_at)
  const followerCount = profile.followers_count

  const thresholdDate = new Date(
    process.env.TWITTER_CREATION_DATE_THRESHOLD || "2023-01-01",
  )
  const minFollowers = Number.parseInt(
    process.env.TWITTER_MIN_FOLLOWERS || "100",
    10,
  )

  return creationDate < thresholdDate && followerCount >= minFollowers
  */
}

export async function storeTwitterConnection(
  walletAddress: string,
  twitterId: string,
  twitterUsername: string,
  isAllowed: boolean,
): Promise<void> {
  const { error } = await supabase.from("active_sessions").upsert({
    wallet_address: walletAddress,
    x_handle: twitterUsername,
    x_id: twitterId,
    connected_at: new Date().toISOString(),
    is_allowed: isAllowed,
  })

  if (error) {
    console.error("Supabase upsert error:", error)
    throw new Error(`Failed to store Twitter connection: ${error.message}`)
  }

  console.log("Twitter connection stored successfully:", {
    walletAddress,
    x_id: twitterId,
    x_handle: twitterUsername,
    is_allowed: isAllowed,
  })
}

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
