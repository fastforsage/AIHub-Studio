import { describe, expect, it } from "vitest";
import { buildPromptInjectionScript } from "../src/browser/promptInjection";

describe("buildPromptInjectionScript", () => {
  it("embeds the prompt safely and targets chat composers", () => {
    const prompt = 'Объясни "этот" фрагмент\n<script>alert(1)</script>';
    const script = buildPromptInjectionScript(prompt);
    expect(script).toContain(JSON.stringify(prompt));
    expect(script).not.toContain("<script>alert(1)</script>;");
    expect(script).toContain("textarea");
    expect(script).toContain('[contenteditable="true"]');
    expect(script).toContain("insertText");
    expect(script).toContain("no-input");
  });

  it("is a self-invoking expression returning a status", () => {
    const script = buildPromptInjectionScript("hello");
    expect(script.startsWith("(() => {")).toBe(true);
    expect(script.endsWith("})()")).toBe(true);
    expect(script).toContain('return "ok"');
  });

  it("does not auto-submit the form", () => {
    const script = buildPromptInjectionScript("hello");
    expect(script).not.toMatch(/\.submit\(|requestSubmit|KeyboardEvent\(["']key/);
  });
});
