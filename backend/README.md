# 🐍 Notoli backend

Django serves Notoli’s boards, lists, tasks, accounts and notifications.

## 🧭 Structure

Start at the project URL configuration to trace a request to its Django app. The architecture guide lists folder owners and test locations. [Root routes](config/urls.py) · [Backend layout](../docs/ARCHITECTURE.md#backend)

| To change | Start here |
| --- | --- |
| Account registration, login or password recovery | [Authentication](apps/authentication/) |
| Recipient notifications | [Notifications](apps/notifications/) |
| Public feedback publishing, private historical reports and staff review | [Feedback app](apps/feedback/) · [Setup and review](../docs/FEEDBACK.md) |
| Runtime settings and mail | [Django settings](config/settings.py) |
| Boards, lists, tasks and sharing | [Task services](apps/tasks/services.py) |

## 💻 Local development

Install uv 0.13.8 using the [official installation guide](https://docs.astral.sh/uv/getting-started/installation/).
uv manages Python 3.12 and the ignored `backend/.venv/`; Conda is not required.
From the repository root:

```powershell
uv sync --locked --project backend
uv run --locked --project backend python backend/manage.py migrate
uv run --locked --project backend uvicorn config.asgi:application --app-dir backend --port 8000 --reload --no-proxy-headers
```

Uvicorn serves REST in both modes. Set `DJANGO_MCP_ENABLED=1` to enable MCP as well. For Docker hot reload, follow the [deployment guide](../deploy/README.md).

## ⚙️ Configuration

Local runs load `backend/.env` and use `backend/db.sqlite3` unless `DJANGO_SQLITE_PATH` overrides it. WhiteNoise serves static files. [Django settings](config/settings.py)

| Setting | Purpose |
| --- | --- |
| `DJANGO_SECRET_KEY`, `DJANGO_DEBUG` | A stable local key keeps sessions valid across restarts. Production requires a nonblank secret with `DJANGO_DEBUG=0`. |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated accepted hosts. |
| `DJANGO_CORS_ALLOWED_ORIGINS`, `DJANGO_CSRF_TRUSTED_ORIGINS` | Explicit frontend origins, including the port during development. |
| `DJANGO_FRONTEND_BASE_URL` | Browser redirects and password-reset links. |
| `DJANGO_MCP_ENABLED` | Only `1` enables MCP; backend and local Docker example default off. Production policy explicitly enables it. |
| `DJANGO_EMAIL_BACKEND`, `DJANGO_DEFAULT_FROM_EMAIL` | Delivery backend and sender. |
| `DJANGO_EMAIL_HOST`, `DJANGO_EMAIL_PORT`, `DJANGO_EMAIL_USE_TLS` | SMTP configuration when using an SMTP backend. |
| `DJANGO_EMAIL_HOST_USER`, `DJANGO_EMAIL_HOST_KEY`, `DJANGO_EMAIL_TIMEOUT` | Delivery credentials and timeout; keep credentials out of source control. |

`DJANGO_MCP_BASE_URL` sets the OAuth issuer and `<origin>/mcp` resource. Run Uvicorn with `--no-proxy-headers`. The app accepts forwarded scheme and client metadata only from exact IPs in `DJANGO_TRUSTED_PROXY_IPS`. Direct local development trusts none. [Production network configuration](../deploy/README.md#production-configuration)

## 🗺️ API routes

Top-level routes (without any path prefix):

- Auth: `/auth/` (register/login/refresh)
- API: `/api/` (boards/lists/tasks/notifications)
- Admin: `/admin/`
- MCP: `/mcp` (Streamable HTTP, exact path without trailing slash)
- OAuth for MCP: `/auth/mcp/` and discovery at `/.well-known/oauth-authorization-server` and `/.well-known/oauth-protected-resource/mcp`

Production serves these routes from the subdomain root at `https://notoli.judeandrewalaba.com`.

<a id="-authentication-api"></a>

### Authentication API

Authenticated clients read their own preferences with `GET /api/settings/` and update individual preferences with `PATCH /api/settings/`. Both return the current settings. Defaults are `auto_hide_timing: "off"`, `descriptive_task_modal: false`, `activity_default_filter: "all"`, `compact_actions: true` and `group_field_changes: true`. The opening filter accepts `comments` or `all`. Compact display and five-minute grouping affect only how the client presents activity. Auto-hide timing accepts `off`, `immediate`, `5m`, or `24h`. The descriptive-task preference controls whether tapping a checklist title opens the note page or toggles completion. Both modes provide a page link.

`GET /api/settings/visibility/` returns all accessible boards and lists with their individual visibility flags. Patch the same URL with `{"kind":"list","item_id":42,"visible":false}` to change one preference. Board and list collections apply these preferences to discovery. Direct links retain their usual membership checks. Turning a board back on restores its previous list choices.

Notoli uses the template’s account endpoints for registration, login, token refresh and password recovery. All `/api/` requests require `Authorization: Bearer <accessToken>`. [Local routes](apps/authentication/urls.py) · [Shared request and response fields](https://github.com/VanillaIceCube/fullstack-template/blob/main/backend/README.md#-authentication-api)

Registration also returns `board_id`. The account, starter board and session tokens are created in one transaction. Users created through Django admin receive the same starter board. It uses the username (for example, `andrew's Board`) or the capitalized email prefix (`Example_02's Board`). The board starts with Grocery List, Chores List and Todo List. [Starter tasks](apps/tasks/services.py)

## 🧱 Data model and access

Domain writes recheck live board membership and ownership under a
transaction; caller-provided or previously fetched objects do not authorize a
write. Removing a collaborator also removes access to lists and tasks they
created on that board. List creation retains its existing successful-write
behavior if activity delivery fails; other domain writes and their activity
records roll back together.

The [task page](../frontend/src/pages/boards/ListTasksPage.jsx) creates a task
with its list ID and completes it by patching its status. The [task views](apps/tasks/views.py)
validate the request. The [task services](apps/tasks/services.py) check board access
and save the task and its list position in one transaction. The
[task API tests](apps/tasks/tests/test_tasks.py) read the saved status back from SQLite.

- A board contains lists.
- A list belongs to one board and orders tasks from that board.
- A task has `text`, an optional description, and a status. Each task belongs to exactly one list and inherits its board through that list.
- A notification belongs to one recipient and stores its read status and a copy of the board name.

### Permissions, ordering, and notifications

- Lists and tasks inherit access from the board's owner, creator, and collaborators. Each list and task records its own creator in `created_by`.
- Board owners can update board metadata and delete boards; collaborators receive a 403 response for board `PATCH`/`DELETE` attempts while retaining read access to shared boards.
- Board owners can manage board collaborators with `POST /api/boards/<id>/collaborators/` using `{ "identifier": "<username-or-email>" }` and `DELETE /api/boards/<id>/collaborators/<user_id>/`.
- Board responses include `owner_details` and `collaborators_details` summaries for sharing/access UI.
- Lists are returned in their saved board order. Persist a new board order with `PATCH /api/lists/reorder/` and `{ "board": <id>, "ordered_ids": [<list-id>, ...] }`.
- Tasks inside a list are returned in their saved order. Persist a new task order with `PATCH /api/tasks/reorder/` and `{ "list": <id>, "ordered_ids": [<task-id>, ...] }`.
- Each task stores its own `position`. Ties use the task ID.
- Tasks use `/api/tasks/` with a `text` field. Supply `list` on creation. A list’s `tasks` array is read-only. Notification responses expose `task`, `task_text`, and `task_*` event values. The Django app label `notes` preserves migration history.
- Notifications are only visible to their recipient. Clients can list them with `GET /api/notifications/`, mark one read with `PATCH /api/notifications/<id>/`, clear one with `DELETE /api/notifications/<id>/`, mark all read with `PATCH /api/notifications/mark-all-read/`, and clear all with `DELETE /api/notifications/clear-all/`.
- Notification responses include board, list, and task context plus `target_path` for navigation.
- Shared board activity notifies other board members about board renames and deletions, list and task changes, task completions, and collaborator changes. Added and removed collaborators also receive a direct notification.
- Board, list, and task activity notifications are best effort. If a notification write fails, the backend logs the failure and saves the edit. The add and remove collaborator actions save their notifications and the access change in one transaction. Both roll back on failure.

Admin, REST and MCP changes record the first read time and clear it on unread.
Repeated reads keep the original time. Unrelated edits leave both fields alone.
There is no historical backfill. An explicit API read with a missing time
records when the read was requested. Marking unread clears a stray timestamp.

### Migrating existing tasks

Before applying `notes.0022`, pause writes and take a restorable database backup.
The migration reports counts for tasks in zero, one or several lists and stops
on any cross-board link. Resolve such links before retrying. Single placements
stay in place. For several placements, the lowest surviving membership ID wins.
The migration preserves relative order, breaking old position ties by membership ID.
Each affected board gets a new **Recovered tasks** list at the end for unlisted
tasks, ordered by task ID. An existing list with that name is left alone.
Everyone with board access can see the recovered tasks.

Compare counts, IDs, board access and list order before resuming writes.
For immediate rollback with writes still paused, run `python manage.py migrate notes 0021`
using the new code before restoring the earlier application version.
`TaskPlacementBackup` retains original link IDs, lists and positions per task.
Rollback restores unlisted tasks to their original state and keeps new tasks
in their lists. A deleted original list prevents automatic restoration. Use
the database backup for missing data or to undo later writes.

### Board and list changes

Keep the `updated_at` and `revision` from the board or list you reviewed.
For PATCH or PUT, send `expected_updated_at` in the request body. When
replacing `collaborators`, also send `expected_revision` in the body.

For DELETE, send the opaque `revision` as the `expected_revision` query
parameter. Only empty lists can be deleted. Hide a nonempty list to keep its tasks.
A board removal also checks collaborators, hidden lists, tasks and new task activity. These changes can leave `updated_at` unchanged.

Missing or malformed values return 400. A conflict returns 409 after access
checks. Reload the affected records and wait for the user to act again.

### Task details

Keep the exact `updated_at` returned when editing starts. Send it as
`expected_updated_at` in the PATCH or PUT body.
A missing or invalid timestamp returns 400. A newer task returns 409 after
the access check. Fetch the current task and review it with the draft before
retrying.

For DELETE, send the revision shown when the menu opened in the
`expected_updated_at` query parameter. On 409, reload the task and wait for
the user to choose Remove again. Never retry the deletion automatically.

Create tasks with one list ID and a required title (`text`, up to 255 characters). `description` accepts longer text and clears with an empty string. `priority` accepts `Very Low`, `Low`, `Medium`, `High`, or `Very High`. It defaults to `Medium` and cannot be cleared. `due_date` is a calendar date (`YYYY-MM-DD`) and clears with `null`. Send a member’s user ID as `assignee`, or `null` to unassign. Board details include `eligible_assignees` with IDs and display names. Task reads include the assigned ID, `assignee_name`, the list ID (`list`), `list_name`, `position` and the derived `board` ID. Edits cannot change a task’s list or a list’s board.

On a task PATCH, omitted fields keep their values. Each authenticated task save records its actor in read-only `updated_by` and `updated_by_name`, independently of the creator and closer. Historical updates and automatic changes without an identifiable actor have a null editor. Removing a member from a board clears their assignments there.

Closing a task with `Complete` (shown as Done) or `Cancelled` sets the read-only `completed_at`, `completed_by`, and `completed_by_name` fields. Later edits preserve them until the task is reopened. Each viewer’s auto-hide timing uses the completion timestamp. Older completions can have a null closer, and tasks that predate completion tracking use their last update as the completion time.

### Task activity

Board members can post a comment with `POST /api/tasks/<id>/comments/` and a JSON `body` of 1 to 2,000 characters after trimming. Posting a comment leaves the note's fields and last-edit timestamp intact.

`GET /api/tasks/<id>/activity/` returns the latest 30 entries in chronological order. Each entry includes its author, source, timestamp and, for a field change, previous and new values. Set `kind` to `all`, `comments`, `history`, or `status` (status transitions only). Use `before=<oldest id>` for earlier pages or `after=<newest id>` for new entries. The response contains `results` and `has_more` in the requested direction. History entries include `previous_id`, the preceding event ID on this task before filtering, or null for the first event. This preserves breaks between edits across hidden comments and page boundaries. History is read-only. Existing notes start recording when the migration ships.

### Task listing filters

`GET /api/tasks/` accepts the following parameters within an optional board or list scope. All supplied filters must match. The web list requests `status=all` for personal auto-hide timing and full-list reordering.

| Parameter | Behavior | Default |
| --- | --- | --- |
| `status` | `open` includes Not Started, In Progress and Blocked. `closed` includes Complete and Cancelled. `all` includes the full history. | `open_or_recent`, including all open tasks and any task updated within the past 24 hours |
| `search` | Case-insensitive substring in task text or description, up to 255 characters | Any text |
| `created_by` | `me` or a positive numeric user ID | Any creator |
| `created_from`, `created_before` | Creation time | Unbounded |
| `updated_from`, `updated_before` | Last saved update time | Unbounded |
| `completed_from`, `completed_before` | Completion time of currently completed tasks | Unbounded |
| `sort` | `updated_desc` for newest updates first or `updated_asc` for oldest first. Ties use ascending task ID. | Existing order, including saved order within a list |

Each date bound accepts `YYYY-MM-DD` at midnight UTC or an ISO timestamp with a time zone. Lower bounds are inclusive and upper bounds exclusive. Either can be used alone. Invalid filter values and empty or reversed date ranges return HTTP 400.

To find tasks you created that were completed in November, use `?created_by=me&status=closed&completed_from=2026-11-01&completed_before=2026-12-01`. Omit `created_by` to include tasks created by anyone.

## ✉️ Email

Local development writes messages to the console. For Resend, set `DJANGO_EMAIL_BACKEND=anymail.backends.resend.EmailBackend`, supply `DJANGO_EMAIL_HOST_KEY` privately, and use a verified sender in `DJANGO_DEFAULT_FROM_EMAIL`. For SMTP, use `django.core.mail.backends.smtp.EmailBackend` and the SMTP settings above. [Email configuration tests](config/tests/test_email_configuration.py) · [Production inputs](../deploy/README.md#production-configuration)

Resend uses a 10-second timeout by default. A timeout can follow provider acceptance, so sending has no automatic retry. Password recovery gives the same public response for known and unknown accounts and logs a fixed error without provider data, recipients or reset tokens. [Delivery tests](config/tests/test_email_delivery.py) · [Account tests](apps/authentication/tests/)

## 🔌 MCP integration

Notoli’s MCP registry calls the same board, list, task and notification services as the REST API. The MCP guide owns tool permissions, app approval and client registration. [MCP guide](apps/mcp/README.md)

<a id="checks"></a>

## 🧪 Checks

Use Django’s test runner from the repository root with the explicit `backend` label. Keep regression cases with the app or configuration they exercise. [Backend file placement](../docs/ARCHITECTURE.md#backend)

Task tests separate board/list APIs from task lifecycle, access and membership;
`apps/tasks/tests/test_ordering.py` covers both board-list and per-list task order.
Authentication retains onboarding and HTTP-method coverage. Notification events
and bulk actions, app-owned MCP tools and exact proxy trust retain their own
groups. The ordinary profile defaults MCP off. Run the app-owned MCP suites
separately with `DJANGO_MCP_ENABLED=1 DJANGO_MCP_BASE_URL=http://localhost:8000`
from `backend/`, targeting `apps.mcp.framework apps.mcp.tools`. CI runs both profiles.

From the repository root:

```powershell
uv run --locked --project backend python backend/manage.py test backend
uv run --locked --project backend ruff check backend
uv run --locked --project backend ruff format backend --check
uv run --locked --project backend python backend/manage.py makemigrations --check --dry-run
```

## 🛠️ Maintenance

Declare runtime dependencies in `pyproject.toml` and test/lint tools in its
`dev` group. Commit the generated `uv.lock`; `uv sync --locked` rejects stale
locks. Add/remove dependencies with `uv add` / `uv remove` from `backend/`,
and use `uv lock --upgrade-package <name>` for a deliberate upgrade. Keep
`project.requires-python` aligned with Python 3.12 in CI and Docker.
Django uses its default test runner and secure password hashing; focused tests may
override hashing within their own test scope.
See [Docker dependency maintenance](../deploy/README.md#development-dependency-reproducibility).

## 🚀 Production

The app release runs Django checks and migrations against the production database after taking a backup. The deployment guide owns host settings, proxy trust and release acceptance. [Production releases](../deploy/README.md#-production-releases) · [Release checks](../deploy/README.md#release-checks)
