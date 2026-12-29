# Development handoff

**Next** — HN-03 merged. Follow the [local coordinator handoff](coordinator.md) for Windows setup and Antigravity evaluation before HN-04.

**Done** — HN-03 adds plain paragraph notes with optional projects, Inbox, search, archive and restore. Stale saves preserve the saved version and let the owner inspect it and keep their draft as a copy. Sign-in and browser fixtures use the Postgres owner registry.

**Verification** — Clean install, ESLint, strict TypeScript, 9 Vitest tests and the Webpack production build passed. PostgreSQL 17 passed all 81 policy assertions. A legacy migration check confirmed search backfill for paragraph notes and preservation of unsupported documents. Playwright passed the two-context note workflow at 390 × 844 and 1440 × 900, with screenshots of the changed routes and key states.

**Cloud limitation** — Docker exhausted its disk quota on the full Supabase stack. Local verification used PostgreSQL 17, pgTAP, GoTrue and PostgREST over loopback. Turbopack could not bind its local worker, so the production build used Webpack.

**Later dependencies** — Physical Pixel and Windows checks remain part of HN-08. Drive access remains unverified.
