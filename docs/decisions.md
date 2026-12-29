# Decision log

## Product choices

- Everyday capture works without a project. Engineering and video workflows extend the same notebook.
- A charcoal dashboard supports configurable widgets and accents. Block editing includes Markdown shortcuts. Device reminders take priority over calendar integration.
- AI may classify and summarize after opt-in. Task creation and project changes require approval. Budget reporting covers app API spending separately from the owner's coding subscription.

## Implementation defaults

- Start with a responsive Next.js PWA and npm to share UI and tests across Windows and Android. Revisit native Android after device tests expose a concrete limitation.
- Use managed Supabase for identity and relational data so capture works away from home. Validate locally before provisioning paid resources.
- Evaluate Drive for reference media in v0.2. Access, OAuth behavior and upload recovery remain unverified. Keep raw editing footage outside HyperNotes.
- Start with explicit online saves and revision checks. Defer background transfers until offline recovery is tested.

- HN-01 uses Node.js 24 LTS, Tailwind CSS and a lockfile for repeatable setup. Keep synthetic examples in development so production starts with empty states. Playwright checks Chromium at both target widths.

- HN-02 uses password sign-in for one provisioned Supabase Auth UUID, server-only session handling, and owner-scoped Postgres policies. The task and note foreign keys include the owner UUID so links cannot cross workspaces. Deleting a project or source note clears the optional link and retains the dependent row.

- HN-03 keeps note IDs stable when assigning projects or changing archive state. The editor submits its loaded revision with each save, and the database update matches that revision atomically. Conflicts show the current saved version and let the owner save their draft under a new ID.
- Use the same Postgres owner registry to admit owner sessions and enforce row policies. Browser tests provision a disposable Auth user in that registry and unregister it before cleanup.

Append a short reason and affected task when changing a decision.
- HN-02 requires the same UUID in server configuration and the private singleton database registration. Restrictive policies deny access without registration and prevent other accounts from using even their own legacy rows. Apply both checks to future workspace tables.
- HN-04 stores the owner's validated IANA time zone in `public.workspace_preferences` under both row-owner and provisioned-owner restrictive policies, falling back to `UTC` when unset. Today lists incomplete tasks due on or before the local calendar date in that saved time zone ordered overdue first, while `/tasks` provides the full open (dated and undated) and completed task list.
- `E2E_SUPABASE_WORKDIR` targets a separate disposable Supabase CLI stack for acceptance runs, and `E2E_MODE=development` builds into `.next/e2e-dev` so browser checks never disturb an active daily workspace or dev server.
- HN-05 writes `version: 2` note documents supporting `paragraph`, `heading` (`level` 1–3), `bullet_item`, `numbered_item`, `checkbox`, and rectangular `table` (`headers` and `rows`) blocks with stable UUIDs, while `readDocument` continues accepting `version: 1` paragraph documents and fails closed on unknown versions or block types without overwriting stored notes. Editor paste handling reads and sanitizes `text/plain` only so HTML clipboard payloads never execute or inject DOM nodes.
- HN-06 uses Today-first Home. Lead with overdue tasks followed by tasks due today, including standalone and project-linked tasks. Put Recent notes and Projects beside Today on desktop and below it on mobile. Keep Capture in the mobile bottom navigation and available with every widget hidden.
- HN-06 extends `public.workspace_preferences` with validated `accent_color` (`teal`, `cyan`, `amber`, `coral`, `violet`), `widget_order` (exact permutations of `today`, `recent_notes`, `projects`), and `hidden_widgets` subsets under existing row-owner and provisioned-owner restrictive RLS policies. Partial column updates preserve the owner's saved `time_zone` when updating dashboard layout or accent preferences and vice versa, falling back to `teal` Today-first defaults when unset.
- HN-06 project cards display an optional owner-uploaded cover. Store the resized preview on the owner-protected project row and serve it on demand. Original photo attachments and Drive integration remain separate roadmap work.
- HN-07 uses versioned JSON backups (`format: "hypernotes.backup"`, `version: 1`) excluding credentials, session tokens, `owner_id`, and owner-registration data, alongside human-readable Markdown export. Restore runs via `public.restore_workspace_backup(jsonb)` (`security invoker`, `set search_path = ''`) with a per-owner `pg_advisory_xact_lock`, strict empty-workspace check, format/field/limit/cover validation, and transactional rollback so invalid backups, failed writes, or concurrent restores cannot leave partial data or overwrite existing records. Restored records preserve IDs, relationships, cover photos, block order, archive/completion state, due dates, and dashboard preferences under the authenticated destination owner.
- HN-08 ships a minimal installable PWA via `app/manifest.ts` (`/manifest.webmanifest`), charcoal-and-teal PNG icons (`192×192`, `512×512`, `512×512` maskable, and `180×180` Apple touch icon under `public/icons/`), and `themeColor`/`appleWebApp` metadata in `app/layout.tsx`, with `display: "standalone"` and `start_url: "/"`. No service worker is registered in v0.1 so writes stay strictly online-only and private notes, photos, and exports are never cached in browser service-worker storage. `proxy.ts` leaves `/manifest.webmanifest` and `/icons/*` public so signed-out browsers can install the app while preserving `Cache-Control: private, no-store` and `/sign-in` redirects on every workspace route.
