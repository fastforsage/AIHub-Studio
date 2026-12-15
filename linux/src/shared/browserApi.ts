import type { BrowserBounds, BrowserManagerState, BrowserSession } from "../browser/browserTypes";
import type { BrowserShortcutAction } from "./browserShortcuts";


export interface BrowserApi {
  get(): Promise<BrowserManagerState>;
  openWebsite(providerId: string): Promise<BrowserManagerState>;
  activate(tabId: string): Promise<BrowserManagerState>;
  close(tabId: string): Promise<BrowserManagerState>;
  navigate(tabId: string, url: string): Promise<BrowserManagerState>;
  back(tabId: string): Promise<BrowserManagerState>;
  forward(tabId: string): Promise<BrowserManagerState>;
  reload(tabId: string, hard?: boolean): Promise<BrowserManagerState>;
  setViewportBounds(bounds: BrowserBounds): Promise<BrowserManagerState>;
  getSession(): Promise<BrowserSession>;
  saveSession(session: BrowserSession): Promise<BrowserSession>;
  getProxyServer(): Promise<string | null>;
  setProxyServer(value: string): Promise<string | null>;
  onChanged(listener: (state: BrowserManagerState) => void): () => void;
  onShortcut(listener: (action: BrowserShortcutAction) => void): () => void;
}
