"use client"

import { TooltipProvider } from "@/components/ui/tooltip"
import { QueryProvider } from "@/providers/query-provider"
import { ThemeProvider } from "@/providers/theme-provider"
import { Web3Provider } from "@/providers/web3-provider"

import type { ThemeProviderProps } from "next-themes"

export function Providers({ children, ...props }: ThemeProviderProps) {
  return (
    <ThemeProvider {...props}>
      <QueryProvider>
        <Web3Provider>
          <TooltipProvider delayDuration={320}>{children}</TooltipProvider>
        </Web3Provider>
      </QueryProvider>
    </ThemeProvider>
  )
}
