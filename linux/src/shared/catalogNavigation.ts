import type { Category, Provider, ProviderAccessTier } from "../catalog/catalogModel";

export function getInitiallyExpandedCategories(
  categories: readonly Category[],
  providers: readonly Provider[]
): string[] {
  // Categories start collapsed; the user expands them explicitly.
  void categories;
  void providers;
  return [];
}

export function toggleExpandedCategory(currentIds: readonly string[], categoryId: string): string[] {
  return currentIds.includes(categoryId)
    ? currentIds.filter((id) => id !== categoryId)
    : [...currentIds, categoryId];
}

export type CatalogSortMode = "default" | "tier";

export interface CatalogViewOptions {
  /** "all", "favorites" or a category id. */
  categoryId: string;
  query: string;
  freeOnly: boolean;
  sort: CatalogSortMode;
  categories?: readonly Category[];
}

const TIER_ORDER: Record<ProviderAccessTier, number> = { free: 0, freemium: 1, trial: 2, paid: 3 };
const UNKNOWN_TIER_ORDER = 4;

function normalizeSearchText(value: string): string {
  return value.toLowerCase().replace(/ё/g, "е");
}

function providerSearchHaystack(provider: Provider, categories: readonly Category[]): string {
  const categoryNames = categories
    .filter((category) => provider.categoryIds.includes(category.id))
    .map((category) => category.name);
  return normalizeSearchText([
    provider.name,
    provider.id.replace(/[-_]+/g, " "),
    provider.description ?? "",
    provider.pricing ?? "",
    provider.limits ?? "",
    provider.registration ?? "",
    provider.regionTag ?? "",
    provider.type === "website" ? provider.url : provider.host,
    ...categoryNames
  ].join(" \n "));
}

/** Every whitespace-separated word of the query must match the service text. */
export function providerMatchesQuery(
  provider: Provider,
  query: string,
  categories: readonly Category[] = []
): boolean {
  const words = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = providerSearchHaystack(provider, categories);
  return words.every((word) => haystack.includes(word));
}

/** Services that can be used without paying: free tiers, freemium tiers and local models. */
export function hasFreeAccess(provider: Provider): boolean {
  if (provider.type === "local-api") return true;
  return provider.accessTier === "free" || provider.accessTier === "freemium";
}

/** Rank used for "free first" sorting. Local models count as free, unknown tiers go last. */
export function providerTierRank(provider: Provider): number {
  if (provider.type === "local-api") return TIER_ORDER.free;
  return provider.accessTier ? TIER_ORDER[provider.accessTier] : UNKNOWN_TIER_ORDER;
}

/** Category + search + free-only filtering with optional tier sorting for the catalog page. */
export function selectVisibleProviders(
  providers: readonly Provider[],
  options: CatalogViewOptions
): Provider[] {
  const inCategory = providers.filter((provider) => provider.enabled).filter((provider) => {
    if (options.categoryId === "all") return true;
    if (options.categoryId === "favorites") return provider.favorite;
    return provider.categoryIds.includes(options.categoryId);
  });
  const filtered = inCategory.filter((provider) =>
    (!options.freeOnly || hasFreeAccess(provider)) &&
    providerMatchesQuery(provider, options.query, options.categories)
  );
  if (options.sort !== "tier") return filtered;
  return [...filtered].sort((left, right) => providerTierRank(left) - providerTierRank(right));
}

/**
 * Relevance ordering for the quick-open palette: exact name first, then prefix,
 * then substring, then description/pricing text. Enabled and favorite services
 * get a small boost; disabled services remain available with a lower score.
 */
export function rankProvidersForPalette(
  providers: readonly Provider[],
  query: string,
  categories: readonly Category[] = []
): Provider[] {
  const normalized = normalizeSearchText(query).trim();
  if (!normalized) {
    return [...providers].sort((left, right) =>
      Number(right.enabled) - Number(left.enabled) ||
      Number(right.favorite) - Number(left.favorite)
    );
  }

  const scored: Array<{ provider: Provider; score: number; index: number }> = [];
  providers.forEach((provider, index) => {
    const name = normalizeSearchText(provider.name);
    const id = normalizeSearchText(provider.id.replace(/[-_]+/g, " "));
    let score = 0;
    if (name === normalized || id === normalized) score = 100;
    else if (name.startsWith(normalized) || id.startsWith(normalized)) score = 80;
    else if (name.includes(normalized) || id.includes(normalized)) score = 60;
    else if (providerMatchesQuery(provider, query, categories)) score = 30;
    if (score === 0) return;
    if (provider.enabled) score += 5;
    if (provider.favorite) score += 3;
    scored.push({ provider, score, index });
  });

  return scored
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map((entry) => entry.provider);
}
