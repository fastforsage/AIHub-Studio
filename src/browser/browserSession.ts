import type { BrowserManagerState, BrowserSession } from "./browserTypes";

export type { BrowserSession };

export const MAX_RESTORED_TABS = 8;

export function emptyBrowserSession(): BrowserSession {
  return { version: 1, openProviderIds: [], activeProviderId: null };
}

/** Persisted list of open website tabs (by catalog provider id) and the active one. */
export function sessionFromBrowserState(
  state: BrowserManagerState,
  limit: number = MAX_RESTORED_TABS
): BrowserSession {
  const seen = new Set<string>();
  const openProviderIds: string[] = [];
  for (const tab of state.tabs) {
    if (seen.has(tab.providerId)) continue;
    seen.add(tab.providerId);
    openProviderIds.push(tab.providerId);
    if (openProviderIds.length >= limit) break;
  }
  const activeTab = state.tabs.find((tab) => tab.id === state.activeTabId) ?? null;
  const activeProviderId = activeTab && seen.has(activeTab.providerId)
    ? activeTab.providerId
    : (openProviderIds.at(-1) ?? null);
  return { version: 1, openProviderIds, activeProviderId };
}

export function sameBrowserSession(left: BrowserSession, right: BrowserSession): boolean {
  return left.activeProviderId === right.activeProviderId &&
    left.openProviderIds.length === right.openProviderIds.length &&
    left.openProviderIds.every((id, index) => id === right.openProviderIds[index]);
}

/**
 * A session file is a convenience cache, not user-authored configuration:
 * unexpected content is treated as an empty session instead of blocking startup.
 */
export function validateBrowserSession(value: unknown): BrowserSession {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return emptyBrowserSession();
  const input = value as Record<string, unknown>;
  if (input.version !== 1 || !Array.isArray(input.openProviderIds)) return emptyBrowserSession();

  const openProviderIds: string[] = [];
  for (const item of input.openProviderIds) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!id || openProviderIds.includes(id)) continue;
    openProviderIds.push(id);
    if (openProviderIds.length >= MAX_RESTORED_TABS) break;
  }

  const requestedActive = typeof input.activeProviderId === "string" ? input.activeProviderId.trim() : "";
  const activeProviderId = requestedActive && openProviderIds.includes(requestedActive)
    ? requestedActive
    : (openProviderIds.at(-1) ?? null);

  return { version: 1, openProviderIds, activeProviderId };
}
