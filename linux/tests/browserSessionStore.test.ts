import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  BrowserSessionStore,
  MAX_RESTORED_TABS,
  emptyBrowserSession,
  sameBrowserSession,
  sessionFromBrowserState,
  validateBrowserSession
} from "../src/browser/browserSessionStore";
import type { BrowserManagerState, BrowserTabInfo } from "../src/browser/browserTypes";

const directories: string[] = [];

async function pathForSession(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "aihub-browser-session-"));
  directories.push(dir);
  return join(dir, "config", "browser-session.json");
}

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const tab = (id: string, providerId: string): BrowserTabInfo => ({
  id, providerId, title: providerId, url: "https://" + providerId + ".example.com",
  loading: false, canGoBack: false, canGoForward: false, error: null
});

describe("browser session snapshot", () => {
  it("captures open providers and the active one from browser state", () => {
    const state: BrowserManagerState = {
      tabs: [tab("t1", "chatgpt"), tab("t2", "claude")],
      activeTabId: "t1"
    };
    expect(sessionFromBrowserState(state)).toEqual({
      version: 1, openProviderIds: ["chatgpt", "claude"], activeProviderId: "chatgpt"
    });
  });

  it("falls back to the last provider when the active tab is unknown and deduplicates", () => {
    const state: BrowserManagerState = {
      tabs: [tab("t1", "chatgpt"), tab("t2", "chatgpt"), tab("t3", "claude")],
      activeTabId: "missing"
    };
    expect(sessionFromBrowserState(state)).toEqual({
      version: 1, openProviderIds: ["chatgpt", "claude"], activeProviderId: "claude"
    });
  });

  it("caps the number of restored tabs", () => {
    const state: BrowserManagerState = {
      tabs: Array.from({ length: 12 }, (_, index) => tab("t" + index, "p" + index)),
      activeTabId: "t0"
    };
    const session = sessionFromBrowserState(state);
    expect(session.openProviderIds).toHaveLength(MAX_RESTORED_TABS);
    expect(session.activeProviderId).toBe("p0");
  });

  it("compares sessions for change detection", () => {
    const base = { version: 1 as const, openProviderIds: ["a", "b"], activeProviderId: "a" };
    expect(sameBrowserSession(base, { ...base, openProviderIds: ["a", "b"] })).toBe(true);
    expect(sameBrowserSession(base, { ...base, activeProviderId: "b" })).toBe(false);
  });
});

describe("validateBrowserSession", () => {
  it("sanitizes malformed content into an empty session", () => {
    expect(validateBrowserSession(null)).toEqual(emptyBrowserSession());
    expect(validateBrowserSession({ version: 2, openProviderIds: ["a"] })).toEqual(emptyBrowserSession());
    expect(validateBrowserSession({ version: 1, openProviderIds: "a" })).toEqual(emptyBrowserSession());
  });

  it("drops invalid entries, duplicates and unknown active ids", () => {
    expect(validateBrowserSession({
      version: 1,
      openProviderIds: ["a", 5, "", "a", " b "],
      activeProviderId: "missing"
    })).toEqual({ version: 1, openProviderIds: ["a", "b"], activeProviderId: "b" });
  });
});

describe("BrowserSessionStore", () => {
  it("creates an empty session file on first start", async () => {
    const path = await pathForSession();
    const store = new BrowserSessionStore(path);
    expect(await store.initialize()).toEqual(emptyBrowserSession());
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual(emptyBrowserSession());
  });

  it("persists and reloads the open tabs", async () => {
    const path = await pathForSession();
    const store = new BrowserSessionStore(path);
    await store.initialize();
    const saved = await store.save({ version: 1, openProviderIds: ["chatgpt", "gemini"], activeProviderId: "gemini" });
    expect(saved.activeProviderId).toBe("gemini");

    const reloaded = new BrowserSessionStore(path);
    expect(await reloaded.initialize()).toEqual({
      version: 1, openProviderIds: ["chatgpt", "gemini"], activeProviderId: "gemini"
    });
  });

  it("does not rewrite the file when the session is unchanged", async () => {
    const path = await pathForSession();
    const store = new BrowserSessionStore(path);
    await store.initialize();
    await store.save({ version: 1, openProviderIds: ["chatgpt"], activeProviderId: "chatgpt" });
    const before = (await stat(path)).mtimeMs;
    await new Promise((resolve) => setTimeout(resolve, 15));
    await store.save({ version: 1, openProviderIds: ["chatgpt"], activeProviderId: "chatgpt" });
    expect((await stat(path)).mtimeMs).toBe(before);
  });

  it("recovers from a corrupt session file instead of failing startup", async () => {
    const path = await pathForSession();
    const store = new BrowserSessionStore(path);
    await store.initialize();
    await writeFile(path, "{broken", "utf8");

    const reopened = new BrowserSessionStore(path);
    expect(await reopened.initialize()).toEqual(emptyBrowserSession());
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual(emptyBrowserSession());
  });

  it("uses owner-only permissions for the session file", async () => {
    const path = await pathForSession();
    const store = new BrowserSessionStore(path);
    await store.initialize();
    if (process.platform !== "win32") expect((await stat(path)).mode & 0o777).toBe(0o600);
  });
});
