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

## Shortcuts, context menu and session restore

- There is no address toolbar: pages use the full workspace area, and navigation is available via shortcuts and the context menu. The renderer still calls the narrow `browser:back`, `browser:forward`, `browser:reload`, `browser:navigate` IPC channels for those actions.
- `before-input-event` on each embedded view maps browser shortcuts (Alt+←/→, F5, Ctrl/Cmd+R, Ctrl/Cmd+Shift+R, Alt+Home, Ctrl/Cmd+W, Ctrl/Cmd+K/T) and forwards them to the renderer over `browser:shortcut`; the renderer `keydown` handler uses the same table in `src/shared/browserShortcuts.ts`.
- Right-click inside an embedded page opens a native menu built by `src/browser/pageContextMenu.ts`: cut/copy/paste/select-all (with spell-check suggestions), copy link, open link in this tab or in the system browser, DuckDuckGo search and "Спросить у AI". The Ask AI action opens the chosen service tab (or reuses it), waits for load and inserts the prompt into its chat composer through `buildPromptInjectionScript` (`src/browser/promptInjection.ts`) without submitting the form; the user reviews and sends it. Prompts are never executed as code and safe URL normalization applies to links. The same module installs a cut/copy/paste menu for the application renderer window, because the native application menu is removed.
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

## Google sign-in

Google's sign-in host (`accounts.google.com`) serves Electron's default User-Agent (which carries `Electron/<version>`) its reduced "lite" flow, which stops with "Your browser does not support JavaScript or has JavaScript disabled". A bare Chrome User-Agent is refused in turn ("This browser or app may not be secure") because it contradicts the rest of Electron's identity. Neither a session-wide User-Agent override nor `webContents.setUserAgent` is used: a session-wide rewrite breaks Cloudflare Turnstile (error 600010) on other sites, and changing the agent during a navigation triggers a double load or a crash.

Instead, only requests to the sign-in host present a consistent Chrome-shaped identity, implemented in `src/browser/googleSignIn.ts` and wired once per browser session in `BrowserManager.configureSession`:

- `webRequest.onBeforeSendHeaders` (filter `https://accounts.google.com/*`) replaces the `User-Agent` header with `… AppleWebKit/537.36 (KHTML, like Gecko) Chrome/<major>.0.0.0 Safari/537.36 <AppName>/<version>` and sets the low-entropy client hints Chromium sends on every secure request (`Sec-CH-UA`, `Sec-CH-UA-Mobile`, `Sec-CH-UA-Platform`) with Chromium's GREASE brand list for the bundled major version. Detailed hints (`Sec-CH-UA-Full-Version-List`, `Sec-CH-UA-Arch`, `Sec-CH-UA-Platform-Version`, `Sec-CH-UA-Model`, `Sec-CH-UA-Bitness`, `Sec-CH-UA-WoW64`, `Sec-CH-UA-Form-Factors`, `Sec-CH-UA-Full-Version`) are added only after the host asks for them with `Accept-CH`. On Windows the platform-version hint is omitted because Chromium reports the UniversalApiContract version (`N.0.0`), which is not the OS version exposed to Node.
- `webRequest.onHeadersReceived` for main-frame responses from the sign-in host records `Accept-CH` in a `ClientHintsAcceptance` memory; a response without the header keeps what was already accepted, an empty header withdraws it.
- `session.registerPreloadScript` (id `aihub-google-sign-in`, `type: "frame"`, `matches: ["https://accounts.google.com/*"]`) loads `out/preload/googleAuthPage.js`. That sandboxed preload aligns `navigator.userAgent` and `navigator.appVersion` in the page's main world with the same string through `contextBridge.executeInMainWorld`, so the page's JavaScript and the request header agree.

Every other site keeps Electron's native User-Agent, `navigator.userAgent` and Chromium's own client hints. Values in the page's `navigator.userAgentData` are not modified. `setUserAgent` is never called on the session or on a view.

## Known runtime validation

CI verifies unit tests, TypeScript and Electron production build. Actual rendering, sign-in/OAuth popup behavior, Wayland/X11 geometry, persistence and proxy reachability still require a runtime pass on CachyOS.
