// lib/twitter-auth.ts
import { createClient } from "@supabase/supabase-js"
import { Database } from "@/types/supabase"
import crypto from "node:crypto"

// Initialize Supabase client
const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: true, autoRefreshToken: true },
  },
)

// Twitter OAuth configuration
const TWITTER_CLIENT_ID = process.env.TWITTER_CLIENT_ID!
const TWITTER_CLIENT_SECRET = process.env.TWITTER_CLIENT_SECRET!
const TWITTER_CALLBACK_URL = process.env.TWITTER_CALLBACK_URL!
const TWITTER_SCOPES = process.env.TWITTER_SCOPES!

// Generate a random state string for OAuth security
export function generateState(): string {
  return crypto.randomBytes(32).toString("hex")
}

// Generate a random code verifier for PKCE
function generateCodeVerifier(): string {
  return crypto.randomBytes(32).toString("hex") // 64 characters, meets PKCE length requirements
}

// Generate a code challenge from the verifier using S256
function generateCodeChallenge(verifier: string): string {
  return crypto
    .createHash("sha256")
    .update(verifier)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "") // Base64url encoding
}

// Generate the Twitter OAuth URL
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

  // Store codeVerifier in a cookie or session for later use
  // For simplicity, we'll return it with the URL here
  console.log("Auth URL params:", {
    client_id: TWITTER_CLIENT_ID,
    redirect_uri: TWITTER_CALLBACK_URL,
    code_challenge: codeChallenge.substring(0, 10) + "...",
    state_prefix: state.substring(0, 10) + "...",
  })

  return `https://twitter.com/i/oauth2/authorize?${params.toString()}&code_verifier=${encodeURIComponent(codeVerifier)}`
}

// Exchange the authorization code for an access token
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
        Authorization: `Basic ${authHeader}`, // Add Basic Auth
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

// Get the user's Twitter profile
export async function getTwitterProfile(accessToken: string): Promise<{
  id: string
  username: string
  name: string
}> {
  try {
    console.log(
      "Fetching Twitter profile with token:",
      accessToken.substring(0, 10) + "...",
    )

    const response = await fetch(
      "https://api.twitter.com/2/users/me?user.fields=id,name,username",
      {
        method: "GET", // Explicitly set for clarity
        headers: {
          Authorization: `Bearer ${accessToken}`,
          // Remove unnecessary headers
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

    return responseData.data
  } catch (error) {
    console.error("Profile request failed:", error)
    throw error
  }
}

// Store the Twitter connection in Supabase
export async function storeTwitterConnection(
  walletAddress: string,
  twitterId: string,
  twitterUsername: string,
): Promise<void> {
  const { error } = await supabase.from("active_sessions").upsert({
    wallet_address: walletAddress, // Matches wallet_address column
    x_handle: twitterUsername, // Matches x_handle column
    x_id: twitterId, // Matches x_id column
    connected_at: new Date().toISOString(),
  })

  if (error) {
    console.error("Supabase upsert error:", error)
    throw new Error(`Failed to store Twitter connection: ${error.message}`)
  }

  console.log("Twitter connection stored successfully:", {
    walletAddress,
    x_id: twitterId,
    x_handle: twitterUsername,
  })
}

// Check if a wallet has a connected Twitter account
export async function checkTwitterConnection(
  walletAddress: string,
): Promise<{ connected: boolean; username?: string }> {
  try {
    const { data, error } = await supabase
      .from("active_sessions")
      .select("x_handle") // Use x_handle for username
      .eq("wallet_address", walletAddress)
      .single()

    if (error) {
      console.error("Supabase query error:", error)
      return { connected: false }
    }

    return {
      connected: Boolean(data?.x_handle),
      username: data?.x_handle || undefined,
    }
  } catch (error) {
    console.error("Error checking Twitter connection:", error)
    return { connected: false }
  }
}

// Disconnect a Twitter account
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
