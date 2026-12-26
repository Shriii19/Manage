# Manage project review and fix list

## Second usability and workflow pass

Reviewed the board, search and filters, assignment form and details, activity, People, members and invitations, team preferences, archive, CSV export, legacy import and account screens. Corrected outdated labels and made manual invitation delivery explicit. Grouped pending invitations separately from team members, added reload controls for failed activity and membership requests, improved keyboard and outside-click dismissal of the team menu, restored a visible focus destination when opening dialogs, and added reading and empty-file feedback to legacy imports. Password verification guidance now matches the configured code flow. Destructive card actions retain their warning color.

The local browser pass opened People, members and permissions, preferences, assignment details and its history, edit fields, filters, import guidance and archive. Search no-results and Clear filters, return from archive and cancelling an unchanged edit worked. The 25 regression tests, frontend lint and both builds passed during this pass. These checks used temporary sample data. Google sign-in, actual inbox delivery, deployed routing and backup restoration remain subject to the live-check limitations in the linked record below. No production data was changed in this pass.

## Simpler everyday workflow

The next clarity pass shortened the page heading to Assignments, added brief guidance, grouped People under Team settings and added visible Edit, Archive, Restore and Delete labels. Completion controls expose their checked state to assistive technology. Optional workstreams are now labelled Categories. The updated board was checked at 390 px and 320 px without horizontal overflow, and completion plus Undo worked in the local browser preview. Frontend lint and both production builds passed.

The main screen now keeps search visible with All, Today and Done tabs. Upcoming and Overdue are available under More filters, with Upcoming excluding today. Team permissions and team creation are grouped under Team settings. Archive, export and import are grouped under More actions.

The assignment form initially shows title, deadline and optional people. More details holds start date, priority, workstreams, custom tags and notes. Start date defaults to the team's current date and priority defaults to Medium. Workstreams are optional in both the frontend and API. Existing details are preserved when editing with More details collapsed. Completion and reopening offer Undo in the confirmation message.

Verification for this update used local sample data. Saving with only title and deadline, completion and Undo, optional-field disclosure and the 390 px phone layout were checked in the browser. All 25 regression tests, frontend lint and both production builds passed. The hosted account checks listed below remain separate.

## Live connection update

The app is now connected to a separate Neon test project. All six migrations applied successfully, 50 live API and recovery checks passed, and real browser sign-in, saving and reload persistence were verified. Read the [live verification record](NEON_LIVE_VERIFICATION.md) for configuration, test boundaries and the remaining Google, inbox and deployment checks. Earlier references below to missing credentials describe the previous checkout state.

## Implementation update

The required fixes are implemented locally. The original review below remains a historical record of the reproduced issues. Its unchecked reproduction steps do not describe the current implementation status.

| Findings | Changes delivered | Verification |
| --- | --- | --- |
| S1–S3 | Setup check and visible configuration guidance, separate local sample workspace, cleared password state between account screens | Build and browser checks |
| S4 | Verification resend, email code verification, password recovery, session recovery with preserved edits | Browser checks with local identity responses. Live email and Google sign-in remain unverified |
| D1 | Revision checks and conflict review preserve newer work and the editor's draft | SQL API tests and two browser sessions |
| D2–D3 | Stable import identifiers, safe retries and preserved completion state | SQL API tests and interrupted-response browser check |
| D4 | Both historic browser keys and JSON backups supported, originals retained | Import tests. Ambiguous historic assignee names require manual review using the diagnostic SQL |
| T1–T2 | Separate assignees and team access, roles, account links, email-bound expiring invitation links, corrected API guide | Role and invitation tests, browser access checks |
| T3 | Ownership transfer and database protection against an ownerless team | Isolated SQL tests. Hosted account deletion remains a live check |
| W1–W6 | Unassigned creation, inline assignees, draft confirmation, hidden-result action, independent loading, optional storage handling, focus and validation improvements | Browser workflows, frontend checks |
| W7–W8 | Shared team calendar and configurable time zone, corrected legacy dates and delete confirmation | Date and API tests |
| U1–U4 | Compact responsive board, clearer labels and detail dates, accessible colors and controls, long-label wrapping | Eight widths from 320 to 1366 px. No horizontal page overflow. Axe found no violations on board, drawer or account screen |

The final local suite passes 25 tests, comprising 12 frontend and 13 backend tests. Frontend lint and both production builds pass. Browser checks also covered archive and restore, CSV export, invitation revocation, lost import responses and sign-out. These browser checks use temporary local fixtures and do not establish hosted interoperability or complete assistive-technology coverage.

At 390 px the first assignment begins about 417 px down the page, compared with 1,177 px in the original review. Current screenshots are available for [desktop](review/desktop-after.png) and [phone](review/phone-after.png).

The local preview at http://127.0.0.1:5174 uses temporary sample data that resets when the process stops. Follow the updated [setup guide](../README.md) for hosted use. This checkout has no configured database or Auth URLs. No live database changes or emails were sent. Apply committed migrations through 0005 to an isolated hosted branch and complete the live checks below before release. Invitation delivery currently requires sharing a link manually.

Reminders, comments, recurring work, calendar views, large-team pagination, production monitoring and a hosted backup restoration exercise remain follow-up work. They have not been represented as completed features.

## Original review

Reviewed on 16 December 2026 at commit `d42649f`. This review covers the React workspace, Express API, database migrations and older standalone tracker. There are 23 numbered findings across setup, data integrity, team access, workflows and UI. Feature proposals and live checks are listed separately. No application behavior or live data changed during the review.

**Start with reliable startup and safe saves.** An older edit can erase a teammate’s newer note. A retried import can duplicate work, and a completed assignment can come back as unfinished. Resolve these before relying on the tracker for shared work.

| Order | Work | Ready to move on when |
| --- | --- | --- |
| [ ] 1 | Restore a working test environment and sign-in | A clean setup either opens the workspace or explains what is missing. Complete the [live checks](#live-checks-still-needed). |
| [ ] 2 | [Protect saved work](#protect-saved-work) | Two editors and two import attempts cannot silently lose or duplicate work. |
| [ ] 3 | [Make access and assignments clear](#make-access-and-assignments-clear) | People understand who can sign in, who can change work and who is responsible. |
| [ ] 4 | [Fix everyday workflows](#fix-everyday-workflows) | A new team can save its first assignment, find it, and recover from errors without losing a draft. |
| [ ] 5 | [Improve the board](#improve-the-board) | On a phone the first item is visible without scrolling. Essential text passes contrast checks. |
| [ ] 6 | [Prepare for release](#prepare-for-release) | Repeat the checks on a disposable deployed team and add automated coverage for the failure cases. |

## What was checked

| Section | Observed result |
| --- | --- |
| Build and checks | Node 24.19.0, npm 11.17.0. `npm test` passed 7 frontend and 4 backend tests. `npm run lint --workspace frontend` and `npm run build` succeeded. Vite warned about a 506.95 kB JS chunk, 136.24 kB compressed. |
| Startup and routing | With the local settings as found, the built site was blank and the API exited. With local test configuration, the server returned 200 for health, 401 for a missing session token and 404 for a missing route. The configured browser origin was accepted. |
| Account | Tested demo autofill, password visibility, failed and successful email sign-in, sign-up verification notice, simulated Google failure, sign-out and recovery after a simulated expired token. All identity responses were local fixtures. |
| First use and teams | Created teams, switched teams, refreshed the chosen team, deleted the active team and returned to the other one. Tested adding, duplicate detection, removal and reassignment effects. |
| Roles | Checked owner, manager, member and unrelated-account API behavior. Verified owner-only settings, manager editing and member read-only controls in Chrome. Owners could rename teams through the API. |
| Assignments | Created with multiple people, deduplicated tags, edited, cleared people, completed, reopened, cancelled deletion, confirmed deletion and checked reloads. Removing a person kept the other assignees and left work intact. |
| Board | Checked search, combined status, person and priority filters, no results, reset, four sort orders, grid and list. With three items, one in each status, progress displayed 33%. |
| Failure handling | Tested profile retry, assignment retry, failed completion, failed deletion, unavailable team preferences and saving an expired session draft again. Escape returned focus to the drawer opener. |
| Layout and accessibility | Chrome 158, 16 viewport widths from 320 to 1440 CSS pixels, both board layouts. Ran axe on sign-in, a populated board and the create drawer. These checks do not cover all assistive technology. |
| API and storage | Checked 57 HTTP outcomes against the Express routers, including validation, team roles, filters, cross-team assignment rejection, multiple assignees, updates and deletion. Ran the three committed SQL migrations in sequence, including a pre-migration fixture. |
| Old tracker and import | Created and completed an entry in the original tracker and reloaded it. Tested React imports with valid, invalid, completed and retried entries. |

**Test boundary.** The temporary harness used the built React client, local identity responses and signing keys, Express routes, Drizzle with an in-memory PGlite database, and a minimal stand-in for `neon_auth.user`. It used synthetic accounts and teams. The 57 HTTP observations include reproductions of defects and are separate from the 11 checked-in tests. The browser and API harnesses were one-time checks. The steps below are the repeatable checklist. The live provider, network, hosted schema and deployed app remain unverified.

## Startup and sign-in

- [ ] **S1 · Local blocker — empty settings lead to a blank page.** In this checkout `DATABASE_URL`, `NEON_AUTH_URL` and `VITE_NEON_AUTH_URL` were empty. After a successful build, `npm run start --workspace backend` exited on validation. Chrome reported a missing auth URL and rendered zero children in the app root. The backend validation is useful. Add a root setup check and a visible frontend configuration error before creating the auth client. Verify both empty and valid configurations. Keep the private database URL server-side. See [auth client](../frontend/src/lib/auth-client.ts) and [backend environment](../backend/src/env.ts).
- [ ] **S2 · Before a public release — separate demo access.** The sign-in page always displays the shared demo details. The supplied four-character password cannot be typed through the app’s eight-character sign-up minimum. This does not establish whether a hosted demo account exists. Hide the shortcut by default and enable it only with isolated sample data. Verify a normal build has no demo credentials in the page or bundle.
- [ ] **S3 · Form state — switching modes carries over a visible password.** Select Use demo, reveal the password and switch to Create an account. Chrome retained the value and visible text mode. Clear the password and reset masking whenever the mode changes, including after verification prompts. Clear stale errors on edits or demo fill. See [AuthPage](../frontend/src/auth/AuthPage.tsx).
- [ ] **S4 · Recovery — provide a way back in.** An injected 401 on Save showed “Token expired”. The draft survived and a second manual save worked after the simulated session recovered. A persistent failure has no in-form sign-in action. Offer reauthentication with draft recovery and distinguish a service outage from a signed-out user. Add password reset and verification resend screens. Test cancellation, expired links and successful return to the intended team. See [session gate](../frontend/src/Root.tsx) and [API client](../frontend/src/lib/api.ts).

## Protect saved work

### D1 · High — an older form overwrites newer changes

- [ ] Open the same assignment as owner and manager. Keep the owner’s edit drawer open. Save a new note as manager. Change only priority as owner, save and reload. **Observed** — the priority changed and the manager’s note reverted.
- [ ] Send only changed fields from the [editor](../frontend/src/components/AssignmentForm.tsx). Check a revision atomically on the [update route](../backend/src/routes/assignments.ts), including changes to people. On a stale revision, offer the latest record alongside the draft. Retest different fields and two changes to the same field. Preserve both independent edits or show a conflict before overwriting either.

### D2 · High — retrying an import can create duplicates

- [ ] On a disposable team, import one browser record. Simulate losing the response after the server returns 201. The banner reported zero imported, even though one row existed. Retry and refresh. **Observed** — two copies of the same record.
- [ ] Give each source record a stable import identifier scoped to the destination team. Store that identifier with the assignment under a uniqueness constraint, return the existing row on retries and reconcile the board by ID. Check a lost response, two tabs and interrupted batches. Repeated imports of the same record into the same team must produce one assignment.

### D3 · High — a completed item can silently reopen during import

- [ ] Import a completed entry and fail only its completion update. **Observed** — the banner reported success, the entry left the pending queue, and the stored assignment had no completion timestamp. A genuine create failure did stay pending.
- [ ] Create the imported row and completion state in one transaction, or store the created ID and retry just its missing update. Show partial failures with a per-item reason. Verify completed work stays completed and a retry creates no extra row. See [import logic](../frontend/src/lib/legacy-import.ts) and [banner](../frontend/src/team/LegacyImportBanner.tsx).

### D4 · Migration compatibility — check both historical formats

- [ ] **Original browser tracker.** Serve both versions on the same origin, save a project with notes in the [standalone app](../app.js) and open the React workspace as an owner. No import offer appeared. The original writes `project-assignment-tracker-v1` with `description`. The importer reads `project-assignments-react-v1` with `notes`. Decide whether to support both. If supported, preview the target team and records, map both formats and preserve the backup. Offer a file transfer for different origins. Otherwise document exactly which version is supported.
- [ ] **Existing database records.** The [first people migration](../backend/drizzle/0001_team_people.sql) matches by lowercased display name. In a fixture with three users, two named alike, all three assignment links survived but only two distinct people remained after [the next migration](../backend/drizzle/0002_assignment_people.sql). Check for affected teams before migration. Retain account IDs and distinguish namesakes. Use a reviewed follow-up migration for already migrated teams.

## Make access and assignments clear

- [ ] **T1 · High — “Add member” creates a name only.** Add an account through the members API, then examine the sidebar. Three accounts produced a count of zero until names were added. Adding a name gives no login access or invitation. Removing a name removes assignment links while account access remains independent. Rename the current action **Add person** and the list **Assignees**. Put **Team access** in settings with name, email, role and remove access. Test that assigning work never grants access and that revoking access does what the confirmation promises.
- [ ] **T2 · Fix the API guide.** With one assigned and one unassigned item, both documented `assigneeId=me` and `assigneeId=<uuid>` returned both rows. The implemented `personId=<uuid>` returned one. Member completion returned 403. The [README](../README.md#api) promises assignee completion and omits the people routes. Document the current behavior and reject unsupported filters with a clear 400 or implement agreed compatibility. See [query validation](../backend/src/lib/assignment-validation.ts), [people](../backend/src/routes/people.ts) and [assignments](../backend/src/routes/assignments.ts).
- [ ] **T3 · Ownership continuity.** The API prevents removing or demoting the owner. Deleting a synthetic owner from the underlying auth table left only a manager through the membership cascade. The hosted account-deletion process remains unverified. Provide an ownership transfer or recovery process before enabling account deletion. Verify a team always has a reachable owner. See [tables](../backend/src/db/schema.ts) and [team routes](../backend/src/routes/teams.ts).

| Current capability | Owner | Manager | Member |
| --- | --- | --- | --- |
| Read team work | Yes | Yes | Yes |
| Edit work, complete it, manage named people | Yes | Yes | No |
| Add an existing account through the API | Manager or member | Member only | No |
| Change another non-owner’s role or rename team through the API | Yes | No | No |
| Delete team | Yes | No | No |
| Leave through membership API | No | Yes | Yes |

**Recommended product decision.** Keep assignment names usable without a login. Allow an owner to explicitly link a person to an account, with a clear way to undo the link. Do this before introducing “My work”, personal reminders or assignee completion. Never infer identity from matching display names.

## Fix everyday workflows

| ID | How to reproduce and what happens | Change and retest |
| --- | --- | --- |
| [ ] W1 | Create a team with zero people. Open **Create your first assignment**, type a project name and try to save. The drawer requires someone and blocks access to the sidebar. Closing it loses the draft. Editing and the API already allow zero people. | Allow **Unassigned** at creation and offer inline Add person. Confirm before discarding changed forms. Verify the first assignment can be saved without leaving the drawer. |
| [ ] W2 | Select Completed, then create an open assignment. The success message appears but only completed work stays visible. | Keep the filter, show **View assignment** in the success message and explain when a filter hides the result. Check create, edit and reopen. |
| [ ] W3 | Fail only the assignments request. The [board shows an error while the sidebar still says “Loading your team…”](review/load-error.png) and disables Add member. Retry works. | Track people and assignment requests independently in [App](../frontend/src/App.tsx). Show the successful list immediately and retry only the failed part. |
| [ ] W4 | Make the saved-team preference read throw. A successful profile response still ends at Retry connection. A subsequent storage write can also interrupt switching. | Wrap optional storage reads and writes. Keep the active team in memory when storage is unavailable. Verify load, switch and sign-out in that mode. |
| [ ] W5 | Add a name twice with different capitalization, then press Done. The duplicate warning remains. After successful additions focus moved to the page body. A failed delete warning also remained after Keep assignment. | Clear action-specific messages on cancel. Restore focus once the input is enabled. Repeat entry using only the keyboard. See [TeamBar](../frontend/src/team/TeamBar.tsx). |
| [ ] W6 | Submit a blank-spaces team name or a 61-character tag. Raw validation text appears without naming the field. The form also lacks the API’s 30-tag and 50-person limits. | Validate trimmed input and limits next to each field. Associate errors with the input, focus the first invalid field and keep the draft. Retest at each limit and one beyond it. |
| [ ] W7 | Simulate 01:30 in India on 17 December while the database date is 16 December. A task due on the 16th is overdue in Chrome but included by the API’s open filter. | Define one team calendar and compute both views from it. Test midnight, due today, leap day and completed work. The board currently filters locally. See [date helpers](../frontend/src/lib/assignment-view.ts). |
| [ ] W8 | The original standalone page labels today’s deadline “1 day left”. Deletion there is immediate. The current React workspace uses calendar days and confirmation. | Clearly label the older entry point as historical or retire it after migration. If it stays supported, align its date and delete behavior. |

## Improve the board

Current screenshots with sample data · [Desktop](review/desktop.png) · [390 px phone](review/phone.png) · [Long team name](review/long-name.png)

| ID | Evidence | Proposed acceptance check |
| --- | --- | --- |
| [ ] U1 | With three items and three people, the first assignment started 701 px down at 1440 px wide, 965 px at 768 and 1,177 px at 390. Status controls repeat in navigation, overview cards and tabs. | Use one status strip with counts, a compact progress summary and a collapsible people panel. At 390 × 844 and 1366 × 768 show the first assignment title, deadline and action on the first screen. |
| [ ] U2 | Axe flagged insufficient text contrast on 4 sign-in elements, 45 populated-board elements and 16 drawer elements. These are occurrences, including repeated labels. Examples include status, priority, helper text and Complete. The home link also had a visible-label mismatch. | Darken text on pale backgrounds, enlarge small labels and tap areas, make the decorative brand mark silent, and rerun axe plus keyboard and screen-reader checks. Keep visible words alongside status colors. |
| [ ] U3 | A valid, unbroken 120-character team name exceeded its breadcrumb width by 381 px at 390 px. The workspace clipped it. At 320 px the normal header also exceeded its content width by 8 px. | Let long labels wrap, let the create action move onto a new line and verify both layouts at 320, 390, 768 and 1440 px with long names. |
| [ ] U4 | “Your assignments” currently includes all team work. “Open” says “Not yet completed” but excludes overdue work. The start date is only a tooltip on the card deadline. | Use **Team assignments**, label the open bucket **On track** or explain it, and expose a tap-accessible detail view with both dates. Show filtered count above the results and move long notes into details. |

Keep the current green palette, search, grid/list choice, confirmation dialog and clear empty states. Consolidate competing styles in [App.css](../frontend/src/App.css) and [auth.css](../frontend/src/auth/auth.css) as each area is changed. Reuse one confirmation pattern for person, assignment and team removal. Say how many items will be affected and whether access changes.

## Prepare for release

### Features in priority order

1. **Essential for shared work.** Account recovery, explicit team access and roles, owner transfer, team rename, reliable edits and imports, and an assignment history showing who changed what and when. The API already supports rename and adding existing accounts. Invitations to new users need a separate pending and acceptance flow.
2. **Next for daily use.** Due today, due this week and unassigned views, a quick refresh or last-updated indicator, remembered layout and sort, an archive or restore window for deletion, and CSV export of the filtered list. Add a personal view only after account links exist.
3. **After testing with a team.** Opt-in reminders, comments, checklists, recurring work and a calendar. Add project grouping only if one project regularly has several assignments. Avoid putting all of these controls on every card.

### Engineering checks

- [ ] Add automated tests for the two-editor case, response loss, completion failure, role boundaries, first assignment, timezone boundaries and mobile overflow. Keep the current unit tests as the fast first step. Run test, build and frontend lint in continuous integration.
- [ ] Make the root setup guide authoritative. The [frontend guide](../frontend/README.md) is starter text and the [Docker schema](../database/schema.sql) does not model the current app. Identify the supported entry point, migration process and production routing for `/api`. The [Vite proxy](../frontend/vite.config.ts) is configured for development.
- [ ] Verify production readiness separately from process health. The current [health handler](../backend/src/server.ts) returns a static OK without checking the database. Add readiness monitoring, useful error reporting without private data and a tested restore procedure.
- [ ] Measure initial load and a large team before tuning. The current board fetches every assignment with its notes and filters in the browser. Consider loading the workspace after sign-in and introducing server pagination with correct team totals only if measurements justify it.

### Live checks still needed

Use an isolated environment with test accounts. Do not run destructive checks against working teams.

- [ ] Set the backend database and auth URLs and the matching frontend auth URL. Verify a fresh database with the existing migrations and a test upgrade with older assignments.
- [ ] Verify real email registration, inbox verification, email sign-in, Google redirect and return, session renewal, sign-out across tabs and the demo account only if enabled.
- [ ] Check the deployed frontend’s API routing, allowed origin and persisted records after restart. Verify two real accounts observe the correct team access after a role change or removal.
- [ ] Check Safari on iOS, Android Chrome, Firefox, keyboard-only use, screen-reader output and 200% zoom. Test slow or lost connectivity during create, update and import.
- [ ] Record a test result and commit beside each completed item. Re-run `npm test`, `npm run lint --workspace frontend` and `npm run build` after each fix.
