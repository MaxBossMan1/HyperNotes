# HyperNotes
A private notebook for everyday tasks and projects. Start with the [product brief and milestones](docs/plan.md) and [architecture and validation plan](docs/architecture.md).

For development, read the [handoff](docs/progress.md), [v0.1 checklist](docs/tasks.md) and [decision log](docs/decisions.md). See [agent instructions](AGENTS.md) for verification and handoff conventions.

## Development

Use the Node.js 24 LTS version pinned in `.nvmrc`. If you use nvm, run
`nvm install` and `nvm use` from the repository root.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the locked dependencies |
| `npm run dev` | Start the development server on port 3000 |
| `npm run lint` | Check the code with ESLint |
| `npm run typecheck` | Generate route types and check strict TypeScript |
| `npm test` | Run the Vitest unit suite |
| `npm run build` | Build for production |
| `npm start` | Serve the production build |
| `npx playwright install chromium` | Install the browser for smoke tests |
| `npm run supabase -- start` | Start local Supabase and apply migrations |
| `npm run test:db` | Run access-policy tests against local Postgres |
| `npm run test:e2e` | Test local Auth and the production build at 390 and 1440 px |

## Private workspace setup

1. Start Docker and run `npm run supabase -- start`. The locked CLI starts
   local Auth and Postgres and applies the migrations. Use
   `npm run supabase -- status` for the local API URL and publishable key.
2. Open the Studio URL from `status` and use **Authentication → Users →
   Add user** to create and confirm one email-and-password account. Copy
   that user's UUID and register it in Postgres as described below.
3. Copy `.env.example` to `.env.local`. Set `SUPABASE_URL` and
   `SUPABASE_PUBLISHABLE_KEY` from the local stack and `HYPERNOTES_OWNER_ID`
   to the account UUID. Keep the service role key out of the app environment.
4. Start Next.js and open `http://localhost:3000`. Sign in as the provisioned
   owner. Development shows labeled synthetic examples. Production shows
   empty workspace views once signed in.

For a hosted deployment, apply the tracked migrations, disable new user
signups and anonymous sign-ins in Supabase Auth, and enable email sign-in.
Provision and confirm the owner in **Authentication → Users** and register the same UUID in Postgres. Set the
three app environment variables and use HTTPS. If the owner loses access,
recover the existing account in the Auth dashboard to keep its UUID and
workspace ownership.

### Register the database owner

After applying both migrations, run this once in the trusted Supabase SQL
editor, replacing the placeholder with the confirmed account UUID used for
`HYPERNOTES_OWNER_ID`.

```sql
insert into hypernotes_private.workspace_owner (user_id)
values ('<owner-uuid>');
```

For an existing installation, use the original owner's UUID. Until registration,
Auth can sign in but workspace reads return no rows and inserts are denied.
A second registration fails. Check the existing UUID in the SQL editor before
retrying. Keep `hypernotes_private` outside the API's exposed schemas.
The owner record prevents accidental deletion of the registered Auth account.

## Acceptance checks

Start local Supabase, then run `npm run test:db` for direct Postgres tests
under anonymous and authenticated roles. Build before running
`npm run test:e2e`. The browser runner checks that Auth rejects public signup,
creates two disposable local accounts, and removes them after Playwright
exits. It uses the local publishable key and supplies the owner UUID to the
test app. Browser fixtures exercise Auth and navigation only. The SQL tests
register a temporary owner inside a rolled-back transaction. No hosted Supabase credentials are needed.

Use `E2E_MODE=development npm run test:e2e` on macOS or Linux, or set
`$env:E2E_MODE = "development"` before running `npm run test:e2e` in PowerShell
to verify the development fixtures. Playwright manages its own Next.js server.
On Linux, install Chromium system dependencies with
`npx playwright install --with-deps chromium` if they are missing.
If the browser download is unavailable, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE`
to the absolute path of an installed Chromium binary.

### Reviewing UI changes

Each browser suite writes desktop and mobile PNGs for Home, Inbox, Today and
Projects under `test-results/`. The next suite replaces these files. GitHub
Actions retains the development renders in the `development-previews` artifact
for seven days. See the [review workflow](docs/review.md).
