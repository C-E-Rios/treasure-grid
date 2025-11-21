import { NextRequest, NextResponse } from "next/server"
import {
  getTwitterAccessToken,
  getTwitterProfile,
  storeTwitterConnection,
  isTwitterAccountAllowed,
} from "@/lib/twitter-auth-server"

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const code = searchParams.get("code")
    const state = searchParams.get("state")

    if (!code || !state) {
      return NextResponse.redirect(
        new URL("/auth-error?error=missing_params", request.url),
      )
    }

    const stateParts = state.split(":")

    const walletAddress = stateParts.length > 1 ? stateParts[1] : null
    if (!walletAddress) {
      return NextResponse.redirect(
        new URL("/auth-error?error=invalid_state", request.url),
      )
    }

    const storedState = request.cookies.get("twitter_oauth_state")?.value
    if (storedState !== stateParts[0]) {
      return NextResponse.redirect(
        new URL("/auth-error?error=invalid_state", request.url),
      )
    }

    const codeVerifier = request.cookies.get("twitter_code_verifier")?.value
    if (!codeVerifier) {
      return NextResponse.redirect(
        new URL("/auth-error?error=missing_verifier", request.url),
      )
    }

    const tokenData = await getTwitterAccessToken(code, codeVerifier)
    const profile = await getTwitterProfile(tokenData.access_token)
    const isAllowed = isTwitterAccountAllowed(profile)
    await storeTwitterConnection(
      walletAddress,
      profile.id,
      profile.username,
      isAllowed,
    )

    if (!isAllowed) {
      return NextResponse.redirect(
        new URL("/auth-error?error=account_not_allowed", request.url),
      )
    }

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
