export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BrowserTabInfo {
  id: string;
  providerId: string;
  title: string;
  url: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  error: string | null;
}

export interface BrowserManagerState {
  tabs: BrowserTabInfo[];
  activeTabId: string | null;
}

/** Persisted list of open website tabs (catalog provider ids) and the active one. */
export interface BrowserSession {
  version: 1;
  openProviderIds: string[];
  activeProviderId: string | null;
}
