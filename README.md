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
| `npm run test:e2e` | Test the production build at 390 and 1440 px |

Open `http://localhost:3000` after starting the app. Development shows labeled
synthetic examples. The production build opens to an empty workspace. No
credentials or external services are needed.

Build before running the production smoke tests. To run them against the
development server and verify the fixtures, use `E2E_MODE=development npm run test:e2e`
on macOS or Linux, or set `$env:E2E_MODE = "development"` before running
`npm run test:e2e` in PowerShell. Playwright starts and stops its own server.
On Linux, install Chromium system dependencies with
`npx playwright install --with-deps chromium` if they are missing.
If the browser download is unavailable, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE`
to the absolute path of an installed Chromium binary.

### Reviewing UI changes

Each browser suite writes desktop and mobile PNGs for Home, Inbox, Today and
Projects under `test-results/`. The next suite replaces these files. GitHub
Actions retains the development renders in the `development-previews` artifact
for seven days. See the [review workflow](docs/review.md).
