// twitter/route.ts
import { NextRequest, NextResponse } from "next/server"
import { generateState, getTwitterAuthUrl } from "@/lib/twitter-auth"

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const walletAddress = searchParams.get("wallet")

    console.log("Twitter auth request received for wallet:", walletAddress)

    if (!walletAddress) {
      console.log("Missing wallet address in request")
      return NextResponse.json(
        { error: "Wallet address is required" },
        { status: 400 },
      )
    }

    const state = generateState()
    console.log("Generated state:", state.substring(0, 10) + "...")

    const authUrl = getTwitterAuthUrl(state, walletAddress)
    console.log(
      "Generated auth URL (partial):",
      authUrl.substring(0, 50) + "...",
    )

    // Extract code_verifier from the URL (hacky but works for this example)
    const urlParams = new URLSearchParams(authUrl.split("?")[1])
    const codeVerifier = urlParams.get("code_verifier")

    const response = NextResponse.json({
      url: authUrl.split("&code_verifier")[0],
    }) // Strip code_verifier from client response

    response.cookies.set("twitter_oauth_state", state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 10,
      path: "/",
    })
    response.cookies.set("twitter_code_verifier", codeVerifier!, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 10,
      path: "/",
    })

    console.log("State and code_verifier cookies set, returning auth URL")
    return response
  } catch (error) {
    console.error("Error initiating Twitter OAuth:", error)
    return NextResponse.json(
      { error: "Failed to initiate Twitter authentication" },
      { status: 500 },
    )
  }
}
