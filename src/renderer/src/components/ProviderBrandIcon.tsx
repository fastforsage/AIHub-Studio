import { PROVIDER_LOGOS } from "./providerLogos";

interface ProviderBrandIconProps {
  providerId: string;
  name: string;
  size?: "small" | "medium" | "large" | "hero";
}

interface BrandDefinition {
  glyph: string;
  brand: string;
}

const BRANDS: Record<string, BrandDefinition> = {
  "alice-ai": { glyph: "Я", brand: "yandex" },
  gigachat: { glyph: "✓", brand: "sber" },
  chatgpt: { glyph: "✳", brand: "openai" },
  claude: { glyph: "✣", brand: "anthropic" },
  gemini: { glyph: "✦", brand: "google" },
  grok: { glyph: "𝕏", brand: "x" },
  deepseek: { glyph: "≈", brand: "deepseek" },
  perplexity: { glyph: "P", brand: "perplexity" },
  copilot: { glyph: "∞", brand: "microsoft" },
  mistral: { glyph: "✺", brand: "mistral" },
  openrouter: { glyph: "O", brand: "openrouter" },
  kimi: { glyph: "K", brand: "kimi" },
  qwen: { glyph: "Q", brand: "qwen" },
  "google-ai-studio": { glyph: "G", brand: "google" },
  poe: { glyph: "P", brand: "poe" },
  suno: { glyph: "♪", brand: "suno" },
  elevenlabs: { glyph: "11", brand: "elevenlabs" },
  notebooklm: { glyph: "N", brand: "google" },
  deepwiki: { glyph: "W", brand: "deepwiki" },
  gamma: { glyph: "Γ", brand: "gamma" },
  "google-labs": { glyph: "✦", brand: "google" },
  "nvidia-nim": { glyph: "N", brand: "nvidia" },
  groqcloud: { glyph: "G", brand: "groq" },
  "cloudflare-workers-ai": { glyph: "C", brand: "cloudflare" },
  cohere: { glyph: "C", brand: "cohere" },
  "cerebras-inference": { glyph: "C", brand: "cerebras" },
  "sambanova-cloud": { glyph: "S", brand: "sambanova" },
  modelscope: { glyph: "M", brand: "modelscope" },
  "huggingface-inference": { glyph: "🤗", brand: "huggingface" },
  bothub: { glyph: "B", brand: "bothub" },
  gptunnel: { glyph: "G", brand: "gptunnel" },
  shedevrum: { glyph: "Ш", brand: "shedevrum" },
  rudalle: { glyph: "K", brand: "kandinsky" },
  sourcecraft: { glyph: "S", brand: "sourcecraft" },
  "zai-chat": { glyph: "Z", brand: "zhipu" },
  doubao: { glyph: "D", brand: "doubao" },
  "tencent-yuanbao": { glyph: "元", brand: "tencent" },
  kling: { glyph: "K", brand: "kling" },
  hailuo: { glyph: "H", brand: "hailuo" },
  pixverse: { glyph: "P", brand: "pixverse" },
  vidu: { glyph: "V", brand: "vidu" },
  capcut: { glyph: "C", brand: "capcut" },
  "zhipu-api": { glyph: "Z", brand: "zhipu" },
  "siliconflow-api": { glyph: "S", brand: "siliconflow" },
  brave: { glyph: "B", brand: "brave" },
  bing: { glyph: "b", brand: "bing" },
  "google-search": { glyph: "G", brand: "google" },
  duckduckgo: { glyph: "D", brand: "duckduckgo" },
  yandex: { glyph: "Я", brand: "yandex" },
  "opencode-zen": { glyph: "⌘", brand: "opencode" },
  "kilo-ai-gateway": { glyph: "K", brand: "kilo" },
  "deepl-write": { glyph: "D", brand: "deepl" },
  languagetool: { glyph: "L", brand: "languagetool" },
  quillbot: { glyph: "Q", brand: "quillbot" },
  wordtune: { glyph: "W", brand: "wordtune" },
  grammarly: { glyph: "G", brand: "grammarly" }
};

const BRAND_ACCENTS: Record<string, string> = {
  openai: "#10a37f", anthropic: "#d97757", google: "#4285f4", x: "#8b98a5",
  deepseek: "#4d6bfe", perplexity: "#22b8cd", microsoft: "#4aa8ff", mistral: "#ff7000",
  openrouter: "#b8e600", kimi: "#1783ff", qwen: "#6a5cff", poe: "#7b7ce6",
  suno: "#ff7a45", elevenlabs: "#c9b18f", nvidia: "#76b900", groq: "#f55036",
  cloudflare: "#f38020", cohere: "#ff7759", cerebras: "#f15a29", sambanova: "#ee7624",
  modelscope: "#7c63ff", huggingface: "#ffd21e", zhipu: "#3859ff", doubao: "#4b63ff",
  tencent: "#00cc70", kling: "#8f7bff", hailuo: "#5b86ff", pixverse: "#a26bff",
  vidu: "#ff5c7a", capcut: "#9aa7bd", siliconflow: "#6e29f6", brave: "#fb542b",
  bing: "#1fa7ff", duckduckgo: "#de5833", yandex: "#fc3f1d", sber: "#21a038",
  gamma: "#8b5cf6", shedevrum: "#ff8a3d", kandinsky: "#8b6cff", sourcecraft: "#3d8bfd",
  bothub: "#4f8cff", gptunnel: "#8c7bff", deepwiki: "#2fb4cc",
  deepl: "#0f2b46", languagetool: "#1f9d55", quillbot: "#2ec08a", wordtune: "#ff6b4a", grammarly: "#15c39a"
};

export function providerBrandClass(providerId: string): string {
  return "provider-brand-" + (BRANDS[providerId]?.brand ?? "generic");
}

export function providerAccentColor(providerId: string): string {
  return BRAND_ACCENTS[BRANDS[providerId]?.brand ?? ""] ?? "#8c9aff";
}

export function ProviderBrandIcon({ providerId, name, size = "medium" }: ProviderBrandIconProps) {
  const definition = BRANDS[providerId];
  const logo = PROVIDER_LOGOS[providerId];
  const glyph = definition?.glyph ?? (name.trim().slice(0, 1).toUpperCase() || "?");
  const brand = definition?.brand ?? "generic";

  return (
    <span
      className={"provider-brand-icon provider-brand-icon-" + size + " provider-brand-" + brand}
      role="img"
      aria-label={name}
      title={name}
    >
      {logo
        ? <svg className="provider-brand-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            {logo.map((part, index) => (
              <path
                key={index}
                d={part.d}
                fill="currentColor"
                fillRule={part.fillRule}
                clipRule={part.clipRule}
                opacity={part.opacity}
              />
            ))}
          </svg>
        : glyph}
    </span>
  );
}
