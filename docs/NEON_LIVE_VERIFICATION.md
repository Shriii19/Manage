# Neon setup and live verification

Verified on 23 December 2026. The app is connected to the new **Manage app test** project in AWS Singapore on the free plan. Project ID is `shy-violet-55503400` and branch ID is `br-wandering-resonance-bi0y2ddz`. The new project's default branch is named `production`, but it contains only synthetic test accounts and work. The older **Manage** project's production branch was not modified.

## Setup completed

- Created an empty project with Postgres and managed authentication. Other optional services were left off.
- Stored the pooled application connection, direct migration connection and Auth endpoint in ignored local environment files. Credentials are excluded from this report.
- Applied all six committed Drizzle migrations through 0005 successfully.
- Confirmed setup validation, backend health, database readiness and live JWKS discovery.
- Enabled verification codes at sign-up and revocation of sessions after password recovery. Localhost is allowed for development. Google uses the provider's shared development configuration and email uses its shared sender.
- Started the app at http://localhost:5173 and its backend at http://localhost:4000. These local processes must remain running to use the app. The hosted database persists when they stop.

## Live results

The live API run passed 44 checks using four synthetic accounts. Coverage included team creation and settings, time zones, access enforcement, manager and member roles, assignee creation and account linking, unassigned work, required revisions, stale-edit rejection, reviewed retries preserving notes, filtering, completion and reopening, completed imports and duplicate-safe retries, archive and restore, activity, email-bound invitations, invitation consumption and revocation, access removal, ownership transfer and restoration, assignee removal, wrong passwords, sign-out and invalidated sessions.

The recovery run passed six additional checks after enabling verification. New sign-up returns no session before verification, unverified sign-in is blocked, resend and recovery requests are accepted, and invalid verification and password-reset codes are rejected. These checks use synthetic example.com addresses. Acceptance by the provider does not demonstrate delivery to an inbox or successful recovery using a delivered code.

The browser check used the actual frontend, managed Auth and hosted database. Email sign-in opened the workspace, creating an assignment succeeded, and both the session and saved assignment survived a reload. This verifies the SDK's token exchange with the app's backend. The assignment is named **Browser connection verified**.

The local regression suite has 25 tests. Production build and frontend lint checks are recorded separately in the project review. The live API and recovery scripts were temporary test harnesses, not additions to the regression suite or CI.

## Remaining checks

- Complete Google sign-in using the user's account, including the return to the app.
- Use a real inbox to complete verification and password recovery, then confirm existing sessions are revoked.
- Verify public deployment routing, HTTPS, allowed origins and persistent hosting after choosing the app host. Configure production OAuth credentials and email delivery before public release.
- Exercise a hosted backup and restoration procedure and test expected team sizes. These were not covered by the functional tests.

Five synthetic accounts and two test teams remain for inspection. The first test team was created before the test harness's expected non-member response was corrected from 403 to the API's intentional 404. The successful complete run used the second team. Test accounts created before verification was enabled remain unverified and should not be used as real accounts.

The new test project persists and has no automatic deletion configured. It remains subject to the account's plan limits. An initial attempt to create a permanent data-bearing production branch was rejected by automatic approval review. A schema-only temporary branch was then rejected by Neon because the old project has a legacy anonymous role. Creating this separate empty project avoided copying production data.
