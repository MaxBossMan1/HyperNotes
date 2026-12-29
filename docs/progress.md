# Development handoff

**Next** — Review [HN-02, Private workspace](tasks.md). After merge approval, move to HN-03 for project-free capture and retrieval.

**Done** — HN-02 adds password sign-in for the provisioned owner, protected workspace routes and sign-out. Supabase migrations protect projects, notes and tasks with ownership policies and same-owner relationships. The README documents local provisioning and hosted Auth settings.

**Verification** — Clean npm install, lint, strict TypeScript, 9 Vitest tests and the production build passed. Local PostgreSQL 17 passed all 57 policy assertions. Local GoTrue rejected public signup, and Playwright passed 20 cases across development and production at 390 × 844 and 1440 × 900. This includes sign-out, session persistence, second-user denial and keyboard navigation.

**Cloud limitation** — Docker ran out of space unpacking the full Supabase Postgres image. The checks used the official PostgreSQL 17 Alpine image, pgTAP and the GoTrue image selected by the Supabase CLI. CI uses the standard local Supabase stack with disposable credentials.

**Later dependencies** — Physical Pixel and Windows checks remain part of HN-08. Drive access remains unverified.
