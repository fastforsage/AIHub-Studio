# AIHub Studio Linux

Independent Linux rewrite of AIHub Studio using Electron, bundled Chromium, React and TypeScript.

Target: Arch Linux / CachyOS x86_64, Wayland and X11.

## Implemented

- Electron desktop runtime with isolated preload bridge;
- XDG-compliant application paths;
- AI catalog with 54 built-in providers (seed v8), Russian category names, empty categories hidden, collapsible categories, search, Favorites and context menus;
- per-provider description, limits, region, API base URL and model details;
- daily GitHub catalog synchronization (`zebbern/no-cost-ai`, `mnfst/awesome-free-llm-apis`) and a manual "Refresh catalog" action in Settings;
- Cloud Site entries and OpenAI-compatible Local AI entries;
- persistent catalog configuration;
- embedded Chromium tabs using WebContentsView;
- persistent isolated browser profiles per website provider;
- global HTTP, HTTPS, SOCKS4 and SOCKS5 proxy configuration;
- automatic Local AI model discovery via /v1/models;
- model selection and chat via /v1/chat/completions;
- local chat state is temporary and is not archived or persisted;
- frameless window with custom title bar (minimize / maximize / close), resizable and collapsible sidebar, tabbed Settings workspace;
- tab context menu (close others / close all / reload) and availability checks that flag cross-domain redirects;
- optional TLS ECH opt-out via `AIHUB_DISABLE_TLS_ECH=1`;
- unit tests, Electron Chromium smoke test, TypeScript check and Arch package installation CI.

The `src/` and `tests/` trees of this standalone Linux project mirror the shared root application. When you change functionality, update both `src/` and `../src/` (with their tests) to keep the two builds in sync.

## Local AI defaults

- Name: Local LLM
- API type: openai (OpenAI-compatible)
- Host: localhost
- Port: 11434
- Category: Local AI
- Models: automatic discovery

The app requests model discovery when the user opens the connection or presses Refresh models. It does not start or install a local inference server.

## Development

Use Node.js 24 LTS and npm.

    npm ci
    npm run dev
    npm test
    npm run typecheck
    npm run build
    npm run smoke

## Build the native Arch package

    npm run package:dir

This stages the application in release/linux-unpacked. The native package is then built from linux/packaging/arch/PKGBUILD with makepkg inside an Arch Linux container, as demonstrated by the CI workflow.

The generated package uses the .pkg.tar.zst format and can be installed with:

    sudo pacman -U ./<package>.pkg.tar.zst

See docs/ for architecture, security, Local AI API behavior, Browser Manager and installation.

Planned features and deferred ideas are tracked in the [roadmap](../docs/ROADMAP.en.md) ([RU](../docs/ROADMAP.ru.md)); the linux/ tree mirrors the root application sources.
