// @ts-nocheck

import { serve } from "https://deno.land/std@0.131.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { ethers } from "https://esm.sh/ethers@5.7.2"

// CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "http://localhost:3000", // Adjust for production later
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

const supabaseUrl = Deno.env.get("SUPABASE_URL")!
const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY")!
const supabase = createClient(supabaseUrl, supabaseKey)

const PRIVATE_KEY = Deno.env.get("SIGNER_PRIVATE_KEY")!
const wallet = new ethers.Wallet(PRIVATE_KEY)

serve(async (req) => {
  // Handle CORS preflight OPTIONS request
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders,
    })
  }

  try {
    const { walletAddress, chainId, nonce } = await req.json()

    if (!walletAddress || !chainId || nonce === undefined) {
      return new Response(
        JSON.stringify({ error: "Missing walletAddress, chainId, or nonce" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        },
      )
    }

    // Check Twitter connection in active_sessions
    const { data, error } = await supabase
      .from("active_sessions")
      .select("x_handle")
      .eq("wallet_address", walletAddress)
      .single()

    if (error || !data?.x_handle) {
      return new Response(JSON.stringify({ error: "Twitter not connected" }), {
        status: 403,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      })
    }

    // Create message hash (nonce can be string or number)
    const messageHash = ethers.utils.solidityKeccak256(
      ["address", "uint256", "uint256"],
      [walletAddress, nonce, chainId],
    )

    // Sign the message
    const signature = await wallet.signMessage(
      ethers.utils.arrayify(messageHash),
    )

    return new Response(JSON.stringify({ signature }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    })
  } catch (error) {
    console.error("Error in edge function:", error)
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    })
  }
})
