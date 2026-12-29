# HyperNotes development

Follow docs/review.md for feature branches and handoff. For visual changes always include rendered desktop and mobile screenshots without waiting for a request. Keep main unchanged until merge approval.

Start with docs/progress.md and the active item in docs/tasks.md. Read the relevant sections of docs/plan.md and docs/architecture.md before implementation. Use the existing checkout. Keep changes scoped to the active milestone and update the backlog with verified progress.

Preserve project-free notes, original captures and manual edits. Require explicit approval for AI-created tasks and project changes. Never commit credentials, personal recordings or private exports.

When scaffolding, document install, development, test and build commands in README.md. Add CI for type checks, unit tests and production builds. Use synthetic fixtures and mocked providers in CI. Cover offline retries, access isolation and proposal approval in integration tests. Record actual device checks separately from browser simulations.

Before tagging a release, summarize changes, migrations, recovery steps and known limitations. Report checks that were skipped or failed.

For an open-ended continuation, complete the next checklist item. Follow explicit user scope when different. Keep file reads focused and avoid parallel agents unless requested. Run targeted tests while editing and the applicable acceptance checks before handoff. Diagnose failures before retrying. For unresolved issues, record the smallest reproduction and the decision needed.

Update docs/progress.md in place with the next task, completed work, checks and blockers. Tick only verified items in docs/tasks.md and update docs/plan.md when a milestone requirement is met. Record durable changes in docs/decisions.md. Keep summaries brief.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
