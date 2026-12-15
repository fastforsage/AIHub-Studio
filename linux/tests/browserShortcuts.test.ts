import { describe, expect, it } from "vitest";
import { matchBrowserShortcut } from "../src/shared/browserShortcuts";

describe("matchBrowserShortcut", () => {
  it("maps navigation shortcuts on Ctrl and Cmd keyboards", () => {
    expect(matchBrowserShortcut({ key: "ArrowLeft", alt: true })).toBe("back");
    expect(matchBrowserShortcut({ key: "ArrowRight", alt: true })).toBe("forward");
    expect(matchBrowserShortcut({ key: "F5" })).toBe("reload");
    expect(matchBrowserShortcut({ key: "r", control: true })).toBe("reload");
    expect(matchBrowserShortcut({ key: "r", meta: true })).toBe("reload");
    expect(matchBrowserShortcut({ key: "R", control: true, shift: true })).toBe("hard-reload");
    expect(matchBrowserShortcut({ key: "l", control: true })).toBe("focus-address");
    expect(matchBrowserShortcut({ key: "L", meta: true })).toBe("focus-address");
    expect(matchBrowserShortcut({ key: "Home", alt: true })).toBe("home");
    expect(matchBrowserShortcut({ key: "w", control: true })).toBe("close-tab");
    expect(matchBrowserShortcut({ key: "k", control: true })).toBe("open-palette");
    expect(matchBrowserShortcut({ key: "K", meta: true })).toBe("open-palette");
    expect(matchBrowserShortcut({ key: "t", control: true })).toBe("open-palette");
  });

  it("ignores key-up repeats and unrelated combinations", () => {
    expect(matchBrowserShortcut({ key: "r", control: true, type: "keyUp" })).toBeNull();
    expect(matchBrowserShortcut({ key: "r", control: true, type: "rawKeyDown" })).toBe("reload");
    expect(matchBrowserShortcut({ key: "r" })).toBeNull();
    expect(matchBrowserShortcut({ key: "k" })).toBeNull();
    expect(matchBrowserShortcut({ key: "l", control: true, shift: true })).toBeNull();
    expect(matchBrowserShortcut({ key: "ArrowLeft" })).toBeNull();
    expect(matchBrowserShortcut({ key: "ArrowLeft", alt: true, control: true })).toBeNull();
  });
});
