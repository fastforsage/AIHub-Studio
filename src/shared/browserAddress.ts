import { normalizeWebsiteUrl } from "./webUrl";

export const ADDRESS_SEARCH_BASE_URL = "https://duckduckgo.com/?q=";

export interface ResolvedAddress {
  url: string;
  kind: "url" | "search";
}

/**
 * Turns address-bar input into a destination: HTTP(S) addresses are normalized
 * as-is, bare hostnames get HTTPS, explicit non-HTTP schemes are rejected and
 * anything else becomes a DuckDuckGo query.
 */
export function resolveAddressInput(input: string): ResolvedAddress | null {
  const value = input.trim();
  if (!value) return null;

  if (/^https?:\/\//i.test(value)) {
    const url = normalizeWebsiteUrl(value);
    return url ? { url, kind: "url" } : null;
  }

  // Reject javascript:, file:, data: and similar schemes instead of searching for them.
  // host:port (localhost:8080, example.com:443) is not a scheme because ":" is followed by digits.
  if (/^[a-z][a-z\d+.-]*:/i.test(value) && !/^[a-z][a-z\d+.-]*:\d+/i.test(value)) return null;

  const looksLikeHost = /^(localhost|(\d{1,3}\.){3}\d{1,3}|[a-z0-9-]+(\.[a-z0-9-]+)+)(:\d+)?([/?#].*)?$/i.test(value);
  if (looksLikeHost) {
    // Prefix HTTPS explicitly: "localhost:3000" must not be mistaken for a "localhost:" scheme.
    const url = normalizeWebsiteUrl("https://" + value);
    if (url) return { url, kind: "url" };
  }

  return { url: ADDRESS_SEARCH_BASE_URL + encodeURIComponent(value), kind: "search" };
}

/** True when the address bar should show a secure-connection marker. */
export function isSecureAddress(url: string | null | undefined): boolean {
  return typeof url === "string" && /^https:\/\//i.test(url);
}
