# 🐍 Notoli backend

Django serves Notoli’s boards, lists, tasks, accounts and notifications.

## 🧭 Structure

Start at the project URL configuration to trace a request to its Django app. The architecture guide lists folder owners and test locations. [Root routes](config/urls.py) · [Backend layout](../docs/ARCHITECTURE.md#backend)

| To change | Start here |
| --- | --- |
| Account registration, login or password recovery | [Authentication](apps/authentication/) |
| Recipient notifications | [Notifications](apps/notifications/) |
| Runtime settings and mail | [Django settings](config/settings.py) |
| Boards, lists, tasks and sharing | [Task services](apps/tasks/services.py) |

## 💻 Local development

Install uv 0.13.8 using the [official installation guide](https://docs.astral.sh/uv/getting-started/installation/).
uv manages Python 3.12 and the ignored `backend/.venv/`; Conda is not required.
From the repository root:

```powershell
uv sync --locked --project backend
uv run --locked --project backend python backend/manage.py migrate
Set-Location backend
uv run --locked uvicorn config.asgi:application --port 8000 --reload --no-proxy-headers
```

For Docker hot reload, follow the [deployment guide](../deploy/README.md).

Uvicorn serves REST and, when `DJANGO_MCP_ENABLED=1`, MCP. Django `runserver` serves REST/auth only.

## ⚙️ Configuration

Production (`DJANGO_DEBUG=0`) requires an explicit nonblank `DJANGO_SECRET_KEY`.
Static files use Django's default storage and the retained WhiteNoise middleware.

Local runs load ignored `backend/.env`. The database defaults to
`backend/db.sqlite3`; set `DJANGO_SQLITE_PATH` to use another local database.
Use `config/settings.py` for current defaults.

| Setting | Purpose |
| --- | --- |
| `DJANGO_SECRET_KEY`, `DJANGO_DEBUG` | Stable local signing key and debug mode; use a private key and disable debug in production. |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated accepted hosts. |
| `DJANGO_CORS_ALLOWED_ORIGINS`, `DJANGO_CSRF_TRUSTED_ORIGINS` | Explicit frontend origins, including the port during development. |
| `DJANGO_FRONTEND_BASE_URL` | Browser redirects and password-reset links. |
| `DJANGO_MCP_ENABLED` | Only `1` enables MCP; backend and local Docker example default off. Production policy explicitly enables it. |
| `DJANGO_EMAIL_BACKEND`, `DJANGO_DEFAULT_FROM_EMAIL` | Delivery backend and sender. |
| `DJANGO_EMAIL_HOST`, `DJANGO_EMAIL_PORT`, `DJANGO_EMAIL_USE_TLS` | SMTP configuration when using an SMTP backend. |
| `DJANGO_EMAIL_HOST_USER`, `DJANGO_EMAIL_HOST_KEY`, `DJANGO_EMAIL_TIMEOUT` | Delivery credentials and timeout; keep credentials out of source control. |

With `DJANGO_DEBUG=0`, startup requires a nonblank secret. A stable local key
keeps sessions valid across restarts. `DJANGO_MCP_BASE_URL` is the OAuth issuer
origin; its exact resource is `<origin>/mcp`. Run Uvicorn with `--no-proxy-headers`.
Only exact IPs in `DJANGO_TRUSTED_PROXY_IPS` may supply forwarded scheme/client
metadata; other forwarded headers are stripped. Local development trusts none.
Production supplies Nginx's exact private IP and exposes no backend host port.
See the [production network contract](../deploy/README.md#production-configuration).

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

Registration, login and reset preserve passwords exactly, including leading and
trailing spaces. Request serializers reject malformed credential/link types with
HTTP 400; email addresses are trimmed and normalized. Registration returns an
explicit client error for duplicate identities and rolls back account creation,
required onboarding and session creation together if any step fails. Recovery
responses remain generic for valid email-shaped input.

JWT auth is provided by `djangorestframework-simplejwt`.

Common endpoints:

- `POST /auth/register/` -> creates a user; returns `access`, `refresh`, `username`, `email`, and `board_id`
- `POST /auth/login/` -> accepts `email` (preferred) or `username`, plus `password`; returns `access`, `refresh`, `username`, and `email`
- `POST /auth/refresh/` -> exchanges `refresh` for a new `access`
- `POST /auth/forgot-password/` -> accepts `email`; sends a reset link if the account exists and returns a generic success message
- `POST /auth/reset-password/` -> accepts `uid`, `token`, and `password`; sets a new password when the token is valid

Signup explicitly saves the account and creates its starter board before issuing
session tokens. Registration returns the ID of that board. Django admin and
ordinary new-user saves use the same account setup. The starter board is named
after the username, such as `"andrew's Board"`. An email-derived name capitalizes
the first letter of the prefix, such as `"Example_02's Board"` for
`example_02@gmail.com`. The lists `Grocery List`, `Chores List`, and `Todo List`
contain sample tasks defined in [task services](apps/tasks/services.py).

All `/api/*` endpoints require:

- Header: `Authorization: Bearer <accessToken>`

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
and save the task and its ordered list membership in one transaction. The
[task API tests](apps/tasks/tests/test_tasks.py) read the saved status back from SQLite.

- A board contains lists and tasks.
- A list belongs to one board and orders tasks from that board.
- A task has `text`, an optional description, and a status. A task can appear in multiple lists.
- A notification belongs to one recipient and stores its read status and a copy of the board name.

### Permissions, ordering, and notifications

- Lists and tasks inherit access from the board's owner, creator, and collaborators. Each list and task records its own creator in `created_by`.
- Board owners can update board metadata and delete boards; collaborators receive a 403 response for board `PATCH`/`DELETE` attempts while retaining read access to shared boards.
- Board owners can manage board collaborators with `POST /api/boards/<id>/collaborators/` using `{ "identifier": "<username-or-email>" }` and `DELETE /api/boards/<id>/collaborators/<user_id>/`.
- Board responses include `owner_details` and `collaborators_details` summaries for sharing/access UI.
- Lists are returned in their saved board order. Persist a new board order with `PATCH /api/lists/reorder/` and `{ "board": <id>, "ordered_ids": [<list-id>, ...] }`.
- Tasks inside a list are returned in their saved order. Persist a new task order with `PATCH /api/tasks/reorder/` and `{ "list": <id>, "ordered_ids": [<task-id>, ...] }`.
- Each `ListTask` membership stores the task's position in that list.
- Tasks use `/api/tasks/` with a `text` field. List membership uses `tasks`. Notification responses expose `task`, `task_text`, and `task_*` event values. The Django app label `notes` preserves migration history.
- Notifications are only visible to their recipient. Clients can list them with `GET /api/notifications/`, mark one read with `PATCH /api/notifications/<id>/`, clear one with `DELETE /api/notifications/<id>/`, mark all read with `PATCH /api/notifications/mark-all-read/`, and clear all with `DELETE /api/notifications/clear-all/`.
- Notification responses include board, list, and task context plus `target_path` for navigation.
- Shared board activity notifies other board members about board renames and deletions, list and task changes, task completions, and collaborator changes. Added and removed collaborators also receive a direct notification.
- Board, list, and task activity notifications are best effort. If a notification write fails, the backend logs the failure and saves the edit. The add and remove collaborator actions save their notifications and the access change in one transaction. Both roll back on failure.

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
