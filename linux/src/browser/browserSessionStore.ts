import { randomUUID } from "node:crypto";
import { chmod, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  emptyBrowserSession,
  sameBrowserSession,
  validateBrowserSession,
  type BrowserSession
} from "./browserSession";

export {
  MAX_RESTORED_TABS,
  emptyBrowserSession,
  sameBrowserSession,
  sessionFromBrowserState,
  validateBrowserSession
} from "./browserSession";
export type { BrowserSession } from "./browserSession";

export class BrowserSessionStore {
  private session: BrowserSession = emptyBrowserSession();
  private initialized = false;

  constructor(private readonly filePath: string) {}

  async initialize(): Promise<BrowserSession> {
    await mkdir(dirname(this.filePath), { recursive: true, mode: 0o700 });
    await chmod(dirname(this.filePath), 0o700);

    try {
      const parsed: unknown = JSON.parse(await readFile(this.filePath, "utf8"));
      this.session = validateBrowserSession(parsed);
    } catch (error) {
      this.session = emptyBrowserSession();
      if (isMissingFile(error)) {
        await this.write(this.session);
      } else {
        await this.write(this.session).catch(() => undefined);
      }
    }

    this.initialized = true;
    return this.get();
  }

  get(): BrowserSession {
    return {
      version: 1,
      openProviderIds: [...this.session.openProviderIds],
      activeProviderId: this.session.activeProviderId
    };
  }

  async save(input: BrowserSession): Promise<BrowserSession> {
    if (!this.initialized) throw new Error("BrowserSessionStore has not been initialized");
    const next = validateBrowserSession(input);
    if (sameBrowserSession(next, this.session)) return this.get();
    await this.write(next);
    this.session = next;
    return this.get();
  }

  private async write(session: BrowserSession): Promise<void> {
    const directory = dirname(this.filePath);
    const temporaryPath = join(directory, ".browser-session-" + randomUUID() + ".tmp");
    const handle = await open(temporaryPath, "wx", 0o600);

    try {
      await handle.writeFile(JSON.stringify(session, null, 2) + "\n", "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }

    try {
      await rename(temporaryPath, this.filePath);
      await chmod(this.filePath, 0o600);
    } catch (error) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }
}

function isMissingFile(error: unknown): boolean {
  return typeof error === "object" && error !== null &&
    "code" in error && (error as NodeJS.ErrnoException).code === "ENOENT";
}
