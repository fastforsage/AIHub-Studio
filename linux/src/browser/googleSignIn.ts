/**
 * Google sign-in compatibility rules.
 *
 * Google's sign-in host (accounts.google.com) reads the browser identity.
 * Electron's default User-Agent carries `Electron/<version>` and the app's own
 * token; with them Google serves its reduced "lite" sign-in flow
 * (`flowName=WebLiteSignIn`), which stops with "JavaScript is disabled". A
 * plain Chrome User-Agent is refused in turn ("This browser or app may not be
 * secure") because it contradicts the rest of Electron's identity.
 *
 * So only requests to the sign-in host present a Chromium-shaped identity with
 * our own product token and Chromium's honest client hints, and the page's
 * `navigator.userAgent` is aligned with the same string (see the
 * `googleAuthPage` preload). Every other site keeps Electron's native
 * User-Agent: a session-wide rewrite breaks Cloudflare Turnstile (error 600010)
 * and other bot checks.
 *
 * Pure module: no Electron or Node.js APIs, so the main process and the
 * sandboxed page preload share the exact same rules.
 */

export const GOOGLE_SIGN_IN_HOST = "accounts.google.com";

/** Session preload script that aligns `navigator.userAgent` on the sign-in host. */
export const GOOGLE_SIGN_IN_PRELOAD_ID = "aihub-google-sign-in";
/** URL match pattern for that preload script (Electron match-pattern syntax). */
export const GOOGLE_SIGN_IN_MATCH_PATTERN = "https://accounts.google.com/*";

/** True for an https address on Google's sign-in host (exact host only). */
export function isGoogleSignInUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" &&
      parsed.hostname.toLowerCase().replace(/\.$/, "") === GOOGLE_SIGN_IN_HOST;
  } catch {
    return false;
  }
}

const ELECTRON_DEFAULT_USER_AGENT =
  /^(Mozilla\/5\.0 \([^)]*\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\)) ([^\s/]+)\/([^\s/]+) Chrome\/(\d+)(?:\.\d+)* Electron\/\S+ Safari\/[\d.]+$/;

/**
 * The Chrome-shaped identity used on Google's sign-in host, built from
 * Electron's default user agent: the Electron and app tokens are dropped, the
 * Chrome version is reduced to `<major>.0.0.0` like real Chrome sends, and our
 * own product token is placed last, the way Edge and Opera name themselves.
 *
 * ("… AIHubStudio/0.1.14 Chrome/156.0.8078.109 Electron/45.5.0 Safari/537.36"
 *  → "… Chrome/156.0.0.0 Safari/537.36 AIHubStudio/0.1.14")
 *
 * Returns null when the user agent is not Electron's default shape.
 */
export function googleSignInUserAgent(defaultUserAgent: string): string | null {
  const match = ELECTRON_DEFAULT_USER_AGENT.exec(defaultUserAgent.trim());
  if (!match) return null;
  const [, platform, appName, appVersion, chromeMajor] = match;
  return `${platform} Chrome/${chromeMajor}.0.0.0 Safari/537.36 ${appName}/${appVersion}`;
}

/** Full Chrome version from an Electron/Chromium user agent, e.g. "156.0.8078.109". */
export function chromeVersionFromUserAgent(userAgent: string): string | null {
  const match = /\bChrome\/(\d+(?:\.\d+)*)/.exec(userAgent);
  return match ? match[1] : null;
}

/** Runtime facts the client hints are built from. */
export interface ClientHintsEnvironment {
  platform: NodeJS.Platform;
  /** Node's `process.arch`, e.g. "x64" or "arm64". */
  architecture: string;
  /** Operating system version as `app.getSystemVersion()` reports it (used on macOS only). */
  systemVersion: string;
}

const GREASE_CHARACTERS = [" ", "(", ":", "-", ".", "/", ")", ";", "=", "?", "_"] as const;
const GREASE_VERSIONS = ["8", "99", "24"] as const;

/**
 * Chromium's GREASE brand list for an unbranded build ("Not:A-Brand",
 * "Chromium"), seeded by the major version exactly like
 * `GenerateBrandVersionList` in Chromium's user_agent_utils.cc. This is what
 * Electron reports in `navigator.userAgentData.brands`.
 */
function clientHintsBrandList(chromeVersion: string, fullVersion: boolean): string {
  const major = Math.max(0, Number.parseInt(chromeVersion, 10) || 0);
  const greaseBrand = `Not${GREASE_CHARACTERS[major % GREASE_CHARACTERS.length]}A${GREASE_CHARACTERS[(major + 1) % GREASE_CHARACTERS.length]}Brand`;
  const greaseVersionValue = GREASE_VERSIONS[major % GREASE_VERSIONS.length];
  const grease = `"${greaseBrand}";v="${fullVersion ? `${greaseVersionValue}.0.0.0` : greaseVersionValue}"`;
  const chromium = `"Chromium";v="${fullVersion ? chromeVersion : major}"`;
  // Chromium puts the GREASE brand first for even major versions and last for odd ones.
  return major % 2 === 0 ? `${grease}, ${chromium}` : `${chromium}, ${grease}`;
}

/** Sent with every secure request by real Chromium. */
const LOW_ENTROPY_HINTS = ["sec-ch-ua", "sec-ch-ua-mobile", "sec-ch-ua-platform"] as const;

/** Detailed (high-entropy) client hints that the sign-in host may ask for with Accept-CH. */
const DETAILED_HINTS = [
  "sec-ch-ua-full-version",
  "sec-ch-ua-arch",
  "sec-ch-ua-platform-version",
  "sec-ch-ua-model",
  "sec-ch-ua-bitness",
  "sec-ch-ua-wow64",
  "sec-ch-ua-full-version-list",
  "sec-ch-ua-form-factors"
] as const;

const KNOWN_HINTS: ReadonlySet<string> = new Set<string>([...LOW_ENTROPY_HINTS, ...DETAILED_HINTS]);

/** Header names as Chromium writes them. */
const HEADER_NAMES: Readonly<Record<string, string>> = {
  "user-agent": "User-Agent",
  "sec-ch-ua": "Sec-CH-UA",
  "sec-ch-ua-mobile": "Sec-CH-UA-Mobile",
  "sec-ch-ua-platform": "Sec-CH-UA-Platform",
  "sec-ch-ua-full-version": "Sec-CH-UA-Full-Version",
  "sec-ch-ua-arch": "Sec-CH-UA-Arch",
  "sec-ch-ua-platform-version": "Sec-CH-UA-Platform-Version",
  "sec-ch-ua-model": "Sec-CH-UA-Model",
  "sec-ch-ua-bitness": "Sec-CH-UA-Bitness",
  "sec-ch-ua-wow64": "Sec-CH-UA-WoW64",
  "sec-ch-ua-full-version-list": "Sec-CH-UA-Full-Version-List",
  "sec-ch-ua-form-factors": "Sec-CH-UA-Form-Factors"
};

function platformLabel(platform: NodeJS.Platform): string {
  if (platform === "win32") return "Windows";
  if (platform === "darwin") return "macOS";
  return "Linux";
}

function architectureLabel(architecture: string): string | null {
  if (architecture === "x64" || architecture === "ia32") return "x86";
  if (architecture === "arm64" || architecture === "arm") return "arm";
  return null;
}

function bitnessLabel(architecture: string): string | null {
  if (architecture === "x64" || architecture === "arm64") return "64";
  if (architecture === "ia32" || architecture === "arm") return "32";
  return null;
}

/** Linux reports an empty platform version; Windows is not modelled (that hint is left out). */
function platformVersionLabel(environment: ClientHintsEnvironment): string | null {
  if (environment.platform === "linux") return "";
  if (environment.platform !== "darwin") return null;
  const [major, minor, patch] = environment.systemVersion.split(".").map((part) => Number.parseInt(part, 10));
  if (!Number.isFinite(major)) return "0.0.0";
  return `${major}.${Number.isFinite(minor) ? minor : 0}.${Number.isFinite(patch) ? patch : 0}`;
}

/**
 * Chromium's client-hint values for this runtime, matching what the page's own
 * `navigator.userAgentData` reports in Electron (Chromium brand only, honest
 * platform, architecture and versions).
 */
export function googleSignInClientHints(chromeVersion: string, environment: ClientHintsEnvironment): Record<string, string> {
  const hints: Record<string, string> = {
    "sec-ch-ua": clientHintsBrandList(chromeVersion, false),
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-platform": `"${platformLabel(environment.platform)}"`,
    "sec-ch-ua-full-version": `"${chromeVersion}"`,
    "sec-ch-ua-full-version-list": clientHintsBrandList(chromeVersion, true),
    "sec-ch-ua-model": "\"\"",
    "sec-ch-ua-wow64": "?0",
    "sec-ch-ua-form-factors": "\"Desktop\""
  };
  const architecture = architectureLabel(environment.architecture);
  const bitness = bitnessLabel(environment.architecture);
  if (architecture) hints["sec-ch-ua-arch"] = `"${architecture}"`;
  if (bitness) hints["sec-ch-ua-bitness"] = `"${bitness}"`;
  const platformVersion = platformVersionLabel(environment);
  if (platformVersion !== null) hints["sec-ch-ua-platform-version"] = `"${platformVersion}"`;
  return hints;
}

/** The identity sent to Google's sign-in host, or null when the user agent is not Electron's default. */
export interface GoogleSignInIdentity {
  userAgent: string;
  clientHints: Readonly<Record<string, string>>;
}

export function googleSignInIdentity(defaultUserAgent: string, environment: ClientHintsEnvironment): GoogleSignInIdentity | null {
  const userAgent = googleSignInUserAgent(defaultUserAgent);
  const chromeVersion = chromeVersionFromUserAgent(defaultUserAgent);
  if (!userAgent || !chromeVersion) return null;
  return { userAgent, clientHints: googleSignInClientHints(chromeVersion, environment) };
}

/** Lower-case names of the known client hints an Accept-CH header asks for. */
export function parseAcceptCh(headerValue: string | null | undefined): string[] {
  if (!headerValue) return [];
  const requested: string[] = [];
  for (const part of headerValue.split(",")) {
    const name = part.trim().toLowerCase();
    if (KNOWN_HINTS.has(name) && !requested.includes(name)) requested.push(name);
  }
  return requested;
}

/** The Accept-CH value of a response, if any. */
export function acceptChFromResponseHeaders(headers: Readonly<Record<string, string[] | undefined>> | undefined): string | null {
  if (!headers) return null;
  for (const [name, values] of Object.entries(headers)) {
    if (name.toLowerCase() === "accept-ch" && Array.isArray(values) && values.length > 0) return values.join(", ");
  }
  return null;
}

/**
 * Remembers what the sign-in host asked for with Accept-CH. A response without
 * the header keeps what was accepted before; an empty header withdraws it.
 */
export class ClientHintsAcceptance {
  private hints: readonly string[] = [];

  update(acceptCh: string | null): void {
    if (acceptCh === null) return;
    this.hints = parseAcceptCh(acceptCh);
  }

  list(): readonly string[] {
    return this.hints;
  }
}

function withHeader(headers: Record<string, string>, name: string, value: string): Record<string, string> {
  const lowerName = name.toLowerCase();
  const existingKeys = Object.keys(headers).filter((key) => key.toLowerCase() === lowerName);
  if (existingKeys.length === 1 && headers[existingKeys[0]] === value) return headers;
  const next: Record<string, string> = {};
  for (const [key, current] of Object.entries(headers)) {
    if (key.toLowerCase() !== lowerName) next[key] = current;
  }
  next[name] = value;
  return next;
}

/**
 * Headers for one request. Only requests to Google's sign-in host change: the
 * User-Agent becomes the Chromium-shaped identity, the three basic client
 * hints are sent (Chromium sends them with every secure request) and the
 * detailed ones only after the host asked for them with Accept-CH. Other
 * requests keep their headers untouched (the same object is returned).
 */
export function withGoogleSignInHeaders(
  url: string,
  requestHeaders: Record<string, string>,
  identity: GoogleSignInIdentity,
  acceptedHints: readonly string[] = []
): Record<string, string> {
  if (!isGoogleSignInUrl(url)) return requestHeaders;

  const wanted: Array<[string, string]> = [["user-agent", identity.userAgent]];
  for (const name of [...LOW_ENTROPY_HINTS, ...acceptedHints]) {
    const value = identity.clientHints[name];
    if (value !== undefined) wanted.push([name, value]);
  }

  let headers = requestHeaders;
  for (const [name, value] of wanted) {
    headers = withHeader(headers, HEADER_NAMES[name] ?? name, value);
  }
  return headers;
}
