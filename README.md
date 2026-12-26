<p align="center">
  <img src="brand/rustman-icon-1024.png" width="120" alt="Rustman logo" />
</p>

<h1 align="center">Rustman</h1>
[![Architecture diagram of emrah2121/rustman](https://gitdiagram.com/emrah2121/rustman/diagram.png)](https://gitdiagram.com/emrah2121/rustman?utm_source=readme&utm_medium=picture)
<p align="center">
  An open-source, offline-first desktop API client built with Rust, Tauri and React.
</p>

<p align="center">
  <a href="https://github.com/Emrah2121/rustman/actions/workflows/ci.yml"><img src="https://github.com/Emrah2121/rustman/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/Emrah2121/rustman/releases/latest"><img src="https://img.shields.io/github/v/release/Emrah2121/rustman" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey" alt="Windows, macOS and Linux" />
</p>

<p align="center">
  <a href="https://github.com/Emrah2121/rustman/releases/latest"><b>Download</b></a> ·
  <a href="#features">Features</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a> ·
  <a href="#development-setup">Build from source</a>
</p>

<p align="center">
  <img src="docs/screenshots/main.png" alt="Rustman showing a collection, a request with query parameters and a JSON response" width="900" />
</p>

## Why Rustman?

- **Native and light.** Uses the operating system's web view instead of bundling a browser engine.
- **Rust does the work.** HTTP execution, storage and file handling run in Rust, not JavaScript.
- **Offline-first.** No account, no sign-in, no cloud sync required. Your data stays on your machine.
- **Familiar workflow.** Tabs, collections, environments and a request/response layout that existing
  API-client users will recognise.
- **Bring your work with you.** Import cURL commands, Postman collections and environments, and
  OpenAPI / Swagger specs, and export collections back out as Postman v2.1 files.
- **Secrets stay secret.** Passwords, tokens and secret variables go to the OS credential store,
  never to the database or history.

Performance claims will only be published together with reproducible benchmarks.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dark.png" alt="Dark theme with the response beside the request" /><br /><sub>Dark theme, response beside the request, JSON body editor</sub></td>
    <td width="50%"><img src="docs/screenshots/variables.png" alt="Hovering a variable shows its value" /><br /><sub>Hover a <code>{{variable}}</code> to see or set its value</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/import.png" alt="Import window after importing an OpenAPI spec" /><br /><sub>Import cURL, Postman and OpenAPI / Swagger</sub></td>
    <td width="50%"><img src="docs/screenshots/main.png" alt="Main window" /><br /><sub>Collections, query parameters and a pretty-printed response</sub></td>
  </tr>
</table>

<sub>Screenshots show the public demo API at <a href="https://dummyjson.com">dummyjson.com</a>.</sub>

## Features

| Feature | Status |
| --- | --- |
| Desktop shell, resizable layout, request tabs | ✅ Available |
| Dark and light themes | ✅ Available |
| HTTP engine in Rust: GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS | ✅ Available |
| Headers (with name and value suggestions), query params (synced with the URL), JSON / text / urlencoded / form-data / binary bodies | ✅ Available |
| Authorization: Basic, Bearer token, API key (header or query) | ✅ Available |
| Response viewer: status, time, size, pretty/raw JSON, HTML/XML highlighting, search, headers, cookies, copy | ✅ Available |
| Timeouts, redirects, TLS verification (rustls + OS certificate store), request cancellation | ✅ Available |
| File uploads (form-data files, binary bodies; streamed from disk), saving responses to a file | ✅ Available |
| Collections, nested folders, saved requests, rename / duplicate / delete, drag and drop to move and reorder | ✅ Available |
| Auto-save (optional) or manual save with Ctrl+S | ✅ Available |
| Request history (secrets removed), reopen, delete, clear, can be turned off | ✅ Available |
| Settings: theme, request timeout, redirects, history | ✅ Available |
| In-app updates from signed GitHub releases (Update button) | ✅ Available |
| Environments and `{{variables}}`, dynamic values (`{{$guid}}`, `{{$timestamp}}`, …) | ✅ Available |
| Variables shown in blue; hover one to see or set its value | ✅ Available |
| Keyboard shortcuts (Ctrl+/ lists them) and a command palette (Ctrl+Shift+P) | ✅ Available |
| Secrets (auth passwords, tokens, secret variables) kept in the OS credential store | ✅ Available |
| Import: cURL, Postman Collection v2.0/v2.1 and environments, OpenAPI 3 / Swagger 2 (JSON, YAML); paste, drop or pick files/folders | ✅ Available |
| Export a collection as a Postman Collection v2.1 file (secrets left blank unless you choose otherwise) | ✅ Available |
| cURL export ("Code") | ✅ Available |

## Technology

- **Core:** Rust, [Tauri 2](https://v2.tauri.app/), Tokio, Reqwest with Rustls
- **UI:** React, TypeScript, Vite, Tailwind CSS, Zustand, CodeMirror 6, Lucide icons
- **Storage:** SQLite through SQLx, with embedded migrations

```
React UI ──invoke()──▶ Tauri IPC ──▶ Rust commands ──▶ HTTP engine / SQLite / filesystem
         ◀──result / events──────────────────────────
```

The frontend never performs network requests or disk access directly; everything goes through typed
Tauri commands defined in `src-tauri/src/commands` and wrapped in `src/lib/ipc.ts`.

## Download

Get the latest version from the [Releases](https://github.com/Emrah2121/rustman/releases/latest) page:

| OS | File |
| --- | --- |
| Windows 10/11 | `Rustman_<version>_x64-setup.exe` (recommended) or `Rustman_<version>_x64_en-US.msi` |
| macOS, Apple Silicon (M1 and later) | `Rustman_<version>_aarch64.dmg` |
| macOS, Intel | `Rustman_<version>_x64.dmg` |
| Linux | `.AppImage`, `.deb` or `.rpm` |

Installed copies update themselves: when a new version is released, Rustman shows an **Update**
button. The installers are not code-signed with a paid certificate yet, so Windows SmartScreen and
macOS Gatekeeper may warn on first launch.

## Development setup

Prerequisites:

- [Rust](https://rustup.rs/) stable
- [Node.js](https://nodejs.org/) 20+ with npm
- Tauri 2 system dependencies for your platform: <https://v2.tauri.app/start/prerequisites/>

```bash
git clone https://github.com/Emrah2121/rustman.git
cd rustman
npm install
npm run tauri dev
```

> **Windows note:** if *Smart App Control* is enabled, Windows blocks locally compiled, unsigned
> binaries (including Cargo build scripts), and builds fail with
> `An Application Control policy has blocked this file`.

### Useful commands

| Command | Description |
| --- | --- |
| `npm run tauri dev` | Run the desktop app with hot reload |
| `npm run typecheck` | Type-check the frontend |
| `npm test` | Run frontend unit tests |
| `cd src-tauri && cargo test` | Run Rust tests |
| `cd src-tauri && cargo clippy --all-targets -- -D warnings` | Lint Rust code |

## Build

```bash
npm run tauri build
```

Installers are written to `src-tauri/target/release/bundle/`.

## Data location

Rustman stores its local data (`rustman.db`, a SQLite database) in the operating system's application
data directory:

| OS | Path |
| --- | --- |
| Windows | `%APPDATA%\dev.rustman.app` |
| macOS | `~/Library/Application Support/dev.rustman.app` |
| Linux | `~/.local/share/dev.rustman.app` |

Secrets are not written to the database. Auth passwords, bearer tokens, API key values and
environment variables marked **secret** are stored in the operating system's credential store
(Windows Credential Manager, macOS Keychain, Secret Service on Linux) under the service name
`dev.rustman.app`. Requests saved by Rustman 0.3 or earlier are moved there automatically.

## Environments

Create an environment in the **Environments** sidebar section, add variables, and select it in
the environment menu above the request. Write `{{name}}` in the URL, headers, authorization or
body; the value is filled in when the request is sent. Values are inserted as they are and are
not expanded again. Built-in values: `{{$guid}}`, `{{$timestamp}}` (Unix seconds),
`{{$isoTimestamp}}` and `{{$randomInt}}` (0–1000). History keeps requests with `{{name}}`
unresolved, so secret values never end up in it.

Variables are shown in blue; an undefined one is underlined in red. Hover a variable to see its
value, change it, or add it to an environment (the environment is selected for you).

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+Enter / Ctrl+S / Ctrl+L / Ctrl+O | Send / save / focus the URL / import |
| Ctrl+T / Ctrl+W | New tab / close tab |
| Ctrl+Tab / Ctrl+Shift+Tab / Ctrl+1…8 / Ctrl+9 | Next / previous / n-th / last tab |
| Ctrl+Shift+P or Ctrl+P | Command palette: run any command, switch environments, jump to tabs and saved requests |
| Ctrl+K / Ctrl+B / Ctrl+, / Ctrl+/ | Search requests / sidebar / settings / all shortcuts |

On macOS use ⌘ instead of Ctrl.

## Updates

Installed copies of Rustman check the [latest release](https://github.com/Emrah2121/rustman/releases/latest)
shortly after startup. When a newer version exists an **Update** button appears in the top bar; it
downloads the installer, verifies its signature against the public key built into the app, installs
it and restarts. You can also use **Settings → About → Check for updates**. Updates only apply to
installed copies (the `.msi` / `-setup.exe` installers), not to binaries built locally.

Maintainers publish a release with `npm run bump -- 0.8.0` (sets the version in every file and
dates the changelog), a commit, and a version tag (`git tag v0.8.0 && git push origin v0.8.0`).
The release workflow needs the `TAURI_SIGNING_PRIVATE_KEY` repository secret.

## Roadmap

1. **Foundation** — desktop shell, layout, themes, CI ✅
2. **HTTP engine** — methods, headers, query params, JSON bodies, response viewer, timing and size ✅
3. **Persistence** — SQLite with migrations, collections, saved requests, history ✅
4. **Advanced** — authorization, environments, form-data, file uploads, cURL import/export,
   secrets in the OS credential store ✅
5. **Polish** — keyboard shortcuts, command palette, variable highlighting, error boundaries,
   lazy loading ✅; still to do: published benchmarks
6. **Release** — signed installers for Windows, Linux and macOS, in-app updates, CI with cached
   release builds ✅

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

[MIT](LICENSE) © Emrah2121

Rustman is an independent open-source project and is not affiliated with or endorsed by Postman, Inc.
