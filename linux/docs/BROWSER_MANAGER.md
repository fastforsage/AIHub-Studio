# Browser Manager

## Embedded Chromium

Cloud Site content is rendered using Electron `WebContentsView` instances attached to the application `BrowserWindow` content view. Each browser tab is managed in the Electron Main process; the renderer receives only tab metadata and invokes narrow IPC operations.

## Profiles and persistence

Each website provider has a stable `profileId`. The profile identifier is hashed into a persistent Electron session partition named `persist:aihub-...`. This prevents two different website providers from sharing cookies or local storage by default while retaining sign-in state after application restart.

Tabs for the same provider reuse its existing tab. Session profile data is stored beneath the application's XDG data directory.

## Navigation and permissions

- Only HTTP and HTTPS destinations are accepted.
- `javascript:`, `file:`, `data:` and custom external schemes are rejected.
- New-window requests are denied; safe HTTP(S) popup destinations are redirected into the same tab.
- Browser permissions are denied by default.
- Renderer does not receive Node.js or raw Electron IPC access.
- Browser views are hidden when the catalog/settings workspace is active.

## Toolbar, shortcuts and session restore

- The renderer draws a browser toolbar above the `WebContentsView` (back/forward/reload/home and an address bar); it calls the narrow `browser:back`, `browser:forward`, `browser:reload`, `browser:navigate` IPC channels.
- Address bar input is resolved by `src/shared/browserAddress.ts`: HTTP(S) URLs and bare hostnames are normalized, unsafe schemes are rejected and plain words become a DuckDuckGo query.
- `before-input-event` on each embedded view maps browser shortcuts (Alt+←/→, F5, Ctrl/Cmd+R, Ctrl/Cmd+Shift+R, Ctrl/Cmd+L, Alt+Home, Ctrl/Cmd+W, Ctrl/Cmd+K/T) and forwards them to the renderer over `browser:shortcut`; the renderer `keydown` handler uses the same table in `src/shared/browserShortcuts.ts`.
- The list of open providers (max 8) and the active provider are stored in `browser-session.json` under the config directory and restored on the next launch; the file is a best-effort cache, malformed content falls back to an empty session.
- While the quick-open palette (Ctrl+K) or another modal overlay is open, the active browser view is hidden so the overlay can cover the whole window.

## Proxy

The global proxy is stored in `browser-settings.json` beneath XDG config.

Supported proxy schemes:
- HTTP
- HTTPS
- SOCKS4
- SOCKS5

A bare `host:port` is treated as HTTP. Leave the field empty to use system proxy settings. Credentials and paths are intentionally not accepted in the endpoint field; support for authenticated proxies needs a dedicated credential flow.

When proxy settings change, all existing browser sessions are reconfigured and pooled connections are closed so new requests use the selected route.

## Known runtime validation

CI verifies unit tests, TypeScript and Electron production build. Actual rendering, sign-in/OAuth popup behavior, Wayland/X11 geometry, persistence and proxy reachability still require a runtime pass on CachyOS.
