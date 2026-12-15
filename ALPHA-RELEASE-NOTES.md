# AIHub Studio Alpha 0.1.12

**Release channel:** Alpha  
**Target:** Windows 10/11 x64 (Linux bundle also built in CI)  
**Installer:** `AIHubStudio-Setup-<version>-win-x64.exe` (NSIS, electron-builder)

## Highlights

- All Linux-line features are now part of the shared root application:
  - 49 built-in providers (catalog seed v5) with `search` category, descriptions, limits, region tags, API base URLs and per-model details.
  - Automatic GitHub catalog synchronization (`zebbern/no-cost-ai`, `mnfst/awesome-free-llm-apis`) once a day at startup, plus a manual "Refresh catalog" button in Settings.
  - Frameless window with a custom title bar (minimize / maximize / close), resizable and collapsible sidebar, tabbed Settings workspace.
  - Tab context menu (close others / close all / reload) and browser loading skeleton.
  - Cross-domain redirects are flagged as "Protected / sign-in" in availability checks.
  - Optional TLS ECH opt-out via `AIHUB_DISABLE_TLS_ECH=1`.
- Catalog store migrations: seed version 5, restoration of missing built-in categories from partial catalogs, removal of the legacy `ru-cn-direct` pseudo-category.
- Windows installer moved fully to electron-builder NSIS; the WiX/MSI toolchain and PyInstaller build are no longer used.
- `package-lock.json` is committed; CI installs with `npm ci`.
- Dependency audit: `tar` is pinned to 8.1.8 via npm `overrides`, so `npm audit --audit-level=high` passes (remaining advisories are moderate, inside electron-builder build-time tooling).
- Linux CI workflow rewritten for the npm-based root project (tests, typecheck, build, Chromium smoke test, Linux bundle).

## Downloads

- **Windows 10/11 x64 installer (NSIS):** `AIHubStudio-Setup-0.1.12-win-x64.exe`
- **Linux x64 bundle:** `AIHubStudio-0.1.12-linux-x64.tar.gz`

Both assets are built and attached by the **Release** GitHub Actions workflow on the `v0.1.12` tag.

## Validation

- 156 unit tests across 17 test files pass (`npm test`).
- `npm run typecheck` and `npm run build` pass.
- `npm audit --audit-level=high` passes.
- Windows installer and Linux bundle are built by GitHub Actions workflows **Build Windows x64** and **Linux CI** (which also run the Chromium WebContentsView smoke test).

## Known limitations

Conversation capture/archive, SQLite chat history, attachment extraction/export, Dockhand integration, remote GPU telemetry, the Bergamot translation prototype and the "RU & CN Direct" package are not included in this alpha. The standalone Linux project in `linux/` is maintained in sync with the shared root application (same `src/` and `tests/`).

## License

The project is distributed under the MIT License. See [LICENSE](LICENSE).

## Disclaimer

Use of third-party AI provider websites and APIs is at the user's own risk. The user is responsible for complying with provider terms and applicable laws, and for having a lawful basis and required permissions for any collection or processing of data. See [Russian documentation](docs/README.ru.md) and [English documentation](docs/README.en.md) for the full notice.

This is an early test release. It is supplied “AS IS”, subject to the limits and non-excludable rights under applicable law.
