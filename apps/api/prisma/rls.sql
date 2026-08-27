-- Optional second-layer tenant isolation (run manually after migrate).
-- Application queries must still filter by agency_id / workspace_id.

ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Workspace" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Post" ENABLE ROW LEVEL SECURITY;

-- Example policy pattern (set app.agency_id via SET LOCAL in middleware if adopting RLS fully):
-- CREATE POLICY agency_isolation ON "Workspace"
--   USING (agency_id = current_setting('app.agency_id', true));
