// How a service is paid for: free (no paid tier), freemium (free tier plus
// paid plans), trial (one-off trial credits only), paid (no free tier left).
export type ProviderAccessTier = "free" | "freemium" | "trial" | "paid";

export const PROVIDER_ACCESS_TIERS: ReadonlyArray<ProviderAccessTier> = ["free", "freemium", "trial", "paid"];

// Facts about built-in services were checked against the vendors' pricing and
// help pages in December 2026. Free tiers change often, so the interface labels
// this date as "data checked" and the user can re-check on the vendor website.
export const BUILTIN_PROVIDER_DATA_VERIFIED = "2026-12-15";
