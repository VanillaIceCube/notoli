# Changelog

All notable changes to this project are documented in this file.

## 2026-12-31

### Changed

- The activity log stays open and shows compact, grouped edits by default. Expand individual rows to see short changes inline. Title and description edits each have their own lined bubble, like comments. In Settings, you can choose to open tasks on Comments or turn off compact actions and grouping.

## 2026-12-30

### Fixed

- Moving lists or tasks several times in quick succession keeps the latest order on screen. If a save fails, you can drag again from the last saved order.

### Changed

- The sign-in page now places the email and password fields directly on the yellow notebook page, with more room for each entry.
- Every task now belongs to one list and gets its board access from that list. Previously unlisted tasks appear in **Recovered tasks** on their board. For tasks in several lists, the earliest surviving placement wins.
- Create tasks in a list on the web, through the API or with the connector. Only empty lists can be deleted. You can hide a populated list and keep its tasks.
- Reordering a long board or list now saves positions in batches, reducing database writes.

## 2026-12-25

### Fixed

- The board drawer keeps its bottom divider visible when Board is collapsed or a long list scrolls. The Board row sits closer to the header.

## 2026-12-24

### Added

- Pull requests now show independent build results and a Clerk Kent review of linked issues, PR details, documentation and changelogs.

### Changed

- The [setup guide](docs/SETUP.md#agent-switches) lists the shared switch, model and reasoning effort for issue and security alert triage.
- Operators can track OpenAI usage separately for PR reviews, issue triage and security triage. Configure `CLERK_KENT_REVIEW_OPENAI_API_KEY` for reviews and `ROBOCOP_TRIAGE_OPENAI_API_KEY` for alerts.

## 2026-12-22

### Fixed

- The maintenance guide now links to Agent Hub’s AI review instructions for inspecting evidence and previewing verdicts.

### Changed

- Disabled PR reviews now skip all three reviewers and model calls. Enabled reviews publish directly. CI gates and Dependabot approval requirements still apply.
- Dependabot Policy now listens for the renamed CI orchestrator. The previous CI title is retired.

## 2026-12-21

### Changed

- All three PR reviewers now wait for the same CI checks and receive the same scan reports. AI triage and review jobs share repository read permissions.
- Use `cd-deploy.yml` and `cd-record-deployment.yml` for releases. CI and scheduled CodeQL scans now use Infrastructure’s `gate-codeql.yml`.
- Clerk Kent’s issue workflow adds opened and reopened issues to JudeVerse even when AI triage is off. Use `triage-issues.yml` for manual retries.
- PR reviewers can read CI logs and artifacts through Agent Hub. CI sends lint and test results directly and leaves log collection to the shared reviewer tools.

## 2026-12-19

### Added

- Choose Reorder in a board’s menu to arrange your drawer. The board list stays visible as the drag handles appear. Each drop saves your personal order in this browser, including shared boards.

### Fixed

- Starting a new board while Reorder loads keeps the draft focused and cancels the pending reorder.
- Browser Back reveals the previous page even when navigation or Settings was open. Returning from a note or list through its header no longer duplicates the previous page, even when the list URL ends in a slash.
- At the top of a task list, pull down on a task title, checkbox or the line between tasks to refresh. Slow pulls and pulls that start slightly diagonally keep working when Chrome takes over scrolling. In Descriptive Tasks, a tap on the title still opens the note.
- Marking a notification read or unread in Django admin now updates its read time just as REST and MCP do.
- Board and list renames keep your draft if someone else saved first. Remove checks for changes to the board or list and its contents before deleting anything.
- If another tab or collaborator changes a task, Notoli keeps your draft visible and prevents you from overwriting the newer version.
- If a task changes while its menu is open, Remove now warns you and refreshes the list without deleting the task.

### Changed

- The board drawer has a close button, aligned icons and larger, separate targets for opening a board and using its menu. Selecting a long board name keeps the heading on one line and the rows in place. The full name stays visible in its row.
- Board and list edits require `expected_updated_at` through REST and MCP. REST deletions and membership replacements also check the reviewed `revision`.
- Task edits through the API and MCP require the reviewed task's `updated_at` as `expected_updated_at`.
- Task deletion through the API requires `expected_updated_at` in the query string.

## 2026-12-16

### Added

- AppSnackbar accepts an optional action button, such as Undo.

### Fixed

- Add list and Add task now have equal space above and below the text on desktop and mobile, with the same tap areas.

### Changed

- The feedback confirmation now uses the app’s colors and keeps View issue within reach on narrow screens.
- The selection slides between General, Bug and Feature in Send feedback. With reduced motion enabled, it changes immediately.
- The notebook grows or shrinks when moving between boards, lists and notes. With reduced motion enabled, it resizes immediately.
- Obi-Wan receives the vulnerability and malware results when reviewing Dependabot lockfile updates.
- On phones, Connected Apps shows Revoke below the client ID so long app names have the full row.
- Links on sign-in and account forms have a larger tap area.
- Settings and Send feedback use the same header spacing and icon treatment.
- Notoli confirms when you hide or delete a list, delete a task, or change board access. Board errors appear once in the drawer.
- If removing a collaborator fails, retry from their row without losing your invitation draft.
- Boards, lists and notes show ruled loading rows. Failed title and comment edits can be retried beside the draft. Sharing keeps roles beside names, and account forms use inset fields with consistent underlines.
- The board selector stays the same width while editing. Empty and new rows have margin icons, and list numbers stay visible when renaming.
- Loading and error messages sit on the page under their headings. Task activity has a connecting line, and failed title edits keep the message beside the draft.
- Board selection and recovery happen in the drawer. Board, list and task headers show a single left-aligned title. The task title stays inside the notebook margin while editing.
- Boards now show numbered lists on ruled paper. Sharing and account forms use the same notebook styling.

### Fixed

- Opening Connected Apps from a list clears the board name from the header and updates the browser tab.
- The Notoli logo and name align vertically in the board header and on account forms.
- Screen readers can find board and sharing confirmations while the drawer or dialog stays open. Keyboard users can dismiss each message without closing the panel.
- Long list names wrap on phones. Retry a failed board or list load in place without losing the rows already on screen.

### Removed

- Reopening Send feedback no longer shows View last issue. View issue remains in the confirmation after posting.
- The frontend lint tools now resolve `minimatch` 11.0.10 without a temporary npm override.

## 2026-12-15

### Changed

- Unread notifications now highlight the entire row, including the action button. Dividers separate errors and individual notifications, and a spinner shows which action is pending.
- Retry a failed board lookup from Home. Sharing errors stay beside the invite field and preserve your entry.
- Retry a failed notification action or a Connected apps load in place. After posting feedback, reopen **Send feedback** to find the last issue. Account actions now use **Sign in**, **Create account** and **Sign out**.

- The [backend setup guide](backend/README.md) now starts Uvicorn from the repository root. Shared tests check REST, MCP discovery and proxy trust with the connector enabled and disabled.

## 2026-12-14

### Added

- Each GitHub workflow has a matching test directly in [`.github/tests/`](.github/tests/). The [test command](docs/ARCHITECTURE.md#repository-root-and-github) runs them alongside Infrastructure’s shared CI checks.

### Changed

- Use [agent switches](docs/SETUP.md#agent-switches) for PR review publishing and triage. Public posting now uses `DJANGO_PUBLIC_FEEDBACK_ENABLED` in GitHub Actions and Django.
- [Contributor guidance](AGENTS.md#simplify-the-change) now calls for updating callers together and letting outdated callers fail clearly.
- The [workflow guide](docs/WORKFLOWS.md#new-github-issues) explains when Clerk Kent runs and how to finish triage on an existing issue.

## 2026-12-12

### Fixed

- When you expand Board in the navigation drawer, the marker appears beside the current board without sliding past other board names.

### Changed

- Each app or MCP feedback submission opens a GitHub issue and returns its link. Agent Hub handles triage. If a post times out, check GitHub before submitting again. [Release settings](docs/FEEDBACK.md#production-release)
- Connected Apps now shows the full client ID below each app name, with Revoke beside the name so it stays in reach on narrow screens.

## 2026-12-11

### Added

- Open a note from its checklist or share its link. Edit the title and description in place, follow comments and field changes in the activity log, and open Details for the task properties and Ticket Record. Send comments from the lower right of the comment box. Changes to assignee, priority, status and due date show the previous and new values in separate boxes.
- Mark tasks Blocked or Cancelled. Completed tasks now appear as Done. Both Done and Cancelled count as closed.
- Use Notoli MCP to read and post note comments, follow field changes, and set a starting status. Task results link directly to the note, and the Ticket Record includes the board and every attached list.

### Changed

- Choose Very Low, Low, Medium, High or Very High for task priority. New tasks and existing tasks without a priority default to Medium.
- Turn on **Descriptive Tasks** to open notes from task titles or shared links. With it off, tapping a title checks or unchecks the task. Task titles now follow the same hover style as list names, and the note’s back button shows the list you came from.
- The README demo follows two people sharing a packing list, assigning a task and deciding what to buy in the note’s comments.

## 2026-12-09

### Changed

- Release checks allow the shared gateway to serve Sabo on its own network. Application containers stay on their existing networks.
- `DJANGO_FEEDBACK_PUBLIC_ENABLED` now controls public feedback on its own. Background triage remains independent.
- MCP action reviews now describe board and task changes without referring to meal estimates or a food catalog.
- The frontend declares `@mui/utils` directly for its accessible labels.
- Clerk Kent can link Mera Mera no Mi Chest issues to related feedback across JudeVerse applications.

### Removed

- Removed PyYAML from the backend development environment. Infrastructure now checks the Compose network, Nginx headers and Uvicorn flags. Django still tests proxy trust on incoming requests.
- Removed the private feedback submission endpoint. Existing reports and approved handoffs remain available in Django admin. Public GitHub feedback is unchanged.

## 2026-12-06

### Fixed

- On mobile, the list and task overflow buttons and Add New buttons support drawer swipes and pull-to-refresh. Tapping still opens the menu or editor.
- Pull down on a task title or open space to refresh with less travel. The indicator moves without shifting the list, and the dashboard drawer opens with a shorter left swipe.

### Changed

- Notoli feedback keeps its original issue URL when Clerk Kent creates or reuses a shared parent and links confirmed sister issues. Simultaneous reports can create duplicate parents for daily triage to resolve. [Feedback triage](docs/FEEDBACK.md#automatic-triage)

## 2026-12-05

### Added

- Connected MCP clients can open the feedback board and post public GitHub issues with the account owner’s feedback permission.
- Notoli records the outcome of each production promotion in GitHub Deployments, linked to its Actions attempt and image digests. [Deployment records](deploy/README.md#github-deployment-records)

### Fixed

- The summary and original feedback on new Clerk Kent issues wrap to fit the page.
- The pull-to-refresh cue now matches the release threshold on the board and task lists. Existing rows stay visible during a refresh.
- Deployments now restore the host account’s ownership of the uploaded worker directory before validating the release.
- The Python release builder now packages Clerk Kent’s signing key directly. Only the release ID goes to the workflow output.
- Feedback now returns the issue link even if GitHub cannot restore Backlog. Retrying an unchanged report opens the same issue.

### Changed

- The [contributor guide](AGENTS.md#commit-attribution) credits Codex in commit messages after verifying that OpenAI Codex is the active agent and helped make the changes.
- The drawer follows a leftward swipe on a board or task list before opening or sliding back on release. Swiping right closes it and preserves the current view and scroll position.
- The board drawer now marks the current board with bold text and a slim bar that slides between boards. With reduced motion enabled, the bar moves instantly.
- Clerk Kent now links to the parent issue below the submission details. Standalone feedback gets no extra line, and triage no longer posts a separate comment.
- New feedback issues show “PC” instead of “Computer” in the browser and device line.
- Release checks now compare shared deployment files with Infrastructure's `main`. The app manifest no longer needs a commit update. [Release checks](deploy/README.md#release-checks)
- Public feedback returns its GitHub link immediately. A Django worker handles classification and retries. Production pauses the worker before backing up SQLite and checks for missing credentials before stopping the app. [Feedback setup](docs/FEEDBACK.md#production-release)
- Feedback routes, serializers and intake tests now live in the feedback app. The MCP feedback tools and their transport test live with the other connector tools. [Backend architecture](docs/ARCHITECTURE.md#backend)
- The feedback form shows characters remaining below Description starting at 1,500 of 2,000 characters.
- The drawer feedback icon uses the same charcoal outline color as Settings.
- Clerk Kent classifies each feedback issue and links it to the best matching open ticket when one covers the same work. A standalone report also receives a Type, Priority, Domain and Size.
- Django controls MCP discovery for the browser. Changing the backend setting takes effect on page reload without rebuilding the frontend. The local Docker example lists editable settings.
- Configuration reviews now trace environment variables to their readers and check that documented overrides take effect. [Contributor guide](AGENTS.md#simplify-the-change)

## 2026-12-04

### Added

- New and reopened issues enter the JudeVerse project through Infrastructure’s reusable Triage Project workflow. [Project intake setup](https://github.com/VanillaIceCube/infrastructure/blob/main/docs/SETUP.md#judeverse-project-intake)
- Send feedback opens a centered dialog on desktop and phone with the cream fields and charcoal outlines used in Descriptive Tasks. Every option in the Feedback Type menu shares the fields’ pale yellow background. Users can choose General Feedback, Bug Report, or Feature Request. A note below Description links to the public Feedback Board on GitHub. Signed-in users can post feedback, open their issue and retry a failed submission with their draft intact. Historical private reports remain available to authorized staff.

## 2026-12-03

### Fixed

- Long client IDs wrap on the Connected Apps page so the Revoke button stays visible on phones. Connection and approval screens have a main content landmark and a page heading.

### Changed

- Board links in the drawer can open in another tab and identify the current board even when a list is open. Unread notifications include an “Unread” label beside the message.

## 2026-12-02

### Added

- The README includes the shared packing-list demo and illustrated walkthroughs of task details, board activity, and ChatGPT task search.

### Fixed

- Updated the frontend lint tools’ locked minimatch dependency to 11.0.10 to address the open pattern-matching advisories.

## 2026-12-01

### Added

- A phone browser test checks that tapping outside the Calendar keeps the editor open and preserves its date.

### Fixed

- The notification action sits beside the button that opens the message, giving each control its own keyboard focus target.

### Changed

- Each notification has a separate action to mark it as read. Once read, its trash button deletes it from the panel.
- The frontend test guide clarifies coverage for theme, stylesheet, and test-helper code.
- Settings now uses the shared dialog. Notoli’s task preferences and board and list visibility controls live in `components/app/AppSettings.jsx` and `VisibilitySettings.jsx`.
- Frontend tests check unread notification styling through the rendered menu.
- Screen reader users can navigate to the page title on authentication, board and list screens using the level-one heading.

### Removed

- Removed the × button that dismissed an unread notification in one click.

## 2026-11-30

### Added

- Tasks have an optional Low, Medium, or High priority in the app, REST API, and MCP. Task Details pairs Assignee with Priority and Status with Due date.

### Fixed

- Clicking outside the due date calendar keeps Task Details open.
- Changing a preference in Settings now keeps the other controls steady and usable, including while earlier changes are saving.

### Changed

- Ticket Record displays a plain dash (`-`) for missing values.
- Settings uses a bold dialog title, semibold section headings, and medium-weight option labels.
- Task Details uses the shared `Calendar` component with Notoli’s colors on desktop and phone. Pick a month or browse years in a three-by-four grid, then choose a day to set the due date. Today and Clear date are available in the footer.
- Shared board rows and form controls use the Material UI theme. Component-specific styles and tests live beside the components they cover.

### Removed

- Removed `frontend/src/index.css`. The theme owns global styles, and components own their local styles.
- Removed dedicated test-helper and theme suites. The component and startup suites exercise those modules.

## 2026-11-29

### Added

- Tapping a task title crosses it off by default. Tap it again to reopen the task. Turn on **Settings → Views → Descriptive Tasks** to edit the title, description, status, assignee, or due date. The checkbox toggles completion in either view. Expand **Ticket Record** to see the ticket ID, its board and lists, and who created, updated, or closed it and when. It expands smoothly, or instantly with reduced motion. REST and MCP return the last editor.
- Search task text and descriptions, filter by creator or by creation, update, and completion dates, and sort by last update in REST and MCP task listings.
- Hide boards and lists from their menus, or manage your personal visibility switches in Settings. Use the back arrow to return to Settings. The web app and MCP share these preferences.

- Save your preferred auto-hide timing in Settings. It defaults to Off and follows your Notoli account across devices.
- Read or change the same preference through MCP by granting your connection the settings permission.
- Completed tasks fade out at the selected time as the list closes the gap. Turning auto-hide off brings them back to their original positions.
- Document when to use Context7 and how to set up Playwright MCP for local browser checks. [Contributor guide](AGENTS.md) · [Playwright MCP setup](docs/SETUP.md#playwright-mcp)

### Fixed

- Align the header title and navigation controls with the sides of the board and list cards.
- Settings smoothly resizes as you move between views and switches instantly when reduced motion is enabled.
- Hiding a board turns all its list switches off. Showing it again restores each list’s saved choice.
- Show account Settings in the navigation drawer only while signed in.

### Changed

- Settings groups Views and Visibility in warm yellow panels with matching switches and menus. The auto-hide label stays on one line on phones.
- REST and MCP task listings now show open tasks and tasks updated in the past 24 hours by default. Callers can also request only open tasks, only completed tasks, or the full history.

## 2026-11-28

### Added

- Map repository file placement and document contributor agreements for readable code, focused documentation, ownership and parity across JudeVerse. [Architecture](docs/ARCHITECTURE.md) · [Contributor guide](AGENTS.md)
- Document issue fields, relationships and status changes around a plain description. [Ticket structure](docs/TICKETS.md)
- Diagram GitHub pipelines by trigger and document automation upkeep. [Workflows](docs/WORKFLOWS.md) · [Maintenance](docs/MAINTENANCE.md)
- Document local setup and optional production checks with the DigitalOcean Docker Agent. [Setup](docs/SETUP.md) · [Verification](AGENTS.md#-verification)

### Changed

- Summarize every applicable pull request check in `Required CI` and align the required check list with the other JudeVerse apps. [Branch protection](docs/SETUP.md#main-branch-required-checks)
- Link the workflow guide to the shared CI and manual alert instructions, and fix the reference to the frontend dependency override.
- Use the repository’s `AGENT_HUB_PUBLISH_REVIEWS` setting to control native PR review publication.
- Keep starter-board registration and connector setup in the Notoli guides, with shared account fields and session behavior linked to FullStackTemplate.
- Combine local Docker, production releases, verification and recovery in the [deployment guide](deploy/README.md).

### Removed

- Remove the unused Codex Cloud setup instructions.

## 2026-11-27

### Fixed

- Fix Dependabot policy failures when CodeQL skips an unaffected language.
- Restrict AI review requests to the generated review context and security-alert files.
- Extract the verified Actionlint binary into a fresh runner directory on each install.

### Changed

- Follow the `main` branches of Infrastructure and AgentHub for shared CI updates.
- Call Infrastructure for deterministic CI and Dependabot policy, and AgentHub for reviews and alert triage. Keep the application triggers, production release and test suites here.
- Schedule CodeQL ticket updates at midnight Pacific alongside vulnerability and malware ticket updates. The default-branch CodeQL scan runs independently.

## 2026-11-26

### Changed

- Update the shared release source pin after the Infrastructure history rewrite. Both commits have the same root tree (`dc4f2eea3d0b839a396aaa2cd6a2ab43ff56d10b`). The remote parity check verified the vendored launcher, tests and rendered deployment workflow against the new pin.
- Link RoboCop tickets to their alert-tracking peers and replacements, and support a designated parent issue.
- Track security alerts through their source references and native fields, preserve issue labels, and assign a primary Domain even when alerts span components. Use the GitHub issue closure timestamp for completion.

## 2026-11-25

### Changed

- Track security alerts in native GitHub Issues using RoboCop's existing installation token and repository issue fields. Create remediation tickets as Bug, assign the Domain from affected files, and record relative effort as Size.
- Update CodeQL to 4.39.4, Dependency Review to 5.0.1 and GitHub App token creation to 3.4.0. Restore Dependabot updates for the PyYAML development pin and lock 6.0.4.
- Adopt jest-dom 8. Refresh the Python 3.12 Bookworm image digest, keep future Docker updates on that Python line, and defer TypeScript 7.0.x for ESLint compatibility.
- Retire the old MCP task names, receipt translation and obsolete approval paths. Reject undeclared tool arguments and keep used request IDs reserved.
- Serve the singular board and list routes and return 404 for retired board links. Match the shared CI workflows. Save SQLite and both existing app containers before migrations and stop both services on a failed deployment health check.
- Compare the shared launcher, tests and workflow directly with the Infrastructure commit in `deploy/production/app.json`.
- Rename the GitHub automation guide to `.github/_README.md` so the repository homepage shows the root README.

### Removed

- Remove the unused global Django filter backend and its dependency. Board and list filters are handled by the task views.
- Remove the unused Gunicorn dependency from the backend image. Uvicorn serves both MCP profiles.

## 2026-11-24

### Added

- Run the shared Gitleaks secret scan on pull requests and pass its result to RoboCop.

### Fixed

- Install the hash-pinned uv wheel directly so Python checks can start on hosted Linux runners.
- Supply the legacy malware scanner’s pinned semver dependency and include automation lockfile changes when the PR base predates the scanner migration.
- Pin application deployment parity checks to the Infrastructure commit that supplies the updated workflow template.
- Require the current auto-merge run's pending Dependabot Policy check before enabling native auto-merge.

### Changed

- Organize GitHub automation tests by implementation name and check that each top-level suite has a matching source.
- Allow Dependabot to accept a skipped file-specific check when the changed-file list is empty.
- Use the automation manifest for the CI Node version. A frontend-only manifest edit selects the frontend checks independently of automation tests.
- Standardize GitHub automation programs and tests on JavaScript and move saved test data to `.github/fixtures/`. Use verb-first action and script names with matching entry files and dedicated tests.
- Group GitHub automation by how it runs. Standalone programs live in `.github/scripts/` alongside workflows, reusable actions and tests. Pull-request CI checks the layout.
- Simplify lint, test and security gates, consolidate CodeQL pin validation, and use Dependency Review’s native diagnostics.
- Check changed public npm and PyPI lockfile versions against GitHub and OpenSSF malware advisories before merging.
- Require explicit workflow-level permissions, compare proposed write grants with the exact base commit, and verify them again using reviewed default-branch code.
- Raise existing security groups to at least P1 for unknown source severity.
- Run full CodeQL scans and Dependabot alert tracking daily at midnight Pacific. Track CodeQL alerts after the scheduled scan succeeds.
- Run CodeQL for scoped pull requests, daily full scans, and manual requests, and skip duplicate scans after merges to main.
- Include Dependabot findings of every severity in grouped Project issues. Critical findings raise priority to P0 and high findings to at least P1.
- Limit reviewer lockfile exclusions to the regular frontend npm lockfile, align CodeQL evidence and narrow CI permissions.
- Align test-gate paths, frontend build sequencing, backend test profiles, and automation checks across the app repositories.
- Rename the hot-swap Dockerfiles and their matching ignore files to mirror compose.hotswap.yml.

## 2026-11-23

### Fixed

- Label the OAuth client ID correctly on the Connected Apps consent and approval screens.
- Ignore late authentication responses after leaving the form or changing sessions.
- Share one board list request between the home redirect and board drawer.
- Reject unreviewed gateway network attachments during app release preflight while allowing approved companion routes to be absent; retain app-specific network and trusted-peer checks.
- Explain why failure-reporting stream errors preserve the original release outcome.
- Update the board drawer label immediately when the current board is renamed.

### Changed

- Cancel older CI runs when a new run starts for the same pull request.
- Install the pinned Actionlint release directly in the CI workflow.
- Inline CI validation and reporting in the workflows that use them.
- Remove the automated production promotion comment workflows.
- Remove the generated CI workflow inventory and its architecture drift check.
- Review GitHub Actions write permissions in workflow PRs and remove the separate approval file.
- Save board, list, and item changes even if their activity notification fails.
- Standardize Board, List, and Task naming across the React UI, Django API, and MCP tools. The public API uses task terminology exclusively. Existing MCP approvals and execution receipts remain valid.
- Use “Task” consistently in the checklist labels, empty state, and reorder screen.
- Align the layout of the four authentication forms, give each an accessible name, and report preferred-board loading errors on the home route.

## 2026-11-22

### Changed

- Use `anymail.backends.resend.EmailBackend` directly in the repository Actions `DJANGO_EMAIL_BACKEND` variable.
- Select the verified saved app controller and policy automatically for rollback; preserve their original readiness through recovery and later deployments while retaining explicit database choices and deployment locks.
- Limit production preflight policy to this app's route networks and exact trusted peers; Infrastructure retains full-host topology checks.
- Add readable production release and recovery progress, failing-step context, command exit codes and private-record pointers from the shared engine; preserve transaction order and private subprocess output.
- Put routine production release and recovery steps first in the existing guide; retain detailed setup, migration history, commands, section links and operational prerequisites in the same README.
- Rename local deployment files to `compose.yml`, `compose.hotswap.yml`, `.env.example` and `nginx.conf`; update setup, validation and test references while preserving configuration and runtime behavior.
- Align local Compose descriptions, readable startup-command formatting and environment-example sections across applications; preserve app-specific identities, isolated subnets and MacroMapper AI settings.

### Removed

- Stop recopying retired root-level Compose, proxy, script and environment files into new recovery sets; retain effective runtime, matched previous releases and SQLite recovery data.
- Remove the incoming port-policy fallback for recovered releases without a saved policy; require their checksummed accepted policy instead.
- Remove retired Resend backend-name conversion from Django settings and the shared bundle builder; new production bundles require an explicit maintained Anymail or SMTP backend.
- Remove the unused deployment root hint, repeated frontend build-argument selector and completed parity-checker cleanup migration.

## 2026-11-16

### Fixed

- Guard standalone HTTPS routing for Django admin and DRF static assets so they continue to reach the backend instead of the frontend fallback.
- Keep the production release guide's source pin and canonical links aligned with app configuration, and reject documentation drift during repository validation.
- Remove the retired consumer parity checker only after successful shared-source synchronization; preserve it on failed validation and reject unsafe cleanup paths before writes.
- Clarify missing-only SQLite initialization and file checks before either local Compose profile starts, preserving existing databases.

### Changed

- Require production MCP readiness to verify JSON discovery metadata and the exact app-origin resource-metadata challenge URL, matching the enabled-app release contract.
- Align production Compose layout and operational comments across applications while preserving existing service, network and port behavior.
- Align production app-policy section and array formatting across applications.
- Align production release guides across applications with consistent configuration, authorization, recovery, MCP, maintenance and verification guidance while preserving app-specific policy and onboarding safeguards.
- Default the local MCP example off across all three apps; retain the explicitly enabled production connector.
- Align MCP enablement with the shared environment switch, preserve exact ASGI proxy trust while disabled, and retain explicit application enablement policies.
- Align local deployment profiles across applications: loopback-only ports, private backend networks, exact proxy trust, Uvicorn/Vite reload, matching MCP/browser origins and streaming routes, safe forwarded headers, cache controls and local setup instructions.
- Fold shared release verification and synchronization into the existing bundle builder; keep CI/deployment parity gates and store the immutable Infrastructure source pin in the existing app configuration.

### Removed

- Remove the standalone release parity checker and per-application shared-source JSON file while retaining their automated checks.


## 2026-11-15

### Fixed

- Reject malformed notification display, identity, read-state and navigation fields before publishing list or mark-read results; preserve usable header controls, cached rows and retries.
- Discard JWT refresh results after logout or a new login, align post-refresh session expiry, and preserve pending connection navigation.
- Validate notification lists before rendering and retain usable error and retry controls.
- Return a newly signed action ticket after approval so the existing Cancel control works immediately without reloading; preserve the original action expiry and reject stale tickets.
- Verify the backend production/development uv bootstrap against reviewed binary wheel hashes for every platform in the pinned Python base; reject altered artifacts and source distributions across all three applications.
- Verify the CI uv bootstrap against a reviewed wheel SHA-256 before installation across all four repositories; reject unsupported runner targets and source distributions.
- Bound MCP text and encoded responses with accurate adaptive pagination; retain truthful successful mutation outputs with explicit truncation metadata and sanitize unexpected failures.
- Align authentication request validation, duplicate-registration handling and exact password preservation across applications; reject malformed reset credentials with HTTP 400 and roll back failed signup onboarding.
- Require a nonblank production signing key consistently.

### Changed

- Centralize reactive frontend session ownership and notification lifecycle handling, isolate account changes and stale async results, and lazy-load route pages with usable loading and reload recovery across the shared application family.
- Centralize the existing dark/yellow palette and shared Material UI appearance in `frontend/src/theme.js`; preserve document typography, page sizing and specialized component layouts.
- Pair frontend tests with the owning source basename and extension, consolidate behavior and integration cases without losing coverage, and align applicable shared regression checks.
- Use semantic authentication and Connected Apps links, align common frontend dependency ranges, and standardize Vite environment, router base and build-output configuration.
- Adopt tiered MCP execution: ordinary changes and collaborator additions use durable UUID receipts directly; only deletions, collaborator removals and omitted list memberships require exact signed-in app approval with fresh scopes, five-minute expiry, cancellation and replay protection. Add the three private lifecycle models through an additive integrations migration; retain the existing approval UI/framework.
- Clarify and regression-test MCP token scope resolution: omitted or blank scope continues to require the application's baseline scope, with identical framework coverage across applications.
- Raise the complete source-diff limit for all three AI reviewers to 2 MB (2,000,000 bytes) across all four repositories; preserve fail-closed incomplete reviews and all other context, token and model settings.
- Standardize MCP permissions, authenticated invocation, read queries, mutation dispatch and result-formatting modules; create a fresh 32-tool registry per factory call and retain the `integrations` app label.
- Use only canonical framework origin/HTTPS checks and align structured reconnect challenges with the shared application contract.
- Route REST and MCP board, list, item, sharing, ordering and notification operations through actor-scoped domain services; recheck live membership and ownership before writes, preserve activity behavior and remove synthetic REST view dispatch from MCP.
- Organize backend tests into owning `tests/` packages with descriptive behavior names and fixture-only helpers; separate item lifecycle, access, membership and scoped ordering while retaining onboarding, notifications, OAuth and exact proxy-trust coverage.
- Use shared MCP routing, OAuth defaults and token validation directly, consolidating proxy checks into existing configuration tests.
- Use Django OAuth Toolkit's built-in MCP client registration, remove custom management commands and document explicit public-client onboarding and validation behavior (#1060).

### Removed

- Remove the obsolete static-file storage selector while preserving current storage behavior.
- Remove MCP/proxy compatibility wrappers and the custom test runner; use Django's default test runner.

## 2026-11-14

### Added

- Add the author's original project story to the main README.

### Fixed

- Align agent setup instructions with explicit frontend container dependency installation; restarting Vite does not run `npm ci`.
- Distinguish the frontend router basename, Vite asset base and API origin in configuration guidance; retain domain-root deployment behavior.
- Correct development dependency guidance to require an explicit container `npm ci` before restart.
- Reject unsafe paths, symlinks and duplicate members in exported ChatGPT ZIPs, bound archive expansion, and cover hostile exports with offline regressions.

### Changed

- Standardize README heading emojis, sentence case, reference labels and Markdown spacing while preserving substantive content, code examples and existing anchors.
- Move frontend connection contracts into session guidance and menu/refresh behavior into board/list guidance; keep related guides as final navigation.
- Align frontend npm commands: production builds run strict lint first and `lint:fix` applies available lint fixes.
- Document frontend API configuration through development Compose and production build arguments, and exclude local frontend env files from Docker build contexts.
- Rename shared frontend test support to `src/test-helpers/`, retain application and feature tests beside their implementation, and preserve application-specific helper behavior.
- Consolidate shared frontend test setup, helpers and suites under `src/tests/`, update imports and discovery paths, and retain App, startup and feature tests beside their implementation.
- Replace mocked frontend startup wiring checks with real React entry-point integration coverage for the signed-out login route, isolated state and blocked network access.
- Consolidate global styles in `frontend/src/index.css`, remove the redundant app stylesheet and unused starter selectors, and preserve app-specific themes and accessibility rules.
- Group frontend Dockerfiles and Nginx configuration in `frontend/docker/`; update Compose, build workflows and Docker dependency discovery while retaining the frontend build context.
- Resolve favicon, Apple touch icon and web manifest URLs through the Vite base URL for consistent public asset paths.
- Consolidate durable documentation into existing owning READMEs, move the active CI inventory beside workflow guidance, and repair links and architecture regressions.
- Restore consistent changelog titles, chronological dates, ordered categories, and spacing while preserving historical entries.
- Align shared agent instructions across the repository family while preserving application-specific contracts and Infrastructure authorization controls.
- Move active CI helpers into `.github/tools/`, browser helpers beside `frontend/e2e/` journeys, and the MCP checker into `backend/`; update callers, path filters, regressions, and owning guides while preserving existing checks and isolation.
- Remove the empty root script index after moving all active helpers to their owning folders.
- Consolidate MCP framework, tools and ChatGPT guidance into one `apps/mcp/README.md`, preserving permissions, tool catalogs and connection instructions.
- Replace the custom Resend email backend with Django-Anymail, retain existing credential and backend-selection variables, and keep password-reset failures generic without logging private provider details.
- Move provider email delivery into `apps/email/` while retaining password-reset privacy coverage with authentication and preserving the existing delivery configuration and timeout contract.
- Group backend applications under `apps/`, rename Django configuration to `config/`, and consolidate MCP framework, application tools and ChatGPT packaging under `apps/mcp/` while preserving existing app labels, migrations, tables and proxy behavior.
- Move backend/frontend Docker exclusions beside each production/development Dockerfile as Dockerfile-specific ignore files, retaining context-relative exclusions and required frontend build inputs.
- Select Python directly from `pyproject.toml` in uv and CI instead of maintaining a separate version file.
- Replace Conda and requirements export with a Python 3.12 uv project and committed lockfile; use locked environments in local setup, CI and Docker while preserving application server and proxy policy (#1058).
- Group backend Dockerfiles in `backend/docker/`; update Compose, build workflows and Docker dependency discovery while retaining the backend build context (FullStackTemplate #337).

### Removed

- Remove the unused shared AI-review publisher error binding and synchronize the release builder without its unused origin constant to Infrastructure source `15b9bdfaf7530de4979dce0ee3cef6baffa814ac`.
- Remove inactive frontend environment, browser-target and Watchpack settings, the obsolete Django static-storage setting, an override for the absent glob dependency, ignored React Router migration flags, and the unused starter code-font rule; keep live helpers private where no imports use their exports.
- Remove unused Axios and eslint-config-prettier dependencies, the unused primary-color CSS token, and an uncalled login test helper.
- Remove the frontend env example; retain `deploy/backend.env` for backend configuration.
- Remove centralized frontend lint-configuration and theme-source suites; preserve shared support and all colocated application, component and service tests.
- Remove the unreferenced legacy stylesheet mock from frontend test support.
- Remove the custom frontend development entrypoint and automatic dependency reinstall; start Vite directly and install changed dependencies manually in the development container.
- Remove frontend end-to-end suites, Playwright configuration and dependencies, browser-test helpers and CI jobs; retain component, backend, action-local and shared release checks.
- Remove duplicate documentation indexes, redirects, stale narratives and historical receipts after preserving useful contracts.
- Remove the root `tests/` directory and its CI invocations; retain backend, frontend/browser, action-local, and shared release suites.
- Remove unused MCP framework source-pin and hash-manifest metadata; retain coordinated source review and runtime tests.
- Remove the local ChatGPT package/listing builders and their test modules; retain source manifests/artwork and ordinary/MCP runtime checks.
- Remove the repository MCP parity checker and its CI/docs integration; retain shared framework source pins, manifests and runtime tests.
- Remove Conda environment definitions and the environment export helper after migrating dependency declarations to uv.

## 2026-11-13

### Changed

- Standardize root ignore rules across the repository family for local environments, builds, caches, test reports, databases, and certificates; keep configuration examples and dependency lockfiles visible.
- Standardize GitHub documentation across the four repositories: setup in `.github/README.md`, workflow behavior in `.github/workflows/README.md`, and shared reviewer/action contracts in `.github/actions/README.md`.
- Consolidate current backend, frontend, and style guidance into the existing folder READMEs; remove separate reference/style files and historical duplication.
- Standardize ChatGPT package metadata, artwork, offline validation, portable archives, and existing-listing overlays under `backend/app_mcp/chatgpt/` ([FullStackTemplate #324](https://github.com/VanillaIceCube/FullStackTemplate/issues/324)).
- Rename the shared MCP Python package to `app_mcp`, consolidate source pins and hashes beside it, and retain its existing Django app label and OAuth behavior ([FullStackTemplate #324](https://github.com/VanillaIceCube/FullStackTemplate/issues/324)).
- Reorganize the main README as a project introduction with folder guides; consolidate setup, API/workflow references, scripts, tests, and documentation indexes with consistent emoji headings.
- Move shared MCP documentation beside the framework, retain legacy guide links, and make application MCP and plugin guides discoverable from the backend.
- Align the license text, formatting, and 2025-2026 copyright with FullStackTemplate and the other application repositories.

### Removed

- Delete historical Batch 2/3 parity reports and hash snapshots, completed authentication adoption audits; remove obsolete links without moving or consolidating documentation.
- Remove obsolete third-party Conda export attribution from the license and environment helper documentation.

## 2026-11-12

### Fixed

- Opening a list now loads its tasks, list name and board name once, even when the previous page stays visible during loading.

### Removed

- Remove the unused board-access helper and the unused queryset argument from the board filter check.

## 2026-11-11

### Fixed

- Make authentication-page navigation semantic links with keyboard access and native new-tab behavior while preserving form submission, routing, and styling (#972).
- Handle non-JSON Connections API responses with safe HTTP status errors, preserve structured OAuth errors, and reject invalid success payloads without exposing response bodies. Reuse the existing safe parser and cover consent, listing, revocation and session recovery regressions ([shared rollout](https://github.com/VanillaIceCube/FullStackTemplate/issues/311)).

### Changed

- Upgrade Docker login to immutable v4.8.0 through Infrastructure's shared release template, synchronize its contract regression, and regenerate the CI architecture inventory.
- Align all CodeQL entry points on the immutable v4.39.3 revision and regenerate the CI architecture inventory; preserve scanner scope and merge gates.
- Upgrade the frontend test environment to jsdom 31 and verify pull-to-refresh transition and animation longhands against its normalized computed CSS.

### Removed

- Remove retired Jules notebooks, persona prompts and active operating instructions after the linked PRs merged and a fresh open-PR inventory passed (#1009); preserve general maintenance guidance, historical evidence and independent CI/security/release controls.

## 2026-11-07

### Fixed

- Stop repeated page-readiness notifications from causing a routing render loop and intermittent unresponsive navigation/buttons. Retain the menu and pull-to-refresh behavior from PR #1019, with regression coverage for repeated readiness and browser interaction errors.

## 2026-11-06

### Added

- Focused real-transition, gesture lifecycle, and desktop/mobile browser regression coverage for menu dismissal and refresh stability.
- Managed production-promotion impact summaries from the actual current target comparison, with bounded metadata, owned-comment updates and race/permission coverage.
- Source-linked Mermaid CI/CD architecture and checked per-repository workflow/action inventories, preserving application and gateway trust differences.
- Bounded, attributed human discussion context and conservative App-owned reviewer follow-ups, with adversarial, stale-head, idempotency and permission regressions.
- Safe Responses token/latency evidence, dated partial cost estimates and validated owner configuration/recovery controls; existing Luna model selection is preserved.

### Fixed

- Keep all board overflow actions mounted through menu dismissal and preserve keyboard navigation and restored focus (#915).
- Use one proportional pull-to-refresh spacer and handle cancelled, overlapping, failed, and inactive-page gestures without competing layout animations (#847).
- Restore security-alert action loading by resolving repository variables in caller workflows and passing validated explicit composite inputs.
- Cover default, empty, explicit and invalid configuration plus empty/nonempty mocked alert pipelines and all three caller contracts.
- Transactional email failures now expose safe categories/status codes without exception payloads, tracebacks or recipient/token data; reset responses remain generic.
- Resend requests use a finite bounded timeout, with explicit safe fallback and mocked coverage for failure policy and both fail_silently modes.
- Architecture guidance no longer presents completed reviewer credential migration or obsolete test/runtime assumptions as future work.
- Reviewer ownership no longer falls back to persona-name matching; old-head verdicts are rejected and writer runs serialize.

## 2026-11-05

### Added

- Shared isolated authentication browser tests with disposable data and local-only reset mail.
- Repository syntax/Compose validation and mocked request/history/lint attribution coverage.
- Shared development dependency lifecycle regression for fresh, unchanged, changed and failed installs.
- Immutable workflow-policy and bounded changed-version malware regression coverage.
- Evidence-based Python malware scanning decision and shared release upgrade regression.

### Fixed

- Preserve early, failing and late CI diagnostics within bounded reviewer context and failure artifacts.
- Upgrade React Router past both reported advisories and remove the unpatched Jest/deepmerge dependency path.
- Missing or invalid dependency evidence now fails PR malware review visibly.
- Bound malware classification to repository source advisories instead of scanning the global catalogue.
- Recover the exact structured concurrent-close response only after verifying saved lifecycle state and body.
- Recover omitted alert refs deterministically and interrupted Project synchronization without duplicate issues or resetting planning.
- Retry inconsistent exact-head Dependabot check readiness safely and route signed SHA-only Action updates to manual review.

### Changed

- Use bulk form setup for validation/API unit cases while retaining typed happy paths and assertions.
- Separate pure Node tests and isolated VM DOM workers; prebundle UI dependencies for the full 301-test suite.
- Complete frontend Vitest migration with all existing assertions preserved; retain Vite routing/build compatibility.
- Pin development Node/Miniforge multi-platform image digests and refresh frontend dependencies only when manifests change.
- Explicit scanner/path-filter grants support read-only repository defaults; unused orchestration issue writes removed.
- Adopt the reviewed Infrastructure release template/test contract with readable Action versions.

## 2026-11-03

### Fixed

- Collect usage evidence for every Dependabot dependency and use each major update's own versions and ecosystem for upstream release evidence.
- Preserve independent AI review findings during duplicate suppression and require valid HTTP(S) sources in major-upgrade briefs.

### Removed

- Remove Notoli's production host port 3000 on IPv4 and IPv6. The frontend remains available through the shared HTTPS gateway (Infrastructure #23).

## 2026-11-02

### Fixed

- Enforce configured password validators before registration, including similarity to the final username/email; reject non-string passwords without creating users.
- Prevent concurrent auth submissions, preserve request headers through JWT refresh, and remove stale/blank session profile fields.
- Make notification loads retryable, preserve failed actions for retry, and disable overlapping item/bulk actions through response parsing. Bulk operations use explicit transactions.
- Hold native Dependabot auto-merge behind a required policy result for each head; validate signed group metadata, paginate all open dependency alerts and support configured reviewer bot identities.
- Adopt FullStackTemplate protected Dependabot auto-merge and atomic CodeQL regressions, requiring current-head approvals, live protected-branch checks and idempotent native activation; remove the PR-token merge path (FullStackTemplate #240).
- Resolve the transitive minimatch advisory with a scoped modern-version override and regenerated frontend lockfile; document parent API compatibility and removal checks ([FullStackTemplate #267](https://github.com/VanillaIceCube/FullStackTemplate/issues/267)).
- Resolve Jest/Babel glob cancellation and nested minimatch advisories without downgrading the test toolchain (#984).

### Changed

- Group all CodeQL action entry points in coordinated Dependabot version and security updates while preserving existing schedules and review gates ([FullStackTemplate #271](https://github.com/VanillaIceCube/FullStackTemplate/issues/271)).

## 2026-10-30

### Changed

- Synchronize canonical release-contract regressions for app-owned MacroMapper MCP, preserving this application’s existing runtime, framework and OAuth policy.
- Use GPT-6 Luna for all OpenAI PR reviewers and security-alert grouping while preserving existing review gates, isolated credentials and token budgets.
- Reconcile production promotion ancestry without runtime changes and document main-first review, exact-source promotion and prompt reconciliation of owner-authorized deployment iterations under [Notoli #975](https://github.com/VanillaIceCube/Notoli/issues/975) and [FullStackTemplate #262](https://github.com/VanillaIceCube/FullStackTemplate/issues/262). Keep the central MCP cutover held under #973 pending its acceptance and operator checkpoints.

### Removed

- Remove the unreleased central MCP issuer migration (#973). Notoli continues to own MCP OAuth, consent, grants and all 31 tools; ordinary app accounts and login remain unchanged. Restore the original three-network release policy and remove the shared introspection credential requirement.

## 2026-10-29

### Added

- Add an MCP-only central authorization-service consumer with bounded authenticated introspection, strict issuer/resource/client/scope/lifetime checks, explicit links to existing accounts and real SDK HTTP authorization regressions.
- Document the YNAB-first cutover, separate ChatGPT/Codex acceptance, privileged credential delivery, old-grant retirement and deliberate rollback.

### Fixed

- Adopt the same reviewed Infrastructure release fixture pin `ee9c0d40421a8b3f4886340b188a21e86c6429cf` across all consumers, including exact app-mode topology and metadata content-type checks.
- Synchronize Infrastructure's canonical release fixture so additional required app settings receive synthetic test values while missing, empty and multiline production settings still fail.
- Synchronize canonical gateway-address/readiness regressions for the reviewed optional MCP peers while retaining exact proxy-trust and drift rejection.

### Changed

- Require the accepted five-network gateway baseline in Notoli's central app policy, preserve existing Notoli memberships/trust, and document explicit disabled-profile sequencing before original three-network legacy recovery.
- Pin the audited existing MacroMapper gateway peer `172.20.0.3` in release validation without adding it to Notoli's trusted proxies or changing network identities.
- Select central MCP in the app-owned production policy and deliver its introspection-only secret through the existing private environment/workflow contract; preserve ordinary login, REST JWTs, local permissions and deployment networks.
- Link central Connected Apps to shared grant management, disable local issuance in central mode and prepare plugin v0.4.0 for separate post-cutover publication.
- Synchronize the canonical FullStackTemplate verifier/issuer hook at source commit `5a9294d550ec946a51b34bb2438a6c04ecc13461`.

## 2026-10-28

### Fixed

- Show board drawer errors and operation feedback, guard requests without a session token, and navigate away after deleting the active board.
- Handle singular/plural board paths, URL suffixes, and invalid inputs safely in navigation utilities.
- Scope fast password hashing to Django test execution and restore secure hashers after the run, including failures.
- Require a configured secret for non-debug startup and generate random temporary secrets for unconfigured debug runs.
- Restore Marty's historical journal entries for the board drawer and navigation utility changes in #942 and #779.

## 2026-10-27

### Fixed

- Limit dependency malware advisory queries to changed package names with complete pagination and fail-closed API errors, avoiding full-corpus timeouts on dependency PRs.

### Changed

- Update React and React DOM together to 19.3.1, Zod to 4.6.7, ESLint to 10.13.0, the React ESLint plugin to 5.28.0, and Testing Library user-event to 14.6.8.
- Adopt Docker login v4.7.0 from the pinned Infrastructure release template while preserving deployment parity and app-specific configuration.

## 2026-10-20

### Added

- Add a read-only reviewer-gate audit that rejects missing, skipped, cancelled and non-success results.
- Add the reusable, hash-pinned MCP/OAuth framework and isolated consent, token lifecycle and transport tests.

### Fixed

- Fail closed on incomplete dependency reviews and retain sanitized structured evidence with a bounded RoboCop report.
- Preserve alert history and Project metadata before auto-close; verify concurrent closure without suppressing unrelated API errors and use the current Work type field.
- Forward language-specific CodeQL scope and baseline evidence to RoboCop while retaining full main/scheduled/manual analysis.
- Require all three AI reviewer checks on main while preserving the existing 14 gates and all other protection settings; record live human/Dependabot eligibility and blocking-verdict recovery evidence.
- Reject missing or invalid AI verdict events as unavailable, with matching publisher and workflow regressions in FullStackTemplate.

### Changed

- Use the shared transport, consent and token lifecycle while preserving all 31 tools, existing credentials/scopes, exact proxy trust and production readiness.

## 2026-10-19

### Changed

- Separate Obi-Wan, Lint Eastwood, and RoboCop OpenAI secrets, including RoboCop alert aggregation; pass only each reviewer's own credentials, stage `OPENAI_REVIEWERS_PROJECT_ID` independently, and document the deferred per-repository key migration.

## 2026-10-18

### Fixed

- Aligned the security-alert workflow test with the reviewed GitHub App token
  action v3.3.0 pin so intentional dependency updates pass automation checks.

### Changed

- Synchronized the shared Infrastructure release-test source pin with the
  template adoption work while preserving this application's release runtime,
  deployment workflow, and network/trust policy.
- Updated Nora and Marty to v3: one open PR per agent, with repeat runs maintaining the existing PR and integrating current main.

## 2026-10-17

### Removed

- Retire the recurring Jules Kira downstream-reconciliation role, delete its external schedule, and preserve the evidence and remaining findings through explicit tickets.

## 2026-10-11

### Added

- Enforce pinned shared-source parity for release tools, workflow stages and five equivalent deployment test modules.
- Verify app-specific readiness/configuration, offline recovery packaging and rejection of shared code/test/workflow drift.
- Add app-only production Compose, immutable digest bundles, protected maintenance/app locks, complete configuration/image/environment/SQLite recovery, explicit rollback and bounded readiness checks.
- Validate raw credentials and Compose boundaries with disposable containers, and exercise SQLite/failure recovery and lock contention on Linux.

### Fixed

- Adopt the shared release client identity so Cloudflare accepts public readiness probes without changing edge protections or response checks.
- Pin remaining external CI/composite actions to their existing version commits without upgrading action versions or changing gates.
- Remove stale production proxy instructions from agent guidance, align operator authorization and verify tracked documentation links and anchors.
- Include owner/reviewer replies and explicit deleted-line context when reconciling prior AI findings; preserve independent scanner and review gates.

### Changed

- Isolate deployment policy in `app.json`; remove unreachable cross-application branches while preserving transaction and recovery safeguards.
- Use one canonical production guide and retain local Docker instructions separately.
- Pin every external production deployment action, including checkout, to an immutable commit SHA.
- Serialize production releases and stage each CI attempt privately; activate only after the approved host-owned ingress cutover.

### Removed

- Remove shared Nginx/certificate lifecycle and mutable production image selection from the app deployment workflow.
- Remove automatic host-wide Docker pruning from Notoli deployment to preserve other apps' artifacts and retained rollback images; document operator-reviewed cleanup and remaining shared-host release work.

## 2026-10-10

### Added

- Exercise large evidence transport, bounded vulnerability reporting, and incomplete-review failure with automation regression tests.
- Add complete Notoli plugin listing descriptions, developer branding, support link, and the existing product logo; add a ZIP builder that retains the installed personal plugin identity and app mapping.
- Cover listing ZIP identity/file preservation, bundled icons, release version ordering, and validation failures with standalone temporary-fixture regression tests.

### Fixed

- Keep large dependency-review evidence in a file and artifact, and bound RoboCop's report output so lockfile migrations do not exceed Linux process environment limits; preserve failure for every non-success dependency review.
- Complete the ESLint 10 flat-config migration with compatible React, hooks, accessibility, and Testing Library plugins, and cover the active configuration with real lint results.
- Adapt browser-boundary, native email-validation, and computed-layout tests for standalone Jest's current browser environment.
- Upgrade Material UI and icons together to v9, migrate removed layout system props and checkbox input props, and preserve menu context in test helpers.
- Cover the authentication layout and real menu keyboard behavior, and update the removed Alert CSS class assertion for v9.
- Document why the custom-MCP cloud listing used generic metadata despite the portable source manifest, and provide the correct upload-new-version workflow instead of relying on backend deployment or tool refresh.

### Changed

- Replace Create React App with Vite and standalone Jest/Babel, preserving the frontend API environment contract, port 3000, Nginx build output, and existing application tests.
- Require the frontend CI test gate to run strict lint and a production build after its tests, with captured failure diagnostics.
- Release portable plugin metadata version 0.3.1 and document the separate personal-listing version, verified public publisher requirements, and missing privacy/terms prerequisites.

### Removed

- Remove Create React App's incompatible ESLint 8 plugin graph and unused web-vitals dependency.

## 2026-10-09

### Added

- Ported MacroMapper's Dependabot major-upgrade briefs to Obi-Wan, including bounded upstream/repository evidence, major-only web search, complete-brief validation, and behavioral tests.
- Added a hosted, authenticated MCP endpoint with tools to discover boards/lists, read items, add items, and update statuses using existing Notoli validation and notifications.
- Added OAuth authorization-code/S256 PKCE, resource-bound tokens, consent and connection revocation pages, and a predefined ChatGPT client registration command.
- Added a portable Notoli plugin package, connection/deployment instructions, and OAuth/MCP integration tests.
- Added MCP tools to inspect board owners/collaborators and add/remove collaborators using existing board sharing, owner checks, and notifications.
- Added explicit `notoli:share` consent for board-wide access changes; existing read/write tokens cannot upgrade sharing permissions through refresh.
- Expanded MCP coverage to 31 tools for board/list creation, editing and deletion, board-wide items, item deletion, list membership, ordering, and recipient-only notification management using existing REST services.
- Added separate organization, notification, and deletion OAuth permissions, explicit deletion confirmation, bounded membership/order inputs, and regression coverage for cascades, scope escalation, removed creators, and cross-board access.

### Fixed

- Assign the production backend a distinct fixed private-network IP (`172.30.88.3`) so it cannot claim Nginx's trusted address (`172.30.88.2`) before proxy startup; add regression coverage and document container recreation and deployment checks.
- Updated the security-alert workflow test to expect the GitHub App token action v3 already used on main.
- Ported MacroMapper's incomplete-review handling for all three personas, withholding normal verdicts on truncated diffs and failing checks after a native explanation.
- Matched MacroMapper's publisher behavior so request-changes verdicts fail the reviewer check.
- Reject ambiguous collaborator usernames/emails before sharing or sending notifications in REST and MCP; disclose owner/collaborator identity and email access in read consent.
- Show apps with unexpired pending authorization codes in Connected Apps so users can revoke before exchange, excluding expired/foreign grants and duplicate app rows; correct the documented six-scope setup.
- Explicitly pin the ASGI HTTP client used by MCP protocol tests instead of relying on the SDK's transitive dependency.
- Reuse the existing React JWT login for OAuth consent, preserving pending authorization through login and token refresh without a duplicate Django session sign-in.
- Bind consent to the displayed application, permissions, callback, and authenticated account with a short-lived signed ticket; add frontend consent and Connected Apps revocation coverage.
- Restrict forwarded headers to Nginx's exact private IP, ignore untrusted forwarding metadata in Django, and replace incoming forwarding headers at Nginx.
- Removed the conditional standalone `CodeQL` requirement from the live main-branch ruleset so documentation-only PRs can merge after successful scope detection and skipped analysis. Retained all existing scope, analyzer, lint, test, vulnerability, and malware requirements.

### Changed

- Enabled the three AI reviewers for same-repository Dependabot PRs using the separate Dependabot secret store, while retaining fork exclusions and strict-only Dependabot linting.
- Matched MacroMapper's shared 512 KiB source-diff budget, generated-lockfile diff exclusions, 16,000-token OpenAI output cap, and major-upgrade automation tests. The shared missing-final-dependency bug remains tracked separately in #890.
- Serve backend containers through Uvicorn ASGI, route MCP/OAuth discovery through Nginx, and configure `DJANGO_MCP_BASE_URL` for local and production deployments.
- Remove the production backend's published port and isolate it from the frontend on a private proxy network while preserving outbound email on a separate bridge.
- Documented the exact main-branch required-check list and the scope-aware CodeQL policy for ruleset maintenance and recovery.

### Removed

- Removed the backend deployment path-prefix setting from Django, environment examples, and CI deployment inputs. Notoli uses subdomain-root routing and `/static/` assets; stale path-prefix environment values are ignored.
- Remove Django integration HTML templates and separate connection login/logout routes; consent and Connected Apps now use React with Django JSON endpoints.

## 2026-08-22

### Fixed

- Made security-alert Project v2 reconciliation tolerate eventual consistency
  after GitHub reports that an issue already exists on the project board.
- Removed the invalid root-level Docker Dependabot scan; Docker checks remain
  configured for the backend and frontend directories.
- Followed GitHub Advisory API cursor pagination in the npm malware gate so Dependabot npm checks no longer loop over the first page until the job timeout.
- Pinned `dependabot/fetch-metadata` to an immutable `v3.1.0` commit in the auto-merge workflow so CodeQL no longer reports an unpinned third-party action.

## 2026-07-27

### Added

- Added a localhost-only Docker Compose development workflow with mounted
  Django and React source for hot reload, independent of the production Nginx
  and TLS stack.

### Fixed

- Made the Docker development frontend refresh its persistent dependencies
  when its package manifest or lockfile changes.
- Made a freshly copied Docker development environment use a local-only Django
  secret fallback so authentication and JWT issuance work without manual setup.

### Changed

- Pinned the Docker development backend's Miniforge 24.04 base image to a
  reviewed immutable digest.

## 2026-07-25

### Added

- Added regression coverage proving RoboCop performs every security-alert issue mutation while the personal credential is limited to Project v2 operations.
- Added behavioral AI-review fixtures for persona approvals, actionable findings, infrastructure-only comments, unchanged reviews, duplicate suppression, unplaceable findings, malformed responses, and reviewer availability.

### Fixed

- Added the missing `Dependabot alerts: read` permission to the vulnerability and malware RoboCop tokens using the token action's supported `vulnerability-alerts` input.

### Changed

- CodeQL, vulnerability, and malware aggregation now uses a least-privilege RoboCop installation token for alert reads and all issue authoring, while `SECURITY_ALERTS_TOKEN` is isolated to personal Project v2 synchronization.
- Security-alert workflows now fail closed when RoboCop credentials, installation permissions, Project configuration, or token separation are invalid.
- AI review personas now return one structured semantic contract with varied, model-authored verdict prose: Obi-Wan and Lint Eastwood use natural, lightly characterful framing, while RoboCop keeps a bolder enforcement-terminal voice; the shared publisher renders emoji-led identity and every visible group as an underlined `##` heading, omits empty groups, and keeps automation diagnostics in workflow logs.

## 2026-07-24

### Added

- Added repository-automation regression coverage for unchanged, reordered, split, merged, added, and resolved security-alert groupings, including the known stale-ticket set tracked by issue #633.
- Added one-per-commit native AI-review availability notices for exhausted OpenAI quota or tokens, invalid credentials, service failures, and unusable model responses.

### Fixed

- Reconciled workflow-managed security tickets by their underlying CodeQL or Dependabot alert references so AI grouping changes no longer leave overlapping open issues.
- Closed superseded or empty managed tickets with retained source links and lifecycle context, including when a feed has no current alerts.

### Changed

- Reused current security tickets now preserve existing labels, assignees, and GitHub Project fields; only new or newly added Project items receive default planning fields.
- OpenAI request failures now emit warning annotations and workflow summaries with quota, token, credential, and service-recovery guidance.
- Path-filter API failures now emit explicit error annotations and workflow summaries explaining that scope detection did not run and the workflow must be retried.
- Repository automation CI now runs the security-alert reconciler tests alongside the AI review publisher tests when either action changes.

## 2026-07-22

### Added

- Added a dedicated repository automation test job and colocated Node regression coverage for preserving unplaceable AI review findings when duplicate inline comments are suppressed.

### Changed

- Automated frontend and backend lint-fix commits now use a short-lived Lint Eastwood GitHub App token and the app bot's dynamically resolved noreply identity, while fork and Dependabot pull requests use the standard pull-request checkout with a no-secret, strict-check-only lint path.
- Lint jobs now share one local action for Lint Eastwood identity and push-credential setup, and remove the credential from the Git remote immediately after each auto-commit attempt.
- Extracted AI review publishing into a directly testable helper beside its GitHub Action instead of testing workflow YAML through the frontend Jest suite.
- Limited secret-dependent AI persona workflows to trusted same-repository, non-Dependabot pull requests; fork and Dependabot pull requests now rely on the independent required gate output when checks fail.

## 2026-07-21

### Fixed

- Aligned daily security-alert project fields with the current Notoli board options so CodeQL and vulnerability issue synchronization no longer fails after creating or updating tickets.
- Corrected npm malware advisory pagination for `actions/github-script@v8` so the scheduled malware aggregation can fetch all advisory pages.

## 2026-07-12

### Added

- Added shared AI review actions that collect each persona's prior native PR reviews and publish deduplicated native reviews.

### Fixed

- Reserved the notepad page title height while board and list titles are loading so existing rows do not shift when the title resolves.
- Kept the current notepad page visible while the next board or list route loads, avoiding full-page loading flashes during navigation.

### Changed

- AI review personas now receive prior-review context, use concise Markdown body sections with clearer line breaks and restrained section-heading emojis, and apply more recognizable prompt-guided persona voice.
- Dependabot pull requests now request AI reviews only on failed gates: Lint Eastwood for lint/test failures and RoboCop for CodeQL, vulnerability, or malware failures, while Obi-Wan Code-nobi remains skipped.

## 2026-07-11

### Added

- Added three AI pull-request review personas: RoboCop for security review, Lint Eastwood for build/lint/test failure review, and Obi-Wan Code-nobi for general code review.
- Added reusable AI Build Sheriff and AI Security Review workflows with separate GitHub App identities for native pull request reviews.

### Changed

- Security gates now provide evidence outputs for RoboCop instead of posting separate PR comments, while continuing to fail independently.
- CI now routes lint/test evidence to Lint Eastwood, security evidence to RoboCop, and general implementation review to Obi-Wan Code-nobi.
- Lint Eastwood and RoboCop now publish reviews on every pull request and request changes when their owned checks produce actionable failures.
- AI PR automation now publishes native reviews only; bot comments are inline or summary comments within those reviews rather than standalone PR comments.
- Workflow files now use grouped prefixes: `gate-*` for required PR checks, `review-*` for AI PR reviews, `ci-auto-merge.yml` for the CI-triggered Dependabot merge helper, and `alert-*` for scheduled/manual security alert aggregation.
- Daily alert workflows now call the shared `.github/actions/security-alerts` composite action directly instead of routing through a reusable workflow wrapper.
- Renamed the CI entrypoint to `ci-orchestrator.yml` and the deployment workflow to `ci-deploy.yml`.
- Dependabot auto-merge now requires every gate, including CodeQL, to pass.
- AI review workflows no longer cap inline review comments at six.
- Expanded Obi-Wan Code-nobi's review context with the repository file map and changed-file contents, while keeping inline comments constrained to valid added PR lines.
- Hardened security gate report outputs so multiline malware and vulnerability reports always close their GitHub output delimiters correctly.
- Fixed Obi-Wan Code-nobi's changed-file context builder so file section headings cannot be parsed as `printf` options.
- Updated the shared OpenAI action to pass large prompts through files instead of shell arguments and to use unique multiline output delimiters.
- Fixed Obi-Wan Code-nobi's changed-file context budget loop so byte accounting persists across files and fails if the budget is exceeded.

## 2026-07-10

### Added

- Added default personal-board starter lists and notes for newly registered users.
- Added Notoli browser, install, and Apple-touch branding metadata with a native Notoli mark.
- Added daily/manual LLM-based CodeQL, Dependabot vulnerability, and Dependabot malware alert aggregation workflows with validated, idempotent GitHub issue and project-field synchronization, repository-owner assignment, and gray feed tags.
- Added PR-time dependency vulnerability and npm malware gates to the reusable CI flow.
- Added PR-visible malware summaries and dependency checks to Dependabot auto-merge prerequisites.
- Added notification board/list/note navigation context and `target_path` routing metadata for shared board activity.
- Added completion-specific shared note notifications when a note transitions to `Complete`.

### Fixed

- Capitalized default board names when registration auto-derives the username from the email prefix.
- Updated OpenAI GitHub automation to use the Responses API with `gpt-5.6-luna` and omit unsupported temperature settings.
- Prevented AppBar title flicker during list-to-board navigation by ignoring stale title requests.
- Kept sharing access rows mounted through the dialog close transition.
- Retried a request once after a successful access-token refresh and retained sessions during transient refresh failures.
- Gated frontend and backend lint/test jobs by relevant path changes while keeping shared workflow and action changes covered.
- Reported explicit `not-applicable` statuses for skipped lint and test scopes in PR commentary.
- Matched CodeQL pull-request scope detection to the lint/test pattern, skipping analysis for unrelated changes and retaining the Actions configuration for relevant PR comparisons.
- Prevented repeated saves of an already-complete note from creating duplicate completion notifications.
- Confirmed duplicate collaborator-add attempts do not create extra notifications.

### Changed

- Run the AI code review for Dependabot pull requests only when linting or tests fail, while continuing to skip AI calls for healthy dependency updates.
- Capitalized the first letter of email-prefix fallback names for new users' default boards.
- Capitalized the generated default board suffix to `Board` for new users.
- Themed the notes empty state and slowed the active pull-to-refresh spinner.
- Renamed the security-alert workflow files to concise `alerts-*` and `security-alerts` names, and corrected their Dependabot and Project-token permission model.
- Moved the security-alert implementation into a dedicated composite action so the reusable workflow remains a small orchestration layer.
- Provisioned gray security feed labels with descriptions and removed label-management writes from the alert action.
- Renamed alert workflows to the earlier `*-alert` and `*-gate` naming convention.
- Renamed lint and test workflows to the earlier suffix-style gate naming convention.
- Standardized the vulnerability alert workflow on the singular `vulnerability` spelling.
- Narrowed frontend/backend lint and test filters so unrelated workflow changes report `not-applicable` instead of running both application suites.
- Updated the PR summary and AI review workflows from GPT-5.1 to GPT-5.5.
- Aligned the profile menu with the notification panel so both open inward from the right side of the app bar on mobile screens.
- Simplified notification rows to a single event message with concise location context, clear actions, and dividers between notifications, including legacy messages that repeat the list name.
- Added per-notification clearing while retaining the header action for marking all notifications read.
- Aligned notification rows with the panel header and centered each clear action vertically.
- Reduced notification row padding and added light spacing between rows for clearer unread-state highlighting.
- Added a Clear all action for notification panels that contain only read items.
- Reduced empty-state spacing in the notification panel.

## 2026-07-09

### Added

- Added a CodeQL analysis workflow for backend Python, frontend JavaScript/TypeScript, and GitHub Actions workflow scanning.
- Added recipient-scoped in-app notifications with API endpoints for listing and marking notifications read.
- Added a dedicated backend `notifications` app to own notification models, API routes, admin, services, and tests.
- Added app bar notification badge and popover UI for shared board activity.
- Added notification generation for collaborator adds, shared board list creation, note creation, and note updates.
- Added board membership-change notifications when collaborators are added or removed.
- Added notification generation for shared board list updates and board/list/note deletions, including board-name snapshots for deleted-board notifications.
- Added notification generation for shared board renames.

### Fixed

- Returned explicit 403 details when shared board collaborators try to update or delete board metadata.
- Made shared board collaborator access read-only in the sharing dialog without presenting invite or remove controls.
- Added regression coverage for collaborator attempts to remove board collaborators.
- Kept existing board/list/note rows visible during background refreshes and refresh failures.

### Changed

- Pinned the `dorny/paths-filter` GitHub Action to an immutable commit in CI workflows.

## 2026-07-08

### Fixed

- Allowed BoardList row-started mobile pull-to-refresh gestures to refresh consistently.

## 2026-07-07

### Added

- Remembered the last accessible board per logged-in browser user and reopened it by default.
- Added shared frontend notepad page components for page layout, inline editing, action menus, and sortable rows.

### Changed

- Renamed frontend app shell and collection page components to `AppHeader`, `BoardNavigationDrawer`, `AppSnackbar`, `BoardListsPage`, and `ListTasksPage`.
- Refactored the board lists and list tasks pages to share reusable notepad page UI while keeping page-specific data behavior local.
- Rebranded the product hierarchy from Workspace/TodoList/Note to Board/List/Note across backend models, API routes, frontend routes, UI copy, tests, and docs.
- Renamed the list-note membership model from `TodoListNote` to `ListNote` and moved ordering payloads to `board`/`list` terminology.
- Named new users' default board after their username or email prefix.
- Made board membership the source of truth for list and note access, removing item-level owner and collaborator fields.

## 2026-07-06

### Added

- Added mobile swipe gestures to open the right drawer and pull down to refresh note and todo-list pages.

### Fixed

- Added matching edit, reorder, and delete icons to main todo-list and note row action menus.
- Locked note and todo-list reorder drag previews to the vertical axis.

### Changed

- Removed verification evidence guidance from the agent instructions.

## 2026-07-05

### Fixed

- Enabled mobile touch dragging from reorder handles for todo lists and notes.

## 2026-07-04

### Added

- Added drag-and-drop reorder mode for workspace todo-list rows and todo-list note rows.
- Added scoped reorder API endpoints for todo lists and notes.
- Added per-workspace todo-list positions and per-todo-list note membership positions.
- Added `@dnd-kit` sortable drag-and-drop dependencies for animated list reordering.
- Added persisted `status` state to notes and exposed it through the notes API.
- Added `In Progress` as a note status and renamed the checked-off value to `Complete`.
- Added checkbox controls and completed-note strikethrough styling to todo item rows.
- Added backend and frontend tests for note status behavior.

## 2026-07-03

### Added

- Added a frontend style guide with dialog divider guidance.
- Moved workspace sharing access into the right sidebar workspace action menu.

### Fixed

- Added matching icons to Edit and Delete workspace menu actions.
- Moved workspace sharing add/remove errors to the app snackbar and refined sharing dialog member details.
- Condensed the workspace sharing dialog into compact owner/collaborator sections with less repeated identity text.
- Reworked the workspace sharing dialog into a polished invite-first access list with avatars, role labels, and owner-only controls.
- Added an inset title divider and removed the floating invite input label from the workspace sharing dialog.
- Applied CSS-level Notoli text field focus styles globally and added regression coverage to prevent default Material UI blue focus states from returning.
- Restricted workspace update and delete API actions to workspace owners so shared collaborators cannot rename or delete shared workspaces.
- Styled the workspace sharing dialog with the app theme instead of the default white/gray Material UI surface.
- Removed obsolete Docker Compose and Nginx HTTP/2 syntax warnings from local/proxy startup.
- Switched the backend Docker image to the maintained `condaforge/miniforge3` base image.
- Made frontend Prettier checks pass on Windows checkouts that use Git's default CRLF working-tree conversion.

### Changed

- Removed the standalone Workspaces page; the root route now redirects authenticated users to their first workspace when possible.
- Made frontend Docker builds use `npm ci` for lockfile-reproducible installs.
- Applied existing backend Ruff and frontend Prettier formatting so local format checks pass.

## 2026-06-30

### Added

- Added workspace sharing UI for viewing owners/collaborators and owner-only collaborator add/remove actions.
- Added workspace collaborator API actions for adding users by username/email and removing collaborators.

### Fixed

- Made shared workspace membership sufficient to retrieve newly created child todo lists and notes while preserving item-level collaborator access as additive sharing.

## 2026-06-29

### Added

- Added a Resend HTTPS API email backend for password-reset delivery on hosts where outbound SMTP is blocked.

### Fixed

- Added JSON accept and application user-agent headers to Resend API email requests so production requests are not rejected by Resend's Cloudflare layer.
- Preserved CC and BCC fields separately when building Resend API email payloads.

### Changed

- Renamed the Django project package from `backend/backend` to `backend/app` and updated settings, WSGI/ASGI, Docker, and documentation references.
- Moved production routing from the `/apps/notoli` path prefix to the `https://notoli.judeandrewalaba.com` subdomain.
- Updated Nginx, deploy workflow defaults, frontend build metadata, and documentation for subdomain-root hosting.
- Documented the Codex cloud environment description and setup/maintenance script.
- Expanded local Docker setup documentation with local TLS cert generation, SQLite bind-mount repair, local image rebuild steps, migration commands, URL checks, and the `DJANGO_EMAIL_HOST_KEY` env var note.
- Added a default email timeout and deploy/env documentation for `DJANGO_EMAIL_TIMEOUT`.

## 2026-03-03

### Added

- Deploy workflow now validates, exports, and writes backend email/password-reset environment variables to the server `.env` file (`DJANGO_FRONTEND_BASE_URL`, `DJANGO_EMAIL_*`, `DJANGO_DEFAULT_FROM_EMAIL`).
- Added backend password-reset endpoints: POST /auth/forgot-password/ and POST /auth/reset-password/.
- Added frontend public auth pages/routes for forgot/reset password.
- Added frontend and backend tests covering forgot/reset password flows.

### Fixed

- Backend startup no longer crashes when `DJANGO_EMAIL_PORT` is defined but blank; empty values now fall back to the default SMTP port `587`.

### Changed

- Renamed backend mail credential env var from `DJANGO_EMAIL_HOST_PASSWORD` to `DJANGO_EMAIL_HOST_KEY` across Django settings, deploy templates, CI/CD workflow inputs, and documentation.
- Backend email configuration now supports Resend SMTP-compatible environment variables (DJANGO_EMAIL_*) and frontend reset-link base URL (DJANGO_FRONTEND_BASE_URL).
- Frontend auth 401 redirect exclusions now include forgot/reset password endpoints.
- Local backend runs now auto-load `backend/.env` via `python-dotenv` so `python backend/manage.py runserver` picks up `DJANGO_*` values.

## 2026-02-10

### Changed

- Renamed frontend service clients: `backendClient` -> `notoliApiClient`, `apiClient` -> `requestClient`.
- Standardized frontend login/register response handling and session persistence via shared auth session helpers.
- `POST /auth/register/` now returns `email` alongside `access`/`refresh` and `username`.
- Frontend auth redirects now use React Router navigation (`useNavigate`) instead of `window.location` redirects.
- Logout now shows a success snackbar on the login screen after redirect.

## 2026-02-09

### Added

- Added API regression tests to prevent moving todo lists and notes across workspaces after creation.
- `POST /auth/login/` now returns `username` and `email` alongside `access`/`refresh`.
- Added an app bar profile popover menu (username/email header + logout).
- Added frontend unit tests for shared auth session, navigation, request, and Notoli API clients.

### Fixed

- Allowed partial note PATCH updates without requiring clients to re-send `workspace` or `todo_list`.
- Note update validation now prioritizes `workspace` immutability errors over derived `todo_list` mismatch errors when both are provided.
- `?workspace=` list filters for todo lists/notes now return 403 when the workspace exists but the user doesn't have access to it.
- Note PATCH `todo_list` attach now enforces todo list access (prevents injecting notes into lists you can't access).
- `?workspace=` list filters now work for users who have item-level access (note/todolist collaborators) even if they are not workspace collaborators.
- Frontend now clears auth tokens and redirects to `/login` when an API request returns `401 Unauthorized` (instead of showing a raw `HTTP 401` error).
- Frontend now shows an error snackbar on `/login` after a `401` redirect so users understand why they were logged out.

### Changed

- Improved Django admin list views for Workspaces, Todo Lists, and Notes to show owner/collaborators (and workspace for todo lists).
- Notes now belong to a Workspace (tenancy boundary), and Todo Lists can only include Notes from the same Workspace.
- Notes API now allows attaching an existing note to another todo list via PATCH `todo_list` (within the same workspace).
- Login success snackbar now greets the user with `Welcome {username}!`.

## 2026-02-07

### Changed

- Enabled full end-to-end HTTPS (Cloudflare -> origin) via Nginx TLS on port 443 using Cloudflare Origin Certificates; port 80 now redirects to HTTPS.
- Updated Docker Compose/Nginx proxy config to publish `443` and mount origin certs into the proxy container.
- Deploy workflow can now provision origin cert/key from GitHub Secrets (`CLOUDFLARE_ORIGIN_CERT_PEM`, `CLOUDFLARE_ORIGIN_KEY_PEM`) and uploads them to `certs/` on the server during deploy.
- Updated documentation for Cloudflare `Full (strict)` and certificate provisioning.

## 2026-02-06

### Changed

- Updated `README.md` wording around "multiple views" to be less personal/compare-y while still mentioning Diana.
- Expanded project documentation substantially (features, routes, API overview, architecture, quick start, config, repo layout).
- Expanded `README.md` tech stack to include DigitalOcean and Cloudflare.
- Expanded `AGENTS.md` with an infra note for Cloudflare + DigitalOcean (what to review when domains/paths/routes change).
- Split documentation into component READMEs: `backend/README.md`, `frontend/README.md`, `deploy/README.md`, and `.github/README-WORKFLOWS.md` (and trimmed the root `README.md`).

## 2026-02-04

### Changed

- Frontend API base URL defaults to `http://localhost:8000` for local dev; production should set `REACT_APP_API_BASE_URL` to `https://judeandrewalaba.com/apps/notoli`.
- Nginx now serves the backend via `judeandrewalaba.com/apps/notoli/{api,auth,admin}` (and proxies Django admin/DRF static under `/apps/notoli/static/{admin,rest_framework}`).
- Updated `AGENTS.md` with production routing notes and a docs update reminder.

### Removed

- Removed the legacy `api.judeandrewalaba.com` reverse-proxy server block (API subdomain no longer used).

## 2026-02-03

### Changed

- Frontend API base URL defaults to `http://localhost:8000` for local dev; production should set `REACT_APP_API_BASE_URL` to the API subdomain.
- Nginx now serves the backend via `api.judeandrewalaba.com/apps/notoli/*` (API/Auth/Admin).
- Backend uses `DJANGO_FORCE_SCRIPT_NAME` to generate admin URLs under `/apps/notoli`.

## 2026-02-02

### Added

- Added an Nginx SPA fallback config for the frontend to support deep links/refresh-on-route.
- Added a Docker reverse-proxy config for path-based routing under `/apps/notoli` with Cloudflare HTTPS header passthrough.

### Changed

- Frontend Docker image now copies the custom Nginx config to serve `index.html` for client-side routes.
- Updated login form fields to include autofill metadata for iOS/password managers.
- Frontend router now uses the CRA public URL as a basename; API calls are prefixed by `REACT_APP_API_BASE_URL` (defaults to `http://localhost:8000`).
- Backend now trusts proxy HTTPS headers and supports configurable CSRF trusted origins.
- Moved deployment assets into `deploy/`, including `docker-compose.yml` and environment files.
- Updated Docker Compose to mount `nginx-proxy.conf` from the deploy directory.
- Deploy workflow now uploads the deploy Compose and Nginx config to the VM before running `docker compose`.
- Deploy workflow now uses repo variables for non-secret configuration and keeps secrets only for sensitive values.
- Commentary workflow now reads `OPENAI_PROJECT_ID` from repo variables instead of secrets.

## 2026-01-31

### Changed

- Frontend Docker build now accepts CRA `REACT_APP_API_BASE_URL` as a build-time arg.
- Deploy workflow passes the CRA API base URL secret into the frontend image build.
- Backend environment variables are now prefixed with `DJANGO_` (including deploy-time `.env` generation).

## 2026-01-26

### Changed

- Dependabot auto-merge now also allows CVSS-based auto-merge for low-severity security alerts (while keeping patch/minor auto-merge).
- Dependabot metadata lookup now enables alert lookup with `DEPENDABOT_PAT` fallback and includes security-events read access.
- Dependabot auto-merge now blocks major updates and requires low CVSS when a security alert is present.
- Renamed GitHub Actions workflow files to use the `.yml` extension consistently.

### Removed

- Removed unused OpenAI secrets from the Dependabot auto-merge workflow wiring.

## 2026-01-25

### Added

- Added `backend/environment_conda_export.py` to export Conda environments with pinned versions.

### Changed

- CI lint/test workflows now pin Node 18.20.8 and Python 3.12 via setup-node/setup-python v6 and no longer use `read-versions` or `checkout_ref`.
- Lint auto-fix commits now target `github.head_ref` and scope file patterns to `frontend/**/*` and `backend/**/*`.
- Backend env management now uses conda-pinned deps in `environment.yml`; tests install backend deps via explicit pip pins; Dockerfile installs from `environment.yml` only.
- PR summary workflow now always updates the PR description (no comment fallback).
- Frontend ESLint now extends Prettier; `eslint-config-prettier` moved to devDependencies; axios pinned to 1.13.2; icon imports consolidated.
- Updated AGENTS maintenance instructions for the new env export script.

### Removed

- Removed `read-versions`, `backend/environment_manager.py`, and `backend/requirements.txt` (pip section removed from `environment.yml`).
- Removed the frontend ESLint config test and the Node engines field from `package.json`.

## 2026-01-24

### Changed

- Standardized Conda environment management using a single `environment_conda_export.py` script.
- Environment exports now always generate a minimal `environment.yml` and a separate `requirements.txt` for pip packages.
- Pip dependencies are captured as top-level installs with pinned versions, excluding transitive dependencies.

### Removed

- Removed unstable pip entries (e.g. `@ file:///…`) to ensure portable, reproducible environments.

## 2026-01-22

### Changed

- CI now runs the PR summary workflow after lints and tests complete.
- PR summary reports exactly which OpenAI secrets are missing when not configured.
- PR summary is now a reusable workflow called by CI instead of a separate PR trigger.

## 2026-01-21

### Removed

- Removed the limit to for dependabot PRs

## 2026-01-20

### Added

- Added a reusable Dependabot auto-merge workflow (`.github/workflows/dependabot_auto_merge.yml`).

### Changed

- Continuous Integration now calls the Dependabot auto-merge workflow after lints/tests for Dependabot PRs.
- Continuous Integration now passes OpenAI secrets to the Dependabot auto-merge workflow.
- Dependabot auto-merge now relies on mergeability checks (conflict/unknown/unstable handling) before enabling auto-merge.
- Dependabot auto-merge now merges directly when a PR is clean-but-unstable instead of waiting.
- Dependabot auto-merge now skips auto-approval and focuses on auto-merge actions only.

## 2026-01-19

### Added

- Added a GitHub Actions workflow to run frontend and backend tests (`tests.yaml`).
- Added a Dependabot auto-merge workflow for patch/minor updates.
- Added a ChatGPT summary comment for Dependabot major version updates.
- Added GitHub YAML linting with auto-formatting for `.github` YAML files in the lint workflow.
- Added a Continuous Integration workflow to run Lint and Tests as a single CI gate.
- Added PR summary concurrency cancellation to stop outdated summaries on new commits.
- Added a CRA-compatible frontend ESLint configuration file (`frontend/.eslintrc.js`).
- Added frontend tests for `AuthenticatedRoute` (`frontend/src/components/AuthenticatedRoute.test.js`).
- Added frontend tests for `MyAppBar` (`frontend/src/components/MyAppBar.test.js`).
- Added frontend tests for `MyDrawer` (`frontend/src/components/MyDrawer.test.js`).
- Added frontend tests for `MySnackbar` (`frontend/src/components/MySnackbar.test.js`).
- Added frontend tests for `Workspaces` (`frontend/src/pages/notes/Workspaces.test.js`).
- Added frontend tests for `TodoLists` (`frontend/src/pages/notes/TodoLists.test.js`).
- Added frontend tests for `Notes` (`frontend/src/pages/notes/Notes.test.js`).
- Added shared frontend test fixtures (`frontend/src/test-fixtures.js`).
- Added frontend tests for `backendClient` (`frontend/src/services/backendClient.test.js`).
- Added frontend tests for `apiClient` (`frontend/src/services/apiClient.test.js`).
- Added frontend tests for `Navigation` (`frontend/src/utils/Navigation.test.js`).
- Added frontend tests for `App` (`frontend/src/App.test.js`).
- Added frontend tests for `index` (`frontend/src/index.test.js`).

### Changed

- Updated Dependabot config to run daily updates for npm, GitHub Actions, and Docker.
- Renamed GitHub Actions workflow files to use plural names (`lints.yaml`, `pr_summary.yaml`).
- Replaced the Dependabot auto-approval action with a GitHub API call to avoid the missing action repo.
- Dependabot auto-merge now triggers after Continuous Integration completes and builds a metadata event payload.
- Dependabot major updates now call OpenAI and log the response before posting a PR comment.
- Lint and Tests now run via the Continuous Integration workflow only, with reusable workflow calls.
- Lint change detection now uses PR base/head SHAs when available for workflow calls.
- Renamed the Continuous Integration workflow file to `continuous_integration.yaml`.
- Updated frontend ESLint dependencies to align with CRA compatibility.
- Consolidated frontend test helpers into shared utilities (`frontend/src/test-utils.js`).
- Centralized MUI Menu mocking in the frontend test setup (`frontend/src/setupTests.js`).
- Renamed `BackendClient.js` to `backendClient.js` for naming consistency.
- Renamed `client.js` to `apiClient.js` for naming consistency.

### Removed

- Removed inherited secrets from the Continuous Integration workflow calls.

## 2026-01-18

### Added

- Added frontend test utilities for shared theme/router setup (`frontend/src/test-utils.js`).
- Added distinct login messaging for workspace HTTP failures versus network errors.
- Added a frontend login test to confirm tokens are not stored on failure.
- Added a frontend login test for network error snackbar behavior.
- Added frontend login tests for network error token storage and navigation behavior.
- Added a frontend login test for workspace fetch failure snackbar and navigation.
- Added frontend login tests for navigating when workspaces exist or are empty.
- Added frontend registration page, routing, and tests.
- Added a custom auth user model with unique email and admin registration.
- Added email-aware JWT login serializer and view.
- Added backend Ruff config for import grouping rules.
- Added default workspace creation for new users and return of registration tokens/workspace id.

### Changed

- Refactored frontend login tests to use shared test utilities.
- Routed frontend login/register flows through `BackendClient` and added a register helper.
- Updated login/register tests to mock `BackendClient` helpers instead of `apiFetch`.
- Updated login error handling to show a network error message when fetch fails.
- Updated login UI/tests to send email instead of username.
- Updated auth page UI to support registration and inline account links.
- Updated auth login to accept email credentials via a custom JWT serializer.
- Updated auth registration to require email and derive usernames from email.
- Updated notes models/tests for custom user model compatibility.
- Updated admin to hide Group/Permission from the admin sidebar.
- Updated Ruff config to ignore line-length errors.
- Updated registration flow to auto-login and redirect to the new workspace.

## 2026-01-17

### Added

- Added frontend login test covering a successful login flow (`Login.test.js`).
- Added frontend login test covering failed login handling (`Login.test.js`).

### Changed

- Updated frontend login test to silence React Router future-flag warnings and MUI ripple act() warnings.
- Silenced expected auth failure logging noise in login tests.

## 2026-01-15

### Added

- Added frontend login smoke test (`Login.test.js`).
- Added Jest DOM setup for frontend tests (`src/setupTests.js`).

## 2026-01-13

### Added

- Added Notes API tests covering many-to-many membership and removal filtering.

### Changed

- Updated Notes API handling to support many-to-many `TodoList.notes` on create and filtering.
- Iterated PR summary workflow behavior to overwrite the PR description summary.

## 2026-01-12

### Added

- Added Codex-based PR summary automation.
- Added `AGENTS.md`.
- Added authentication tests:
  - `RegistrationTests`
  - `LoginTests`
  - `RefreshTokenTests`
  - `AuthMethodTests`

### Changed

- Renamed `pr_review` to `pr_summary` and refined summary formatting.

## 2025-12-08

### Added

- Added frontend environment defaults and API client helper (`frontend.env`, `src/services/client.js`).
- Added CORS configuration to backend environment settings.

### Changed

- Updated Docker Compose ordering and environment wiring.
- Updated frontend pages to use environment-based API base URLs.

## 2025-12-07

### Added

- Added root environment defaults (`.env` / `default.env`) for local configuration.

### Changed

- Updated backend settings to support debug flags, secret keys, and SQLite persistence.
- Updated Docker Compose to align with new environment defaults.

## 2025-11-24

### Changed

- Updated Dockerfiles and backend environment settings for deployment.

### Removed

- Removed dev Docker files.

## 2025-11-23

### Changed

- Updated deployment configuration (Dockerfiles, ports, host allowlists, and performance settings).

## 2025-11-17

### Added

- Added production Docker Compose file (`docker-compose.prod.yml`).

### Changed

- Updated Docker Compose configuration for deployment needs.

## 2025-11-16

### Changed

- Updated `environment.yml` and dependency configuration for Python 3.12 stability.

## 2025-11-15

### Added

- Added frontend auto-fix and commit linting.
- Added backend auto-fix and commit linting.
- Added instructions to `environment.yml`.

### Removed

- Removed `fetchWorkspaceName` and `workspaceData`.

## 2025-10-27

### Added

- Added frontend linting tests and initial lint workflow setup.

### Fixed

- Appbar header now removes the header within the TodoLists page.

## 2025-10-26

### Removed

- Removed the header from the TodoLists page.

## 2025-10-25

### Changed

- Updated login to redirect to the first workspace.

### Removed

- Removed ability to navigate backwards from the TodoLists page.

## 2025-10-21

### Added

- Added triple-dot menu support for workspace actions in `MyDrawer.js` (edit and delete).
- <img width="447" height="953" alt="image" src="https://github.com/user-attachments/assets/288c6c69-9568-4c9b-9df7-d4a29946ab2c" />

## 2025-10-13

### Added

- Drawer now dynamically expands when adding a new workspace.
- <img width="452" height="960" alt="image" src="https://github.com/user-attachments/assets/74875f73-cc5c-4538-a85b-4fe4acd53dd6" />

## 2025-09-29

### Changed

- Minor formatting updates in drawer-related components.

## 2025-09-28

### Added

- Navigation via `MyDrawer.js`.
- Basic add functionality in `MyDrawer.js`.
- Added error and loading messages in `MyDrawer.js`.

### Changed

- Aesthetic changes to workspace selector in `MyDrawer.js`.

## 2025-09-23

### Added

- Workspaces are now in the drawer.
  - Can't navigate with them yet tho.

## 2025-09-22

### Added

- `MyDrawer` now fetches workspace name.
- <img width="452" height="953" alt="image" src="https://github.com/user-attachments/assets/b581481c-bc33-4c10-808f-01aefc8ff11c" />
- `getWorkspaceId` in utils.
- Added notoli typography to `Login.js`.
- <img width="451" height="956" alt="image" src="https://github.com/user-attachments/assets/bcd079b1-beb5-4078-99a1-650beeb8d58a" />

## 2025-09-08

### Changed

- Drawer styling.
- <img width="449" height="953" alt="image" src="https://github.com/user-attachments/assets/86207c4d-ffa2-4e70-b6a1-58b6b5252287" />
- Modularized `getParentPath` and `goBackToParent` into `Navigation.js`.

## 2025-09-02

### Added

- Back button.
- <img width="450" height="953" alt="image" src="https://github.com/user-attachments/assets/c95f7a88-6c38-4aa3-98c8-9e6a74b192de" />
- Drawer.
- <img width="445" height="955" alt="image" src="https://github.com/user-attachments/assets/e57e42de-9964-464f-b559-1c27575735f1" />

### Changed

- Shifted the appbar components around.
- Back button no longer renders on the `workspaces.js`.
- Changing my branching strategy again.
  - No more dev, just main now.
  - When I deploy, I'll create a prod.

### Removed

- Unnecessary `React` import from `MyAppBar.js`.

## 2025-08-11

### Added

- App Bar added with dynamic header text for Workspace, Todo Lists, and Notes pages.
- <img width="447" height="954" alt="image" src="https://github.com/user-attachments/assets/f7fd5187-9347-4b0a-8d99-4a31d3ac12bb" />

### Fixed

- Filled in contact info placeholder in the `LICENSE.md`.
- Fixed UI messages in `Notes.js`.

## 2025-07-28

### Added

- Introduced a centralized Snackbar component in `App.js`, enabling consistent notifications across pages.

### Changed

- Enhanced `Login.js` to utilize the global Snackbar for displaying login success and error messages.
- Refactored `App.js` to manage Snackbar state and provide a unified Snackbar experience.
- Updated `Login.js` to delegate Snackbar displays to the new centralized Snackbar management in `App.js`.
- `autoHideDuration` in `MySnackbar` shortened.
- Updated import formatting in `App.js` to improve consistency.

## 2025-07-20

### Added

- Finished `TodoLists.js` with full CRUD functionality.
- <img width="443" height="952" alt="image" src="https://github.com/user-attachments/assets/dfd98820-40ce-487b-8037-6c156d5c2ff9" />
- Finished `Notes.js` with full CRUD functionality.
- <img width="447" height="956" alt="image" src="https://github.com/user-attachments/assets/82fa7dbd-b6a7-4adc-914c-5c91d4435d02" />
- Introduced workspace-scoped and nested routes in `App.js`:
  - `/workspaces/:workspaceId` for workspace-scoped TodoLists
  - `/workspaces/:workspaceId/todolist/:todoListId` to render Notes
- Extended `TodoListSerializer` and `NoteSerializer` with optional `owner` and `created_by` fields.
- Implemented dynamic routing in `TodoLists.js` and `Notes.js` using `useParams`.
- Added navigation improvements in `Workspaces.js`, `TodoLists.js`, and `Notes.js` via `useNavigate`.
- Built initial fetch logic in `TodoLists.js` and `Notes.js` to load workspace-specific data.
- Added `django-filter` to project dependencies.

### Fixed

- Corrected typos and improved error handling in `views.py` (todos and notes).
- Resolved workspace access validation issues in `views.py`.
- Adjusted placement of `useNavigate` in `Login.js`.
- Fixed variable naming inconsistency in `todo_list` and `note` across backend and frontend.

### Changed

- Enhanced fetch logic in `TodoLists.js` and `Notes.js` to include `?workspace=<id>`.
- Updated DRF settings to enable default filters and permissions for todos and notes.
- Updated route paths in `App.js` for consistent workspace routing of todos and notes.
- Enhanced path parameter handling in `TodoLists.js`, `Notes.js`, and related components for consistency.
- Renamed and reorganized branches for dev/prod workflow.

## 2025-07-18

### Changed

- Refactored `Workspaces.js` to add missing Pessimistic Local Merge comments and adjust whitespace.

## 2025-07-17

### Added

- Added editing functionality for workspaces in `Workspaces.js`.
- <img width="443" height="949" alt="image" src="https://github.com/user-attachments/assets/b3c1bd23-555d-4681-b206-5af78d953213" />

### Changed

- Refactored workspace name handling in `Workspaces.js` for create and edit flows.
- Switched `Workspaces.js` to a pessimistic local merge approach.

## 2025-07-04

### Added

- Added edit useStates, `isEditing`, and `editAnchorElement`.

### Fixed

- Resolved an ESLint warning in `Workspaces.js` by refactoring `fetchWorkspaces` with `useCallback`.

## 2025-06-30

### Added

- Deletion capabilities in `Workspaces.js`, allowing users to remove workspaces directly from the interface.
- Introduced error handling and state management improvements in the `onSaveNew` function within `Workspaces.js`.
- Added a new `onDelete` function in `Workspaces.js` for handling workspace deletions seamlessly.
- Implemented a pessimistic local-merge strategy in `Workspaces.js` to update the UI immediately after workspace creation.

### Fixed

- Corrected the deletion process in `Workspaces.js` by ensuring proper API call syntax with template literals.
- Updated error handling in the `onDelete` function to reset errors before attempting deletion.

### Changed

- Improved UI update after deleting a workspace by modifying the state update logic.
- Refactored state management and menu handling in `Workspaces.js`:
  - Replaced `anchorEl` and `selectedList` with `tripleDotAnchorElement` and `selectedWorkspace` for clarity.
  - Enhanced function organization and naming for triple-dot menu interactions.
  - Streamlined MUI component handling for better code readability.
- Refactored workspace fetching mechanism in `Workspaces.js` by encapsulating it into a dedicated `fetchWorkspaces` function.
- Refactored `Workspaces` component in `Workspaces.js`:
  - Renamed `onSaveNew` to `onAdd` for function clarity.
  - Renamed state variable `newName` to `WorkspaceName` for enhanced readability.

### Removed

- Removed the unused `onStartAdding` function from `Workspaces.js` in the frontend to clean up the codebase.

## 2025-06-24

### Added

- Basenames to the URL router in `urls.py` for enhanced reverse URL lookups.
- Introduced a triple-dot menu for managing workspaces in `Workspaces.js`.
- ![image](https://github.com/user-attachments/assets/a0277a31-b8be-4a1c-a854-0c5ccad291bd)
- Added functionality to create new workspaces in the UI, allowing users to input workspace names directly.
- ![image](https://github.com/user-attachments/assets/12794334-0ab8-4af9-9adf-fe3268992c30)

### Fixed

- Resolved an issue preventing creation of new workspaces from the UI.

### Changed

- Enhanced UI styling on the Workspaces page by adding background colors to `Divider` components and updating styles for `Menu` and `MenuItem` components.
- ![image](https://github.com/user-attachments/assets/8ef1ae12-c2d9-4960-960b-ab4c4437cf34)
- Aligned text to the left in workspace titles for improved readability.
- Updated `TextField` styling to ensure consistent color themes, including focus and underline effects.
- ![image](https://github.com/user-attachments/assets/5d0de5ea-29c0-455a-85a7-df26b39923f7)
- `WorkspaceSerializer` now treats `owner` and `created_by` fields as optional during creation.
- `AuthenticatedRoute` component updated to use `sessionStorage` for token retrieval.
- Renamed "Dianas TODO List" to "New Workspace" in `Workspaces.js`.
- Updated `Workspaces.js` header text from "Todo Lists" to "Workspaces".

## 2025-06-23

### Fixed

- Filtered notes by user and removed frontend owner hacks.

### Changed

- Refactored the `models.py` in the `notes` app for improved clarity and organization:
  - Renamed the `TodoList` model to `Workspace`.
  - Renamed `TodoListView` to `TodoList`, now representing a singular to-do list within a `Workspace`.
  - Modified relationships to reflect the new model structure.
  - Adjusted related names and verbose names accordingly.
  - Adjusted `admin`, `serializers`, `urls`, and `views` to match.
- Reset the database to align with the refactor.
- Refactored frontend to match refactored backend:
  - Replaced `TodoLists` with `Workspaces` in the App.js routing.
- Token changes from local to session storage.

### Removed

- Removed `TodoLists.js` file and its references.

## 2025-06-20

### Added

- Implemented the `handleAddNew` function to allow creating new TODO lists from the frontend.

### Changed

- Updated "Add New" button in `TodoLists.js` to trigger the new list creation functionality.
- Refactored `Login.js` and `TodoLists.js` components to simplify JSX and consolidate `sx` prop configurations for improved readability.

### Removed

- Removed comment related to hardcoding of the API URL in `TodoLists.js`.

## 2025-06-19

### Changed

- Refactored global CSS to use theme variables for consistent theming.
- Updated `Login.js` styling with secondary colors and custom backgrounds.
- ![image](https://github.com/user-attachments/assets/539fea36-6cee-4bbd-9eb6-d88f92581fba)
- Enhanced `TodoLists` UI with dividers and improved button layouts.
- ![image](https://github.com/user-attachments/assets/5c51836d-4297-4686-958a-684312f98db6)

### Removed

- Removed stray trailing lines in components.

## 2025-06-16

### Added

- Introduced initial `TodoLists` interface using Material UI.
- ![image](https://github.com/user-attachments/assets/50279d64-9d56-41e6-b3bd-e567e1b28a4e)
- Fetches lists from the API with loading and error states.
- Basic view to list existing todo lists.

### Changed

- Replaced the old Homepage route with the TodoLists page.
- Minor layout tweaks for vertical alignment.

## 2025-05-12

### Added

- Snackbar notifications for login success and failure states.
- `AuthenticatedRoute` wrapper for automatic redirect when not logged in.

### Changed

- Reduced login redirect delay for a faster transition.

## 2025-05-11

### Added

- React Router configuration and global styling utilities.
- Preliminary snackbar logic for the login page.

## 2025-05-05

### Added

- Placeholder home page component.

### Fixed

- Minor bug fixes in App.js and login page.

## 2025-05-04

### Added

- Login page wired to backend authentication via Axios.
- ![image](https://github.com/user-attachments/assets/bf9cca23-1da6-4efd-a115-5f20f675b979)
- CORS support in the backend using `django-cors-headers`.

### Removed

- Removed unused CRA boilerplate and cleaned default styles.

## 2025-05-03

### Added

- `TodoListView` model and REST endpoints for todo lists, notes, and views.
- Simple JWT authentication endpoints for register, login, and token refresh.

### Changed

- Renamed models (`Todi` -> `TodoList`, `Noti` -> `Note`) and updated admin and serializers.

### Removed

- Default frontend assets and test files from CRA template.

## 2025-04-28

### Added

- `notes` app with initial models, migrations, and API endpoints.
- Owners and collaborators fields for todo lists and notes.
- `environment_conda_export.py` helper script.
- REST APIs using Django REST Framework.

### Fixed

- Corrected model naming conventions in admin files.

### Changed

- Updated LICENSE and README with third-party Conda export attribution.

### Removed

- Temporary `users` app.

## 2025-04-26

### Added

- Created project changelog.

## 2025-04-25

### Fixed

- Minor formatting tweaks across Docker and configuration files.

## 2025-04-24

### Added

- Frontend, backend, and Docker scaffolding.
- Initial `environment.yml` and Docker Compose setup.

### Changed

- README and `.gitignore` revisions.

## 2025-04-20

### Added

- Initial repository with base README and LICENSE.
