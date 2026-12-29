# HyperNotes local coordinator handoff

**First Windows session** — Set up and verify local development, then assess Antigravity integration. Stop before starting HN-04. Return a short readiness report, any blockers and a recommended workflow. Keep the existing roadmap.

## Where we left off

GitHub main includes HN-01 (foundation), HN-02 (private workspace) and HN-03 (notes and projects) through `da2a527`. The owner approved all three. Read [agent instructions](../AGENTS.md), [progress](progress.md) and the current [task](tasks.md). Use the [plan](plan.md), [architecture](architecture.md) and [decision log](decisions.md) for details as needed.

Cloud review passed lint, type checking, the production build, 9 unit tests, 81 SQL assertions and 22 browser cases. Two browser contexts preserved conflicting edits via Save draft as copy. Cloud storage constraints required PostgreSQL 17, GoTrue and PostgREST with a local forwarding server. Verify the standard Supabase stack on Windows separately. Hosted CI and physical device checks remain unconfirmed. Git transfers source and migrations only. Local databases, secrets and running services need separate setup.

## First local session

1. Check the repository path, branch, worktree and remote before updating. Preserve local changes. Verify main includes the handoff. Inspect installed Git, the Node version pinned in .nvmrc, npm, Docker Desktop with Linux containers, free disk and browser prerequisites. Use the locked Supabase CLI through npm.
2. Follow the [README](../README.md). Run npm ci, lint, typecheck, unit tests and the production build. Start local Supabase and check migrations. Install Playwright Chromium if needed.
3. **Test before registering a permanent owner.** Use a disposable local stack with an empty owner registry for npm run test:db, npm run test:e2e and npm run test:e2e:notes. Also run the development browser suite per the README and clear E2E_MODE afterward. If a workspace already exists, isolate tests in a separate disposable stack. Never clear a real owner record or reset personal data for testing.
4. For daily use, provision a confirmed account and register its UUID in both the private database table and .env.local per the README. Keep public signup disabled. Keep credentials out of Git, prompts and screenshots. Start npm run dev, verify sign-in and save/reload a synthetic note. Offer a live preview. Record repeatable startup steps and distinguish real device checks from browser emulation.

## Coordinate work efficiently

Codex coordinates planning, review and integration. Prefer Astra Low for planning, Sol Low for routine work and Sol Medium for larger changes when available. Use focused checks and short summaries. These are preferences, with no assumed quota savings.

Google Antigravity desktop is installed. Inspect the installed version and official documentation for supported CLI, MCP or agent delegation, authentication and billing. Verify whether the existing entitlement covers the proposed workflow. An MCP connection alone does not establish delegation or billing coverage. Do not enable paid APIs, share session tokens or install an extra IDE just for discovery.

If delegation is unavailable, give the owner a paste-ready worker assignment with the task ID, branch, acceptance checks and expected renders. Use one writer per checkout. Keep [AGENTS.md](../AGENTS.md) authoritative across tools. Review the result in Codex after the worker stops.

## Feature and design workflow

- Follow [review.md](review.md). Work on a feature branch from current main. Report the hash, checks, limitations and local versus pushed status. Verify authorized pushes before switching sessions. Merge only after explicit owner approval.
- Automatically show actual Playwright renders at 1440 × 900 and 390 × 844 for UI changes. Include key states and before/after comparisons for major changes. Keep generated images out of Git.
- After local setup and the owner's go-ahead, HN-04 covers standalone and note-linked tasks, due dates, Today and cross-device completion. Test midnight boundaries. HN-05 adds block editing.
- Before HN-06 implementation, show two mockup directions, task-focused and project-focused, each on desktop and mobile with identical sample data. Wait for the owner's choice. Retain charcoal and teal. Address unused desktop space and explore a collapsible sidebar, flexible widgets, mobile bottom navigation and quick capture.

## Product constraints

Everyday lists must work without projects. Use an RC boat build for realistic examples. Future workflows cover Fusion, Elegoo Slicer, print revisions and Premiere footage references. Raw video stays outside the app. Prioritize device reminders over calendar integration.

Windows is the development machine and Android the capture target. Neither home computer should be required for remote access. Consider optional GPU transcription and mini PC backups later. Validate private Google Drive access and resumable uploads before relying on it. Prefer zero fixed costs and plan around $20/month for app services. Track AI usage separately from coding subscriptions. Preserve originals and manual edits. AI may organize notes after opt-in. Creating tasks or changing projects requires approval.
