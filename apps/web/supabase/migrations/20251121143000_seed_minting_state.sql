-- Insert initial row for minting_state
INSERT INTO public.minting_state (id, is_minting, updated_at, wallet_address)
VALUES (1, false, timezone('utc'::text, now()), null)
ON CONFLICT (id) DO NOTHING;
