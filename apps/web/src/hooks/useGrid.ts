import { useState, useCallback, useEffect, useMemo } from "react"
import { useAccount, usePublicClient, useWalletClient } from "wagmi"
import { formatEther, Abi } from "viem" // Added Abi type
import { gameManagerABI } from "@/lib/contractABI"
import { GAME_MANAGER_ADDRESS, ZERO_ADDRESS } from "@/lib/constants"
import { createClient } from "@supabase/supabase-js"
import { Database } from "@/types/supabase" // Assuming this type exists
import { checkTwitterConnection as checkTwitterAuth } from "@/lib/twitter-auth" // Assuming this path is correct
import { Square } from "@/types/grid" // Assuming this type exists
import { isEqual } from "lodash"
import { useDebouncedCallback } from "use-debounce"
import { toast } from "sonner"

const CONTRACT_POLL_INTERVAL = 10000
const GRID_WIDTH = 6 // Define GRID_WIDTH if not passed or derived elsewhere
const REQUIRED_TO_WIN = 3 // Define how many in a row to win

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: { persistSession: true, autoRefreshToken: true },
    realtime: { params: { eventsPerSecond: 10 } },
  },
)

// Helper function to check for win conditions
const checkWinCondition = (
  grid: Square[],
  gridSize: number,
  gridWidth: number,
  lastRevealedIndex: number | null,
): { isWin: boolean; winningLine: number[] } => {
  if (lastRevealedIndex === null) return { isWin: false, winningLine: [] }

  const lastRevealedSquare = grid[lastRevealedIndex]
  if (!lastRevealedSquare || !lastRevealedSquare.revealed)
    return { isWin: false, winningLine: [] }

  const type = lastRevealedSquare.imageId
  const rows = Math.ceil(gridSize / gridWidth)

  const getSquare = (r: number, c: number): Square | null => {
    if (r < 0 || r >= rows || c < 0 || c >= gridWidth) return null
    const index = r * gridWidth + c
    return grid[index]?.revealed ? grid[index] : null
  }

  const R = Math.floor(lastRevealedIndex / gridWidth)
  const C = lastRevealedIndex % gridWidth

  const directions = [
    { dr: 0, dc: 1 }, // Horizontal
    { dr: 1, dc: 0 }, // Vertical
    { dr: 1, dc: 1 }, // Diagonal \
    { dr: 1, dc: -1 }, // Diagonal /
  ]

  for (const { dr, dc } of directions) {
    let count = 1
    const currentLine: number[] = [lastRevealedIndex]

    // Check in one direction
    for (let i = 1; i < REQUIRED_TO_WIN; i++) {
      const r = R + i * dr
      const c = C + i * dc
      const square = getSquare(r, c)
      if (square && square.imageId === type) {
        count++
        currentLine.push(r * gridWidth + c)
      } else {
        break
      }
    }

    // Check in the opposite direction
    for (let i = 1; i < REQUIRED_TO_WIN; i++) {
      const r = R - i * dr
      const c = C - i * dc
      const square = getSquare(r, c)
      if (square && square.imageId === type) {
        count++
        currentLine.push(r * gridWidth + c)
      } else {
        break
      }
    }

    if (count >= REQUIRED_TO_WIN) {
      // Refine currentLine to only include the actual winning segment of REQUIRED_TO_WIN
      // This is a simplified approach; more robust segment identification might be needed
      // For now, if count >= REQUIRED_TO_WIN, we assume the line around lastRevealedIndex is the winner.
      // Sort and take the appropriate segment if currentLine is longer than REQUIRED_TO_WIN.
      currentLine.sort((a, b) => a - b) // Sort indices
      // This part needs more robust logic to extract the EXACT winning segment of REQUIRED_TO_WIN
      // For now, we'll return the identified line if it meets the count.
      return { isWin: true, winningLine: currentLine.slice(0, REQUIRED_TO_WIN) } // Placeholder, needs better segment logic
    }
  }

  return { isWin: false, winningLine: [] }
}

export function useGrid(gridSize: number) {
  const { address } = useAccount()
  const publicClient = usePublicClient()
  const { data: walletClient } = useWalletClient()

  const [gridState, setGridState] = useState<Square[]>(() =>
    Array.from({ length: gridSize }, (_, i) => ({
      id: i, // Add an id for key prop if needed
      revealed: false,
      imageId: 0, // Default imageId
      revealedBy: ZERO_ADDRESS,
    })),
  )
  const [pendingRevealIndex, setPendingRevealIndex] = useState<number | null>(
    null,
  )
  const [loadingGrid, setLoadingGrid] = useState(true) // Start with loading true
  const [isLocalMinting, setIsLocalMinting] = useState(false)
  const [isGlobalMinting, setIsGlobalMinting] = useState(false)
  const [prizePool, setPrizePool] = useState<string>("0.0")
  const [isBoardFull, setIsBoardFull] = useState<boolean>(false)
  const [winAmount, setWinAmount] = useState<string>("0")
  const [winningLine, setWinningLine] = useState<number[] | null>(null) // Added state for winning line
  const [costRefreshTrigger, setCostRefreshTrigger] = useState(0)
  const [mintingWallet, setMintingWallet] = useState<string | null>(null)
  const [isTwitterConnected, setIsTwitterConnected] = useState(false)
  const [isUserAllowed, setIsUserAllowed] = useState(false) // Default to false until checked
  const [error, setError] = useState<string | null>(null)
  const [showWinNotification, setShowWinNotification] = useState(false)
  const [lastRevealedSquareIndex, setLastRevealedSquareIndex] = useState<
    number | null
  >(null)

  const resetMintingState = useCallback(async () => {
    setIsLocalMinting(false)
    // Global minting state reset is handled by Supabase subscription or direct update
    // If this specific user was minting, ensure their local state is clear.
    if (address && mintingWallet === address) {
      try {
        await supabase
          .from("minting_state")
          .update({
            is_minting: false,
            updated_at: new Date().toISOString(),
            wallet_address: null, // Clear the wallet address
          })
          .eq("id", 1)
      } catch (error) {
        console.error("Error resetting global minting state for user:", error)
      }
    }
    setMintingWallet(null) // Clear local minting wallet
    setWinningLine(null) // Reset winning line on minting state reset (usually after win)
  }, [address, mintingWallet])

  const fetchGrid = useCallback(async () => {
    if (!publicClient) return
    setLoadingGrid(true)
    try {
      const result = await publicClient.multicall({
        contracts: Array.from({ length: gridSize }, (_, i) => ({
          address: GAME_MANAGER_ADDRESS as `0x${string}`,
          abi: gameManagerABI as Abi,
          functionName: "grid",
          args: [BigInt(i)], // Ensure index is BigInt if contract expects uint
        })),
      })

      const newGrid = result.map((res, i) => {
        if (res.status === "success") {
          const [revealed, imageIdBigInt, revealedBy] = res.result as [
            boolean,
            bigint,
            `0x${string}`,
          ]
          return { id: i, revealed, imageId: Number(imageIdBigInt), revealedBy }
        }
        return { id: i, revealed: false, imageId: 0, revealedBy: ZERO_ADDRESS }
      })

      // Only update if fundamentally different to avoid unnecessary re-renders
      if (
        !isEqual(
          newGrid.map((s) => ({ r: s.revealed, i: s.imageId })),
          gridState.map((s) => ({ r: s.revealed, i: s.imageId })),
        )
      ) {
        setGridState(newGrid)
      }
    } catch (error) {
      console.error("Error fetching grid:", error)
      setError("Failed to load game grid. Please refresh.")
    } finally {
      setLoadingGrid(false)
    }
  }, [publicClient, gridSize, gridState]) // Removed gridState from deps to avoid loop if not careful, re-add if needed for specific logic

  const fetchPrizePool = useCallback(async () => {
    if (!publicClient) return
    try {
      const results = await publicClient.multicall({
        contracts: [
          {
            address: GAME_MANAGER_ADDRESS,
            abi: gameManagerABI as Abi,
            functionName: "prizePool",
          },
          {
            address: GAME_MANAGER_ADDRESS,
            abi: gameManagerABI as Abi,
            functionName: "isBoardFull",
          },
        ],
      })
      const [prizeResult, boardFullResult] = results
      if (prizeResult.status === "success")
        setPrizePool(formatEther(prizeResult.result as bigint))
      if (boardFullResult.status === "success")
        setIsBoardFull(boardFullResult.result as boolean)
    } catch (error) {
      console.error("Error fetching prize pool data:", error)
    }
  }, [publicClient])

  const updateGlobalMintingState = async (isMintingNewState: boolean) => {
    try {
      const walletToStore = isMintingNewState ? address : null
      const { error: dbError } = await supabase.from("minting_state").upsert(
        {
          id: 1,
          is_minting: isMintingNewState,
          updated_at: new Date().toISOString(),
          wallet_address: walletToStore,
        },
        { onConflict: "id" },
      )
      if (dbError) throw dbError
    } catch (error) {
      console.error("Error updating global minting state:", error)
    }
  }

  const validateSquareClick = (index: number) => {
    if (gridState[index]?.revealed) {
      console.error("Square already revealed!")
      throw new Error("Square already revealed")
    }
    if (isGlobalMinting && mintingWallet !== address) {
      // Allow if current user is the one minting
      console.error("Another player is currently making a move. Please wait.")
      throw new Error("Another player is minting")
    }
    if (isLocalMinting) {
      // Already processing a local click
      console.info("Your previous move is still processing.")
      throw new Error("Local move processing")
    }
  }

  const fetchRevealRequirements = async (userAddress: `0x${string}`) => {
    if (!publicClient) throw new Error("Public client not available")
    const [cost, nonce, currentPrizePool] = await Promise.all([
      publicClient.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI as Abi,
        functionName: "getRevealCost",
        args: [userAddress],
      }),
      publicClient.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI as Abi,
        functionName: "nonces",
        args: [userAddress],
      }),
      publicClient.readContract({
        address: GAME_MANAGER_ADDRESS,
        abi: gameManagerABI as Abi,
        functionName: "prizePool",
      }),
    ])
    return {
      cost: cost as bigint,
      nonce: nonce as bigint,
      prizePoolBeforeReveal: currentPrizePool as bigint,
    }
  }

  const fetchSignature = async (
    userAddress: string,
    nonce: bigint,
    chainId: number,
  ) => {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/sign-twitter-connection`, // Ensure this endpoint is correct for reveal signatures
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({
          walletAddress: userAddress,
          chainId,
          nonce: nonce.toString(),
        }),
      },
    )
    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || "Failed to fetch signature")
    }
    const { signature } = await response.json()
    if (!signature) throw new Error("Signature missing from response")
    return signature as `0x${string}`
  }

  const executeRevealTransaction = async (
    index: number,
    cost: bigint,
    signature: `0x${string}`,
  ) => {
    if (!walletClient || !address || !publicClient)
      throw new Error("Wallet not connected or client not available")

    const gasEstimate = await publicClient.estimateContractGas({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI as Abi,
      functionName: "revealSquare",
      args: [BigInt(index), signature],
      value: cost,
      account: address,
    })

    return walletClient.writeContract({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI as Abi,
      functionName: "revealSquare",
      args: [BigInt(index), signature],
      value: cost,
      gas: gasEstimate + gasEstimate / BigInt(10), // Add 10% buffer
    })
  }

  const handleSquareClick = useCallback(
    async (index: number) => {
      if (!walletClient || !publicClient || !address || !isUserAllowed) {
        if (!isUserAllowed)
          toast.error("Not authorized or Twitter not connected.")
        toast.info("Please wait for the current action to complete.")
        return
      }
      setError(null) // Clear previous errors
      setPendingRevealIndex(index)
      setIsLocalMinting(true) // Local optimistic update
      await updateGlobalMintingState(true) // Update global state

      try {
        validateSquareClick(index) // This will throw if invalid
        const { cost, nonce, prizePoolBeforeReveal } =
          await fetchRevealRequirements(address)
        const chainId = publicClient.chain?.id
        if (!chainId) throw new Error("Chain ID not available")
        const signature = await fetchSignature(address, nonce, chainId)
        const txHash = await executeRevealTransaction(index, cost, signature)

        toast.loading("Revealing square... Transaction pending.", {
          id: `reveal-${index}`,
        })
        const receipt = await publicClient.waitForTransactionReceipt({
          hash: txHash,
        })

        if (receipt.status === "success") {
          toast.success("Square revealed successfully!", {
            id: `reveal-${index}`,
          })
          setLastRevealedSquareIndex(index) // Set for win check
          await fetchGrid() // Fetch updated grid state
          // Prize pool and win check will be handled by useEffect reacting to gridState
        } else {
          toast.error("Reveal transaction failed.", { id: `reveal-${index}` })
          throw new Error("Reveal transaction failed")
        }
      } catch (err: any) {
        console.error("Error revealing square:", err)
        const message =
          err.shortMessage ||
          err.message ||
          "An unexpected error occurred during reveal."
        toast.error(message, { id: `reveal-${index}` })
        setError(message)
        setPendingRevealIndex(null) // Clear pending on error
        setIsLocalMinting(false)
        await updateGlobalMintingState(false) // Revert global state on error
      }
      // `finally` block for resetting states is removed as it's handled by useEffect on gridState change
    },
    [
      walletClient,
      publicClient,
      address,
      isUserAllowed,
      gridState,
      isGlobalMinting,
      mintingWallet,
    ],
  )

  // Effect to check for win and update prize pool after gridState changes (e.g., after fetchGrid)
  useEffect(() => {
    if (loadingGrid || !publicClient) return // Don't run if loading or no client

    const processGridUpdate = async () => {
      if (lastRevealedSquareIndex !== null) {
        const { isWin, winningLine: detectedWinningLine } = checkWinCondition(
          gridState,
          gridSize,
          GRID_WIDTH,
          lastRevealedSquareIndex,
        )

        const oldPrizePool = Number.parseFloat(prizePool) || 0 // Store current prize pool before fetching new one
        await fetchPrizePool() // Fetch the latest prize pool and board full status

        if (isWin) {
          console.log("Win detected by client-side check!", detectedWinningLine)
          setWinningLine(detectedWinningLine)
          // Determine win amount. If contract resets pool, this logic is fine.
          // Otherwise, winAmount might need to come from contract event.
          const currentPrizePoolBigInt = (await publicClient.readContract({
            address: GAME_MANAGER_ADDRESS,
            abi: gameManagerABI as Abi,
            functionName: "prizePool",
          })) as bigint

          if (oldPrizePool > 0 && currentPrizePoolBigInt === BigInt(0)) {
            // Prize pool was emptied
            setWinAmount(oldPrizePool.toString()) // The amount won was the entire pool before it reset
          } else {
            // If pool didn't empty, but a line was made, this needs clarification on how win amount is set
            // For now, if a line is made, we assume the contract handles the win amount.
            // If not, this needs to be derived differently.
            // We might need to read a specific "lastWinAmount" from contract or event.
            // For now, if client detects win but pool not empty, show a generic win.
            setWinAmount("Significant") // Placeholder if pool not empty but line made
          }
          // onWinSequenceComplete in ThreeJsGame will trigger setShowWinNotification
        }
      }
      // Reset minting states after processing the reveal
      if (pendingRevealIndex !== null) {
        // If a reveal was pending
        setIsLocalMinting(false)
        await updateGlobalMintingState(false)
        setPendingRevealIndex(null)
      }
    }

    processGridUpdate()
  }, [
    gridState,
    lastRevealedSquareIndex,
    loadingGrid,
    fetchPrizePool,
    publicClient,
    prizePool,
  ]) // Added prizePool to deps

  const checkTwitterConnection = useDebouncedCallback(async () => {
    if (!address) {
      setIsTwitterConnected(false)
      setIsUserAllowed(false)
      return
    }
    try {
      const { connected, isAllowed } = await checkTwitterAuth(address)
      setIsTwitterConnected(connected)
      setIsUserAllowed(isAllowed ?? false)
      if (!connected) toast.info("Connect Twitter/X to play.")
      else if (!isAllowed) toast.error("Account not authorized for gameplay.")
    } catch (error) {
      console.error("Error checking Twitter connection:", error)
      setIsTwitterConnected(false)
      setIsUserAllowed(false)
    }
  }, 300)

  const combinedMintingState = useMemo(
    () => isLocalMinting || (isGlobalMinting && mintingWallet !== address), // Global minting blocks if it's not the current user
    [isLocalMinting, isGlobalMinting, mintingWallet, address],
  )

  // Effect for Supabase real-time subscription and contract event watching
  useEffect(() => {
    if (!publicClient) return
    checkTwitterConnection() // Initial check

    const checkInitialMintingState = async () => {
      try {
        const { data } = await supabase
          .from("minting_state")
          .select("is_minting, wallet_address")
          .eq("id", 1)
          .single()
        if (data) {
          setIsGlobalMinting(data.is_minting)
          setMintingWallet(data.wallet_address)
        }
      } catch (error) {
        console.error("Error fetching initial minting state:", error)
      }
    }
    checkInitialMintingState()

    const mintingStateSubscription = supabase
      .channel("minting_state_changes")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "minting_state",
          filter: "id=eq.1",
        },
        (payload) => {
          const { is_minting, wallet_address } = payload.new as {
            is_minting: boolean
            wallet_address: string | null
          }
          setIsGlobalMinting(is_minting)
          setMintingWallet(wallet_address)
          if (is_minting && wallet_address !== address) {
            toast.info("Another player is making a move...")
          }
          // If global minting stopped, and it wasn't our local minting that stopped it, refresh grid.
          if (!is_minting && !isLocalMinting) {
            fetchGrid()
          }
        },
      )
      .subscribe()

    const gridRefreshInterval = setInterval(() => {
      if (publicClient && !isLocalMinting && !isGlobalMinting) {
        fetchGrid()
        fetchPrizePool() // Also refresh prize pool periodically
      }
    }, 20000) // Increased interval slightly

    const unwatchSquareRevealed = publicClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI as Abi,
      eventName: "SquareRevealed",
      onLogs: (logs: any) => {
        console.log("SquareRevealed event:", logs)
        // const revealedBy = logs[0]?.args?.revealedBy;
        // const idx = Number(logs[0]?.args?.index);
        // if (revealedBy !== address || idx !== pendingRevealIndex) { // If event is for another user or not the one we are waiting for
        fetchGrid() // Refresh grid for any reveal
        // }
        fetchPrizePool() // Always refresh prize pool
        setCostRefreshTrigger((prev) => prev + 1)
      },
      pollingInterval: CONTRACT_POLL_INTERVAL,
    })

    const unwatchWin = publicClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI as Abi,
      eventName: "Win",
      onLogs: (logs: any) => {
        console.log("Win event:", logs)
        const winner = logs[0]?.args?.winner
        const amount = logs[0]?.args?.amount
        if (winner === address) {
          setWinAmount(formatEther(amount as bigint))
          // setShowWinNotification(true); // This will be triggered by ThreeJsGame's onWinSequenceComplete
        }
        fetchGrid() // Board might reset or change
        fetchPrizePool()
        setWinningLine(null) // Clear winning line after a win event is processed
      },
      pollingInterval: CONTRACT_POLL_INTERVAL,
    })

    const unwatchBoardReset = publicClient.watchContractEvent({
      address: GAME_MANAGER_ADDRESS,
      abi: gameManagerABI as Abi,
      eventName: "BoardReset",
      onLogs: () => {
        console.log("BoardReset event received")
        toast.info("Board has been reset!")
        fetchGrid()
        fetchPrizePool()
        setWinAmount("0")
        setWinningLine(null)
        setShowWinNotification(false)
      },
      pollingInterval: CONTRACT_POLL_INTERVAL,
    })

    return () => {
      supabase.removeChannel(mintingStateSubscription)
      clearInterval(gridRefreshInterval)
      unwatchSquareRevealed()
      unwatchWin()
      unwatchBoardReset()
    }
  }, [
    publicClient,
    address,
    fetchGrid,
    fetchPrizePool,
    isLocalMinting,
    isGlobalMinting,
    checkTwitterConnection,
  ])

  return {
    gridState,
    loadingGrid,
    handleSquareClick,
    pendingRevealIndex,
    isMinting: combinedMintingState, // This is the prop for ThreeJsGame's isInteracting
    mintingWallet,
    winAmount,
    winningLine, // Expose winningLine
    prizePool,
    isBoardFull,
    costRefreshTrigger,
    fetchGrid, // Expose if GameBoard needs to manually refresh
    fetchPrizePool, // Expose if GameBoard needs to manually refresh
    resetMintingState,
    showWinNotification,
    setShowWinNotification,
    isTwitterConnected,
    isUserAllowed,
    checkTwitterConnection, // Expose for manual re-check if needed
    error,
  }
}
