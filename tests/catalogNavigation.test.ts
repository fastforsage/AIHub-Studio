import { describe, expect, it } from "vitest";
import type { Category, Provider } from "../src/catalog/catalogModel";
import { getInitiallyExpandedCategories, toggleExpandedCategory } from "../src/shared/catalogNavigation";

const categories: Category[] = [
  { id: "ai", name: "AI" },
  { id: "local-ai", name: "Local AI" },
  { id: "dev", name: "Dev" }
];
const providers: Provider[] = [{
  id: "duck", name: "Duck", type: "website", url: "https://duck.ai",
  profileId: "duck", categoryIds: ["ai"], favorite: false, enabled: true
}, {
  id: "gemma", name: "Gemma", type: "local-api", apiType: "openai", host: "localhost",
  port: 11434, categoryIds: ["local-ai"], favorite: false, enabled: true, models: []
}];

describe("catalog sidebar navigation", () => {
  it("keeps categories collapsed by default on startup", () => {
    expect(getInitiallyExpandedCategories(categories, providers)).toEqual([]);
  });

  it("expands and collapses a category without changing other expanded categories", () => {
    expect(toggleExpandedCategory(["ai"], "local-ai")).toEqual(["ai", "local-ai"]);
    expect(toggleExpandedCategory(["ai", "local-ai"], "ai")).toEqual(["local-ai"]);
  });
});

import {
  hasFreeAccess, providerMatchesQuery, providerTierRank, rankProvidersForPalette, selectVisibleProviders
} from "../src/shared/catalogNavigation";
import type { ProviderAccessTier } from "../src/catalog/providerFacts";
import type { LocalApiProvider, WebsiteProvider } from "../src/catalog/catalogModel";

const web = (
  id: string, name: string, accessTier?: ProviderAccessTier,
  extra: Partial<WebsiteProvider> = {}
): WebsiteProvider => ({
  id, name, type: "website", url: "https://" + id + ".example.com", profileId: id,
  categoryIds: ["ai"], favorite: false, enabled: true, accessTier, ...extra
});
const local = (id: string, name: string, extra: Partial<LocalApiProvider> = {}): LocalApiProvider => ({
  id, name, type: "local-api", apiType: "openai", host: "localhost", port: 11434,
  categoryIds: ["local-ai"], favorite: false, enabled: true, models: [], ...extra
});

const catalog: Provider[] = [
  web("chatgpt", "ChatGPT", "freemium", {
    description: "Чат-бот OpenAI для текста, кода и картинок", pricing: "Plus $20", regionTag: "US"
  }),
  web("kandinsky", "Kandinsky", "free", {
    description: "Генератор картинок", categoryIds: ["image", "ai"], regionTag: "RU"
  }),
  web("kling", "Kling", "trial", {
    description: "Видео генератор", categoryIds: ["video"], regionTag: "CN", enabled: false
  }),
  web("suno", "Suno", "paid", { description: "Музыка по описанию", categoryIds: ["music"] }),
  local("ollama", "Ollama", { favorite: true })
];
const cats: Category[] = [
  { id: "ai", name: "AI" }, { id: "image", name: "image generator" },
  { id: "video", name: "video generator" }, { id: "music", name: "music generator" },
  { id: "local-ai", name: "Local AI" }
];
const names = (list: Provider[]) => list.map((provider) => provider.name);

describe("catalog discovery helpers", () => {
  it("treats free, freemium and local models as free access", () => {
    expect(catalog.filter(hasFreeAccess).map((provider) => provider.id))
      .toEqual(["chatgpt", "kandinsky", "ollama"]);
  });

  it("ranks access tiers from free to paid and puts unknown tiers last", () => {
    expect(providerTierRank(web("a", "A", "free"))).toBe(0);
    expect(providerTierRank(local("b", "B"))).toBe(0);
    expect(providerTierRank(web("c", "C", "freemium"))).toBe(1);
    expect(providerTierRank(web("d", "D", "trial"))).toBe(2);
    expect(providerTierRank(web("e", "E", "paid"))).toBe(3);
    expect(providerTierRank(web("f", "F"))).toBe(4);
  });

  it("matches every query word against name, description, pricing and category", () => {
    expect(providerMatchesQuery(catalog[0], "chatgpt", cats)).toBe(true);
    expect(providerMatchesQuery(catalog[0], "OpenAI  код", cats)).toBe(true);
    expect(providerMatchesQuery(catalog[0], "suno", cats)).toBe(false);
    expect(providerMatchesQuery(catalog[1], "image generator", cats)).toBe(true);
    expect(providerMatchesQuery(catalog[1], "   ", cats)).toBe(true);
  });

  it("filters the catalog page by category, search text and free-only switch", () => {
    const all = selectVisibleProviders(catalog, {
      categoryId: "all", query: "", freeOnly: false, sort: "default", categories: cats
    });
    expect(names(all)).toEqual(["ChatGPT", "Kandinsky", "Suno", "Ollama"]);
    const free = selectVisibleProviders(catalog, {
      categoryId: "all", query: "", freeOnly: true, sort: "default", categories: cats
    });
    expect(names(free)).toEqual(["ChatGPT", "Kandinsky", "Ollama"]);
    const imageFree = selectVisibleProviders(catalog, {
      categoryId: "image", query: "картин", freeOnly: true, sort: "default", categories: cats
    });
    expect(names(imageFree)).toEqual(["Kandinsky"]);
  });

  it("sorts by access tier: free, freemium, trial, paid, unknown", () => {
    const sorted = selectVisibleProviders(catalog, {
      categoryId: "all", query: "", freeOnly: false, sort: "tier", categories: cats
    });
    expect(names(sorted)).toEqual(["Kandinsky", "Ollama", "ChatGPT", "Suno"]);
  });

  it("keeps favorites isolated from the free-only switch", () => {
    const favorites = selectVisibleProviders(catalog, {
      categoryId: "favorites", query: "", freeOnly: false, sort: "default", categories: cats
    });
    expect(names(favorites)).toEqual(["Ollama"]);
  });
});

describe("quick-open palette ranking", () => {
  it("orders exact matches, prefixes and text matches by relevance", () => {
    const ranked = rankProvidersForPalette([
      web("chat", "Chat"), web("chatgpt", "ChatGPT"), web("other", "Other AI", "free", {
        description: "uses chatgpt-like models"
      })
    ], "chat", cats);
    expect(names(ranked)).toEqual(["Chat", "ChatGPT", "Other AI"]);
  });

  it("lists favorites, then enabled, then disabled services for an empty query", () => {
    const ranked = rankProvidersForPalette(catalog, "", cats);
    expect(ranked.map((provider) => provider.id)).toEqual(["ollama", "chatgpt", "kandinsky", "suno", "kling"]);
  });

  it("ranks by name across disabled services too when searching", () => {
    const ranked = rankProvidersForPalette(catalog, "kling", cats);
    expect(names(ranked)).toEqual(["Kling"]);
  });
});
