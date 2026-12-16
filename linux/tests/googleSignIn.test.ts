import { describe, expect, it } from "vitest";
import {
  acceptChFromResponseHeaders,
  chromeVersionFromUserAgent,
  ClientHintsAcceptance,
  googleSignInClientHints,
  googleSignInIdentity,
  googleSignInUserAgent,
  GOOGLE_SIGN_IN_HOST,
  GOOGLE_SIGN_IN_MATCH_PATTERN,
  GOOGLE_SIGN_IN_PRELOAD_ID,
  isGoogleSignInUrl,
  parseAcceptCh,
  withGoogleSignInHeaders
} from "../src/browser/googleSignIn";

const WINDOWS_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) " +
  "AIHubStudio/0.1.14 Chrome/156.0.8078.109 Electron/45.5.0 Safari/537.36";

const LINUX_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) " +
  "AIHubStudio/0.1.14 Chrome/156.0.8078.109 Electron/45.5.0 Safari/537.36";

const WINDOWS_ENVIRONMENT = { platform: "win32" as const, architecture: "x64", systemVersion: "10.0.19045" };
const LINUX_ENVIRONMENT = { platform: "linux" as const, architecture: "x64", systemVersion: "6.12.1-generic" };

describe("googleSignIn", () => {
  it("matches only the https sign-in host", () => {
    expect(isGoogleSignInUrl("https://accounts.google.com/v3/signin/identifier")).toBe(true);
    expect(isGoogleSignInUrl("https://accounts.google.com")).toBe(true);
    expect(isGoogleSignInUrl("http://accounts.google.com/")).toBe(false);
    expect(isGoogleSignInUrl("https://accounts.google.com.evil.example/")).toBe(false);
    expect(isGoogleSignInUrl("https://accounts.youtube.com/")).toBe(false);
    expect(isGoogleSignInUrl("https://www.google.com/")).toBe(false);
    expect(isGoogleSignInUrl("not a url")).toBe(false);
    expect(GOOGLE_SIGN_IN_HOST).toBe("accounts.google.com");
    expect(GOOGLE_SIGN_IN_PRELOAD_ID).toBe("aihub-google-sign-in");
    expect(GOOGLE_SIGN_IN_MATCH_PATTERN).toBe("https://accounts.google.com/*");
  });

  it("builds a Chrome-shaped user agent with our own product token", () => {
    expect(googleSignInUserAgent(WINDOWS_AGENT)).toBe(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) " +
      "Chrome/156.0.0.0 Safari/537.36 AIHubStudio/0.1.14"
    );
    expect(googleSignInUserAgent(LINUX_AGENT)).toBe(
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) " +
      "Chrome/156.0.0.0 Safari/537.36 AIHubStudio/0.1.14"
    );
    expect(googleSignInUserAgent("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36")).toBeNull();
    expect(googleSignInUserAgent("")).toBeNull();
  });

  it("extracts the full Chrome version", () => {
    expect(chromeVersionFromUserAgent(WINDOWS_AGENT)).toBe("156.0.8078.109");
    expect(chromeVersionFromUserAgent("no chrome here")).toBeNull();
  });

  it("produces Chromium 156 client hints", () => {
    const hints = googleSignInClientHints("156.0.8078.109", WINDOWS_ENVIRONMENT);
    expect(hints["sec-ch-ua"]).toBe('"Not:A-Brand";v="8", "Chromium";v="156"');
    expect(hints["sec-ch-ua-full-version-list"]).toBe('"Not:A-Brand";v="8.0.0.0", "Chromium";v="156.0.8078.109"');
    expect(hints["sec-ch-ua-mobile"]).toBe("?0");
    expect(hints["sec-ch-ua-platform"]).toBe('"Windows"');
    expect(hints["sec-ch-ua-full-version"]).toBe('"156.0.8078.109"');
    expect(hints["sec-ch-ua-arch"]).toBe('"x86"');
    expect(hints["sec-ch-ua-bitness"]).toBe('"64"');
    expect(hints["sec-ch-ua-model"]).toBe('""');
    expect(hints["sec-ch-ua-wow64"]).toBe("?0");
    expect(hints["sec-ch-ua-form-factors"]).toBe('"Desktop"');
    expect(hints["sec-ch-ua-platform-version"]).toBeUndefined();

    const linux = googleSignInClientHints("156.0.8078.109", LINUX_ENVIRONMENT);
    expect(linux["sec-ch-ua-platform"]).toBe('"Linux"');
    expect(linux["sec-ch-ua-platform-version"]).toBe('""');

    const mac = googleSignInClientHints("156.0.8078.109", { platform: "darwin", architecture: "arm64", systemVersion: "15.2" });
    expect(mac["sec-ch-ua-platform"]).toBe('"macOS"');
    expect(mac["sec-ch-ua-platform-version"]).toBe('"15.2.0"');
    expect(mac["sec-ch-ua-arch"]).toBe('"arm"');
    expect(mac["sec-ch-ua-bitness"]).toBe('"64"');
  });

  it("builds the sign-in identity or reports an unsupported agent", () => {
    const identity = googleSignInIdentity(WINDOWS_AGENT, WINDOWS_ENVIRONMENT);
    expect(identity?.userAgent).toContain("Chrome/156.0.0.0 Safari/537.36 AIHubStudio/0.1.14");
    expect(identity?.clientHints["sec-ch-ua"]).toBe('"Not:A-Brand";v="8", "Chromium";v="156"');
    expect(googleSignInIdentity("Mozilla/5.0 Chrome/156.0.0.0 Safari/537.36", WINDOWS_ENVIRONMENT)).toBeNull();
  });

  it("parses Accept-CH headers and remembers accepted hints", () => {
    expect(parseAcceptCh("Sec-CH-UA-Full-Version-List, Sec-CH-UA-Arch, Unknown-Hint")).toEqual([
      "sec-ch-ua-full-version-list",
      "sec-ch-ua-arch"
    ]);
    expect(parseAcceptCh("sec-ch-ua, sec-ch-ua")).toEqual(["sec-ch-ua"]);
    expect(parseAcceptCh(null)).toEqual([]);
    expect(acceptChFromResponseHeaders({ "Accept-CH": ["Sec-CH-UA-Arch"] })).toBe("Sec-CH-UA-Arch");
    expect(acceptChFromResponseHeaders({ "content-type": ["text/html"] })).toBeNull();
    expect(acceptChFromResponseHeaders(undefined)).toBeNull();

    const acceptance = new ClientHintsAcceptance();
    expect(acceptance.list()).toEqual([]);
    acceptance.update("Sec-CH-UA-Arch");
    expect(acceptance.list()).toEqual(["sec-ch-ua-arch"]);
    acceptance.update(null);
    expect(acceptance.list()).toEqual(["sec-ch-ua-arch"]);
    acceptance.update("");
    expect(acceptance.list()).toEqual([]);
  });

  it("rewrites only sign-in requests and leaves other hosts untouched", () => {
    const identity = googleSignInIdentity(WINDOWS_AGENT, WINDOWS_ENVIRONMENT)!;
    const other = { "User-Agent": "native", "Accept": "text/html" };
    expect(withGoogleSignInHeaders("https://example.com/", other, identity, ["sec-ch-ua-arch"])).toBe(other);

    const headers = withGoogleSignInHeaders(
      "https://accounts.google.com/v3/signin/identifier",
      { "user-agent": "native", "Accept": "text/html" },
      identity,
      ["sec-ch-ua-arch"]
    );
    expect(headers["User-Agent"]).toBe(identity.userAgent);
    expect(headers["user-agent"]).toBeUndefined();
    expect(headers["Sec-CH-UA"]).toBe('"Not:A-Brand";v="8", "Chromium";v="156"');
    expect(headers["Sec-CH-UA-Mobile"]).toBe("?0");
    expect(headers["Sec-CH-UA-Platform"]).toBe('"Windows"');
    expect(headers["Sec-CH-UA-Arch"]).toBe('"x86"');
    expect(headers["Sec-CH-UA-Full-Version-List"]).toBeUndefined();
    expect(headers["Accept"]).toBe("text/html");

    const withoutAcceptance = withGoogleSignInHeaders(
      "https://accounts.google.com/",
      { "User-Agent": identity.userAgent },
      identity
    );
    expect(withoutAcceptance["User-Agent"]).toBe(identity.userAgent);
  });
});
