import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  executeInMainWorld: vi.fn()
}));

vi.mock("electron", () => ({
  contextBridge: { executeInMainWorld: mocks.executeInMainWorld }
}));

const ELECTRON_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) " +
  "AIHubStudio/0.1.14 Chrome/156.0.8078.109 Electron/45.5.0 Safari/537.36";

const originalLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const originalUserAgent = Object.getOwnPropertyDescriptor(Navigator.prototype, "userAgent");
const originalAppVersion = Object.getOwnPropertyDescriptor(Navigator.prototype, "appVersion");

function setLocation(href: string): void {
  Object.defineProperty(globalThis, "location", {
    value: { href },
    configurable: true,
    writable: true
  });
}

function setNavigator(userAgent: string): void {
  // A real `navigator` inherits `userAgent` from `Navigator.prototype`; the own
  // property stands in for the preload's isolated-world view of the native
  // user agent before the main-world override is installed.
  const fake = Object.create(Navigator.prototype) as object;
  Object.defineProperty(fake, "userAgent", { value: userAgent, configurable: true });
  Object.defineProperty(globalThis, "navigator", { value: fake, configurable: true });
}

async function loadPreload(): Promise<void> {
  vi.resetModules();
  await import("../src/preload/googleAuthPage");
}

function restore(target: object, key: string, descriptor: PropertyDescriptor | undefined): void {
  if (descriptor) Object.defineProperty(target, key, descriptor);
  else delete (target as Record<string, unknown>)[key];
}

describe("googleAuthPage preload", () => {
  afterEach(() => {
    mocks.executeInMainWorld.mockReset();
    restore(globalThis, "location", originalLocation);
    restore(globalThis, "navigator", originalNavigator);
    restore(Navigator.prototype, "userAgent", originalUserAgent);
    restore(Navigator.prototype, "appVersion", originalAppVersion);
  });

  it("aligns the page identity on the sign-in host", async () => {
    setLocation("https://accounts.google.com/v3/signin/identifier");
    setNavigator(ELECTRON_AGENT);

    await loadPreload();

    expect(mocks.executeInMainWorld).toHaveBeenCalledOnce();
    const script = mocks.executeInMainWorld.mock.calls[0][0];
    expect(script.args).toEqual([
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) " +
      "Chrome/156.0.0.0 Safari/537.36 AIHubStudio/0.1.14"
    ]);
    expect(typeof script.func).toBe("function");
  });

  it("installs navigator.userAgent and appVersion overrides in the target world", async () => {
    setLocation("https://accounts.google.com/");
    setNavigator(ELECTRON_AGENT);
    await loadPreload();
    const { func, args } = mocks.executeInMainWorld.mock.calls[0][0];

    func(...args);

    const pageNavigator = Object.create(Navigator.prototype);
    const userAgentDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, "userAgent");
    const appVersionDescriptor = Object.getOwnPropertyDescriptor(Navigator.prototype, "appVersion");
    expect(userAgentDescriptor?.configurable).toBe(true);
    expect(userAgentDescriptor?.get?.call(pageNavigator)).toBe(args[0]);
    expect(appVersionDescriptor?.configurable).toBe(true);
    expect(appVersionDescriptor?.get?.call(pageNavigator)).toBe(args[0].replace(/^Mozilla\//, ""));
  });

  it("stays idle on other hosts", async () => {
    setLocation("https://example.com/");
    setNavigator(ELECTRON_AGENT);

    await loadPreload();

    expect(mocks.executeInMainWorld).not.toHaveBeenCalled();
  });

  it("stays idle when the native user agent has an unexpected shape", async () => {
    setLocation("https://accounts.google.com/");
    setNavigator("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36");

    await loadPreload();

    expect(mocks.executeInMainWorld).not.toHaveBeenCalled();
  });
});
