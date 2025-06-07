"use client"

import { ConnectKitButton } from "connectkit"

function ConnectWallet() {
  return (
    <div className="shadow-[0_0_15px_var(--primary)] transition-all hover:shadow-[0_0_25px_var(--primary)]">
      <ConnectKitButton
        customTheme={{
          "--ck-font-family": "'Press Start 2P', monospace",
          "--ck-border-radius": "0px",
          "--ck-primary-button-border-radius": "0px",
          "--ck-secondary-button-border-radius": "0px",
          "--ck-connectbutton-border-radius": "0px",
          "--ck-connectbutton-hover-background": "var(--accent)",
          "--ck-connectbutton-active-background": "var(--accent)",
          "--ck-connectbutton-background": "var(--primary)",
          "--ck-connectbutton-color": "var(--primary-foreground)",
          "--ck-body-background": "var(--card)",
          "--ck-body-color": "var(--card-foreground)",
          "--ck-primary-button-background": "var(--primary)",
          "--ck-primary-button-hover-background": "var(--accent)",
          "--ck-primary-button-active-background": "var(--accent)",
        }}
      />
    </div>
  )
}

export { ConnectWallet }
