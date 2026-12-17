# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Project foundation: Tauri 2 desktop shell with a Rust core and a React + TypeScript frontend.
- Application layout: top bar, sidebar with Collections / History / Environments / APIs sections,
  request tabs, request editor (method, URL, params, authorization, headers, body) and response panel.
- Resizable sidebar and request/response split, with stacked or side-by-side response layout.
- Dark theme (default) and light theme, applied before first paint.
- Keyboard shortcuts: `Ctrl+T` / `Ctrl+N` new tab, `Ctrl+W` close tab, `Ctrl+L` focus URL.
- Settings dialog with theme selection and application information from the Rust backend.
- Structured error type shared between Rust and the frontend.
- CI for formatting, Clippy, Rust tests, frontend type-checking, tests and build on Windows, Linux and macOS.

Sending requests, persistence, environments and import/export are not implemented yet.
