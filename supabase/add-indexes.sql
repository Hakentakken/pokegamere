-- Add indexes to reduce Disk IO on Supabase free tier
-- These indexes query columns used frequently in filters, joins, and order-by
-- Running these will help reduce full table scans and lower Disk IO budget usage

-- Index 1: hacks.base_game - used for filtering by base game (HackDetail related hacks, Admin filters)
CREATE INDEX IF NOT EXISTS idx_hacks_base_game ON hacks(base_game);

-- Index 2: hacks.created_at - used for ordering by created_at descending (Home latest hacks, Admin listing)
-- This is a common pattern: .order('created_at', { ascending: false })
-- Adding DESC allows PostgreSQL to use the index directly for DESC queries
CREATE INDEX IF NOT EXISTS idx_hacks_created_at_desc ON hacks(created_at DESC);

-- Index 3: hacks.status - used for filtering by status (Admin status filter, potential Home filters)
CREATE INDEX IF NOT EXISTS idx_hacks_status ON hacks(status);

-- Index 4: hacks (id) - ensure primary index is optimal; id should already be PK
-- No-op if id is already the primary key

-- Verification query to confirm indexes are used:
-- SELECT indexname, tablename, indexdef FROM pg_indexes WHERE tablename = 'hacks';

-- Note: Adding indexes does cost some IO on write operations (INSERT/UPDATE/DELETE),
-- but the reduction in read IO (full table scans) far outweighs the write cost for
-- a site that reads hacks much more frequently than it writes them.
-- These indexes are especially important for the FREE tier where IO budget is limited.