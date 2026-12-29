# Development handoff

**Next** — HN-05 — Block editor. The owner approved HN-04 and its migration is applied to the daily workspace.

**Done** — HN-04 adds standalone and note-linked tasks with optional projects, due-date editing and clearing, completion and reopening, per-owner saved IANA time zone preferences (`public.workspace_preferences`), the Today view (`/today`, incomplete items due on or before local today, overdue first), the full task list (`/tasks`, including upcoming, undated and completed tasks), Home Today surfacing and linked task panels on `/notes/[id]` and `/projects/[id]`.

**Verification** — ESLint, strict TypeScript (`next typegen && tsc --noEmit`), 15 Vitest unit tests and the standard Turbopack production build passed on Windows with pinned Node 24.22.3. Against a separate disposable Supabase CLI stack (`hypernotes-test`), all four migrations applied cleanly, PostgreSQL 17 passed 106 pgTAP policy and task query assertions, and Playwright Chromium passed 24 browser cases at 390 × 844 and 1440 × 900 (10 production workspace, 10 development workspace, 2 two-context notes regression, and 2 two-context tasks acceptance covering standalone and note-linked tasks, due-date edits and clearing, Today across local midnight, overdue and undated cases, and second-context completion appearing after refresh). The daily Supabase stack, owner registry, running dev server and `.env.local` were left untouched, and the disposable stack was removed with `--no-backup`.

**Later dependencies** — Physical Pixel and Windows device checks remain part of HN-08. Drive access remains unverified.

**Coordinator review** — Fixed draft loss during task-list revalidation. Both Playwright viewports exercised a remote edit, an unrelated completion, stale-save detection and recovery as a copy. Verified both versions after reload. Lint, typecheck, 15 unit tests and production build passed.
