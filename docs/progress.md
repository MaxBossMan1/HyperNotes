# Development handoff

**Next** — [HN-02, Private workspace](tasks.md). Check for a compatible container runtime for local Supabase.

**Done** — HN-01 ships a charcoal Home with Inbox, Today and Projects. Development shows labeled boat and shopping examples. Production shows empty states. The GitHub Actions workflow runs lint, type checking, unit tests, a production build and browser smoke tests.

**Verification** — Fresh `npm ci`, lint, strict TypeScript, 9 Vitest tests and the production build passed. All 8 Playwright cases passed across development and production at 390 and 1440 px. Keyboard navigation and horizontal overflow were checked on all four routes. The cloud blocked the Playwright download, so the local runs used the installed Chromium. Hosted CI and physical Pixel and Windows checks are pending.

**Later dependencies** — Physical device verification belongs to HN-08. Drive access remains unverified.

**Review** — Replaced missing Home arrow glyphs with SVG. Inspected all eight development renders. See [review instructions](review.md) for future handoffs.
