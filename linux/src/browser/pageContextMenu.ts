import { Menu, clipboard, shell, type WebContents } from "electron";
import { normalizeBrowserUrl } from "./browserUtils";
import type { WebsiteProvider } from "../catalog/catalogModel";

export interface PageContextMenuInput {
  pageURL?: string;
  linkURL?: string;
  selectionText?: string;
  isEditable?: boolean;
  editFlags?: {
    canCut?: boolean;
    canCopy?: boolean;
    canPaste?: boolean;
    canSelectAll?: boolean;
  };
  misspelledWord?: string;
  dictionarySuggestions?: string[];
}

export interface PageContextMenuProvider {
  id: string;
  name: string;
}

interface PageContextMenuItem {
  id:
    | "open-link"
    | "copy-link"
    | "open-external"
    | "cut"
    | "copy"
    | "paste"
    | "select-all"
    | "spelling-add"
    | "spelling-replace"
    | "ask-divider"
    | "ask-ai"
    | "search-web";
  label: string;
  url?: string;
  providerId?: string;
  enabled?: boolean;
}

const MAX_QUERY = 1_500;
const MAX_ASK_PROVIDERS = 6;

/**
 * Pure description of the right-click menu for a web page. Building the item
 * list separately from Electron's Menu keeps the logic unit-testable.
 * `excludeProviderId` is the service shown in the current tab: asking the same
 * service about its own page is not useful, so it is left out of "Спросить у AI".
 */
export function buildPageContextMenuTemplate(
  input: PageContextMenuInput,
  providers: readonly PageContextMenuProvider[],
  excludeProviderId?: string
): PageContextMenuItem[] {
  const items: PageContextMenuItem[] = [];
  const selection = (input.selectionText ?? "").replace(/\s+/g, " ").trim();
  const link = input.linkURL ? normalizeBrowserUrl(input.linkURL) : null;
  const flags = input.editFlags ?? {};

  if (link) {
    items.push({ id: "open-link", label: "Открыть ссылку в этой вкладке", url: link });
    items.push({ id: "copy-link", label: "Копировать адрес ссылки", url: link });
    items.push({ id: "open-external", label: "Открыть в системном браузере", url: link });
  }

  if (input.isEditable) {
    if (selection && flags.canCut !== false) items.push({ id: "cut", label: "Вырезать" });
    items.push({ id: "copy", label: "Копировать", enabled: Boolean(selection) || flags.canCopy !== false });
    items.push({ id: "paste", label: "Вставить", enabled: flags.canPaste !== false });
    items.push({ id: "select-all", label: "Выделить всё", enabled: flags.canSelectAll !== false });
  } else if (selection) {
    items.push({ id: "copy", label: "Копировать", enabled: true });
    items.push({ id: "select-all", label: "Выделить всё", enabled: flags.canSelectAll !== false });
  }

  const suggestions = (input.dictionarySuggestions ?? [])
    .filter((value): value is string => typeof value === "string" && Boolean(value.trim()))
    .slice(0, 5);
  if (input.misspelledWord && suggestions.length > 0) {
    items.push({ id: "spelling-add", label: "Добавить в словарь" });
    suggestions.forEach((word) => items.push({ id: "spelling-replace", label: word }));
  }

  if (selection) {
    const query = selection.slice(0, MAX_QUERY);
    const askProviders = providers
      .filter((provider) => provider.id !== excludeProviderId)
      .slice(0, MAX_ASK_PROVIDERS);
    if (askProviders.length > 0) items.push({ id: "ask-divider", label: "Спросить у AI" });
    for (const provider of askProviders) {
      items.push({ id: "ask-ai", label: provider.name, providerId: provider.id, url: query });
    }
    items.push({ id: "search-web", label: "Найти в DuckDuckGo", url: query });
  }

  return items;
}

/** Builds the prompt that is sent to the target service about selected text. */
export function askAiPrompt(selectedText: string, pageUrl?: string, pageTitle?: string): string {
  const text = selectedText.replace(/\s+/g, " ").trim().slice(0, MAX_QUERY);
  const source = [pageTitle?.trim(), pageUrl?.trim()].filter(Boolean).join(" — ").slice(0, 300);
  const header = source
    ? "Объясни, пожалуйста, этот фрагмент (источник: " + source + "):"
    : "Объясни, пожалуйста, этот фрагмент:";
  return header + "\n\n" + text;
}

export interface PageContextMenuOptions {
  providers: readonly WebsiteProvider[] | (() => readonly WebsiteProvider[]);
  currentProviderId(): string | undefined;
  askProvider(provider: WebsiteProvider, prompt: string): void;
}

function toElectronTemplate(
  items: PageContextMenuItem[],
  contents: WebContents,
  options?: PageContextMenuOptions
): Electron.MenuItemConstructorOptions[] {
  const template: Electron.MenuItemConstructorOptions[] = [];
  for (const item of items) {
    if (item.id === "ask-divider") {
      template.push({ type: "separator" }, { label: item.label, enabled: false });
      continue;
    }
    if (item.id === "open-link" && item.url) {
      template.push({ label: item.label, click: () => { void contents.loadURL(item.url!); } });
      continue;
    }
    if (item.id === "copy-link" && item.url) {
      template.push({ label: item.label, click: () => clipboard.writeText(item.url!) });
      continue;
    }
    if (item.id === "open-external" && item.url) {
      template.push({ label: item.label, click: () => { void shell.openExternal(item.url!); } });
      continue;
    }
    if (item.id === "cut") {
      template.push({ label: item.label, role: "cut", enabled: item.enabled !== false });
      continue;
    }
    if (item.id === "copy") {
      template.push({ label: item.label, role: "copy", enabled: item.enabled !== false });
      continue;
    }
    if (item.id === "paste") {
      template.push({ label: item.label, role: "paste", enabled: item.enabled !== false });
      continue;
    }
    if (item.id === "select-all") {
      template.push({ label: item.label, role: "selectAll", enabled: item.enabled !== false });
      continue;
    }
    if (item.id === "spelling-add") {
      template.push({ label: item.label, click: () => contents.session.addWordToSpellCheckerDictionary(item.label) });
      continue;
    }
    if (item.id === "spelling-replace") {
      template.push({ label: item.label, click: () => contents.replaceMisspelling(item.label) });
      continue;
    }
    if (item.id === "ask-ai" && item.providerId && item.url && options) {
      const available = typeof options.providers === "function" ? options.providers() : options.providers;
      const provider = available.find((candidate) => candidate.id === item.providerId);
      if (!provider) continue;
      template.push({
        label: "Спросить: " + item.label,
        click: () => options.askProvider(provider, askAiPrompt(item.url!, contents.getURL?.(), contents.getTitle?.()))
      });
      continue;
    }
    if (item.id === "search-web" && item.url) {
      template.push({
        label: item.label,
        click: () => { void contents.loadURL("https://duckduckgo.com/?q=" + encodeURIComponent(item.url!)); }
      });
    }
  }
  return template;
}

/**
 * Right-click menu for an embedded page: copy/paste, links, spelling and
 * "Спросить у AI" for the selected text. Permissions stay deny-by-default;
 * only navigation and clipboard actions offered by the menu are performed.
 */
export function installPageContextMenu(
  contents: WebContents,
  options: PageContextMenuOptions
): void {
  contents.on("context-menu", (_event, params) => {
    const providerId = options.currentProviderId();
    const available = typeof options.providers === "function" ? options.providers() : options.providers;
    const items = buildPageContextMenuTemplate(params, available, providerId);
    if (items.length === 0) return;
    const template = toElectronTemplate(items, contents, options);
    if (template.length === 0) return;
    Menu.buildFromTemplate(template).popup();
  });
}

/**
 * Right-click menu for the application renderer itself (search fields, forms,
 * proxy settings, logs). Without the native application menu these fields had
 * no working copy/paste via the mouse.
 */
export function installRendererContextMenu(contents: WebContents): void {
  contents.on("context-menu", (_event, params) => {
    const items = buildPageContextMenuTemplate(params, []);
    if (items.length === 0) return;
    const template = toElectronTemplate(items, contents);
    if (template.length === 0) return;
    Menu.buildFromTemplate(template).popup();
  });
}
