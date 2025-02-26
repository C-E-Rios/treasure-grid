import { WagmiProvider, createConfig, http } from "wagmi"
import { hardhat, mainnet, sepolia } from "wagmi/chains"
import { ConnectKitProvider, getDefaultConfig } from "connectkit"

const config = createConfig(
  getDefaultConfig({
    // Your dApps chains
    chains: [sepolia, hardhat],
    transports: {
      // RPC URL for each chain
      // [mainnet.id]: http(
      //   `https://eth-mainnet.g.alchemy.com/v2/${process.env.NEXT_PUBLIC_ALCHEMY_ID}`,
      // ),
      [sepolia.id]: http(
        "https://eth-sepolia.g.alchemy.com/v2/8UfAx1vheOTclES_YaMIKdj4m22FuTm3",
      ),
      [hardhat.id]: http("http://localhost:8545", {
        batch: false, // Disable batching for Hardhat
      }),
    },

    // Required API Keys
    walletConnectProjectId:
      process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "",

    // Required App Info
    appName: "Treasure Grid Game",

    // Optional App Info
    appDescription: "A blockchain-based treasure grid game",
    appUrl: "https://family.co", // your app's url
    appIcon: "https://family.co/logo.png", // your app's icon, no bigger than 1024x1024px (max. 1MB)
  }),
)

export const Web3Provider = ({ children }: { children: React.ReactNode }) => {
  return (
    <WagmiProvider config={config}>
      <ConnectKitProvider>{children}</ConnectKitProvider>
    </WagmiProvider>
  )
}
