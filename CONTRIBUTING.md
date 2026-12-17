# Contributing to Rustman

Thanks for your interest in Rustman! Bug reports, ideas and pull requests are welcome.

## Ground rules

- Be respectful. Assume good intent.
- Open an issue before starting large changes so the approach can be discussed first.
- Keep pull requests focused: one feature or fix per PR.
- Do not commit secrets, API keys, local databases or build output.

## Development setup

Requirements:

- [Rust](https://rustup.rs/) (stable)
- [Node.js](https://nodejs.org/) 20 or newer, with npm
- Platform prerequisites for Tauri 2: <https://v2.tauri.app/start/prerequisites/>
  - **Windows:** Microsoft C++ Build Tools and the WebView2 runtime (preinstalled on Windows 11)
  - **Linux:** `libwebkit2gtk-4.1-dev`, `build-essential`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`
  - **macOS:** Xcode Command Line Tools

```bash
git clone https://github.com/Emrah2121/rustman.git
cd rustman
npm install
npm run tauri dev
```

## Before opening a pull request

Run the same checks as CI:

```bash
# Frontend
npm run typecheck
npm test
npm run build

# Rust (from src-tauri/)
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test
```

## Project layout

| Path | Purpose |
| --- | --- |
| `src/` | React + TypeScript UI. No network or disk access happens here. |
| `src/lib/ipc.ts` | The only module that calls Tauri commands. |
| `src/stores/` | Zustand stores (tabs, layout, theme). |
| `src-tauri/src/` | Rust core: commands, error handling, HTTP engine (`http/`) and database (`db/`). |
| `src-tauri/migrations/` | SQL migrations, applied automatically at startup. Never edit a released migration; add a new one. |
| `src-tauri/capabilities/` | Tauri permission allowlist. Keep it minimal. |

## Code style

- Rust: `rustfmt` defaults, no Clippy warnings, errors through `AppError` (no `unwrap` in command paths).
- TypeScript: strict mode, functional components, narrow Zustand selectors to avoid re-renders.
- Prefer small, focused modules over new dependencies. Discuss new dependencies in the PR description.

## Commit messages

Use short, imperative subjects, e.g. `Add bearer token authentication`.
Reference issues where relevant (`Fixes #12`).

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
