"use client"

import { useEffect, useState, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"

function AuthErrorContent() {
  const searchParams = useSearchParams()
  const [errorMessage, setErrorMessage] = useState<string>("")
  const [errorDetails, setErrorDetails] = useState<string>("")

  useEffect(() => {
    const error = searchParams.get("error")
    const details = searchParams.get("details")

    if (details) {
      setErrorDetails(decodeURIComponent(details))
    }

    switch (error) {
      case "missing_params":
        setErrorMessage("Missing required parameters for authentication.")
        break
      case "invalid_state":
        setErrorMessage("Invalid authentication state. Please try again.")
        break
      case "token_error":
        setErrorMessage(
          "Failed to obtain access token from Twitter. Please try again.",
        )
        break
      case "profile_error":
        setErrorMessage(
          "Failed to retrieve your Twitter profile. Please try again.",
        )
        break
      case "database_error":
        setErrorMessage(
          "Failed to store your Twitter connection. Please try again.",
        )
        break
      case "twitter_api_error":
        setErrorMessage(
          "Twitter API returned an error. This may be a temporary issue. Please try again later.",
        )
        break
      case "server_error":
        setErrorMessage(
          "Server error during authentication. Please try again later.",
        )
        break
      default:
        setErrorMessage("An unknown error occurred during authentication.")
    }
  }, [searchParams])

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 p-4">
      <div className="w-full max-w-md rounded-lg bg-gray-800 p-8 shadow-lg">
        <div className="mb-6 flex items-center justify-center text-red-500">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
        </div>

        <h1 className="mb-2 text-center font-bold text-2xl text-white">
          Authentication Error
        </h1>

        <p className="mb-6 text-center text-gray-300">{errorMessage}</p>

        {errorDetails && (
          <div className="mb-6 rounded bg-gray-700 p-3 text-gray-300 text-xs">
            <p className="font-semibold">Error details:</p>
            <p className="break-words">{errorDetails}</p>
          </div>
        )}

        <div className="flex justify-center">
          <Link href="/">
            <Button>Return to Home</Button>
          </Link>
        </div>
      </div>
    </div>
  )
}

export default function AuthErrorPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-gray-900 text-white">Loading...</div>}>
      <AuthErrorContent />
    </Suspense>
  )
}
