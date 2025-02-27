import { NextRequest, NextResponse } from "next/server"
import { checkTwitterConnection } from "@/lib/twitter-auth"

export async function POST(request: NextRequest) {
  try {
    const { walletAddress } = await request.json()

    if (!walletAddress) {
      return NextResponse.json(
        { error: "Wallet address is required" },
        { status: 400 },
      )
    }

    // Check if the wallet has a connected Twitter account
    const { connected, username } = await checkTwitterConnection(walletAddress)

    if (!connected) {
      return NextResponse.json(
        { verified: false, message: "Twitter account not connected" },
        { status: 200 },
      )
    }

    // In a real implementation, you would sign a message here
    // For this example, we'll just return a success response
    return NextResponse.json({
      verified: true,
      message: "Twitter account verified",
      twitterHandle: username,
      // This would be a signed message in a real implementation
      signature: `verified-${walletAddress}-${Date.now()}`,
    })
  } catch (error) {
    console.error("Error verifying Twitter connection:", error)
    return NextResponse.json(
      { error: "Failed to verify Twitter connection" },
      { status: 500 },
    )
  }
}
