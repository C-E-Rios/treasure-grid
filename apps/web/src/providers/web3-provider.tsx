import { WagmiProvider, createConfig, http } from "wagmi"
import { hardhat, mainnet, sepolia } from "wagmi/chains"
import { ConnectKitProvider, getDefaultConfig } from "connectkit"

const hyperliquid_testnet = {
  id: 998,
  name: "Hyperliquid Testnet",
  rpcUrls: {
    default: {
      http: ["https://api.hyperliquid-testnet.xyz"],
    },
  },
  nativeCurrency: {
    name: "HYPERLIQUID",
    symbol: "HYPE",
    decimals: 18,
  },
  blockExplorers: {
    default: {
      name: "Purrsec",
      url: "https://testnet.purrsec.com/",
    },
  },
  testnet: true,
}

const config = createConfig(
  getDefaultConfig({
    // Your dApps chains
    chains: [sepolia],
    transports: {
      // RPC URL for each chain
      // [mainnet.id]: http(
      //   `https://eth-mainnet.g.alchemy.com/v2/${process.env.NEXT_PUBLIC_ALCHEMY_ID}`,
      // ),
      [sepolia.id]: http(
        "https://eth-sepolia.g.alchemy.com/v2/8UfAx1vheOTclES_YaMIKdj4m22FuTm3",
      ),
      // [hardhat.id]: http("http://localhost:8545", {
      //   batch: false, // Disable batching for Hardhat
      // }),
      // [hyperliquid_testnet.id]: http("https://api.hyperliquid-testnet.xyz"),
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
      <ConnectKitProvider theme="midnight" mode="light">
        {children}
      </ConnectKitProvider>
    </WagmiProvider>
  )
}
