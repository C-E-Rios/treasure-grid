import type { Metadata, Viewport } from "next"
import { TailwindIndicator } from "@/components/tailwind-indicator"
import { Toaster } from "@/components/ui/sonner"
import { VercelAnalytics } from "@/lib/analytics/vercel"
import { geistMono, geistSans } from "@/lib/fonts"
import { cn } from "@/lib/utils"
import { Providers } from "@/providers/providers"

import "./globals.css"

export const metadata: Metadata = {
  title: "tonto.fun | Pixel Art Treasure Grid",
  description:
    "Match pixel treasures and win prizes in this colorful grid game!",
  icons: {
    icon: "/logo/tonto-fun-favicon.svg",
    apple: "/logo/tonto-fun-favicon.svg",
  },
}
interface RootLayoutProps {
  children: React.ReactNode
}

export const viewport: Viewport = {
  colorScheme: "dark light",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "white" },
    { media: "(prefers-color-scheme: dark)", color: "black" },
  ],
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html suppressHydrationWarning lang="en">
      <head>{/* <GoogleAnalytics gaId="G-2L23D2FV55" /> */}</head>

      <body
        className={cn(
          "min-h-screen font-sans antialiased",
          geistMono.variable,
          geistSans.variable,
        )}
        style={{ backgroundColor: "#0d0c1d" }}
      >
        <Providers attribute="class" defaultTheme="system" enableSystem>
          {children}
          <TailwindIndicator />
          <Toaster />
        </Providers>
        <VercelAnalytics />
      </body>
    </html>
  )
}
