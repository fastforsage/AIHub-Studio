export type BrowserShortcutAction =
  | "back"
  | "forward"
  | "reload"
  | "hard-reload"
  | "focus-address"
  | "home"
  | "close-tab"
  | "open-palette";

export interface BrowserShortcutInput {
  type?: string;
  key: string;
  control?: boolean;
  meta?: boolean;
  alt?: boolean;
  shift?: boolean;
}

/**
 * Maps keyboard input from either the Chromium page (Electron before-input-event)
 * or the renderer window to a browser-chrome action. Works on Windows/Linux
 * (Ctrl) and macOS (Cmd) modifiers.
 */
export function matchBrowserShortcut(input: BrowserShortcutInput): BrowserShortcutAction | null {
  if (input.type !== undefined && input.type !== "keyDown" && input.type !== "rawKeyDown") return null;
  const key = input.key.toLowerCase();
  const mod = Boolean(input.control || input.meta);
  const alt = Boolean(input.alt);
  const shift = Boolean(input.shift);
  const plain = !mod && !alt && !shift;

  if (alt && !mod && !shift && key === "arrowleft") return "back";
  if (alt && !mod && !shift && key === "arrowright") return "forward";
  if (plain && key === "f5") return "reload";
  if (mod && !alt && key === "r") return shift ? "hard-reload" : "reload";
  if (mod && !alt && !shift && key === "l") return "focus-address";
  if (alt && !mod && !shift && key === "home") return "home";
  if (mod && !alt && !shift && key === "w") return "close-tab";
  if (mod && !alt && !shift && (key === "k" || key === "t")) return "open-palette";
  return null;
}
