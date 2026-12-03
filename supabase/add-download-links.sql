-- Stores up to two named download destinations for each hack.
-- Run this migration before using the new download fields in the admin panel.
ALTER TABLE public.hacks
  ADD COLUMN IF NOT EXISTS download_links jsonb NOT NULL DEFAULT '[]'::jsonb;
