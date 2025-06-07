"use client"

import { useAccount } from "wagmi"
import { Badge } from "@/components/ui/badge"
import { useTwitterHandle } from "@/hooks/useTwitterHandle"

export function TwitterStatus() {
  const { address } = useAccount()
  const { twitterHandle, isLoading } = useTwitterHandle(address ?? null)

  if (isLoading) {
    return (
      <Badge
        variant="outline"
        className="animate-pulse rounded-none border-2 border-primary bg-transparent text-primary shadow-[0_0_10px_var(--primary)]"
      >
        LOADING...
      </Badge>
    )
  }

  if (!twitterHandle) {
    return null
  }

  return (
    <Badge className="rounded-none border-2 border-secondary bg-secondary text-secondary-foreground shadow-[0_0_15px_var(--secondary)]">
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
        style={{ filter: "drop-shadow(0 0 5px var(--secondary-foreground))" }}
      >
        <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
      </svg>
      <span className="text-xs uppercase">@{twitterHandle}</span>
    </Badge>
  )
}
