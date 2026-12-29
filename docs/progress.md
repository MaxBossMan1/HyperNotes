# Development handoff

**Next** — Await merge approval for [HN-02](tasks.md). For HN-03, provision the disposable browser owner in the test database before testing real note writes.

**Done** — HN-02 adds password sign-in for the provisioned owner, protected workspace routes and sign-out. Supabase migrations protect projects, notes and tasks with ownership policies and same-owner relationships. The README documents local provisioning and hosted Auth settings.

**Verification** — Clean npm install, lint, strict TypeScript, 9 Vitest tests and the production build passed. Local PostgreSQL 17 passed all 68 policy assertions, including denial of non-owner access to legacy rows. Local GoTrue rejected public signup, and Playwright passed 20 cases across development and production at 390 × 844 and 1440 × 900. This includes sign-out, session persistence, second-user denial and keyboard navigation.

**Cloud limitation** — Docker ran out of space starting the full Supabase stack. The checks used the official PostgreSQL 17 Alpine image, pgTAP and the GoTrue image selected by the Supabase CLI. Browser checks exercised GoTrue through a loopback forwarding server. SQL checks ran directly against Postgres. Hosted CI with the complete stack remains unverified.

**Later dependencies** — Physical Pixel and Windows checks remain part of HN-08. Drive access remains unverified.
