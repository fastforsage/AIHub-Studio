/**
 * Builds the JavaScript snippet that puts a prompt into the chat input of an
 * already opened AI website. It is intentionally heuristic: each provider uses
 * a different DOM, so we look for the most likely input (contenteditable,
 * role=textbox or textarea) that is visible, focus it, insert the text through
 * `insertText` (works for ProseMirror/Lexical-style editors and textareas) and
 * dispatch input events. The snippet never submits the form: the user can
 * review and edit the text before pressing Enter.
 */
export function buildPromptInjectionScript(prompt: string): string {
  const literal = JSON.stringify(prompt);
  return `(() => {
  const text = ${literal};
  const selectors = [
    'textarea',
    '[contenteditable="true"]',
    '[contenteditable="plaintext-only"]',
    '[role="textbox"]',
    'div[data-lexical-editor="true"]'
  ];
  const visible = (el) => {
    if (!el || el.disabled || el.readOnly) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return rect.width > 40 && rect.height > 18 && style.visibility !== "hidden" && style.display !== "none";
  };
  const candidates = [];
  for (const selector of selectors) {
    for (const el of document.querySelectorAll(selector)) if (visible(el)) candidates.push(el);
  }
  if (candidates.length === 0) return "no-input";
  // Prefer the element closest to the bottom of the viewport (chat composer),
  // and among equals the widest one.
  candidates.sort((a, b) => {
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const bottomDiff = (rb.bottom + rb.top) - (ra.bottom + ra.top);
    if (Math.abs(bottomDiff) > 24) return bottomDiff;
    return rb.width - ra.width;
  });
  const target = candidates[0];
  target.focus();
  let inserted = false;
  try {
    if (typeof document.execCommand === "function") {
      inserted = document.execCommand("insertText", false, text);
    }
  } catch (_error) { inserted = false; }
  if (!inserted) {
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
      const proto = target instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (setter) setter.call(target, text); else target.value = text;
    } else {
      target.textContent = text;
    }
    target.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
  }
  return "ok";
})()`;
}
