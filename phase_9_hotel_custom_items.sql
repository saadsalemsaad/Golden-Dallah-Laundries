-- =============================================
-- PHASE 9: Hotel Custom Items
-- Purpose: Let HOTEL branch accounts add their own items (أصناف) from the dashboard.
--          Laundry organizations (organizations.type = 'laundry') are NOT allowed.
-- Safety: Additive only - new table, no changes to existing tables/data.
--         Custom items reuse prices.item_id and record_items.item_id (TEXT).
-- Transaction: All changes wrapped in a single transaction for atomic rollback
-- =============================================

BEGIN;

CREATE TABLE IF NOT EXISTS custom_items (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch     TEXT NOT NULL,
  item_id    TEXT NOT NULL,
  ar         TEXT NOT NULL CHECK (length(btrim(ar)) > 0),
  en         TEXT,
  sec        INT  NOT NULL DEFAULT 3 CHECK (sec IN (1, 2, 3)),
  active     BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (branch, item_id)
);

CREATE INDEX IF NOT EXISTS custom_items_branch_idx ON custom_items (branch);

ALTER TABLE custom_items ENABLE ROW LEVEL SECURITY;

-- Helper: true when the current user is an active member of a LAUNDRY organization.
CREATE OR REPLACE FUNCTION is_laundry_org_member()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM memberships m
    JOIN organizations o ON o.id = m.organization_id
    WHERE m.user_id = auth.uid()
      AND m.status = 'active'
      AND o.type = 'laundry'
  );
$$;

REVOKE ALL ON FUNCTION is_laundry_org_member() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_laundry_org_member() TO authenticated;

DROP POLICY IF EXISTS "custom_items_hotel_select" ON custom_items;
DROP POLICY IF EXISTS "custom_items_hotel_insert" ON custom_items;
DROP POLICY IF EXISTS "custom_items_hotel_update" ON custom_items;

-- Hotel branch users only: branch must match JWT branch AND user is not a laundry org member.
CREATE POLICY "custom_items_hotel_select" ON custom_items
  FOR SELECT TO authenticated
  USING (
    branch = auth.jwt() -> 'user_metadata' ->> 'branch'
    AND NOT is_laundry_org_member()
  );

CREATE POLICY "custom_items_hotel_insert" ON custom_items
  FOR INSERT TO authenticated
  WITH CHECK (
    branch = auth.jwt() -> 'user_metadata' ->> 'branch'
    AND NOT is_laundry_org_member()
  );

-- Update is used for soft-delete (active = false) so history keeps item names.
CREATE POLICY "custom_items_hotel_update" ON custom_items
  FOR UPDATE TO authenticated
  USING (
    branch = auth.jwt() -> 'user_metadata' ->> 'branch'
    AND NOT is_laundry_org_member()
  )
  WITH CHECK (
    branch = auth.jwt() -> 'user_metadata' ->> 'branch'
    AND NOT is_laundry_org_member()
  );

-- No DELETE policy on purpose: items are archived, never hard-deleted.

COMMIT;

-- =============================================
-- END OF PHASE 9
-- =============================================
