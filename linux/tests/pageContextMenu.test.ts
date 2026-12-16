import { beforeAll, describe, expect, it, vi } from "vitest";

const electronMock = vi.hoisted(() => ({
  popup: vi.fn(),
  buildFromTemplate: vi.fn((template: unknown[]) => {
    electronMock.lastTemplate = template;
    return { popup: electronMock.popup };
  }),
  lastTemplate: [] as unknown[],
  writeText: vi.fn(),
  openExternal: vi.fn()
}));

vi.mock("electron", () => ({
  Menu: { buildFromTemplate: electronMock.buildFromTemplate },
  clipboard: { writeText: electronMock.writeText },
  shell: { openExternal: electronMock.openExternal }
}));

import {
  askAiPrompt,
  buildPageContextMenuTemplate,
  installPageContextMenu,
  installRendererContextMenu
} from "../src/browser/pageContextMenu";

beforeAll(() => {
  electronMock.popup.mockClear();
});

const providers = [
  { id: "chatgpt", name: "ChatGPT" },
  { id: "claude", name: "Claude" },
  { id: "gemini", name: "Gemini" }
];

describe("buildPageContextMenuTemplate", () => {
  it("offers copy and select-all for selected text on a page", () => {
    const items = buildPageContextMenuTemplate({ selectionText: "  hello   world  " }, providers, "chatgpt");
    const ids = items.map((item) => item.id);
    expect(ids).toContain("copy");
    expect(ids).toContain("select-all");
    expect(ids).toContain("ask-divider");
    expect(ids).toContain("search-web");
    const copy = items.find((item) => item.id === "copy");
    expect(copy).toMatchObject({ label: "Копировать", enabled: true });
  });

  it("excludes the service of the current tab from the ask list", () => {
    const items = buildPageContextMenuTemplate({ selectionText: "some text" }, providers, "chatgpt");
    const asked = items.filter((item) => item.id === "ask-ai").map((item) => item.providerId);
    expect(asked).toEqual(["claude", "gemini"]);
  });

  it("shows editing commands for editable fields and respects edit flags", () => {
    const items = buildPageContextMenuTemplate({
      isEditable: true,
      selectionText: "",
      editFlags: { canCut: true, canCopy: false, canPaste: false, canSelectAll: true }
    }, []);
    expect(items.find((item) => item.id === "cut")).toBeUndefined();
    expect(items.find((item) => item.id === "copy")).toMatchObject({ enabled: false });
    expect(items.find((item) => item.id === "paste")).toMatchObject({ enabled: false });
    expect(items.find((item) => item.id === "select-all")).toMatchObject({ enabled: true });
  });

  it("adds link actions only for valid HTTP(S) links", () => {
    const items = buildPageContextMenuTemplate({ linkURL: "https://example.com/a" }, providers);
    expect(items.filter((item) => item.id === "copy-link")).toEqual([
      { id: "copy-link", label: "Копировать адрес ссылки", url: "https://example.com/a" }
    ]);
    const unsafe = buildPageContextMenuTemplate({ linkURL: "javascript:alert(1)" }, providers);
    expect(unsafe.some((item) => item.id === "copy-link")).toBe(false);
  });

  it("offers spelling suggestions for a misspelled word", () => {
    const items = buildPageContextMenuTemplate({
      isEditable: true,
      misspelledWord: "helo",
      dictionarySuggestions: ["hello", ""]
    }, []);
    expect(items.find((item) => item.id === "spelling-add")?.label).toBe("Добавить в словарь");
    expect(items.filter((item) => item.id === "spelling-replace").map((item) => item.label)).toEqual(["hello"]);
  });

  it("returns no items for an empty right-click", () => {
    expect(buildPageContextMenuTemplate({}, providers)).toEqual([]);
  });
});

describe("askAiPrompt", () => {
  it("collapses whitespace and includes the source page", () => {
    const prompt = askAiPrompt("  line one\n\nline two  ", "https://example.com/page", "Example page");
    expect(prompt).toContain("Объясни, пожалуйста, этот фрагмент");
    expect(prompt).toContain("Example page — https://example.com/page");
    expect(prompt).toContain("line one line two");
  });

  it("works without a source page", () => {
    expect(askAiPrompt("fragment")).toBe("Объясни, пожалуйста, этот фрагмент:\n\nfragment");
  });
});

describe("installPageContextMenu", () => {
  function fakeContents() {
    const handlers = new Map<string, (...args: any[]) => void>();
    return {
      handlers,
      on(event: string, handler: (...args: any[]) => void) { handlers.set(event, handler); return this; },
      loadURL: vi.fn(async () => undefined),
      getURL: () => "https://example.com/chat",
      getTitle: () => "Example",
      session: { addWordToSpellCheckerDictionary: vi.fn() },
      replaceMisspelling: vi.fn()
    };
  }

  it("builds a native menu with copy and ask actions on right-click", () => {
    electronMock.popup.mockClear();
    electronMock.buildFromTemplate.mockClear();
    const contents = fakeContents();
    const asked: Array<{ id: string; prompt: string }> = [];
    installPageContextMenu(contents as any, {
      providers: () => [
        { id: "chatgpt", name: "ChatGPT", type: "website", url: "https://chatgpt.com/", profileId: "chatgpt", categoryIds: ["chatbot"], favorite: false, enabled: true },
        { id: "claude", name: "Claude", type: "website", url: "https://claude.ai/", profileId: "claude", categoryIds: ["chatbot"], favorite: false, enabled: true }
      ],
      currentProviderId: () => "chatgpt",
      askProvider: (provider, prompt) => asked.push({ id: provider.id, prompt })
    });

    contents.handlers.get("context-menu")!({}, {
      selectionText: "selected fragment",
      linkURL: "",
      isEditable: false,
      editFlags: { canCopy: true, canSelectAll: true }
    });

    expect(electronMock.popup).toHaveBeenCalledOnce();
    const template = electronMock.lastTemplate as Array<{ label?: string; role?: string; click?: () => void }>;
    const labels = template.map((item) => item.label);
    expect(labels).toContain("Копировать");
    expect(labels).toContain("Спросить: Claude");
    expect(labels).not.toContain("Спросить: ChatGPT");

    const askItem = template.find((item) => item.label === "Спросить: Claude");
    askItem!.click!();
    expect(asked).toHaveLength(1);
    expect(asked[0].id).toBe("claude");
    expect(asked[0].prompt).toContain("selected fragment");
    expect(asked[0].prompt).toContain("https://example.com/chat");
  });

  it("does not open a menu when there is nothing to do", () => {
    electronMock.popup.mockClear();
    const contents = fakeContents();
    installRendererContextMenu(contents as any);
    contents.handlers.get("context-menu")!({}, { isEditable: false, selectionText: "" });
    expect(electronMock.popup).not.toHaveBeenCalled();
  });

  it("gives the renderer itself working copy and paste actions", () => {
    electronMock.popup.mockClear();
    const contents = fakeContents();
    installRendererContextMenu(contents as any);
    contents.handlers.get("context-menu")!({}, { isEditable: true, selectionText: "abc", editFlags: { canPaste: true, canSelectAll: true } });
    const template = electronMock.lastTemplate as Array<{ role?: string; label?: string }>;
    const roles = template.map((item) => item.role);
    expect(roles).toContain("copy");
    expect(roles).toContain("paste");
    expect(roles).toContain("selectAll");
  });
});
