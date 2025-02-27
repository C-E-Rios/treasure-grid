import { useState, useCallback, useEffect, useMemo } from "react"
import { useAccount, usePublicClient, useWalletClient } from "wagmi"
import { formatEther } from "viem"
import { gameManagerABI } from "@/lib/contractABI"
import { GAME_MANAGER_ADDRESS, ZERO_ADDRESS } from "@/lib/constants"
import { createClient } from "@supabase/supabase-js"
import { Database } from "@/types/supabase"
import { checkTwitterConnection as checkTwitterAuth } from "@/lib/twitter-auth"

// Initialize Supabase client
const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: true, autoRefreshToken: true },
    realtime: { params: { eventsPerSecond: 10 } },
  },
)

export interface Square {
  revealed: boolean
  imageId: number
  revealedBy: string
}

export function useGrid(GRID_SIZE: number, GRID_WIDTH: number) {
  const { address } = useAccount()
  const publicClient = usePublicClient()
  const { data: walletClient } = useWalletClient()

  const [gridState, setGridState] = useState<Square[]>(
    Array(GRID_SIZE).fill({
      revealed: false,
      imageId: 0,
      revealedBy: ZERO_ADDRESS,
    }),
  )
  const [loadingGrid, setLoadingGrid] = useState(false)
  const [isMinting, setIsMinting] = useState(false)
  const [globalIsMinting, setGlobalIsMinting] = useState(false)
  const [prizePool, setPrizePool] = useState<string>("")
  const [isBoardFull, setIsBoardFull] = useState<boolean>(false)
  const [winAmount, setWinAmount] = useState<string>("0")
  const [costRefreshTrigger, setCostRefreshTrigger] = useState(0)
  const [mintingWallet, setMintingWallet] = useState<string | null>(null)
  const [isTwitterConnected, setIsTwitterConnected] = useState(false)

  const resetMintingState = useCallback(async () => {
    setIsMinting(false)
    setGlobalIsMinting(false)
    try {
      await supabase
        .from("minting_state")
        .update({
          is_minting: false,
          updated_at: new Date().toISOString(),
          wallet_address: null,
        })
        .eq("id", 1)
    } catch (error) {
      console.error("Error resetting minting state:", error)
    }
  }, [])

  const fetchGrid = useCallback(async () => {
    if (!publicClient) return

    try {
      const gridPromises = Array.from({ length: GRID_SIZE }, (_, i) =>
        publicClient.readContract({
          address: GAME_MANAGER_ADDRESS,
          abi: gameManagerABI,
          functionName: "grid",
          args: [i],
        }),
      )

      const results = await Promise.all(gridPromises)
      const newGrid = results.map((result: any, index) => {
        if (Array.isArray(result)) {
          return {
            revealed: Boolean(result[0]),
            imageId: Number(result[1]),
            revealedBy: result[2],
          }
        } else if (result && typeof result === "object") {
          return {
            revealed: Boolean(result.revealed),
            imageId: Number(result.imageId),
            revealedBy: result.revealedBy,
          }
        }
        return (
          gridState[index] || {
            revealed: false,
            imageId: 0,
            revealedBy: ZERO_ADDRESS,
          }
        )
      })

      const hasChanged = newGrid.some((square, index) => {
        const currentSquare = gridState[index]
        return (
          square.revealed !== currentSquare.revealed ||
          square.imageId !== currentSquare.imageId ||
          square.revealedBy !== currentSquare.revealedBy
        )
      })

      if (hasChanged) setGridState(newGrid)
    } catch (error) {
      console.error("Error fetching grid:", error)
    } finally {
      setLoadingGrid(false)
    }
  }, [publicClient, GRID_SIZE, gridState])

  const fetchPrizePool = useCallback(async () => {
    if (!publicClient) return

    try {
      const prize = (await publicClient.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "prizePool",
      })) as bigint

      const prizeInEth = formatEther(prize)
      setPrizePool(prizeInEth)

      const boardFull = (await publicClient.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "isBoardFull",
      })) as boolean

      setIsBoardFull(boardFull)
    } catch (error) {
      console.error("Error fetching prize pool:", error)
    }
  }, [publicClient])

  const updateGlobalMintingState = async (isMinting: boolean) => {
    try {
      const walletToStore = isMinting ? address : null
      const { error } = await supabase.from("minting_state").upsert(
        {
          id: 1,
          is_minting: isMinting,
          updated_at: new Date().toISOString(),
          wallet_address: walletToStore,
        },
        { onConflict: "id" },
      )

      if (error) throw error
    } catch (error) {
      console.error("Error updating minting state:", error)
    }
  }

  useEffect(() => {
    if (!publicClient) return

    const checkMintingState = async () => {
      try {
        const { data } = await supabase
          .from("minting_state")
          .select("is_minting, wallet_address")
          .eq("id", 1)
          .single()
        if (data) {
          setGlobalIsMinting(data.is_minting)
          if (data.is_minting) fetchGrid()
        }
      } catch (error) {
        console.error("Error fetching initial minting state:", error)
      }
    }

    checkMintingState()

    const subscription = supabase
      .channel("minting_state_changes")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "minting_state" },
        (payload) => {
          const { is_minting, wallet_address } = payload.new as {
            is_minting: boolean
            wallet_address: string | null
          }
          setGlobalIsMinting(is_minting)
          setMintingWallet(wallet_address)
          if (!is_minting) fetchGrid()
        },
      )
      .subscribe()

    const gridRefreshInterval = setInterval(() => {
      if (publicClient && !isMinting && !globalIsMinting) fetchGrid()
    }, 10000)

    const unwatchSquareRevealed = publicClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      eventName: "SquareRevealed",
      onLogs: () => {
        fetchGrid()
        fetchPrizePool()
      },
      pollingInterval: 500,
    })

    const unwatchWin = publicClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      eventName: "Win",
      onLogs: (logs) => {
        fetchGrid()
        fetchPrizePool()
        setWinAmount((prev) => {
          setShowWinNotification(true)
          return prev
        })
      },
      pollingInterval: 500,
    })

    const unwatchBoardReset = publicClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      eventName: "BoardReset",
      onLogs: () => {
        fetchGrid()
        fetchPrizePool()
      },
      pollingInterval: 500,
    })

    return () => {
      subscription.unsubscribe()
      clearInterval(gridRefreshInterval)
      resetMintingState()
      unwatchSquareRevealed()
      unwatchWin()
      unwatchBoardReset()
    }
  }, [fetchGrid, resetMintingState, publicClient])

  const [showWinNotification, setShowWinNotification] = useState(false)

  const handleSquareClick = async (index: number) => {
    if (!walletClient || !publicClient || !address) return

    if (gridState[index]?.revealed) {
      console.log("Square already revealed")
      return
    }

    if (globalIsMinting) {
      console.log("Another player is currently minting")
      return
    }

    try {
      const currentPrizePool = (await publicClient.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "prizePool",
      })) as bigint

      const currentPrizePoolEth = formatEther(currentPrizePool)

      const cost = (await publicClient.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "getRevealCost",
        args: [address],
      })) as bigint

      // Fetch nonce from contract
      const nonce = (await publicClient.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "nonces",
        args: [address],
      })) as bigint

      // Get chain ID
      const chainId = publicClient.chain?.id
      if (!chainId) throw new Error("Chain ID not available")

      // Call Supabase Edge Function for signature, converting nonce to string
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/sign-twitter-connection`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify({
            walletAddress: address,
            chainId,
            nonce: nonce.toString(), // Convert BigInt to string
          }),
        },
      )

      const { signature } = await response.json()
      if (!signature)
        throw new Error("Failed to get signature from Edge Function")

      console.log("Signature received:", signature)

      const gasEstimate = await publicClient.estimateContractGas({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "revealSquare",
        args: [BigInt(index), signature],
        value: cost,
        account: address,
      })

      const tx = await walletClient.writeContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "revealSquare",
        args: [BigInt(index), signature],
        value: cost,
        gas: gasEstimate + gasEstimate / BigInt(10),
      })

      setIsMinting(true)
      await updateGlobalMintingState(true)

      await publicClient.waitForTransactionReceipt({ hash: tx })

      await fetchGrid()
      await fetchPrizePool()

      setCostRefreshTrigger((prev) => prev + 1)

      const newPrizePool = (await publicClient.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "prizePool",
      })) as bigint

      const newPrizePoolEth = formatEther(newPrizePool)

      if (currentPrizePool > BigInt(0) && newPrizePool === BigInt(0)) {
        setWinAmount(currentPrizePoolEth)
      }

      setPrizePool(newPrizePoolEth)
    } catch (error) {
      console.error("Error revealing square:", error)
    } finally {
      setIsMinting(false)
      await updateGlobalMintingState(false)

      try {
        const { data } = await supabase
          .from("minting_state")
          .select("is_minting")
          .eq("id", 1)
          .single()

        if (data?.is_minting) {
          await supabase
            .from("minting_state")
            .update({
              is_minting: false,
              updated_at: new Date().toISOString(),
            })
            .eq("id", 1)
        }
      } catch (dbError) {
        console.error("Error checking minting state:", dbError)
      }
    }
  }

  const combinedMintingState = useMemo(
    () => isMinting || globalIsMinting,
    [isMinting, globalIsMinting],
  )

  const checkTwitterConnection = useCallback(async () => {
    if (!address) {
      setIsTwitterConnected(false)
      return
    }

    try {
      const { connected } = await checkTwitterAuth(address)
      setIsTwitterConnected(connected)
    } catch (error) {
      console.error("Error checking Twitter connection:", error)
      setIsTwitterConnected(false)
    }
  }, [address])

  useEffect(() => {
    checkTwitterConnection()
  }, [address, checkTwitterConnection])

  return {
    gridState,
    loadingGrid,
    handleSquareClick,
    isMinting: combinedMintingState,
    mintingWallet,
    winAmount,
    prizePool,
    isBoardFull,
    costRefreshTrigger,
    fetchGrid,
    fetchPrizePool,
    resetMintingState,
    showWinNotification,
    setShowWinNotification,
    isTwitterConnected,
    checkTwitterConnection,
  }
}
