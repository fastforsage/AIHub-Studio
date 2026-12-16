import { randomUUID } from "node:crypto";
import { chmod, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  assertCatalogState,
  CatalogState,
  createDefaultCatalog,
  LEGACY_CATEGORY_NAMES
} from "./catalogModel";
import { POPULAR_PROVIDER_IDS } from "./catalogDefaults";

const CURRENT_CATALOG_SEED_VERSION = 8;
const INCREMENTAL_PROVIDER_IDS = new Set([
  "nvidia-nim", "groqcloud", "cloudflare-workers-ai", "cohere",
  "cerebras-inference", "sambanova-cloud", "modelscope",
  "huggingface-inference",
  "alice-ai", "gigachat", "deepseek", "kimi", "qwen", "mistral", "bothub", "gptunnel", "shedevrum", "rudalle", "sourcecraft", "zai-chat",
  "doubao", "tencent-yuanbao", "kling", "hailuo", "pixverse", "vidu", "capcut",
  "zhipu-api", "siliconflow-api",
  "brave", "bing", "google-search", "duckduckgo", "yandex",
  "deepl-write", "languagetool", "quillbot", "wordtune", "grammarly"
]);
// Seed 8 added the writing-helper services; they are added once when a catalog
// from an older seed is opened and never restored after an explicit deletion.
const WRITING_HELPER_PROVIDER_IDS = new Set([
  "deepl-write", "languagetool", "quillbot", "wordtune", "grammarly"
]);
const RUSSIAN_CATEGORY_NAMES_SEED = 8;
const CN_CATEGORY_PROVIDER_IDS = new Set([
  "modelscope", "zai-chat", "doubao", "tencent-yuanbao", "kling", "hailuo",
  "pixverse", "vidu", "capcut", "zhipu-api", "siliconflow-api"
]);


export class CatalogStore {
  private state: CatalogState | null = null;
  private pending: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async initialize(): Promise<CatalogState> {
    await mkdir(dirname(this.filePath), { recursive: true, mode: 0o700 });
    await chmod(dirname(this.filePath), 0o700);

    try {
      const raw = await readFile(this.filePath, "utf8");
      const parsedRaw: unknown = JSON.parse(raw);
      const repaired = repairDuplicateProviderEntries(parsedRaw);
      const restoredCategories = restoreMissingBuiltinCategories(repaired.catalog, createDefaultCatalog());
      const parsed = restoredCategories.catalog;
      assertCatalogState(parsed);
      const legacyDefaultIds = new Set(["ai", "local-ai", "dev", "community", "design", "email", "video"]);
      const currentDefaults = createDefaultCatalog();
      const newProviderIds = new Set(["alice-ai", "gigachat"]);
      const previousProviderIds = new Set(currentDefaults.providers
        .filter((provider) => !newProviderIds.has(provider.id))
        .map((provider) => provider.id));
      const defaultCategoryIds = new Set(currentDefaults.categories.map((category) => category.id));
      const isLegacyStarterLayout = parsed.categories.length === legacyDefaultIds.size &&
        parsed.categories.every((category) => legacyDefaultIds.has(category.id));
      const previousTwentyProviderIds = new Set(currentDefaults.providers
        .filter((provider) => !newProviderIds.has(provider.id) && ![
          "nvidia-nim", "groqcloud", "cloudflare-workers-ai", "cohere",
          "cerebras-inference", "sambanova-cloud", "modelscope",
          "huggingface-inference", "opencode-zen", "kilo-ai-gateway"
        ].includes(provider.id))
        .map((provider) => provider.id));
      const previousElevenCategoryIds = new Set(currentDefaults.categories
        .filter((category) => category.id !== "api-providers" && category.id !== "cn-services")
        .map((category) => category.id));
      const isPreviousCuratedCatalog =
        (parsed.providers.length === previousProviderIds.size &&
          parsed.providers.every((provider) => previousProviderIds.has(provider.id)) &&
          parsed.categories.length === currentDefaults.categories.length &&
          parsed.categories.every((category) => defaultCategoryIds.has(category.id))) ||
        (parsed.providers.length === previousTwentyProviderIds.size &&
          parsed.providers.every((provider) => previousTwentyProviderIds.has(provider.id)) &&
          parsed.categories.length === previousElevenCategoryIds.size &&
          parsed.categories.every((category) => previousElevenCategoryIds.has(category.id)));

      if (isLegacyStarterLayout || isPreviousCuratedCatalog) {
        const legacyCategoryMap: Record<string, string> = {
          ai: "chatbot", "local-ai": "local-ai", dev: "many-in-one",
          community: "many-in-one", design: "image-generator",
          email: "writing-helper", video: "video-generator"
        };
        const previousCategories = new Map(parsed.categories.map((category) => [category.id, category]));
        const customCategories = parsed.categories.filter((category) =>
          !legacyDefaultIds.has(category.id) && !defaultCategoryIds.has(category.id)
        );
        const categories = currentDefaults.categories.map((category) => {
          const previous = previousCategories.get(category.id);
          if (!previous) return category;
          const legacyName = LEGACY_CATEGORY_NAMES[category.id];
          const wasUntouchedEnglishDefault = legacyName !== undefined &&
            previous.name.trim().toLocaleLowerCase() === legacyName.toLocaleLowerCase();
          return wasUntouchedEnglishDefault ? { ...previous, name: category.name } : previous;
        }).concat(customCategories);
        const availableCategoryIds = new Set(categories.map((category) => category.id));
        const previousProviders = new Map(parsed.providers.map((provider) => [provider.id, provider]));
        const mergedDefaults = currentDefaults.providers.map((provider) => {
          const previous = previousProviders.get(provider.id);
          if (!previous) return provider;
          const mappedPreviousCategories = previous.categoryIds
            .map((id) => legacyCategoryMap[id] ?? id)
            .filter((id) => availableCategoryIds.has(id))
            .filter((id) => !(CN_CATEGORY_PROVIDER_IDS.has(provider.id) && id === "chatbot"));
          return {
            ...provider,
            ...previous,
            categoryIds: [...new Set([...mappedPreviousCategories, ...provider.categoryIds])],
            enabled: previous.enabled
          };
        });
        const defaultProviderIds = new Set(currentDefaults.providers.map((provider) => provider.id));
        const mergedProviders = [...mergedDefaults];
        const normalizedName = (name: string) => name.trim().toLocaleLowerCase();
        for (const provider of parsed.providers) {
          if (defaultProviderIds.has(provider.id)) continue;
          const mappedCategoryIds = provider.categoryIds
            .map((id) => legacyCategoryMap[id] ?? id)
            .filter((id) => availableCategoryIds.has(id));
          const fallbackCategory = provider.type === "local-api" ? "local-ai" : "chatbot";
          const categoryIds = mappedCategoryIds.length
            ? [...new Set(mappedCategoryIds)]
            : [fallbackCategory];
          const sameName = mergedProviders.find((item) =>
            normalizedName(item.name) === normalizedName(provider.name)
          );
          if (sameName && sameName.type === provider.type) {
            // Keep the seeded provider's stable ID while preserving the user's settings
            // and browser profile from the legacy entry.
            sameName.categoryIds = [...new Set([...sameName.categoryIds, ...categoryIds])];
            sameName.favorite = sameName.favorite || provider.favorite;
            if (sameName.type === "website" && provider.type === "website") {
              sameName.profileId = provider.profileId || sameName.profileId;
            }
            continue;
          }

          let uniqueName = provider.name.trim();
          if (sameName) {
            const suffix = provider.type === "local-api" ? " (Local API)" : " (Website)";
            uniqueName += suffix;
            let counter = 2;
            while (mergedProviders.some((item) =>
              normalizedName(item.name) === normalizedName(uniqueName)
            )) {
              uniqueName = provider.name.trim() + suffix + " " + counter++;
            }
          }
          mergedProviders.push({ ...provider, name: uniqueName, categoryIds });
        }
        this.state = {
          version: 1,
          catalogSeedVersion: CURRENT_CATALOG_SEED_VERSION,
          categories,
          providers: mergedProviders
        };
        assertCatalogState(this.state);
        await this.write(this.state);
      } else {
        this.state = structuredClone(parsed);
        if ((this.state.catalogSeedVersion ?? 0) < CURRENT_CATALOG_SEED_VERSION) {
          this.state = mergeIncrementalProviderDefaults(this.state, currentDefaults);
          assertCatalogState(this.state);
          await this.write(this.state);
        } else if (repaired.changed || restoredCategories.changed) {
          await this.write(this.state);
        }
      }
    } catch (error) {
      if (isMissingFile(error)) {
        this.state = createDefaultCatalog();
        await this.write(this.state);
      } else {
        // Never replace a corrupt or unsupported user configuration with defaults.
        throw new Error("Unable to load catalog at " + this.filePath, { cause: error });
      }
    }

    return this.get();
  }

  get(): CatalogState {
    if (!this.state) throw new Error("CatalogStore has not been initialized");
    return structuredClone(this.state);
  }

  async transact(
    operation: (current: CatalogState) => CatalogState
  ): Promise<CatalogState> {
    const task = this.pending.then(async () => {
      const current = this.get();
      const next = operation(current);
      assertCatalogState(next);
      await this.write(next);
      this.state = structuredClone(next);
      return this.get();
    });

    this.pending = task.then(() => undefined, () => undefined);
    return task;
  }

  private async write(state: CatalogState): Promise<void> {
    const directory = dirname(this.filePath);
    const temporaryPath = join(directory, ".catalog-" + randomUUID() + ".tmp");
    const handle = await open(temporaryPath, "wx", 0o600);

    try {
      await handle.writeFile(JSON.stringify(state, null, 2) + "\n", "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }

    try {
      await rename(temporaryPath, this.filePath);
      await chmod(this.filePath, 0o600);
    } catch (error) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }
}


function mergeIncrementalProviderDefaults(state: CatalogState, defaults: CatalogState): CatalogState {
  const next = structuredClone(state);

  // Restore missing built-in categories from prior damaged/partial catalog states.
  // Existing category names and IDs are preserved, including user-created categories.
  const categoryIds = new Set(next.categories.map((category) => category.id));
  const categoryNames = new Set(next.categories.map((category) => category.name.trim().toLocaleLowerCase()));
  for (const category of defaults.categories) {
    if (categoryIds.has(category.id) || categoryNames.has(category.name.trim().toLocaleLowerCase())) continue;
    next.categories.push({ ...category });
    categoryIds.add(category.id);
    categoryNames.add(category.name.trim().toLocaleLowerCase());
  }
  const defaultApiCategory = defaults.categories.find((category) => category.id === "api-providers");
  const defaultChatbotCategory = defaults.categories.find((category) => category.id === "chatbot");
  if (!defaultApiCategory || !defaultChatbotCategory) {
    throw new Error("Incremental catalog seed is missing required categories");
  }

  const findCategory = (id: string, name: string) =>
    next.categories.find((category => category.id === id)) ??
    next.categories.find((category) => category.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase());

  let chatbotCategory = findCategory("chatbot", "chatbot");
  if (!chatbotCategory) {
    const legacyAiCategory = findCategory("ai", "AI");
    if (legacyAiCategory) chatbotCategory = legacyAiCategory;
    else {
      next.categories.push({ ...defaultChatbotCategory });
      chatbotCategory = next.categories[next.categories.length - 1];
    }
  }

  let apiCategory = findCategory("api-providers", defaultApiCategory.name);
  if (!apiCategory) {
    next.categories.push({ ...defaultApiCategory });
    apiCategory = next.categories[next.categories.length - 1];
  }

  // Seed 6 regrouped existing providers, seed 7 refreshed built-in service
  // facts (pricing, registration, limits) and seed 8 renamed the built-in
  // categories to Russian and added the writing-helper services. Catalogs at
  // seed 5 or newer must not get their deliberately deleted providers back,
  // so only the providers introduced by a later seed are added once.
  const previousSeedVersion = next.catalogSeedVersion ?? 0;
  const addMissingProviders = previousSeedVersion < 5;

  if (previousSeedVersion < RUSSIAN_CATEGORY_NAMES_SEED) {
    // Untouched English defaults get the Russian display name; a category the
    // user renamed keeps their wording. Identifiers never change.
    for (const category of next.categories) {
      const legacyName = LEGACY_CATEGORY_NAMES[category.id];
      const defaultCategory = defaults.categories.find((item) => item.id === category.id);
      if (!legacyName || !defaultCategory) continue;
      if (category.name.trim().toLocaleLowerCase() === legacyName.toLocaleLowerCase()) {
        category.name = defaultCategory.name;
      }
    }
  }
  const providerIds = new Set(next.providers.map((provider) => provider.id));
  const normalizeUrl = (value: string): string => {
    try { return new URL(value).href; } catch { return value.trim(); }
  };
  const normalizeName = (value: string): string => value.trim().toLocaleLowerCase();

  for (const seeded of defaults.providers) {
    const existingById = next.providers.find((provider) => provider.id === seeded.id);
    if (existingById) {
      if (existingById.type === "website" && seeded.type === "website") {
        existingById.description = seeded.description ?? existingById.description;
        existingById.limits = seeded.limits ?? existingById.limits;
        existingById.pricing = seeded.pricing ?? existingById.pricing;
        existingById.registration = seeded.registration ?? existingById.registration;
        existingById.accessTier = seeded.accessTier ?? existingById.accessTier;
        existingById.apiBaseUrl = seeded.apiBaseUrl ?? existingById.apiBaseUrl;
        existingById.regionTag = seeded.regionTag ?? existingById.regionTag;
        if (INCREMENTAL_PROVIDER_IDS.has(seeded.id)) {
          // Seed 6 moved the default chatbot assignment of lesser-known Chinese
          // services into the dedicated category; a customized assignment is kept.
          const hadDefaultChatbotOnly = existingById.categoryIds.length === 1 && existingById.categoryIds[0] === "chatbot";
          const previousCategoryIds = CN_CATEGORY_PROVIDER_IDS.has(seeded.id) && hadDefaultChatbotOnly
            ? []
            : existingById.categoryIds;
          existingById.categoryIds = [...new Set([...previousCategoryIds, ...seeded.categoryIds])]
            .filter((categoryId) => next.categories.some((category) => category.id === categoryId));
          existingById.catalogSource = seeded.catalogSource ?? existingById.catalogSource;
        }
      }
      continue;
    }
    const isNewWritingHelper = previousSeedVersion < RUSSIAN_CATEGORY_NAMES_SEED && WRITING_HELPER_PROVIDER_IDS.has(seeded.id);
    if (!(addMissingProviders && INCREMENTAL_PROVIDER_IDS.has(seeded.id)) && !isNewWritingHelper) continue;
    const targetCategoryIds = seeded.categoryIds
      .map((id) => id === "chatbot" ? chatbotCategory!.id : id === "api-providers" ? apiCategory!.id : id)
      .filter((id) => next.categories.some((category) => category.id === id));
    const fallbackCategoryId = seeded.id.endsWith("-api") ? apiCategory.id : chatbotCategory.id;
    const categoryIds = targetCategoryIds.length ? targetCategoryIds : [fallbackCategoryId];

    const sameWebsite = seeded.type === "website"
      ? next.providers.find((provider) =>
          provider.type === "website" && normalizeUrl(provider.url) === normalizeUrl(seeded.url)
        )
      : undefined;
    if (sameWebsite) {
      sameWebsite.categoryIds = [...new Set([...sameWebsite.categoryIds, ...categoryIds])];
      providerIds.add(seeded.id);
      continue;
    }

    let name = seeded.name;
    if (next.providers.some((provider) => normalizeName(provider.name) === normalizeName(name))) {
      const baseName = name + " (AIHub)";
      name = baseName;
      let suffix = 2;
      while (next.providers.some((provider) => normalizeName(provider.name) === normalizeName(name))) {
        name = baseName + " " + suffix++;
      }
    }

    next.providers.push({
      ...seeded,
      name,
      categoryIds,
      favorite: false,
      enabled: POPULAR_PROVIDER_IDS.includes(seeded.id)
    });
    providerIds.add(seeded.id);
  }

  // The legacy "RU & CN Direct" pseudo-category was removed; its sites were
  // redistributed into the real categories above. Drop any leftover reference.
  next.categories = next.categories.filter((category) => category.id !== "ru-cn-direct");
  next.providers = next.providers.map((provider) => ({
    ...provider,
    categoryIds: provider.categoryIds.filter((id) => id !== "ru-cn-direct")
  }));

  next.catalogSeedVersion = CURRENT_CATALOG_SEED_VERSION;
  return next;
}

function restoreMissingBuiltinCategories(value: unknown, defaults: CatalogState): { catalog: unknown; changed: boolean } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { catalog: value, changed: false };
  const document = value as Record<string, unknown>;
  if (!Array.isArray(document.categories) ||
      (typeof document.catalogSeedVersion === "number" && document.catalogSeedVersion >= CURRENT_CATALOG_SEED_VERSION)) {
    return { catalog: value, changed: false };
  }
  const legacyIds = new Set(["ai", "local-ai", "dev", "community", "design", "email", "video"]);
  const isLegacyStarterLayout = document.catalogSeedVersion === undefined &&
    document.categories.length === legacyIds.size &&
    document.categories.every((item) =>
      typeof item === "object" && item !== null && !Array.isArray(item) &&
      typeof (item as Record<string, unknown>).id === "string" &&
      legacyIds.has((item as Record<string, unknown>).id as string)
    );
  if (isLegacyStarterLayout) return { catalog: value, changed: false };

  const categories = [...document.categories];
  const ids = new Set(categories.flatMap((item) =>
    typeof item === "object" && item !== null && !Array.isArray(item) && typeof (item as Record<string, unknown>).id === "string"
      ? [(item as Record<string, unknown>).id as string] : []
  ));
  const byName = new Map(categories.flatMap((item) =>
    typeof item === "object" && item !== null && !Array.isArray(item) &&
    typeof (item as Record<string, unknown>).id === "string" &&
    typeof (item as Record<string, unknown>).name === "string"
      ? [[((item as Record<string, unknown>).name as string).trim().toLocaleLowerCase(), (item as Record<string, unknown>).id as string] as const]
      : []
  ));
  const aliases = new Map<string, string>();
  let changed = false;

  for (const category of defaults.categories) {
    if (ids.has(category.id)) {
      aliases.set(category.id, category.id);
      continue;
    }
    const existingId = byName.get(category.name.trim().toLocaleLowerCase());
    if (existingId) {
      aliases.set(category.id, existingId);
      changed = true;
      continue;
    }
    categories.push({ ...category });
    ids.add(category.id);
    byName.set(category.name.trim().toLocaleLowerCase(), category.id);
    aliases.set(category.id, category.id);
    changed = true;
  }

  let providers: unknown = document.providers;
  if (Array.isArray(document.providers)) {
    providers = document.providers.map((rawProvider) => {
      if (typeof rawProvider !== "object" || rawProvider === null || Array.isArray(rawProvider)) return rawProvider;
      const provider = rawProvider as Record<string, unknown>;
      const originalCategoryIds = provider.categoryIds;
      if (!Array.isArray(originalCategoryIds)) return rawProvider;
      const categoryIds = [...new Set(originalCategoryIds.map((id) =>
        typeof id === "string" ? aliases.get(id) ?? id : id
      ))];
      if (categoryIds.length !== originalCategoryIds.length ||
          categoryIds.some((id, index) => id !== originalCategoryIds[index])) changed = true;
      return { ...provider, categoryIds };
    });
  }

  const orderedBuiltins = defaults.categories.flatMap((category) => {
    const actualId = aliases.get(category.id) ?? category.id;
    const match = categories.find((item) =>
      typeof item === "object" && item !== null && !Array.isArray(item) &&
      (item as Record<string, unknown>).id === actualId
    );
    return match ? [match] : [];
  });
  const builtinIds = new Set(orderedBuiltins.flatMap((item) =>
    typeof item === "object" && item !== null && !Array.isArray(item) && typeof (item as Record<string, unknown>).id === "string"
      ? [(item as Record<string, unknown>).id as string] : []
  ));
  const customCategories = categories.filter((item) =>
    typeof item !== "object" || item === null || Array.isArray(item) ||
    !builtinIds.has(String((item as Record<string, unknown>).id ?? ""))
  );
  const orderedCategories = [...orderedBuiltins, ...customCategories];
  if (JSON.stringify(orderedCategories) !== JSON.stringify(categories)) changed = true;

  return { catalog: changed ? { ...document, categories: orderedCategories, providers } : value, changed };
}

function repairDuplicateProviderEntries(value: unknown): { catalog: unknown; changed: boolean } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { catalog: value, changed: false };
  }
  const document = value as Record<string, unknown>;
  if (!Array.isArray(document.providers) || !Array.isArray(document.categories)) {
    return { catalog: value, changed: false };
  }

  const categoryIds = new Set(document.categories.flatMap((item) =>
    typeof item === "object" && item !== null && !Array.isArray(item) &&
    typeof (item as Record<string, unknown>).id === "string"
      ? [(item as Record<string, unknown>).id as string]
      : []
  ));
  const providers: unknown[] = [];
  let changed = false;
  const normalize = (name: string) => name.trim().toLocaleLowerCase();

  for (const rawProvider of document.providers) {
    if (typeof rawProvider !== "object" || rawProvider === null || Array.isArray(rawProvider)) {
      providers.push(rawProvider);
      continue;
    }
    const provider = { ...(rawProvider as Record<string, unknown>) };
    if (typeof provider.id !== "string" || typeof provider.name !== "string") {
      providers.push(rawProvider);
      continue;
    }

    const duplicate = providers.find((candidate) =>
      typeof candidate === "object" && candidate !== null && !Array.isArray(candidate) &&
      normalize(String((candidate as Record<string, unknown>).name ?? "")) === normalize(provider.name as string)
    ) as Record<string, unknown> | undefined;

    if (duplicate && duplicate.type === provider.type) {
      const oldCategories = Array.isArray(duplicate.categoryIds) ? duplicate.categoryIds : [];
      const newCategories = Array.isArray(provider.categoryIds) ? provider.categoryIds : [];
      duplicate.categoryIds = [...new Set([...oldCategories, ...newCategories].filter((id) => typeof id === "string"))];
      duplicate.favorite = duplicate.favorite === true || provider.favorite === true;
      duplicate.enabled = duplicate.enabled === true || provider.enabled === true;
      changed = true;
      continue;
    }

    const idInUse = categoryIds.has(provider.id) || providers.some((candidate) =>
      typeof candidate === "object" && candidate !== null && !Array.isArray(candidate) &&
      (candidate as Record<string, unknown>).id === provider.id
    );
    if (idInUse) {
      provider.id = randomUUID();
      changed = true;
    }

    if (duplicate) {
      const baseName = provider.name.trim() + (provider.type === "local-api" ? " (Local API)" : " (Website)");
      let uniqueName = baseName;
      let suffix = 2;
      while (providers.some((candidate) =>
        typeof candidate === "object" && candidate !== null && !Array.isArray(candidate) &&
        normalize(String((candidate as Record<string, unknown>).name ?? "")) === normalize(uniqueName)
      )) {
        uniqueName = baseName + " " + suffix++;
      }
      provider.name = uniqueName;
      changed = true;
    }

    providers.push(provider);
  }

  return { catalog: changed ? { ...document, providers } : value, changed };
}

function isMissingFile(error: unknown): boolean {
  return typeof error === "object" && error !== null &&
    "code" in error && (error as NodeJS.ErrnoException).code === "ENOENT";
}
