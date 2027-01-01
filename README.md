# Project Assignment Tracker

A shared board with teams, deadlines, priorities, assignees and activity history. See the [review and implementation status](docs/PROJECT_REVIEW.md) for findings, verification and remaining release checks.

## Local sample workspace

Requires Node.js 24 and npm. Run from the repository root.

```sh
npm ci
npm run dev:local
```

Open http://127.0.0.1:5174. This development entry point uses an in-memory database and sample accounts. Data resets when the process stops. It requires no hosted credentials and sends no email. After signing out, open /preview/start to enter again.

## Hosted configuration

Copy backend/.env.example and frontend/.env.example to .env files in their respective directories, preserving existing settings. Never commit credentials.

Set backend DATABASE_URL to the Neon database connection string and NEON_AUTH_URL to its Auth endpoint. Set frontend VITE_NEON_AUTH_URL to the same endpoint. Enable Auth on that branch before applying migrations because app tables reference neon_auth.user. Configure email delivery, enabled sign-in providers and allowed frontend origins in the provider.

Keep VITE_API_URL=/api for local development. Backend FRONTEND_URL must match the frontend origin, usually http://localhost:5173. Optional backend DATABASE_URL_UNPOOLED supplies the direct migration connection.

```sh
npm run check:setup
npm run db:migrate
```

Apply committed migrations to an isolated branch first and verify the live checks in the review before updating a shared environment. Use db:generate when developing schema changes. Start each app in its own terminal.

```sh
npm run dev:backend
npm run dev:frontend
```

For deployment, serve the frontend build with a fallback to index.html and route /api to the backend, or configure an explicit API origin and matching backend CORS origin. Only frontend VITE_ settings enter the browser bundle. /health reports process health and /ready checks database readiness.

## Using the workspace

- Create or select a team in the header. Owners can change its name and time zone in settings.
- Use Add assignment and enter a title and deadline. People are optional. More details contains start date, priority, optional workstreams and notes. Owners and managers edit assignments. Members have read access.
- Search, filter by status, priority and person, select My work, and switch grid or list views. Dates use the team's calendar time zone. Export current results as CSV.
- Archive assignments before permanent deletion. Open the archive to restore them. Activity records changes.
- Manage names for work allocation through People. Open Team settings for Members & permissions and team preferences. Owners can link an account to a person for My work and transfer ownership. More actions contains archive, CSV export and backup import.
- Create an invitation for a specific email and share its link manually. Links expire after seven days and can be revoked. Acceptance requires the invited signed-in email. Invitation emails are not sent by this app.
- Import older entries through the import banner or a JSON backup. Original browser data is retained. Stable import identifiers make retries safe after an interrupted response.

An older editor displays the latest saved version and preserves the draft for review before retrying. API edits require the current revision.

## API conventions

All /api routes require a Neon Auth bearer token. Team routes enforce membership and role checks.

| Resource | Operations |
| --- | --- |
| /api/me | Read profile and team membership |
| /api/teams | List or create teams |
| /api/teams/:teamId | Owner updates or deletes team |
| /api/teams/:teamId/people | List assignees, owner or manager adds a name |
| /api/teams/:teamId/members | List account access or add an existing account |
| /api/teams/:teamId/invitations | Create and list invitations |
| /api/teams/invitations/:id/accept | Accept an email-bound invitation |
| /api/teams/:teamId/transfer | Owner transfers ownership |
| /api/teams/:teamId/assignments | List or create assignments |
| /api/teams/:teamId/assignments/:id | Update or delete an archived assignment |

Assignment list filters include status=open|overdue|completed, personId=<uuid> and archived=true. Unsupported filters return 400. Updates and deletion require an If-Match header containing the quoted revision number. Missing revisions return 428 and stale revisions return 409. Optional sourceKey makes creation idempotent within a team.

## Development checks

```sh
npm test
npm run lint --workspace frontend
npm run build
```

Tests cover calendar behavior, validation, isolated SQL migrations, roles, concurrent edits, imports, archives, invitations and ownership preservation. Browser checks and their limits are recorded in the review.

This checkout is configured locally for a separate Neon test project. See the [live verification record](docs/NEON_LIVE_VERIFICATION.md) for completed checks and remaining inbox, Google sign-in and deployment verification. Environment files remain private and are not committed.

The current app uses React, TypeScript, Vite, Express, Drizzle and Neon Postgres. Migrations live in backend/drizzle. The original standalone tracker and Docker database are preserved for legacy recovery.

## Documentation

| Document | Purpose |
| --- | --- |
| [Project review](docs/PROJECT_REVIEW.md) | Implementation status, findings and verification boundaries |
| [Neon live verification](docs/NEON_LIVE_VERIFICATION.md) | Hosted database and Auth verification results |
| [Deployment preparation](docs/DEPLOYMENT.md) | Render and environment configuration checklist |
| [Release acceptance](docs/RELEASE_ACCEPTANCE.md) | Evidence required before a public release |

