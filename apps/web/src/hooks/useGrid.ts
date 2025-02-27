import { useState, useCallback, useEffect, useMemo } from "react"
import { useAccount, usePublicClient, useWalletClient } from "wagmi"
import { formatEther } from "viem"
import { gameManagerABI } from "@/lib/contractABI"
import { GAME_MANAGER_ADDRESS, ZERO_ADDRESS } from "@/lib/constants"
import { createClient } from "@supabase/supabase-js"
import { Database } from "@/types/supabase"
import { checkTwitterConnection as checkTwitterAuth } from "@/lib/twitter-auth"
import { Square } from "@/types/grid"
import { isEqual } from "lodash"
import { useDebouncedCallback } from "use-debounce"
import { Abi } from "viem"

const CONTRACT_POLL_INTERVAL = 10000

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: true, autoRefreshToken: true },
    realtime: { params: { eventsPerSecond: 10 } },
  },
)

export function useGrid(gridSize: number) {
  const { address } = useAccount()
  const publicClient = usePublicClient()
  const { data: walletClient } = useWalletClient()

  const [gridState, setGridState] = useState<Square[]>(() =>
    Array.from({ length: gridSize }, () => ({
      revealed: false,
      imageId: 0,
      revealedBy: ZERO_ADDRESS,
    })),
  )
  const [pendingRevealIndex, setPendingRevealIndex] = useState<number | null>(
    null,
  )
  const [loadingGrid, setLoadingGrid] = useState(false)
  const [isLocalMinting, setIsLocalMinting] = useState(false)
  const [isGlobalMinting, setIsGlobalMinting] = useState(false)
  const [prizePool, setPrizePool] = useState<string>("")
  const [isBoardFull, setIsBoardFull] = useState<boolean>(false)
  const [winAmount, setWinAmount] = useState<string>("0")
  const [costRefreshTrigger, setCostRefreshTrigger] = useState(0)
  const [mintingWallet, setMintingWallet] = useState<string | null>(null)
  const [isTwitterConnected, setIsTwitterConnected] = useState(false)
  const [isUserAllowed, setIsUserAllowed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showWinNotification, setShowWinNotification] = useState(false)

  const resetMintingState = useCallback(async () => {
    setIsLocalMinting(false)
    setIsGlobalMinting(false)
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
      const result = await publicClient.multicall({
        contracts: Array.from({ length: gridSize }, (_, i) => ({
          address: GAME_MANAGER_ADDRESS as `0x${string}`,
          abi: gameManagerABI as Abi,
          functionName: "grid",
          args: [i],
        })),
      })

      const newGrid = result.map((res) => {
        if (res.status === "success") {
          const [revealed, imageId, revealedBy] = res.result as [
            boolean,
            number,
            string,
          ]
          return { revealed, imageId, revealedBy }
        }
        return { revealed: false, imageId: 0, revealedBy: ZERO_ADDRESS }
      })

      if (!isEqual(newGrid, gridState)) {
        setGridState(newGrid)
      }
    } catch (error) {
      console.error("Error fetching grid:", error)
    } finally {
      setLoadingGrid(false)
    }
  }, [publicClient, gridSize, gridState])

  const fetchPrizePool = useCallback(async () => {
    if (!publicClient) return

    try {
      const results = await publicClient.multicall({
        contracts: [
          {
            address: GAME_MANAGER_ADDRESS as `0x${string}`,
            abi: gameManagerABI as Abi,
            functionName: "prizePool",
          },
          {
            address: GAME_MANAGER_ADDRESS as `0x${string}`,
            abi: gameManagerABI as Abi,
            functionName: "isBoardFull",
          },
        ],
      })

      const [prizeResult, boardFullResult] = results
      if (prizeResult.status === "success") {
        setPrizePool(formatEther(prizeResult.result as bigint))
      }
      if (boardFullResult.status === "success") {
        setIsBoardFull(boardFullResult.result as boolean)
      }
    } catch (error) {
      console.error("Error fetching prize pool data:", error)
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

  const validateSquareClick = (index: number) => {
    if (gridState[index]?.revealed) throw new Error("Square already revealed")
    if (isGlobalMinting) throw new Error("Another player is minting")
  }

  const fetchRevealRequirements = async (address: string) => {
    const [cost, nonce, prizePool] = await Promise.all([
      publicClient?.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "getRevealCost",
        args: [address],
      }) as Promise<bigint>,
      publicClient?.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "nonces",
        args: [address],
      }) as Promise<bigint>,
      publicClient?.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI,
        functionName: "prizePool",
      }) as Promise<bigint>,
    ])
    return { cost, nonce, prizePool }
  }

  const fetchSignature = async (
    address: string,
    nonce: bigint,
    chainId: number,
  ) => {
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
          nonce: nonce.toString(),
        }),
      },
    )
    if (!response.ok) throw new Error("Failed to fetch signature")
    const { signature } = await response.json()
    if (!signature) throw new Error("Signature missing")
    return signature as string
  }

  const executeRevealTransaction = async (
    index: number,
    cost: bigint,
    signature: string,
  ) => {
    const gasEstimate = await publicClient?.estimateContractGas({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      functionName: "revealSquare",
      args: [BigInt(index), signature],
      value: cost,
      account: address,
    })

    if (!gasEstimate) throw new Error("Gas estimate not available")

    return walletClient!.writeContract({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      functionName: "revealSquare",
      args: [BigInt(index), signature],
      value: cost,
      gas: gasEstimate + (gasEstimate ?? BigInt(0)) / BigInt(10),
    })
  }

  const handleSquareClick = async (index: number) => {
    if (!walletClient || !publicClient || !address) return

    try {
      // Start the animation immediately by setting the pending index
      setPendingRevealIndex(index)

      // Existing validation and transaction logic
      validateSquareClick(index)
      const { cost, nonce, prizePool } = await fetchRevealRequirements(address)
      const currentPrizePoolEth = formatEther(prizePool as bigint)

      const chainId = publicClient.chain?.id
      if (!chainId) throw new Error("Chain ID not available")

      const signature = await fetchSignature(address, nonce as bigint, chainId)
      const tx = await executeRevealTransaction(
        index,
        cost as bigint,
        signature,
      )

      setIsLocalMinting(true)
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

      if (prizePool > BigInt(0) && newPrizePool === BigInt(0)) {
        setWinAmount(currentPrizePoolEth)
        setShowWinNotification(true)
      }

      setPrizePool(newPrizePoolEth)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "An unexpected error occurred"
      setError(message)
      console.error("Error revealing square:", error)
    } finally {
      // Reset minting states
      setIsLocalMinting(false)
      await updateGlobalMintingState(false)

      // Reset Supabase minting state if necessary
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

      // Stop the animation by clearing the pending index
      setPendingRevealIndex(null)
    }
  }

  const checkTwitterConnection = useDebouncedCallback(async () => {
    if (!address) {
      setIsTwitterConnected(false)
      return
    }
    try {
      const { connected, isAllowed } = await checkTwitterAuth(address)
      setIsTwitterConnected(connected)
      setIsUserAllowed(isAllowed ?? false)
    } catch (error) {
      console.error("Error checking Twitter connection:", error)
      setIsTwitterConnected(false)
    }
  }, 300)

  const combinedMintingState = useMemo(
    () => isLocalMinting || isGlobalMinting,
    [isLocalMinting, isGlobalMinting],
  )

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
          setIsGlobalMinting(data.is_minting)
          setMintingWallet(data.wallet_address)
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
          setIsGlobalMinting(is_minting)
          setMintingWallet(wallet_address)
          if (!is_minting) fetchGrid()
        },
      )
      .subscribe()

    const gridRefreshInterval = setInterval(() => {
      if (publicClient && !isLocalMinting && !isGlobalMinting) fetchGrid()
    }, 10000)

    const unwatchSquareRevealed = publicClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      eventName: "SquareRevealed",
      onLogs: () => {
        fetchGrid()
        fetchPrizePool()
      },
      pollingInterval: CONTRACT_POLL_INTERVAL,
    })

    const unwatchWin = publicClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      eventName: "Win",
      onLogs: () => {
        fetchGrid()
        fetchPrizePool()
        setShowWinNotification(true)
      },
      pollingInterval: CONTRACT_POLL_INTERVAL,
    })

    const unwatchBoardReset = publicClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI,
      eventName: "BoardReset",
      onLogs: () => {
        fetchGrid()
        fetchPrizePool()
      },
      pollingInterval: CONTRACT_POLL_INTERVAL,
    })

    return () => {
      subscription.unsubscribe()
      clearInterval(gridRefreshInterval)
      unwatchSquareRevealed()
      unwatchWin()
      unwatchBoardReset()
    }
  }, [
    publicClient,
    fetchGrid,
    fetchPrizePool,
    resetMintingState,
    isLocalMinting,
    isGlobalMinting,
  ])

  useEffect(() => {
    checkTwitterConnection()
  }, [address, checkTwitterConnection])

  return {
    gridState,
    loadingGrid,
    handleSquareClick,
    pendingRevealIndex,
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
    isUserAllowed,
    checkTwitterConnection,
    error,
  }
}
