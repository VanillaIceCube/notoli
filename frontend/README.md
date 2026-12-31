# 🖥️ Notoli frontend

The React frontend uses Vite and Material UI for authentication, navigation and boards, lists and tasks.

## 🧭 Structure

Start with the entry points below. The architecture guide covers folder ownership, module names, and which source files need a sibling test. [Frontend file placement](../docs/ARCHITECTURE.md#frontend)

| To change                                       | Start here                                                                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Routes and layout                               | [App](src/App.jsx)                                                                                                                 |
| Account settings                                | [Shared dialog](src/components/app-core/SettingsDialog.jsx), [Notoli preferences](src/components/app/AppSettings.jsx)              |
| Header and notifications                        | [AppHeader](src/components/app-core/AppHeader.jsx), [NotificationsMenu](src/components/app-core/NotificationsMenu.jsx)             |
| Sign-in, registration, and password reset       | [AuthForm](src/components/app-core/AuthForm.jsx) and [route pages](src/pages/authentication/)                                      |
| Shared colors, typography, and component styles | [Theme](src/theme.js)                                                                                                              |
| Preferred board on sign-in                      | [BoardHomeRedirect](src/components/app/BoardHomeRedirect.jsx)                                                                      |
| Board navigation and sharing                    | [BoardNavigationDrawer](src/components/app/BoardNavigationDrawer.jsx), [BoardShareDialog](src/components/app/BoardShareDialog.jsx) |
| Lists and tasks                                 | [BoardListsPage](src/pages/boards/BoardListsPage.jsx), [ListTasksPage](src/pages/boards/ListTasksPage.jsx)                         |

## 💻 Local development

Show progress and actionable errors inline with [RequestStatus](src/components/app-core/RequestStatus.jsx). Keep the failed item visible and retry the action the user chose. Use [useSnackbar](src/components/app-core/AppSnackbar.jsx) for brief confirmations after success. Repeating an action restarts the timer. Check the current session before showing an asynchronous result. If a dialog or drawer stays open, call `useSnackbarState()` and render its `snackbar` inside that surface so screen readers and keyboard users can reach the confirmation.

Pass a button to the `action` prop of `AppSnackbar` to replace the default close button. With `duration={null}`, the message stays open until the caller dismisses it. Clicking the action does not call `onClose`. For Undo, restore the item and clear the removal state so the snackbar disappears.

The signed-in drawer includes an explicitly public GitHub feedback form when enabled. [FeedbackEntry](src/components/app-core/FeedbackEntry.jsx) passes a theme-aware style object as the fourth argument to `showSnackbar(severity, message, duration, alertSx)` so the confirmation can wrap its issue link without changing other alerts. See the [configuration and staff review guide](../docs/FEEDBACK.md).

Use Node.js 24.15+ within 24.x or Node.js 26.x, matching `package.json`.
From the repository root:

```powershell
Set-Location frontend
npm ci
npm start
```

Vite listens on local port 3000. The Docker profile also sets the application hostname and API origin. [Local Docker setup](../deploy/README.md#-local-development)

## ⚙️ Configuration

`VITE_API_BASE_URL` sets the API origin. An unset value in native development uses `http://localhost:8000`. An explicitly empty value uses the page’s origin. Development Compose sets it at runtime. Production Docker builds compile an empty value into `dist/`. Treat all Vite variables as public.

The browser checks Django’s public OAuth resource metadata to discover MCP. Set `DJANGO_MCP_ENABLED=1` on the backend and restart it to enable live connections and consent routes.

Vite’s `base` sets the router and asset prefix independently of the API origin. Production serves the app at the domain root. Nginx serves deep links through the SPA fallback. A subdirectory deployment also needs matching server and API routes. [Frontend Nginx routes](docker/nginx.conf)

## 🗺️ Routes and behavior

The production frontend returns HTTP 404 for unknown paths, including old plural board links. The REST collection remains `/api/boards/`.

Route pages load through `React.lazy` and the shared `RouteContent` boundary.
The application shell stays usable while a page loads. Authentication guards
run before protected lazy pages render, and a failed import offers a full-page
reload at the current URL, preserving its query and deployment base. Navigating
to another route clears that route's error state. The build emits separate page
chunks; shared vendor code remains part of the signed-out dependency graph.

Board and list pages have separate boundaries for the active page and the next
page. The active page stays visible until the next page is ready. A failed
import shows recovery controls for the next page.

- `/` opens the last accessible board or the first accessible board by ID
- `/board/:boardId` shows lists for a board
- `/board/:boardId/list/:listId` shows tasks for a list
- `/board/:boardId/task/:taskId` opens a note when **Descriptive Tasks** is on. The Ticket Record shows the task’s single list and its board. With `?list=:listId`, the back button shows the originating list’s name and returns to that list. A link without a list returns to the board.
- Public auth routes: `/login`, `/register`, `/forgot-password`, `/reset-password?uid=<...>&token=<...>`
- `/connections/authorize` displays OAuth consent for a pending application request
- `/connections` lists and revokes Connected Apps (also available in the profile menu)
- Everything else requires auth

All four authentication pages use the shared `AuthForm` for layout and submit controls.
Sign-in uses the `ruled` layout to place the fields directly on the notebook page.
Registration and password recovery keep the inset field group.
Authentication-page navigation uses Material UI `Link` with React Router `Link`,
so each destination has a real `href`, Tab/Enter access, and native new-tab
behavior without submitting its form. Regression tests cover all five links
with the real router.

Navigation utilities accept `/board/` and `/boards/` inputs, strip query strings,
fragments, and a trailing slash, and ignore invalid paths or navigators. Public
React routes and generated links use `/board/`; `/boards/` is a helper input
compatibility form, not an additional React route.

<a id="-board-and-list-behavior"></a>

### Board and list behavior

<a id="-board-sharing"></a>

#### Board sharing

Use **Hide** in a board or list menu to remove it from your navigation. In **Settings**, the **Visibility** section groups **Auto-hide completed tasks** and **Board/List Visibility**. Switches save immediately for your account. Switching a board off preserves its individual list choices.

Board management lives in the right sidebar. Open the Board list, use a board row's action menu, and choose Share. The Share dialog displays the board owner and collaborators. Owners can add collaborators by username/email and remove collaborators; non-owners can view access in read-only mode.

If someone changes a board or list while you rename it, copy your draft before closing it. Reopen **Rename** to review the latest name and apply your changes.

**Remove** works in one click. If the board, list or what you would remove has changed, Notoli refreshes the rows and leaves everything in place. Review the contents before choosing **Remove** again. You can remove an empty list. To get a populated list out of your navigation, choose **Hide**. Removing a board deletes its lists and tasks.

#### Tasks

By default, tapping a title toggles completion. Note links return to the list or board without opening the note. Turn on **Settings → Descriptive Tasks** to open notes from their titles or shared links and use **Details** during quick add. The checkbox, inline rename and reorder controls work in either mode. Each person on a shared board chooses their own setting.

Use the pencil to edit the title. The description saves when you leave the field. Open **Details** to change the assignee, priority, status or due date and see the Ticket Record. Changes to these fields save immediately. The drawer opens from the right on desktop and from the bottom on phones.

If a task changes while you edit it, Notoli keeps your draft visible. Copy any text you want to keep before closing the draft. Reopen the task to review the current version and reapply your changes.

Choose **Remove** to delete a task immediately. If someone changed the task after you opened its menu, Notoli blocks the deletion and refreshes the list. Review the updated task before choosing **Remove** again.

**Activity log** opens on All activity unless you choose Comments in **Settings → Task activity**. Switching between Comments, All activity and Field changes on a task keeps your draft and leaves the saved default alone. **Load earlier activity** retrieves older entries.

**Compact actions** and **Group field changes** are on by default. The log stays open. With compact actions on, select a row to slide its details open or closed. Reduced motion skips the animation. **Group field changes** combines consecutive edits by the same person from the same source within five minutes of the first edit. A comment starts a new group even in Field changes. Expand a group to see every transition, including repeated edits and the time of each save. Title and description edits each show the full **Was** and **Now** text in a separate lined bubble. Short changes such as status and priority appear inline. Single edits show the field name and icon once in the header. Grouped edits label each field in the details. Turn grouping off for separate rows or turn compact actions off to show all fields expanded.

Tasks in a list render as checklist rows. Checking a task sets its `status` to `Complete` and strikes through the task text immediately. Unchecking sets it to `Not Started`. The page displays `Complete` as **Done**. **Not Started**, **In Progress** and **Blocked** are open. **Done** and **Cancelled** are checked and follow your auto-hide setting.

Authentication and notification requests live in `src/services/authentication/authApiClient.js` and `src/services/notifications/notificationApiClient.js`. The board, list and task client `src/services/boards/notoliApiClient.js` uses `/api/tasks/` with the `text` field.

#### In-app notifications

The app bar notification icon opens a popover with the newest notifications first. Unread notifications show a badge count and can be marked read all at once. Clicking a notification opens its target board or list when the backend provides `target_path`, and each notification can be cleared individually. Notification API failures are shown inside the popover and do not block the rest of the page.

#### Drag-and-drop reordering

To reorder lists or tasks, open a row’s action menu and choose **Reorder**. Drag rows by the handles on the right, or focus a handle, press Space, move with the arrow keys and press Space again. Each drop appears immediately. Saves run in order, keeping hidden rows in their slots. If the last save fails, drag again from the last saved order. Select **Done Reordering** to return to the regular list.

Repeated readiness events from the active board or list must leave the route state unchanged. Reapplying it can trap the page in a render loop.

Use semantic links for destinations and buttons for actions; retain keyboard
and native new-tab coverage. Drawer mutations use the shared structured-error
helper and snackbar feedback, guard missing tokens, and navigate away after
deleting the active board. Keep routing helper invalid-input coverage alongside
the documented singular/plural compatibility behavior.

Board, list and note navigation uses browser history. The header goes back one
entry when the parent opened the current page. A direct link uses the parent
route instead. Browser Back reveals the previous page without leaving the
drawer or Settings over it. Direct entry adds no artificial history.

To arrange visible boards, open a board’s three-dot menu and choose **Reorder**.
Drag the handles or press Space on a handle, move with the arrow keys and press
Space to drop. Each drop saves the order for your account in this browser.
Select **Done reordering** to return to board links. Your order does not
change anyone else’s view, move tasks or change which board opens at sign-in.

In both task views, pull down at the top to refresh. You can start on a task
title, a checkbox or the line between tasks. Swipe left to open navigation or
scroll normally away from the top. Reordering uses the dedicated drag handles.

#### Menu exit and refresh behavior

Keep permission-dependent menu selection through MUI's exit transition and clear
it at `onExited`; reopening replaces selection and cancels the previous exit.
Use direct menu children for keyboard navigation and restore focus to a named,
focusable trigger. A single proportional refresh-indicator spacer owns pull
displacement and holds space until completion; keep paper padding constant.
Cancellation never refreshes, overlapping requests are ignored, and failed callbacks
settle. Respect nested/document scroll and inactive route slots. Suppress competing
native root overscroll through a pending custom refresh; restore prior policy
immediately on route exit/unmount and once a disabled hook has settled.

## 🔐 Sessions and connections

The session store owns tokens and account identity in `sessionStorage`. Protected requests refresh once. Invalid credentials clear the session, and transient failures keep it available for retry. Guard pending requests and notifications against logout or an account change. [Session store](src/services/authentication/sessionState.js) · [Shared session behavior](https://github.com/VanillaIceCube/fullstack-template/blob/main/frontend/README.md#-sessions-and-connections)

Ordinary login goes to the home route, which chooses the preferred board.
The home route redirects without rendering a board picker. If no board is visible or the lookup fails, the navigation drawer opens with visibility settings or a retry action. The redirect and drawer share one board request.
Settings loads the signed-in account’s preferences each time the dialog opens. Changes to task preferences save immediately. A failed save restores the previous value and displays a retry message.

Task lists apply the auto-hide timing to completed tasks, including while a list stays open. Choose **Off** in Settings to bring completed tasks back to their original positions.
Token rotation refreshes that list, and drawer mutations keep the shared result current.
Connection login preserves the validated pending consent path and query. Connection pages use explicit JWT
headers and omit cookies. JWTs never enter OAuth callback URLs. Consent and
revocation stay account-bound; scopes and current membership remain enforced by
Django. See [Notoli's MCP integration](../backend/apps/mcp/README.md#application-tools) and
[client setup](../backend/apps/mcp/README.md#chatgpt).

The action-review page loads the preview with the signed-in user's JWT. It renders the preview as text, requires an explicit decision and keeps the signed ticket out of the URL. Open it in a top-level window. [Connection pages](src/pages/connections/Connections.jsx)

### Connections response contract

The client requires a JSON object before following a consent callback or confirming a revocation. Malformed successes and non-JSON errors leave a recoverable error in the UI. [Client and error handling](src/services/connections/connectionsClient.js) · [Response tests](src/services/connections/connectionsClient.test.js)

## 🎨 Style guide

Use the page and surface variables from `src/theme.js` for the dark document, pale-yellow panels and gray controls. Keep outlined fields white and inline editors transparent. The document uses the system font and content-box sizing, while Material UI controls use Roboto. Keep keyboard traversal in visual order. [Notoli theme](src/theme.js) · [Shared theme conventions](https://github.com/VanillaIceCube/fullstack-template/blob/main/frontend/README.md#foundations)

Put styles used by multiple components in the Material UI theme. For example, board lists and tasks both use the `boardRow` Paper variant. When a component needs its own layout, responsive rules, or animations, keep them in a sibling `Name.module.css` imported by that component. Use Material UI props for small spacing adjustments and inline styles for values calculated during a gesture. [Theme](src/theme.js) · [List task styles](src/pages/boards/ListTasksPage.module.css)

### Dividers

- Dialog and modal dividers should be inset to align with the content padding.
- Avoid full-bleed divider lines inside dialogs unless the surrounding surface also uses full-bleed sectioning.
- Use `<Divider variant="strong" />` for the heavier lines in board navigation, lists, and action menus. Use `<MenuItem dense>` for their compact actions.

### Dialog density

- Keep dialogs focused on the current task and avoid repeating identity fields.
- Prefer compact sections or responsive two-column layouts when a dialog compares two related groups, such as owner and collaborators.
- In member lists, show a display name plus one secondary identifier when possible instead of separate labeled username and email rows.
- Sharing dialogs should use a single `People with access` list with consistent user rows, avatars, role labels, and owner-only management controls.
- When a section heading already labels an input group, prefer placeholder text plus an accessible `aria-label` over a floating visual input label.
- Text field focus states use the Notoli control color globally. Keep input-label,
  outline and underline overrides in `src/theme.js`.

<a id="checks"></a>

## 🧪 Checks

The startup test boots the real React root, opens the signed-out login route and checks keyboard input, focus colors and document sizing. Use real routing and Material UI controls when testing board navigation or account changes. [Startup test](src/index.test.jsx) · [Test placement](../docs/ARCHITECTURE.md#frontend)

Run these from `frontend/`. The production build also runs strict lint. Use `npm run lint:fix` to apply available fixes.

```powershell
npm test
npm run lint:strict
npm run format:check
npm run build
```

Install Chromium once with `npx playwright install chromium` and run `npm run test:browser`.
The Vitest browser tests cover drawer selection and reordering, calendar dismissal,
feedback dialog layout and long client IDs on Connected Apps.

## 🛠️ Maintenance

Use `package.json` for supported dependency ranges and `package-lock.json` for installed versions. Keep shared React dependencies aligned across FullStackTemplate and its applications and product-specific packages in their owning app. [Package manifest](package.json) · [Lockfile](package-lock.json)

Keep Material UI and icons on compatible versions and regenerate the lockfile
together. Prefer `sx` and `slotProps`; preserve accessible control labels. Vitest loads sibling `.module.css` files in jsdom. Assert computed styles in the component suite and verify responsive geometry in a browser. Follow the Node range in `package.json`,
and verify clean installs, strict lint, formatting, tests and production builds.
See [Docker dependency maintenance](../deploy/README.md#development-dependency-reproducibility).

Keep Vitest projects isolated. Do not override the configured pool; use
`--maxWorkers=1` for serial profiling. The DOM worker memory limit and recycling
keep test environments independent without dropping authentication or domain assertions.

<a id="-related-guides"></a>

## 📚 Reference

- [Backend APIs](../backend/README.md).
- [MCP permissions and client setup](../backend/apps/mcp/README.md).
- [Local Docker and production releases](../deploy/README.md).
