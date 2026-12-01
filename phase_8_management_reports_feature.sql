-- =============================================
-- PHASE 8: Feature Flags for Management Reports
-- Purpose: Keep management reports hidden unless explicitly enabled per account
-- Safety: Additive only. Default is disabled.
-- =============================================

BEGIN;

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS features JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN organizations.features IS
  'Per-organization feature flags, e.g. {"management_reports": true}';

COMMIT;

-- =============================================
-- Enable examples
-- =============================================

-- Enable management reports for one laundry organization:
-- UPDATE organizations
-- SET features = jsonb_set(features, '{management_reports}', 'true'::jsonb, true)
-- WHERE slug = 'your-laundry-slug';

-- Disable management reports for one laundry organization:
-- UPDATE organizations
-- SET features = jsonb_set(features, '{management_reports}', 'false'::jsonb, true)
-- WHERE slug = 'your-laundry-slug';

-- Legacy hotel/branch accounts do not have an organizations row.
-- Enable them from Supabase Auth user metadata by adding:
-- {
--   "branch": "اسم الفرع",
--   "features": {
--     "management_reports": true
--   }
-- }
