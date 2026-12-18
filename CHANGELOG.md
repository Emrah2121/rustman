# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed
- macOS releases come as two installers, `Rustman_<version>_aarch64.dmg` (Apple Silicon) and
  `Rustman_<version>_x64.dmg` (Intel), built side by side instead of one universal build, which
  shortens releases. Installed copies keep updating as before.

## [0.7.0] - 2026-12-18

### Added
- Collection export: right-click a collection (or use its ⋯ menu) and choose Export to save it as a
  Postman Collection v2.1 file, with folders, params (disabled ones too), headers, bodies and
  authorization. Passwords, tokens and API keys are written blank unless you choose to include
  them. Rustman, Postman and most API clients can import the file.
- Command palette (Ctrl+Shift+P or Ctrl+P, or the ⌘ button in the top bar): fuzzy search over
  every command with its shortcut, environments (the active one is marked), other open tabs and
  saved requests by name or folder path.
- Header suggestions: the Headers table offers common header names as you type a key, and
  typical values for known headers (Content-Type, Accept, Authorization, Cache-Control…) in a
  dropdown under the value. Free text still works everywhere.

### Changed
- Form-data: every row, including the blank one, has a "Text ▾ / File" switch in the key cell.
- Response viewer: the fold arrows are drawn as even, centred chevrons in a wider gutter (they
  turn when a block is folded), and folded blocks show a clearer `…` placeholder.

## [0.6.0] - 2026-12-17

### Added
- `{{variables}}` are shown in blue in the URL, params, headers, authorization and body; undefined
  ones get a red wavy underline.
- Hovering a variable opens a small popover to see, change or add its value. Adding a value to a
  new or existing environment also selects that environment.
- Keyboard shortcuts: Ctrl+Tab / Ctrl+Shift+Tab (and Ctrl+PageDown / PageUp), Ctrl+1…9, Ctrl+B
  (sidebar), Ctrl+, (settings), Ctrl+O (import) and Ctrl+/ (a list of all shortcuts, also in the
  status bar).
- The APIs section offers importing an OpenAPI / Swagger spec.

### Changed
- Error messages no longer repeat "invalid input:", and undefined-variable errors explain how to
  set the value.
- The Import window and its parsers load only when opened (main bundle 370 KB → 354 KB).
- Release builds reuse a dependency cache kept warm on `main`.

### Fixed
- A rendering error in the sidebar, request editor or response viewer is contained to that area
  instead of blanking the whole window.

## [0.5.0] - 2026-12-17

### Added
- New Import window: paste text, drop files anywhere on it, or select files or whole folders.
  Supports cURL, Postman Collection v2.0/v2.1 (folders, auth inheritance, bodies, path and
  collection variables), Postman environments, and OpenAPI 3 / Swagger 2 in JSON or YAML (one
  request per operation, grouped by tag, `{{baseUrl}}` and example bodies). Collections are
  written in one transaction; secrets go to the OS credential store. Imported scripts are never
  run.

### Fixed
- The top bar no longer clips the logo or overlaps the search field in narrow windows.

## [0.4.0] - 2026-12-17

### Added
- Environments: named sets of variables used as `{{name}}` in the URL, headers, authorization and
  body, with an editor, an active-environment menu and built-in values (`$guid`, `$timestamp`,
  `$isoTimestamp`, `$randomInt`). Undefined variables are reported by name before sending.
- File uploads: form-data fields can be files, and a new binary body mode sends a file as the
  body. Files are streamed from disk.
- Save a response body to a file.
- cURL import (Import button, or paste a command into the URL bar) and "Code" view to copy a
  request as cURL.
- Requests in the sidebar can be reordered by drag and drop (or Move up / Move down).
- Auto-save setting (Settings → Requests): saved requests are written shortly after each edit.
  The Save button shows a spinner while saving.

### Changed
- Requests and folders are listed in the order they were created instead of alphabetically.

### Security
- Auth passwords, tokens, API key values and secret environment variables are stored in the OS
  credential store instead of the database. Secrets saved by earlier versions are migrated.

## [0.3.1] - 2026-12-17

### Added
- When a new version is found, a popup offers to update right away ("Update now" / "Later"),
  and an orange Update button stays in the top bar. Running apps check again every 6 hours.

## [0.3.0] - 2026-12-17

### Changed
- New interface layout: light theme by default, top search bar for saved requests (Ctrl+K),
  sidebar sections as tabs above the panel, filter field and hover actions in the collections
  tree, rounded request tabs with the environment selector beside them, breadcrumb with Save,
  larger URL bar with a blue Send button, section tabs with content dots and counts.
- Request body: none / form-data / x-www-form-urlencoded / raw (JSON or Text) options, a code
  editor with line numbers and undo, and Beautify (changes whitespace only, numbers stay exact).

## [0.2.0] - 2026-12-17

### Added
- In-app updates: Rustman checks the latest GitHub release at startup and shows an **Update**
  button when a newer version exists; updates are signature-verified, installed and the app
  restarts. "Check for updates" in Settings → About.
- Release workflow that builds signed installers and the updater manifest for version tags.
- Local SQLite database (SQLx) in the app data directory, with migrations, foreign keys and indexes.
- Collections with nested folders and saved requests: create, rename, duplicate, delete, move by
  drag and drop, search, context menus.
- Save with `Ctrl+S` or the Save button; unsaved changes are marked on tabs and confirmed on close.
- Request history with status and duration, grouped by day: reopen, delete, clear; passwords,
  tokens, API keys and credential headers are removed before writing.
- Settings: request timeout, follow redirects, enable/disable history, clear history; theme is
  stored in the database.
- HTTP engine in Rust (reqwest + rustls with the OS certificate store): all common methods, headers,
  query parameters, JSON / text / x-www-form-urlencoded / multipart bodies, Basic / Bearer / API key
  authorization, timeouts, redirects and cancellation. Request URLs are stripped from error messages.
- Response viewer: status, time, size, pretty and raw bodies with JSON / HTML / XML highlighting,
  folding and search (CodeMirror 6, loaded on demand), headers, cookies, copy, binary detection.
- Query parameters stay in sync between the URL bar and the Params table.
- `Enter` in the URL bar and `Ctrl+Enter` send the request.
- New Rustman logo and application icons.
- Integration tests against a local mock HTTP server.

### Fixed
- Typing into the blank row of a key/value table created a new row for every character.

### Phase 1
- Project foundation: Tauri 2 desktop shell with a Rust core and a React + TypeScript frontend.
- Application layout: top bar, sidebar with Collections / History / Environments / APIs sections,
  request tabs, request editor (method, URL, params, authorization, headers, body) and response panel.
- Resizable sidebar and request/response split, with stacked or side-by-side response layout.
- Dark theme (default) and light theme, applied before first paint.
- Keyboard shortcuts: `Ctrl+T` / `Ctrl+N` new tab, `Ctrl+W` close tab, `Ctrl+L` focus URL.
- Settings dialog with theme selection and application information from the Rust backend.
- Structured error type shared between Rust and the frontend.
- CI for formatting, Clippy, Rust tests, frontend type-checking, tests and build on Windows, Linux and macOS.

Persistence, environments and import/export are not implemented yet.
