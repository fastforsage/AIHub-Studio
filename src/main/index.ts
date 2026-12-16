import { app, BrowserWindow, IpcMainInvokeEvent, Menu } from "electron";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { BrowserManager } from "../browser/browserManager";
import { installRendererContextMenu } from "../browser/pageContextMenu";
import { BrowserSettingsStore } from "../browser/browserSettingsStore";
import { BrowserSessionStore } from "../browser/browserSessionStore";
import { LocalAiManager } from "../local-ai/localAiManager";
import { CatalogStore } from "../catalog/catalogStore";
import type { WebsiteProvider } from "../catalog/catalogModel";
import { resolveAppPaths } from "../shared/appPaths";
import { registerBrowserIpc } from "./browserIpc";
import { registerCatalogIpc } from "./catalogIpc";
import { CatalogUpdater } from "./catalogUpdater";
import { registerLocalAiIpc } from "./localAiIpc";
import { removeNativeApplicationMenu } from "./nativeMenu";
import { DiagnosticsManager } from "./diagnosticsManager";
import { registerDiagnosticsIpc } from "./diagnosticsIpc";
import { ServiceAvailabilityManager } from "./serviceAvailabilityManager";
import { registerServiceAvailabilityIpc } from "./serviceAvailabilityIpc";
import { forwardMaximizedState, registerWindowIpc } from "./windowIpc";

const isLinuxWayland =
  process.platform === "linux" &&
  (process.env.XDG_SESSION_TYPE?.toLocaleLowerCase() === "wayland" || Boolean(process.env.WAYLAND_DISPLAY));

const disableTlsEch = process.env.AIHUB_DISABLE_TLS_ECH === "1";
const disabledChromiumFeatures = [
  ...(isLinuxWayland ? ["WaylandWpColorManagerV1"] : []),
  ...(disableTlsEch ? ["EncryptedClientHello"] : [])
];
if (disabledChromiumFeatures.length > 0) {
  app.commandLine.appendSwitch("disable-features", disabledChromiumFeatures.join(","));
}

if (isLinuxWayland) {
  // Some KDE/KWin Wayland compositors do not expose the color-management
  // protocol features expected by this Chromium build.
  // Keep Chromium's compositor/GTK debug noise out of the user's terminal.
  // App-level failures remain available in AIHub Studio's Diagnostics viewer.
  app.commandLine.appendSwitch("log-level", "3");
}

const paths = resolveAppPaths(process.env);
const sessionDataPath = join(paths.data, "sessions");

for (const directory of [paths.config, paths.data, paths.state, sessionDataPath]) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
}

app.setName("AIHub Studio");
app.setPath("userData", paths.config);
app.setPath("sessionData", sessionDataPath);

let mainWindow: BrowserWindow | null = null;
let browserManager: BrowserManager | null = null;
let diagnosticsManager: DiagnosticsManager | null = null;

function isTrustedRenderer(event: IpcMainInvokeEvent): boolean {
  return mainWindow !== null &&
    event.sender === mainWindow.webContents &&
    event.senderFrame === event.sender.mainFrame;
}

function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1050,
    minHeight: 680,
    frame: false,
    show: false,
    backgroundColor: "#111318",
    title: `AIHub Studio v${app.getVersion()}`,
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  removeNativeApplicationMenu(Menu, window);
  installRendererContextMenu(window.webContents);
  forwardMaximizedState(window);
  mainWindow = window;
  window.webContents.on("render-process-gone", (_event, details) => {
    diagnosticsManager?.log("error", "renderer", "Renderer process terminated", {
      reason: details.reason,
      exitCode: details.exitCode
    });
  });
  window.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (isMainFrame) {
      diagnosticsManager?.log("error", "renderer", "Main frame failed to load", {
        errorCode,
        errorDescription,
        url: validatedURL
      });
    }
  });
  window.once("ready-to-show", () => window.show());
  window.on("closed", () => {
    browserManager?.closeAll();
    if (mainWindow === window) mainWindow = null;
  });

  const rendererUrl = process.env.ELECTRON_RENDERER_URL;
  const loadResult = rendererUrl
    ? window.loadURL(rendererUrl)
    : window.loadFile(join(__dirname, "../renderer/index.html"));

  void loadResult.catch((error: unknown) => {
    console.error("Failed to load AIHub Studio renderer:", error);
  });

  return window;
}

async function bootstrap(): Promise<void> {
  await app.whenReady();

  diagnosticsManager = new DiagnosticsManager(
    join(paths.state, "logs"),
    join(paths.config, "logging-settings.json")
  );
  await diagnosticsManager.initialize();
  diagnosticsManager.installConsoleCapture();
  diagnosticsManager.log("info", "app", "Application startup", {
    version: app.getVersion(),
    platform: process.platform,
    architecture: process.arch,
    tlsEchDisabled: disableTlsEch
  });

  const catalogStore = new CatalogStore(join(paths.config, "catalog.json"));
  const browserSettings = new BrowserSettingsStore(join(paths.config, "browser-settings.json"));
  const browserSession = new BrowserSessionStore(join(paths.config, "browser-session.json"));
  await catalogStore.initialize();
  const initialBrowserSettings = await browserSettings.initialize();
  await browserSession.initialize();

  browserManager = new BrowserManager(
    () => mainWindow,
    (state) => {
      const target = mainWindow;
      if (target && !target.isDestroyed()) target.webContents.send("browser:changed", state);
    },
    {
      onShortcut: (action) => {
        const target = mainWindow;
        if (target && !target.isDestroyed()) target.webContents.send("browser:shortcut", action);
      },
      getProviders: () => catalogStore.get().providers
        .filter((provider): provider is WebsiteProvider => provider.type === "website" && provider.enabled)
        .sort((left, right) => Number(right.favorite) - Number(left.favorite)),
      onAskProvider: (provider, prompt) => {
        void (async () => {
          try {
            const injected = await browserManager?.askProvider(provider, prompt);
            if (!injected) {
              diagnosticsManager?.log("warn", "browser", "Could not insert the prompt into the service chat input", {
                providerId: provider.id
              });
            }
          } catch (error) {
            diagnosticsManager?.log("warn", "browser", "Could not open service for Ask AI action", error);
          }
        })();
      }
    }
  );

  await browserManager.setProxyServer(initialBrowserSettings.proxyServer ?? "");

  const applicationFetch: typeof fetch = (input, init) => browserManager!.fetchForAvailability(input, init);
  const catalogUpdater = new CatalogUpdater(catalogStore, join(paths.config, "catalog-sync-state.json"), applicationFetch);
  registerWindowIpc(() => mainWindow, isTrustedRenderer);
  registerCatalogIpc(catalogStore, catalogUpdater, isTrustedRenderer);
  void catalogUpdater.syncIfDue().then((report) => {
    if (report) diagnosticsManager?.log("info", "catalog", "Automatic catalog synchronization completed", report);
  }).catch((error: unknown) => {
    diagnosticsManager?.log("warn", "catalog", "Automatic catalog synchronization failed; existing catalog was preserved", error);
  });
  registerBrowserIpc(browserManager, catalogStore, browserSettings, isTrustedRenderer, browserSession);
  registerLocalAiIpc(new LocalAiManager(), catalogStore, isTrustedRenderer);
  registerDiagnosticsIpc(diagnosticsManager, isTrustedRenderer);
  registerServiceAvailabilityIpc(new ServiceAvailabilityManager(() => catalogStore.get().providers, (input, init) => browserManager!.fetchForAvailability(input, init)), isTrustedRenderer);
  createMainWindow();
}

void bootstrap().catch((error: unknown) => {
  diagnosticsManager?.log("error", "app", "Application startup failed", error);
  console.error("AIHub Studio startup failed:", error);
  app.quit();
});

app.on("window-all-closed", () => {
  app.quit();
});
