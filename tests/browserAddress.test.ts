import { describe, expect, it } from "vitest";
import { ADDRESS_SEARCH_BASE_URL, isSecureAddress, resolveAddressInput } from "../src/shared/browserAddress";

describe("resolveAddressInput", () => {
  it("normalizes explicit HTTP(S) addresses", () => {
    expect(resolveAddressInput("https://example.com/chat")).toEqual({ url: "https://example.com/chat", kind: "url" });
    expect(resolveAddressInput("  http://localhost:8080/x ")).toEqual({ url: "http://localhost:8080/x", kind: "url" });
  });

  it("accepts bare hostnames and host:port addresses", () => {
    expect(resolveAddressInput("example.com")).toEqual({ url: "https://example.com/", kind: "url" });
    expect(resolveAddressInput("sub.example.com/path?a=1")).toEqual({ url: "https://sub.example.com/path?a=1", kind: "url" });
    expect(resolveAddressInput("localhost:3000")).toEqual({ url: "https://localhost:3000/", kind: "url" });
    expect(resolveAddressInput("127.0.0.1:11434")).toEqual({ url: "https://127.0.0.1:11434/", kind: "url" });
  });

  it("turns words and questions into a search query", () => {
    expect(resolveAddressInput("chatgpt")).toEqual({
      url: ADDRESS_SEARCH_BASE_URL + "chatgpt", kind: "search"
    });
    expect(resolveAddressInput("лучшая нейросеть для кода")).toEqual({
      url: ADDRESS_SEARCH_BASE_URL + encodeURIComponent("лучшая нейросеть для кода"), kind: "search"
    });
  });

  it("rejects empty input and unsafe schemes", () => {
    expect(resolveAddressInput("   ")).toBeNull();
    expect(resolveAddressInput("javascript:alert(1)")).toBeNull();
    expect(resolveAddressInput("file:///etc/passwd")).toBeNull();
    expect(resolveAddressInput("data:text/html,hi")).toBeNull();
    expect(resolveAddressInput("https://user:pass@example.com")).toBeNull();
  });
});

describe("isSecureAddress", () => {
  it("detects HTTPS addresses only", () => {
    expect(isSecureAddress("https://example.com/")).toBe(true);
    expect(isSecureAddress("http://example.com/")).toBe(false);
    expect(isSecureAddress(null)).toBe(false);
  });
});
