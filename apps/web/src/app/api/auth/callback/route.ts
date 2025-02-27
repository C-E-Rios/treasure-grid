// callback/route.ts
import { NextRequest, NextResponse } from "next/server"
import {
  getTwitterAccessToken,
  getTwitterProfile,
  storeTwitterConnection,
} from "@/lib/twitter-auth"

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const code = searchParams.get("code")
    const state = searchParams.get("state")

    console.log("OAuth callback received:", {
      code: code?.substring(0, 10) + "...",
      state,
    })

    if (!code || !state) {
      console.log("Missing required parameters:", { code, state })
      return NextResponse.redirect(
        new URL("/auth-error?error=missing_params", request.url),
      )
    }

    const stateParts = state.split(":")
    console.log("State parts:", stateParts)

    const walletAddress = stateParts.length > 1 ? stateParts[1] : null
    if (!walletAddress) {
      console.log("Invalid state format, no wallet address found")
      return NextResponse.redirect(
        new URL("/auth-error?error=invalid_state", request.url),
      )
    }

    // Verify state against cookie
    const storedState = request.cookies.get("twitter_oauth_state")?.value
    if (storedState !== stateParts[0]) {
      console.log("State mismatch:", {
        storedState,
        receivedState: stateParts[0],
      })
      return NextResponse.redirect(
        new URL("/auth-error?error=invalid_state", request.url),
      )
    }

    const codeVerifier = request.cookies.get("twitter_code_verifier")?.value
    if (!codeVerifier) {
      console.log("Missing code verifier")
      return NextResponse.redirect(
        new URL("/auth-error?error=missing_verifier", request.url),
      )
    }

    console.log("Exchanging code for access token...")
    const tokenData = await getTwitterAccessToken(code, codeVerifier)
    console.log("Token received, getting user profile...")

    const profile = await getTwitterProfile(tokenData.access_token)
    console.log("Profile received:", {
      id: profile.id,
      username: profile.username,
    })

    console.log("Storing connection for wallet:", walletAddress)
    await storeTwitterConnection(walletAddress, profile.id, profile.username)
    console.log("Connection stored successfully")

    return NextResponse.redirect(
      new URL(`/?auth=success&username=${profile.username}`, request.url),
    )
  } catch (error) {
    console.error("Error handling Twitter OAuth callback:", error)

    let errorMessage = "server_error"
    let errorDetails = ""

    if (error instanceof Error) {
      console.error("Error details:", error.message)
      errorDetails = encodeURIComponent(error.message.substring(0, 100))

      if (error.message.includes("access_token")) {
        errorMessage = "token_error"
      } else if (error.message.includes("profile")) {
        errorMessage = "profile_error"
      } else if (error.message.includes("store")) {
        errorMessage = "database_error"
      } else if (error.message.includes("personalization")) {
        errorMessage = "twitter_api_error"
      }
    }

    return NextResponse.redirect(
      new URL(
        `/auth-error?error=${errorMessage}&details=${errorDetails}`,
        request.url,
      ),
    )
  }
}
