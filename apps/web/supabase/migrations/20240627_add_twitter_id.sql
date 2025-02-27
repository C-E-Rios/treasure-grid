-- Add twitter_id column to active_sessions table
ALTER TABLE public.active_sessions ADD COLUMN IF NOT EXISTS twitter_id TEXT;

-- Create an index on twitter_id for faster lookups
CREATE INDEX IF NOT EXISTS idx_active_sessions_twitter_id ON public.active_sessions (twitter_id);

-- Create an index on wallet_address for faster lookups
CREATE INDEX IF NOT EXISTS idx_active_sessions_wallet_address ON public.active_sessions (wallet_address);

-- Add a comment to the table
COMMENT ON TABLE public.active_sessions IS 'Stores connections between wallet addresses and Twitter/X accounts'; 