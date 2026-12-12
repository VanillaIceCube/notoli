# 🏗️ Notoli architecture

<a id="notoli-architecture"></a>

Notoli owns boards, lists, tasks, collaboration, activity notifications and the tools that expose them. Board membership governs access to the board's lists and tasks. Both the REST API and MCP tools use Django domain services that recheck the actor's current access before writing. FullStackTemplate owns the shared React/Django foundation and MCP framework. Infrastructure owns host ingress and common release tooling.

<a id="repository-root-and-github"></a>

## 📁 Repository root and GitHub

| Location | What belongs here |
| --- | --- |
| Repository root | `README.md` introduces Notoli, `AGENTS.md` defines contributor agreements and `CHANGELOG.md` records changes for readers. Keep the license in `LICENSE.md` and Git rules in `.gitignore` and `.gitattributes`. Local databases, `.env` files, dependency installs, build output and caches stay outside source control. |
| `.github/` | Keep dependency update configuration in `dependabot.yml`. |
| `.github/workflows/` | Use GitHub Actions YAML for triggers, permissions and reusable workflow calls. `ci-orchestrator.yml` wires PR checks, `ci-auto-merge.yml` calls the Dependabot policy, and `alert-*.yml` routes security feeds. Document changed checks in [WORKFLOWS.md](WORKFLOWS.md). `ci-deploy.yml` is rendered from Infrastructure's release template. |
| [docs/](./) | Keep repository-wide guides here. This guide covers file placement. [SETUP.md](SETUP.md) covers configuration and [TICKETS.md](TICKETS.md) covers issue tracking. Put pipeline diagrams in [WORKFLOWS.md](WORKFLOWS.md) and automation upkeep in [MAINTENANCE.md](MAINTENANCE.md). |

Use JavaScript for executable GitHub automation helpers. A shared CI gate or scanner belongs in Infrastructure. Reviewer and alert-triage logic belongs in AgentHub. Both repositories place reusable helpers in `.github/scripts/` and keep each action's JavaScript beside its `action.yml`.

Notoli currently tracks workflow YAML and Dependabot configuration under `.github/`. For a helper unique to this repository, add `.github/scripts/<name>.js` and wire its `.test.js` into CI. Keep workflow and action metadata in YAML, fixtures and configuration in their data formats, and instructions in Markdown. Workflow steps may invoke tools from their owning directories, as the generated deployment workflow does with Python in `deploy/production/`. [GitHub setup](SETUP.md) · [Workflow guide](WORKFLOWS.md)

<a id="frontend"></a>

## 🖥️ Frontend

When someone edits task text, `ListTasksPage.jsx` calls `updateTask` in `notoliApiClient.js`, which sends an authenticated `PATCH` to `/api/tasks/<id>/`. `TaskViewSet` validates the request through its serializer and calls `tasks.services.update_task`. The MCP operation for editing a task calls that same domain service with its OAuth actor. Put a change to who may edit the task there, so both entry points enforce it. [Board API client](../frontend/src/services/boards/notoliApiClient.js) · [REST view](../backend/apps/tasks/views.py) · [Domain service](../backend/apps/tasks/services.py) · [MCP operations](../backend/apps/mcp/tools/operations.py)

| Location under `frontend/` | Where to put a change |
| --- | --- |
| `frontend/` root | `index.html` is the Vite entry document. Keep npm dependencies and scripts in `package.json` with `package-lock.json`, build and Vitest settings in `vite.config.mjs`, ESLint rules in `eslint.config.mjs`, and formatting in `.prettierrc.json` and `.prettierignore`. Browser build inputs are public. |
| `docker/` | Frontend production and hot-swap Dockerfiles, each with a matching `.dockerignore`, use `frontend/` as the build context. `nginx.conf` serves the built UI. Update its allowed browser paths when adding a route that users can open directly. |
| `public/` | Public web assets, such as the manifest and the browser icon referenced by `index.html`. Put connector listing art in `backend/apps/mcp/chatgpt/assets/`. |
| `src/` | `index.jsx` mounts React, `App.jsx` composes routes, providers and the shell, and `theme.js` defines Material UI settings and global styles through `CssBaseline`. Keep a page's layout with its component. |
| `src/components/app-core/` | Cross-app UI such as the auth form, route guard, header, notifications menu, [date picker](../frontend/src/components/app-core/Calendar.jsx), and [Settings dialog](../frontend/src/components/app-core/SettingsDialog.jsx). The dialog renders app-supplied content and handles focus and navigation between settings views. |
| `src/components/app/` | Notoli's board redirect, navigation drawer, and sharing dialog. [AppSettings](../frontend/src/components/app/AppSettings.jsx) loads and saves task preferences and opens the board and list controls in [VisibilitySettings](../frontend/src/components/app/VisibilitySettings.jsx). |
| `src/components/boards/` | Reusable pieces inside board and list pages, including the page shell, inline editor, row menu and sortable rows. |
| `src/pages/authentication/` | Route-level login, registration and recovery screens. Register new route paths in `App.jsx`. |
| `src/pages/connections/` | Connected Apps, OAuth consent and signed-in action approvals. |
| `src/pages/boards/` | Route-level list and task views. `BoardListsPage.jsx` lists a board's lists and `ListTasksPage.jsx` owns quick checklist actions. `TaskPage.jsx` handles inline title and description edits, shows `TaskActivity` and opens task properties in a drawer. The drawer and create dialog share the fields in `TaskEditor.jsx`. |
| `src/hooks/authentication/` | Reactive session access and guards for account or route changes. |
| `src/hooks/boards/` | The current session's board list, board details and task visibility. The checklist and note page use `useBoardDetails` to refresh eligible assignees when an editor opens. |
| `src/hooks/gestures/` | Shared touch recognition for the navigation drawer and page refresh. The drawer and refresh indicator render feedback in `src/components/app-core/`. |
| `src/hooks/notifications/` | Notification loading and state. Put its HTTP calls under `src/services/notifications/`. |
| `src/services/authentication/` | Auth requests, post-login return paths for connected apps, and browser session storage. |
| `src/services/boards/` | Board, list, task and sharing API requests, plus the per-user last-board preference. |
| `src/services/connections/` | Consent, approval and connection-management requests. |
| `src/services/http/` | Authenticated transport, token refresh, response parsing and API errors. |
| `src/services/navigation/` | Imperative navigation from outside React through the router or native browser. |
| `src/services/notifications/` | Calls to the notification endpoints. |
| `src/utils/` | Put pure board/list route matching beside `navigation.js`. Imperative navigation belongs in `src/services/navigation/`. |
| `src/test-helpers/` | Put shared render utilities, board fixtures and test-only layout calculations here. Keep feature assertions beside the implementation they exercise. |

In `frontend/src/`, organize `components/`, `pages/`, `hooks/` and `services/` one folder deep by purpose. Keep related modules and their tests together. Use lowercase folder names with hyphens between words. Use PascalCase `.jsx` for components and pages, `useName.js` for hooks, and `.js` for plain client or state logic. Shared styles belong in the Material UI theme. A component that needs its own stylesheet imports a sibling `Name.module.css` with the same basename. [Frontend style guide](../frontend/README.md#-style-guide)

Keep each API client in its feature's `src/services/<feature>/` folder. For example, board and task requests live in `src/services/boards/notoliApiClient.js`. Shared HTTP transport, token refresh, and response handling belong in `src/services/http/`. [Board API client](../frontend/src/services/boards/notoliApiClient.js) · [HTTP transport](../frontend/src/services/http/requestClient.js)

Give every application `.js` or `.jsx` module under `frontend/src/` a sibling `Name.test.js` or `Name.test.jsx`, including entry points and domain modules. The startup and component suites cover `src/theme.js`. Exercise `src/test-helpers/` through its callers. Neither needs a dedicated test. Test stylesheet behavior through the component that imports it. Use page suites for interactions that cross components. Vitest runs the listed DOM-independent suites in Node and the rest in jsdom. [Startup test](../frontend/src/index.test.jsx) · [Vitest configuration](../frontend/vite.config.mjs)

<a id="backend"></a>

## 🐍 Backend

The feedback app publishes explicit public submissions through the configured GitHub App installation. Django records the publication claim and queues its recovery task in one transaction when triage is enabled. The worker resumes from the issue’s saved classification after a partial failure. Infrastructure verifies Backlog on the JudeVerse project through its existing project workflow. Staff can still review stored private reports and approved handoffs in Django admin. [Setup and review procedure](FEEDBACK.md)

Start at [`triage.run`](../backend/apps/feedback/triage.py) to follow a published report. [`classification.py`](../backend/apps/feedback/classification.py) searches public issues and saves the model’s selections by repository and issue number. [`parents.py`](../backend/apps/feedback/parents.py) checks recent issues for an existing parent or a previous submission before creating a parent. [`links.py`](../backend/apps/feedback/links.py) verifies parent, peer and dependency links. [`branches.py`](../backend/apps/feedback/branches.py) checks published branches and records verified URLs.

| Location under `backend/` | Where to put a change |
| --- | --- |
| `backend/` root | `manage.py` runs Django commands. Declare Python dependencies in `pyproject.toml`, update `uv.lock` alongside them and keep Ruff policy in `ruff.toml`. |
| `config/` and `config/tests/` | Put project settings, installed apps, proxy trust, email configuration and the MCP profile in `settings.py`. Mount app route tables in `urls.py`. `asgi.py` wires Django and the optional MCP transport, and `wsgi.py` exposes WSGI. Add settings, email and proxy regressions under `config/tests/`. |
| `docker/` | Backend production and hot-swap Dockerfiles and their adjacent Dockerfile-specific ignore files. Both use `backend/` as the build context. |
| `apps/` | Django domain packages. In each model-owning app, put the schema in `models.py`, migrations under that app's `migrations/` and behavior regressions under its `tests/`. REST apps keep routes in `urls.py`, request and response shapes in `serializers.py`, and HTTP handling in `views.py`. |
| `apps/authentication/` | Custom user model, admin registration, registration and onboarding, JWT login and recovery. Keep schema history in `migrations/` and account, onboarding and recovery flows under `tests/`. |
| `apps/settings/` | Per-account settings API and completed-task timing. Board and list visibility uses the same actor-scoped services in `apps/tasks/` as MCP. |
| `apps/tasks/` | Board, List, Task, ordered ListTask relationships and task activity. `activity.py` records field and membership changes within their owning write transactions. Put membership, sharing, ordering, mutations and activity rules used by both REST and MCP in `services.py`. `signals.py` enforces the board boundary on list/task membership changes. Put schema changes in `migrations/` and regressions for access, ordering or the relevant resource in `tests/`. |
| `apps/notifications/` | Recipient-scoped notifications. `services.py` handles creation, recipient selection and read/clear operations. Put schema changes in `migrations/` and API, event delivery or bulk-operation tests in `tests/`. |
| `apps/feedback/` | `services.py` handles public submissions from REST and MCP. `publishing.py` publishes and recovers GitHub issues. `tasks.py` queues and retries work. `triage.py` applies a saved or new classification to the report and its related issues. Put behavior tests in `tests/`. |
| `apps/mcp/` | The MCP guide and packages for the shared framework, Notoli's connector behavior and ChatGPT listing. Use the locations below. |

### MCP

| Location under `backend/apps/mcp/` | Where to put a change |
| --- | --- |
| `framework/` and `framework/tests/` | Synchronized from FullStackTemplate. OAuth and consent, proxy checks, Streamable HTTP, ASGI routing and lifecycle belong here. Change shared behavior in the template first and adopt its profile, OAuth and transport tests here. |
| `tools/` | Notoli owns `server.py` for tool registration, `permissions.py` for scopes and current grants, `services.py` for dispatch, replay and approvals, `queries.py` for reads and locked snapshots, and `operations.py` for mutations through domain services. Put output shapes in `schemas.py`, formatting and result limits in `results.py`. `feedback.py` registers the feedback board and posting tools and calls `apps.feedback.services`. |
| `tools/migrations/` and `tools/tests/` | `tools/models.py` stores confirmations, per-actor locks and durable execution receipts. Put their schema history in `migrations/`, and test the connector's scopes, approvals, product operations, result limits and transport under `tests/`. |
| `chatgpt/` and `chatgpt/assets/` | `mcp.json` describes the public connection and OAuth client. `plugin.json` describes the listing and references its logo in `assets/`. The local `.gitignore` excludes ZIP archives and account-specific `.app.json` files. |

Notoli owns the OAuth issuer, credentials, grants, signed-in action approval and request receipts. Routine edits can run under the authorized actor. Deletions, collaborator removal, and `set_list_tasks` changes that omit an existing task from a list require separate signed-in approval in Notoli. Put the board access rule in the task service and the connector's preparation and replay checks in `backend/apps/mcp/tools/`. [Backend guide](../backend/README.md) · [MCP guide](../backend/apps/mcp/README.md)

<a id="deployment"></a>

## 🚀 Deployment

| Location | Where to put a change |
| --- | --- |
| `deploy/` | `compose.hotswap.yml` mounts editable source, `compose.yml` runs built images behind local HTTPS, and `nginx.conf` routes local requests between services. Commit local defaults to `.env.example` and keep machine-specific values in ignored `.env`. Keep local and production instructions together in `deploy/README.md`. |
| `deploy/production/` | `app.json` owns Notoli's domain, trusted proxy, networks, readiness probes and environment contract. `compose.yml` describes the app services. The shared gateway and certificates belong to Infrastructure. |
| [deploy/production/workers/](../deploy/production/workers/) | Infrastructure supplies the host worker modules included in each release bundle. `feedback_worker.py` prepares the Django worker, stops it before the SQLite backup and starts it after web readiness checks pass. The worker runs `triage_feedback` in `backend/apps/feedback/tasks.py`. |
| `deploy/tests/unit/` | Isolated release guards, such as readiness retry behavior and failure messages. The tracked tests are synchronized from Infrastructure's `deploy/tests/unit/`. |
| `deploy/tests/integration/` | Release bundle contracts, host preflight, startup and disposable Docker/SQLite checks. The tracked tests are synchronized from Infrastructure's `deploy/tests/integration/`. |

For a Notoli-specific readiness probe, edit `deploy/production/app.json`. For a common launcher change, edit Infrastructure's `deploy/release.py` and its tests first. Synchronize the launcher, workers, builder, tests and rendered `.github/workflows/ci-deploy.yml` with Infrastructure's `main`. Notoli deploys its own promoted `env-prod` revision at the subdomain root. [Deployment guide](../deploy/README.md)
