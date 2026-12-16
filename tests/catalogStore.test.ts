import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CatalogStore } from "../src/catalog/catalogStore";
import { addCategory, addWebsiteProvider } from "../src/catalog/catalogModel";

const temporaryDirectories: string[] = [];

async function createTemporaryCatalogPath(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "aihub-catalog-test-"));
  temporaryDirectories.push(directory);
  return join(directory, "config", "catalog.json");
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) =>
    rm(directory, { recursive: true, force: true })
  ));
});

describe("CatalogStore", () => {
  it("creates default catalog on first launch and persists updates", async () => {
    const filePath = await createTemporaryCatalogPath();
    const store = new CatalogStore(filePath);
    const initial = await store.initialize();
    expect(initial.categories.map((category) => category.name)).toEqual([
      "Чат-боты", "Генерация музыки", "Озвучка и голос", "Генерация видео",
      "Помощник для текста", "Исследования", "Презентации",
      "Генерация изображений", "Универсальные", "API и агрегаторы", "Поиск",
      "Китайские сервисы", "Локальный AI"
    ]);
    expect(initial.providers.map((provider) => provider.name)).toContain("ChatGPT");
    expect(initial.providers.map((provider) => provider.name)).toContain("Claude");
    expect(initial.providers).toHaveLength(54);
    expect(initial.providers.filter((provider) => provider.enabled)).toHaveLength(19);

    await store.transact((current) => addCategory(current, "Research", () => "research"));

    const reloaded = new CatalogStore(filePath);
    const loaded = await reloaded.initialize();
    expect(loaded.categories.at(-1)).toEqual({ id: "research", name: "Research" });
  });


  it("upgrades the previous curated catalog with API providers and the popular-only selection", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    const { createDefaultCatalog } = await import("../src/catalog/catalogModel");
    const current = createDefaultCatalog();
    const newDirectIds = [
      "bothub", "gptunnel", "shedevrum", "rudalle", "sourcecraft", "zai-chat",
      "doubao", "tencent-yuanbao", "kling", "hailuo", "pixverse", "vidu", "capcut",
      "zhipu-api", "siliconflow-api"
    ];
    const previous = {
      ...current,
      catalogSeedVersion: 2,
      categories: current.categories.filter((category) => category.id !== "api-providers" && category.id !== "ru-cn-direct"),
      providers: current.providers.filter((provider) => ![
        "nvidia-nim", "groqcloud", "cloudflare-workers-ai", "cohere",
        "cerebras-inference", "sambanova-cloud", "modelscope",
        "huggingface-inference", "opencode-zen", "kilo-ai-gateway", "alice-ai", "gigachat",
        ...newDirectIds
      ].includes(provider.id)).map((provider) => ({
        ...provider,
        categoryIds: provider.categoryIds.filter((id) => id !== "api-providers" && id !== "ru-cn-direct"),
      }))
    };
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(previous), "utf8");

    const store = new CatalogStore(filePath);
    const upgraded = await store.initialize();
    expect(upgraded.catalogSeedVersion).toBe(8);
    expect(upgraded.providers).toHaveLength(54);
    expect(upgraded.providers.filter((provider) => provider.enabled)).toHaveLength(19);
    expect(upgraded.categories.some((category) => category.id === "api-providers")).toBe(true);
    expect(upgraded.categories.some((category) => category.id === "ru-cn-direct")).toBe(false);
    expect(upgraded.providers.find((provider) => provider.id === "mistral")?.categoryIds).toContain("api-providers");
  });

  it("moves lesser-known Chinese services out of chatbot when upgrading seed 5", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    const { createDefaultCatalog } = await import("../src/catalog/catalogModel");
    const current = createDefaultCatalog();
    const legacyChatbot = new Set(["bothub", "gptunnel", "zai-chat", "doubao", "tencent-yuanbao"]);
    const previous = {
      ...current,
      catalogSeedVersion: 5,
      categories: current.categories.filter((category) => category.id !== "cn-services"),
      providers: current.providers.map((provider) => ({
        ...provider,
        categoryIds: provider.categoryIds
          .filter((id) => id !== "cn-services")
          .concat(legacyChatbot.has(provider.id) ? ["chatbot"] : [])
          .filter((id, index, all) => all.indexOf(id) === index)
      }))
    };
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(previous), "utf8");

    const store = new CatalogStore(filePath);
    const upgraded = await store.initialize();
    expect(upgraded.catalogSeedVersion).toBe(8);
    expect(upgraded.categories.some((category) => category.id === "cn-services")).toBe(true);
    expect(upgraded.providers.find((provider) => provider.id === "doubao")?.categoryIds).toEqual(["cn-services"]);
    expect(upgraded.providers.find((provider) => provider.id === "tencent-yuanbao")?.categoryIds).toEqual(["cn-services"]);
    expect(upgraded.providers.find((provider) => provider.id === "bothub")?.categoryIds).toContain("chatbot");
    expect(upgraded.providers.find((provider) => provider.id === "kling")?.categoryIds).toEqual(["video-generator", "cn-services"]);
    expect(upgraded.providers.find((provider) => provider.id === "modelscope")?.categoryIds).toEqual(["api-providers", "cn-services"]);
    expect(upgraded.providers).toHaveLength(54);
  });

  it("keeps a customized chatbot assignment during the seed 6 upgrade", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    const { createDefaultCatalog } = await import("../src/catalog/catalogModel");
    const current = createDefaultCatalog();
    const previous = {
      ...current,
      catalogSeedVersion: 5,
      categories: current.categories.filter((category) => category.id !== "cn-services"),
      providers: current.providers.map((provider) => ({
        ...provider,
        categoryIds: provider.id === "doubao"
          ? ["chatbot", "my-custom-category"] : provider.categoryIds.filter((id) => id !== "cn-services")
      }))
    };
    previous.categories.push({ id: "my-custom-category", name: "My custom" });
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(previous), "utf8");

    const store = new CatalogStore(filePath);
    const upgraded = await store.initialize();
    expect(upgraded.providers.find((provider) => provider.id === "doubao")?.categoryIds)
      .toEqual(["chatbot", "my-custom-category", "cn-services"]);
  });

  it("does not restore deleted providers when upgrading a seed 5 catalog to seed 6", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    const { createDefaultCatalog } = await import("../src/catalog/catalogModel");
    const current = createDefaultCatalog();
    const previous = {
      ...current,
      catalogSeedVersion: 5,
      categories: current.categories.filter((category) => category.id !== "cn-services"),
      providers: current.providers
        .filter((provider) => provider.id !== "zai-chat")
        .map((provider) => ({
          ...provider,
          categoryIds: provider.categoryIds.filter((id) => id !== "cn-services")
        }))
    };
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(previous), "utf8");

    const store = new CatalogStore(filePath);
    const upgraded = await store.initialize();
    expect(upgraded.catalogSeedVersion).toBe(8);
    expect(upgraded.providers.some((provider) => provider.id === "zai-chat")).toBe(false);
    expect(upgraded.providers).toHaveLength(53);
    expect(upgraded.categories.some((category) => category.id === "cn-services")).toBe(true);
    expect(upgraded.providers.find((provider) => provider.id === "doubao")?.categoryIds).toEqual(["cn-services"]);
  });

  it("restores every missing built-in category from a partial saved catalog", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    const { createDefaultCatalog } = await import("../src/catalog/catalogModel");
    const defaults = createDefaultCatalog();
    const partial = {
      ...defaults,
      catalogSeedVersion: 3,
      categories: defaults.categories.filter((category) => ["local-ai", "ru-cn-direct"].includes(category.id))
    };
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(partial), "utf8");

    const store = new CatalogStore(filePath);
    const migrated = await store.initialize();
    expect(migrated.catalogSeedVersion).toBe(8);
    expect(migrated.categories.map((category) => category.id)).toEqual(defaults.categories.map((category) => category.id));
    expect(migrated.providers.find((provider) => provider.id === "chatgpt")?.enabled).toBe(true);
  });

  it("migrates an untouched legacy starter catalog to the curated catalog", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify({
      version: 1,
      categories: [
        { id: "ai", name: "AI" }, { id: "local-ai", name: "Local AI" },
        { id: "dev", name: "Dev" }, { id: "community", name: "Community" },
        { id: "design", name: "Design" }, { id: "email", name: "Email" },
        { id: "video", name: "Video" }
      ],
      providers: []
    }), "utf8");

    const store = new CatalogStore(filePath);
    const migrated = await store.initialize();
    expect(migrated.catalogSeedVersion).toBe(8);
    expect(migrated.providers).toHaveLength(54);
    expect(migrated.categories.some((category) => category.id === "chatbot")).toBe(true);
    expect(migrated.categories.some((category) => category.id === "dev")).toBe(false);
    const persisted = JSON.parse(await readFile(filePath, "utf8"));
    expect(persisted.providers).toHaveLength(54);
  });

  it("merges the installed legacy catalog with the full catalog and preserves existing connections", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify({
      version: 1,
      categories: [
        { id: "ai", name: "AI" }, { id: "local-ai", name: "Local AI" },
        { id: "dev", name: "Dev" }, { id: "community", name: "Community" },
        { id: "design", name: "Design" }, { id: "email", name: "Email" },
        { id: "video", name: "Video" }
      ],
      providers: [
        { id: "gemma-local", name: "Gemma4-26B", type: "local-api", apiType: "openai", host: "localhost", port: 11434, models: ["Gemma4-26B"], selectedModel: "Gemma4-26B", categoryIds: ["local-ai"], favorite: false, enabled: true },
        { id: "duckai", name: "DuckAI", type: "website", url: "https://duck.ai/", profileId: "duckai", categoryIds: ["ai"], favorite: false, enabled: true },
        { id: "legacy-chatgpt", name: "ChatGPT", type: "website", url: "https://chatgpt.com/", profileId: "legacy-chatgpt", categoryIds: ["ai"], favorite: true, enabled: true }
      ]
    }), "utf8");

    const store = new CatalogStore(filePath);
    const migrated = await store.initialize();
    expect(migrated.providers).toHaveLength(56);
    expect(migrated.providers.find((provider) => provider.id === "duckai")?.categoryIds).toContain("chatbot");
    expect(migrated.providers.find((provider) => provider.id === "gemma-local")?.categoryIds).toContain("local-ai");
    expect(migrated.providers.find((provider) => provider.id === "chatgpt")?.enabled).toBe(true);
    expect(migrated.providers.filter((provider) => provider.name.toLocaleLowerCase() === "chatgpt")).toHaveLength(1);
    expect(migrated.providers.find((provider) => provider.id === "chatgpt")?.favorite).toBe(true);
    expect(migrated.providers.find((provider) => provider.id === "chatgpt")).toMatchObject({ type: "website", profileId: "legacy-chatgpt" });
    expect(migrated.categories.some((category) => category.id === "dev")).toBe(false);
    expect(migrated.providers.filter((provider) => provider.enabled).length).toBe(21);
    const persisted = JSON.parse(await readFile(filePath, "utf8"));
    expect(persisted.providers).toHaveLength(56);
  });


  it("adds new built-in services to a 26-entry customized catalog exactly once", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    const previousProviders: import("../src/catalog/catalogModel").Provider[] = [
      {
        id: "chatgpt",
        name: "ChatGPT",
        type: "website",
        url: "https://chatgpt.com/",
        profileId: "existing-chatgpt-profile",
        categoryIds: ["chatbot"],
        favorite: true,
        enabled: false
      },
      {
        id: "gemma-local",
        name: "Gemma4-26B",
        type: "local-api",
        apiType: "openai",
        host: "localhost",
        port: 11434,
        models: ["Gemma4-26B"],
        selectedModel: "Gemma4-26B",
        categoryIds: ["local-ai"],
        favorite: true,
        enabled: true
      }
    ];
    for (let index = 0; index < 24; index++) {
      previousProviders.push({
        id: "custom-site-" + index,
        name: "Custom AI " + index,
        type: "website",
        url: "https://custom-ai-" + index + ".example/",
        profileId: "custom-site-profile-" + index,
        categoryIds: ["chatbot"],
        favorite: index === 0,
        enabled: true
      });
    }
    const previous = {
      version: 1,
      catalogSeedVersion: 1,
      categories: [
        { id: "chatbot", name: "chatbot" },
        { id: "local-ai", name: "Local AI" }
      ],
      providers: previousProviders
    };
    expect(previous.providers).toHaveLength(26);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(previous), "utf8");

    const store = new CatalogStore(filePath);
    const upgraded = await store.initialize();
    expect(upgraded.providers).toHaveLength(65);
    expect(upgraded.categories.some((category) => category.id === "api-providers")).toBe(true);
    expect(upgraded.providers.find((provider) => provider.id === "alice-ai")).toMatchObject({
      enabled: true
    });
    expect(upgraded.providers.find((provider) => provider.id === "alice-ai")?.categoryIds).toContain("chatbot");
    expect(upgraded.providers.find((provider) => provider.id === "gigachat")).toMatchObject({
      enabled: true
    });
    expect(upgraded.providers.find((provider) => provider.id === "gigachat")?.categoryIds).toContain("chatbot");
    expect(upgraded.providers.find((provider) => provider.id === "nvidia-nim")?.enabled).toBe(false);
    expect(upgraded.providers.find((provider) => provider.id === "chatgpt")).toMatchObject({
      favorite: true, enabled: false, profileId: "existing-chatgpt-profile"
    });
    expect(upgraded.providers.find((provider) => provider.id === "gemma-local")).toMatchObject({
      host: "localhost", port: 11434, selectedModel: "Gemma4-26B", favorite: true
    });

    await store.transact((current) => ({
      ...current,
      providers: current.providers.filter((provider) => provider.id !== "alice-ai")
    }));
    const reloaded = new CatalogStore(filePath);
    const afterUserDeletion = await reloaded.initialize();
    expect(afterUserDeletion.catalogSeedVersion).toBe(8);
    expect(afterUserDeletion.providers.some((provider) => provider.id === "alice-ai")).toBe(false);
    expect(afterUserDeletion.providers).toHaveLength(64);
  });

  it("writes config with owner-only permissions", async () => {
    const filePath = await createTemporaryCatalogPath();
    const store = new CatalogStore(filePath);
    await store.initialize();
    const info = await stat(filePath);
    if (process.platform !== "win32") expect(info.mode & 0o777).toBe(0o600);
  });

  it("serializes concurrent updates without losing either change", async () => {
    const filePath = await createTemporaryCatalogPath();
    const store = new CatalogStore(filePath);
    await store.initialize();

    await Promise.all([
      store.transact((current) => addCategory(current, "Alpha", () => "alpha")),
      store.transact((current) => addCategory(current, "Beta", () => "beta"))
    ]);

    expect(store.get().categories.map((category) => category.id)).toContain("alpha");
    expect(store.get().categories.map((category) => category.id)).toContain("beta");
  });

  it("does not overwrite a corrupt catalog", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, "{broken json", "utf8");

    const store = new CatalogStore(filePath);
    await expect(store.initialize()).rejects.toThrow("Unable to load catalog");
    expect(await readFile(filePath, "utf8")).toBe("{broken json");
  });

  it("renames untouched built-in categories to Russian on the seed 8 upgrade", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    const { createDefaultCatalog } = await import("../src/catalog/catalogModel");
    const current = createDefaultCatalog();
    const previous = {
      ...current,
      catalogSeedVersion: 7,
      categories: current.categories.map((category) => category.id === "music-generator"
        ? { ...category, name: "Моя музыка" }
        : category),
      providers: current.providers.filter((provider) => !["deepl-write", "languagetool", "quillbot", "wordtune", "grammarly"].includes(provider.id))
    };
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(previous), "utf8");

    const store = new CatalogStore(filePath);
    const upgraded = await store.initialize();
    expect(upgraded.catalogSeedVersion).toBe(8);
    const byId = (id: string) => upgraded.categories.find((category) => category.id === id);
    expect(byId("chatbot")?.name).toBe("Чат-боты");
    expect(byId("writing-helper")?.name).toBe("Помощник для текста");
    expect(byId("api-providers")?.name).toBe("API и агрегаторы");
    // A category renamed by the user keeps their wording, the id never changes.
    expect(byId("music-generator")?.name).toBe("Моя музыка");
    expect(upgraded.providers).toHaveLength(54);
    expect(upgraded.providers.filter((provider) => provider.enabled)).toHaveLength(19);
    const writing = upgraded.providers.filter((provider) => provider.categoryIds.includes("writing-helper"));
    expect(writing.map((provider) => provider.id)).toEqual([
      "deepl-write", "languagetool", "quillbot", "wordtune", "grammarly"
    ]);
  });

  it("keeps user-renamed categories and does not restore deleted writing helpers on a seed 8 catalog", async () => {
    const filePath = await createTemporaryCatalogPath();
    const store = new CatalogStore(filePath);
    await store.initialize();
    await store.transact((current) => ({
      ...current,
      categories: current.categories.map((category) => category.id === "chatbot" ? { ...category, name: "Мои боты" } : category),
      providers: current.providers.filter((provider) => provider.id !== "grammarly")
    }));

    const reloaded = new CatalogStore(filePath);
    const loaded = await reloaded.initialize();
    expect(loaded.categories.find((category) => category.id === "chatbot")?.name).toBe("Мои боты");
    expect(loaded.providers.some((provider) => provider.id === "grammarly")).toBe(false);
  });

  it("refreshes built-in service facts when upgrading a seed 6 catalog", async () => {
    const filePath = await createTemporaryCatalogPath();
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    const { createDefaultCatalog } = await import("../src/catalog/catalogModel");
    const current = createDefaultCatalog();
    const previous = {
      ...current,
      catalogSeedVersion: 6,
      providers: current.providers.map((provider) => {
        const { pricing: _pricing, registration: _registration, accessTier: _accessTier, ...legacy } = provider;
        return provider.id === "claude"
          ? { ...legacy, enabled: false, favorite: true, name: "My Claude" }
          : legacy;
      })
    };
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, JSON.stringify(previous), "utf8");

    const store = new CatalogStore(filePath);
    const upgraded = await store.initialize();
    expect(upgraded.catalogSeedVersion).toBe(8);
    expect(upgraded.providers).toHaveLength(54);
    const claude = upgraded.providers.find((provider) => provider.id === "claude");
    expect(claude).toMatchObject({ name: "My Claude", enabled: false, favorite: true, accessTier: "freemium" });
    expect(claude?.pricing).toContain("Pro $20");
    expect(claude?.registration).toBeTruthy();
    expect(upgraded.providers.find((provider) => provider.id === "chatgpt")?.accessTier).toBe("freemium");
  });

  it("persists website provider fields", async () => {
    const filePath = await createTemporaryCatalogPath();
    const store = new CatalogStore(filePath);
    await store.initialize();
    await store.transact((current) => addWebsiteProvider(current, {
      name: "Example", url: "example.com", categoryIds: ["chatbot"]
    }, () => "example"));

    const parsed = JSON.parse(await readFile(filePath, "utf8"));
    expect(parsed.providers.find((provider: { id: string }) => provider.id === "example")).toMatchObject({
      id: "example", name: "Example", url: "https://example.com/"
    });
  });
});
