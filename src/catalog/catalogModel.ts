import { randomUUID } from "node:crypto";
import { normalizeWebsiteUrl } from "../shared/webUrl";

export type ProviderKind = "website" | "local-api";

export interface CatalogModelInfo {
  id: string;
  name: string;
  description?: string;
  context?: string;
  maxOutput?: string;
  modality?: string;
  limits?: string;
}

import { BUILTIN_PROVIDER_DATA_VERIFIED, PROVIDER_ACCESS_TIERS, type ProviderAccessTier } from "./providerFacts";

export { BUILTIN_PROVIDER_DATA_VERIFIED, PROVIDER_ACCESS_TIERS };
export type { ProviderAccessTier };

export interface Category {
  id: string;
  name: string;
}

interface ProviderBase {
  id: string;
  name: string;
  categoryIds: string[];
  favorite: boolean;
  enabled: boolean;
  description?: string;
  limits?: string;
  pricing?: string;
  registration?: string;
  accessTier?: ProviderAccessTier;
  regionTag?: string;
  apiBaseUrl?: string;
  modelDetails?: CatalogModelInfo[];
  catalogSource?: "builtin-ru-cn" | "github-no-cost-ai" | "github-free-apis";
  sourceUrl?: string;
  lastVerified?: string;
}

export interface WebsiteProvider extends ProviderBase {
  type: "website";
  url: string;
  profileId: string;
}

export interface LocalApiProvider extends ProviderBase {
  type: "local-api";
  apiType: "openai";
  host: string;
  port: number;
  models: string[];
  selectedModel?: string;
}

export type Provider = WebsiteProvider | LocalApiProvider;

export interface CatalogState {
  version: 1;
  catalogSeedVersion?: number;
  categories: Category[];
  providers: Provider[];
}

export type IdFactory = () => string;

export class CatalogError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "CatalogError";
  }
}

export const DEFAULT_CATEGORIES: ReadonlyArray<Category> = [
  { id: "chatbot", name: "Чат-боты" },
  { id: "music-generator", name: "Генерация музыки" },
  { id: "voice-generator", name: "Озвучка и голос" },
  { id: "video-generator", name: "Генерация видео" },
  { id: "writing-helper", name: "Помощник для текста" },
  { id: "research-assistant", name: "Исследования" },
  { id: "presentation-maker", name: "Презентации" },
  { id: "image-generator", name: "Генерация изображений" },
  { id: "many-in-one", name: "Универсальные" },
  { id: "api-providers", name: "API и агрегаторы" },
  { id: "search", name: "Поиск" },
  { id: "cn-services", name: "Китайские сервисы" },
  { id: "local-ai", name: "Локальный AI" },
];

// Previous English display names of the built-in categories. Used only to
// recognize untouched defaults during the seed 8 migration and to upgrade
// legacy catalogs; identifiers never change.
export const LEGACY_CATEGORY_NAMES: Readonly<Record<string, string>> = {
  chatbot: "chatbot",
  "music-generator": "music generator",
  "voice-generator": "voice generator",
  "video-generator": "video generator",
  "writing-helper": "writing helper",
  "research-assistant": "research assistant",
  "presentation-maker": "presentation maker",
  "image-generator": "image generator",
  "many-in-one": "many in one",
  "api-providers": "API providers and aggregators",
  search: "search",
  "cn-services": "Chinese services",
  "local-ai": "Local AI"
};

import { POPULAR_PROVIDER_IDS } from "./catalogDefaults";

interface ProviderFacts {
  description: string;
  limits: string;
  pricing?: string;
  registration?: string;
  accessTier?: ProviderAccessTier;
  regionTag?: string;
}

const DEFAULT_WEBSITES: ReadonlyArray<{ id: string; name: string; url: string; categoryIds: string[]; apiBaseUrl?: string }> = [
  { id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com/", categoryIds: ["chatbot"] },
  { id: "alice-ai", name: "Алиса AI — Яндекс", url: "https://alice.yandex.ru/", categoryIds: ["chatbot"] },
  { id: "gigachat", name: "GigaChat — Сбер", url: "https://giga.chat/", categoryIds: ["chatbot"] },
  { id: "claude", name: "Claude", url: "https://claude.ai/", categoryIds: ["chatbot"] },
  { id: "gemini", name: "Gemini", url: "https://gemini.google.com/", categoryIds: ["chatbot"] },
  { id: "grok", name: "Grok", url: "https://grok.com/", categoryIds: ["chatbot"] },
  { id: "deepseek", name: "DeepSeek", url: "https://chat.deepseek.com/", categoryIds: ["chatbot"], apiBaseUrl: "https://api.deepseek.com" },
  { id: "perplexity", name: "Perplexity", url: "https://www.perplexity.ai/", categoryIds: ["search"] },
  { id: "copilot", name: "Copilot", url: "https://copilot.microsoft.com/", categoryIds: ["chatbot"] },
  { id: "mistral", name: "Mistral", url: "https://chat.mistral.ai/", categoryIds: ["chatbot", "api-providers"] },
  { id: "openrouter", name: "OpenRouter Chat", url: "https://openrouter.ai/chat", categoryIds: ["chatbot"] },
  { id: "kimi", name: "Kimi", url: "https://www.kimi.com/", categoryIds: ["chatbot"] },
  { id: "qwen", name: "Qwen", url: "https://chat.qwen.ai/", categoryIds: ["chatbot"] },
  { id: "google-ai-studio", name: "Google AI Studio", url: "https://aistudio.google.com/", categoryIds: ["chatbot", "api-providers"] },
  { id: "poe", name: "Poe", url: "https://poe.com/", categoryIds: ["chatbot"] },
  { id: "suno", name: "Suno", url: "https://suno.com/", categoryIds: ["music-generator"] },
  { id: "elevenlabs", name: "ElevenLabs", url: "https://elevenlabs.io/", categoryIds: ["voice-generator"] },
  { id: "notebooklm", name: "NotebookLM", url: "https://notebooklm.google.com/", categoryIds: ["research-assistant"] },
  { id: "deepwiki", name: "DeepWiki", url: "https://deepwiki.com/", categoryIds: ["research-assistant"] },
  { id: "gamma", name: "Gamma", url: "https://gamma.app/", categoryIds: ["presentation-maker"] },
  { id: "google-labs", name: "Google Labs", url: "https://labs.google/", categoryIds: ["many-in-one"] },
  { id: "nvidia-nim", name: "NVIDIA NIM", url: "https://build.nvidia.com/", categoryIds: ["api-providers"] },
  { id: "groqcloud", name: "GroqCloud", url: "https://console.groq.com/", categoryIds: ["api-providers"] },
  { id: "cloudflare-workers-ai", name: "Cloudflare Workers AI", url: "https://developers.cloudflare.com/workers-ai/", categoryIds: ["api-providers"] },
  { id: "cohere", name: "Cohere", url: "https://dashboard.cohere.com/", categoryIds: ["api-providers"] },
  { id: "cerebras-inference", name: "Cerebras Inference", url: "https://www.cerebras.ai/inference", categoryIds: ["api-providers"] },
  { id: "sambanova-cloud", name: "SambaNova Cloud", url: "https://cloud.sambanova.ai/", categoryIds: ["api-providers"] },
  { id: "modelscope", name: "ModelScope API-Inference", url: "https://modelscope.cn/", categoryIds: ["api-providers", "cn-services"], apiBaseUrl: "https://api-inference.modelscope.cn/v1" },
  { id: "huggingface-inference", name: "Hugging Face Inference Providers", url: "https://huggingface.co/docs/inference-providers", categoryIds: ["api-providers"] },
  { id: "bothub", name: "BotHub", url: "https://bothub.chat/", categoryIds: ["chatbot"] },
  { id: "gptunnel", name: "GPTunnel", url: "https://gptunnel.ru/", categoryIds: ["chatbot"] },
  { id: "shedevrum", name: "Шедеврум", url: "https://shedevrum.ai/", categoryIds: ["image-generator"] },
  { id: "rudalle", name: "Kandinsky / ruDALL-E", url: "https://rudalle.ru/", categoryIds: ["image-generator"] },
  { id: "sourcecraft", name: "SourceCraft", url: "https://sourcecraft.dev/", categoryIds: ["many-in-one"] },
  { id: "zai-chat", name: "Z.ai / GLM", url: "https://chat.z.ai/", categoryIds: ["cn-services"] },
  { id: "doubao", name: "Doubao", url: "https://www.doubao.com/", categoryIds: ["cn-services"] },
  { id: "tencent-yuanbao", name: "Tencent Yuanbao", url: "https://yuanbao.tencent.com/", categoryIds: ["cn-services"] },
  { id: "kling", name: "Kling AI", url: "https://klingai.com/", categoryIds: ["video-generator", "cn-services"] },
  { id: "hailuo", name: "Hailuo AI", url: "https://hailuoai.video/", categoryIds: ["video-generator", "cn-services"] },
  { id: "pixverse", name: "PixVerse", url: "https://pixverse.ai/", categoryIds: ["video-generator", "cn-services"] },
  { id: "vidu", name: "Vidu", url: "https://www.vidu.com/", categoryIds: ["video-generator", "cn-services"] },
  { id: "capcut", name: "CapCut", url: "https://www.capcut.com/", categoryIds: ["video-generator", "cn-services"] },
  { id: "zhipu-api", name: "Zhipu GLM API", url: "https://open.bigmodel.cn/", categoryIds: ["api-providers", "cn-services"], apiBaseUrl: "https://open.bigmodel.cn/api/paas/v4" },
  { id: "siliconflow-api", name: "SiliconFlow API", url: "https://siliconflow.cn/", categoryIds: ["api-providers", "cn-services"], apiBaseUrl: "https://api.siliconflow.cn/v1" },
  { id: "brave", name: "Brave Search", url: "https://search.brave.com/", categoryIds: ["search"] },
  { id: "bing", name: "Bing", url: "https://www.bing.com/", categoryIds: ["search"] },
  { id: "google-search", name: "Google", url: "https://www.google.com/search", categoryIds: ["search"] },
  { id: "duckduckgo", name: "DuckDuckGo", url: "https://duckduckgo.com/", categoryIds: ["search"] },
  { id: "yandex", name: "Яндекс", url: "https://yandex.ru/", categoryIds: ["search"] },
  { id: "deepl-write", name: "DeepL Write", url: "https://www.deepl.com/write", categoryIds: ["writing-helper"] },
  { id: "languagetool", name: "LanguageTool", url: "https://languagetool.org/", categoryIds: ["writing-helper"] },
  { id: "quillbot", name: "QuillBot", url: "https://quillbot.com/", categoryIds: ["writing-helper"] },
  { id: "wordtune", name: "Wordtune", url: "https://www.wordtune.com/", categoryIds: ["writing-helper"] },
  { id: "grammarly", name: "Grammarly", url: "https://app.grammarly.com/", categoryIds: ["writing-helper"] },
];

const DEFAULT_PROVIDER_INFO: Record<string, ProviderFacts> = {
  "chatgpt": {
    description: "Флагманский AI-ассистент OpenAI: диалоги, анализ документов и таблиц, генерация изображений, голос и программирование (Codex).",
    accessTier: "freemium",
    pricing: "Бесплатно $0 · Go $8/мес · Plus $20/мес · Pro $100–500/мес.",
    limits: "Бесплатно: безлимитный текст на GPT-6 Luna, 3 загрузки файлов в день; расширенные модели, картинки, голос и Deep Research ограничены. В части регионов показывается реклама.",
    registration: "Аккаунт OpenAI: почта, Google, Apple или Microsoft. Карта не нужна. Из России нужен VPN и зарубежный аккаунт.",
    regionTag: "US"
  },
  "alice-ai": {
    description: "Алиса AI — ассистент Яндекса на моделях YandexGPT и YandexART: ответы с поиском в интернете, картинки, голос и работа с документами.",
    accessTier: "freemium",
    pricing: "Бесплатно · расширенные функции — с подпиской Яндекс Плюс.",
    limits: "Бесплатно по российскому номеру телефона; большие лимиты, качественная генерация картинок и часть голосовых функций входят в Яндекс Плюс.",
    registration: "Российский номер телефона или Яндекс ID. Карта не нужна, VPN не нужен.",
    regionTag: "RU"
  },
  "gigachat": {
    description: "Ассистент Сбера на моделях GigaChat: диалоги, код, документы, генерация картинок Kandinsky 6.0 и голосовой режим.",
    accessTier: "freemium",
    pricing: "Чат бесплатный · API — бесплатный пакет 365 млн токенов в год, далее по тарифу.",
    limits: "Чат бесплатный по Сбер ID, генерация картинок Kandinsky в чате — без счётчика. В API — 365 млн токенов в год суммарно по моделям и один поток запросов.",
    registration: "Сбер ID. Карта не нужна, VPN не нужен.",
    regionTag: "RU"
  },
  "claude": {
    description: "AI-ассистент Anthropic для текстов, разбора длинных документов, кода и агентных задач (Claude Code, Claude Duet).",
    accessTier: "freemium",
    pricing: "Бесплатно $0 · Pro $20/мес ($17 при годовой оплате) · Max $100/мес · Ultra $200/мес.",
    limits: "Бесплатно — Sonnet 5.5 и Haiku 5.5: лимит по 5-часовым окнам плюс недельный потолок, до 5 проектов; Opus только на платных тарифах.",
    registration: "Почта или Google-аккаунт. Карта не нужна. Из России — через VPN и зарубежный аккаунт.",
    regionTag: "US"
  },
  "gemini": {
    description: "Мультимодальный ассистент Google: текст, картинки, голос, файлы и связка с сервисами Google.",
    accessTier: "freemium",
    pricing: "Бесплатно $0 · AI Plus $4.99/мес · AI Pro $19.99/мес · AI Ultra $99.99/мес.",
    limits: "Бесплатно: только автоматический выбор модели, контекст 32K, лимиты по вычислениям обновляются каждые 5 часов и до недельного потолка; Nano Banana и Deep Research — с ограничениями.",
    registration: "Google-аккаунт. Карта не нужна. Из России — через VPN.",
    regionTag: "US"
  },
  "grok": {
    description: "AI-ассистент xAI с доступом к свежим данным X, генерацией картинок и агентным режимом Grok Build.",
    accessTier: "freemium",
    pricing: "Бесплатно $0 · X Subscription: Plus $8/мес, Premium $30/мес, Super $100/мес, Ultra $200/мес.",
    limits: "Бесплатно: ограниченное число сообщений и агентных запросов в день, отдельный недельный пул; генерация видео недоступна.",
    registration: "Аккаунт X или почта на grok.com. Карта не нужна.",
    regionTag: "US"
  },
  "deepseek": {
    description: "Ассистент DeepSeek (Китай) на открытых моделях рассуждений — силён в логике, математике и коде.",
    accessTier: "freemium",
    pricing: "Чат бесплатно · API платно по токенам.",
    limits: "Чат полностью бесплатный, но нужен аккаунт; с ноября 2026 действует дневная квота, до 50 файлов за сессию.",
    registration: "Почта или Google. Карта не нужна, из России открывается без VPN.",
    regionTag: "CN"
  },
  "perplexity": {
    description: "AI-поисковик: отвечает на вопросы, собирая факты из веб-источников, и даёт ссылки на них.",
    accessTier: "freemium",
    pricing: "Бесплатно $0 · Pro $20/мес ($17/мес при годовой оплате) · Max $200/мес.",
    limits: "Бесплатно: почти безлимитный базовый поиск, 3 Pro-поиска в день, 1 Deep Research в месяц, загрузка файлов до 40 МБ, без генерации картинок.",
    registration: "Почта или Google-аккаунт. Карта не нужна.",
    regionTag: "US"
  },
  "copilot": {
    description: "Microsoft Copilot — помощник с веб-поиском Bing и генерацией картинок, встроен в Windows и Office.",
    accessTier: "freemium",
    pricing: "Бесплатно $0 · Microsoft 365 Personal $9.99/мес · Microsoft 365 Premium $19.99/мес.",
    limits: "Бесплатная версия ограничена дневным числом чатов (сброс по расписанию) и зависит от нагрузки; генерация картинок входит с лимитами.",
    registration: "Аккаунт Microsoft. Карта не нужна.",
    regionTag: "US"
  },
  "mistral": {
    description: "Ассистент Mistral (Франция), с 2026 года — Mistral Vibe: чат, веб-поиск, картинки и 100+ коннекторов к сервисам.",
    accessTier: "freemium",
    pricing: "Бесплатно $0 · Pro $14.99/мес.",
    limits: "Бесплатно — ограниченное число сообщений в день, веб-поиск, генерация изображений и коннекторы.",
    registration: "Почта, Google или Apple. Карта не нужна.",
    regionTag: "EU"
  },
  "openrouter": {
    description: "Единый чат и API к сотням моделей разных лабораторий: DeepSeek, Qwen, Claude, Gemini и другим.",
    accessTier: "freemium",
    pricing: "Бесплатные модели с суффиксом :free · остальные — по цене провайдера без наценки.",
    limits: "Бесплатные модели: 20 запросов/мин и 50 запросов/день; после пополнения на $10 за всё время — 1000 запросов/день.",
    registration: "Почта или Google. Карта не нужна для бесплатных моделей.",
    regionTag: "US"
  },
  "kimi": {
    description: "Ассистент Moonshot AI (Китай) с длинным контекстом, чтением файлов и агентными режимами.",
    accessTier: "freemium",
    pricing: "Бесплатно · Kimi Plus $19/мес.",
    limits: "Базовый чат бесплатный и практически безлимитный; расширенные агентные режимы имеют дневные ограничения.",
    registration: "Почта или телефон. Карта не нужна.",
    regionTag: "CN"
  },
  "qwen": {
    description: "Чат семейства Qwen от Alibaba Cloud: тексты, код, изображения, документы и длинный контекст.",
    accessTier: "free",
    pricing: "Полностью бесплатно, платного потребительского тарифа нет.",
    limits: "Бесплатно без публичного дневного лимита; при высокой нагрузке возможны ограничения скорости (fair use).",
    registration: "Почта или Google. Карта не нужна.",
    regionTag: "CN"
  },
  "google-ai-studio": {
    description: "Площадка Google для работы с Gemini: чат, промпты, сравнение моделей и бесплатные API-ключи Gemini API.",
    accessTier: "freemium",
    pricing: "Бесплатный тариф Gemini API · платно — по токенам согласно прайсу Google.",
    limits: "Бесплатно — модели Flash и Flash-Lite (квоты RPM/TPM/RPD на проект, сброс в полночь по Тихоокеанскому времени); Pro, картинки и видео — платно. В бесплатном тарифе данные могут использоваться для обучения.",
    registration: "Google-аккаунт, карта не обязательна.",
    regionTag: "US"
  },
  "poe": {
    description: "Агрегатор чат-ботов: GPT, Claude, Gemini, Flux и сотни авторских ботов в одном приложении.",
    accessTier: "freemium",
    pricing: "Бесплатно 300 поинтов/день · Starter $4.99/мес · старшие тарифы — больше поинтов.",
    limits: "Бесплатно: 300 поинтов в день, остаток не переносится; часть моделей доступна только по подписке.",
    registration: "Почта, Google, Apple или телефон.",
    regionTag: "US"
  },
  "suno": {
    description: "Генерация песен по описанию: текст, вокал, аранжировка и обложка.",
    accessTier: "freemium",
    pricing: "Бесплатно 50 кредитов/день · платные тарифы — больше кредитов, коммерческие права и скачивание.",
    limits: "Бесплатно: 50 кредитов в день (около 10 песен на v6-mini), только некоммерческое использование.",
    registration: "Google, Microsoft, Discord или почта. Карта не нужна.",
    regionTag: "US"
  },
  "elevenlabs": {
    description: "Озвучка текста, клонирование голоса и дубляж на десятках языков.",
    accessTier: "freemium",
    pricing: "Бесплатно 10 000 кредитов/мес · Starter $6/мес и выше.",
    limits: "Бесплатно: 10 000 кредитов в месяц (около 10 минут озвучки), остаток не переносится, без коммерческой лицензии.",
    registration: "Почта или Google. Карта не нужна.",
    regionTag: "US"
  },
  "notebooklm": {
    description: "Gemini Notebook (бывший NotebookLM) — исследовательский блокнот Google: конспекты, ответы с цитатами, аудио- и видео-обзоры ваших источников.",
    accessTier: "freemium",
    pricing: "Бесплатно $0 · расширенные лимиты с Google AI Pro $19.99/мес.",
    limits: "Бесплатно: до 100 блокнотов, до 50 источников в каждом (файл до 500 000 слов), лимиты по вычислениям обновляются каждые 5 часов плюс недельный потолок.",
    registration: "Google-аккаунт.",
    regionTag: "US"
  },
  "deepwiki": {
    description: "AI-энциклопедия по GitHub-репозиториям: отвечает на вопросы о коде и рисует схемы архитектуры.",
    accessTier: "free",
    pricing: "Бесплатно для публичных репозиториев.",
    limits: "Публичные проекты — без регистрации и опубликованных лимитов; приватные требуют подключения GitHub-аккаунта.",
    registration: "Не требуется для публичных репозиториев.",
    regionTag: "US"
  },
  "gamma": {
    description: "Генератор презентаций, документов и лендингов из промпта или конспекта.",
    accessTier: "trial",
    pricing: "Бесплатный старт · платные тарифы снимают лимит слайдов и водяной знак (цены на gamma.app).",
    limits: "400 стартовых кредитов разово (не обновляются), до 10 слайдов за промпт, водяной знак «Made with Gamma».",
    registration: "Google-аккаунт или почта.",
    regionTag: "US"
  },
  "google-labs": {
    description: "Витрина экспериментов Google: ранние версии Gemini, генераторы видео, картинок и другие AI-прототипы.",
    accessTier: "free",
    pricing: "Бесплатно (экспериментальные функции).",
    limits: "У каждого эксперимента свои лимиты и страны; часть — по списку ожидания.",
    registration: "Google-аккаунт.",
    regionTag: "US"
  },
  "nvidia-nim": {
    description: "Каталог моделей NVIDIA NIM и OpenAI-совместимый API для быстрого прототипирования.",
    accessTier: "freemium",
    pricing: "Бесплатно для разработчиков · продакшн — платно.",
    limits: "Бесплатное прототипирование через NVIDIA Developer Program (нужна верификация телефона); рабочие лимиты — в аккаунте.",
    registration: "Аккаунт NVIDIA; карта не обязательна.",
    regionTag: "US"
  },
  "groqcloud": {
    description: "Сверхбыстрый inference API Groq на собственных чипах LPU для открытых моделей.",
    accessTier: "freemium",
    pricing: "Есть бесплатный тариф · платный Developer — по токенам.",
    limits: "Бесплатно на модель: 30 запросов/мин, 1 000 запросов/день, 8K токенов/мин, 200K токенов/день (gpt-oss, Qwen и другие).",
    registration: "Google, GitHub или почта. Карта не нужна.",
    regionTag: "US"
  },
  "cloudflare-workers-ai": {
    description: "Запуск моделей на edge-сети Cloudflare через Workers AI API.",
    accessTier: "freemium",
    pricing: "Бесплатно 10 000 Neurons/день · Workers Paid $5/мес — увеличенные квоты.",
    limits: "Бесплатно: 10 000 Neurons в день и до 300 запросов в минуту.",
    registration: "Аккаунт Cloudflare; карта не нужна.",
    regionTag: "US"
  },
  "cohere": {
    description: "API языковых моделей Cohere (Command), эмбеддингов и реранкера.",
    accessTier: "trial",
    pricing: "Trial-ключ бесплатно · продуктивные ключи — по токенам.",
    limits: "Trial: 1 000 вызовов в месяц, 20 запросов/мин, только некоммерческое использование.",
    registration: "Почта; карта не нужна для trial-ключа.",
    regionTag: "CA"
  },
  "cerebras-inference": {
    description: "Самый быстрый inference открытых моделей на wafer-scale чипах Cerebras.",
    accessTier: "trial",
    pricing: "Пробный кредит $5 · дальше — оплата по токенам.",
    limits: "Бесплатного тарифа больше нет (закрыт летом 2026): новым аккаунтам — пробный кредит $5, обязательна карта.",
    registration: "Почта и банковская карта.",
    regionTag: "US"
  },
  "sambanova-cloud": {
    description: "Облачный API SambaNova для открытых LLM (Llama, DeepSeek, Qwen).",
    accessTier: "paid",
    pricing: "Оплата по токенам; стартовые кредиты — по акциям.",
    limits: "Бесплатный тариф отменён: для новых аккаунтов нужна платёжная карта.",
    registration: "Почта и банковская карта.",
    regionTag: "US"
  },
  "modelscope": {
    description: "ModelScope (Alibaba) — каталог открытых моделей и бесплатный Inference API, совместимый с OpenAI.",
    accessTier: "freemium",
    pricing: "Бесплатно 2 000 запросов/день · платные квоты по запросу.",
    limits: "Бесплатно до 2 000 запросов в день (около 500 на модель), карта не нужна.",
    registration: "Почта; карта не нужна.",
    regionTag: "CN"
  },
  "huggingface-inference": {
    description: "Единый шлюз к 200+ моделям через десятки inference-провайдеров Hugging Face.",
    accessTier: "paid",
    pricing: "Кредиты по прайсу провайдеров без наценки · PRO $9/мес (включает $2 кредитов в месяц).",
    limits: "С октября 2026 бесплатные аккаунты не получают ежемесячных кредитов: для вызовов нужно купить кредиты или оформить PRO.",
    registration: "Почта или GitHub; для вызовов — карта.",
    regionTag: "US"
  },
  "bothub": {
    description: "Российский агрегатор: ChatGPT, Claude, Gemini, Midjourney и другие модели в одном окне с оплатой рублями.",
    accessTier: "trial",
    pricing: "Стартовый бонус Caps при регистрации · дальше подписки и пакеты в рублях.",
    limits: "При регистрации начисляют 30 000 Caps; расход — по токенам и генерациям согласно тарифу.",
    registration: "Почта или Telegram; оплата российской картой. VPN не нужен.",
    regionTag: "RU"
  },
  "gptunnel": {
    description: "Платформа доступа к 100+ нейросетям (ChatGPT, Claude, Suno, Midjourney, Kling) с оплатой за генерации.",
    accessTier: "freemium",
    pricing: "Оплата за фактические генерации без подписки, цены в рублях.",
    limits: "Бесплатно — базовая версия ChatGPT и промо-бонусы; остальные модели платные.",
    registration: "Почта; оплата российской картой. VPN не нужен.",
    regionTag: "RU"
  },
  "shedevrum": {
    description: "Генератор картинок и коротких видео от Яндекса (YandexART) с лентой работ и промптами сообщества.",
    accessTier: "freemium",
    pricing: "Бесплатно · Шедеврум Про — +100 ₽/мес к Яндекс Плюс (6 картинок за запрос, 4K, без водяного знака).",
    limits: "На сайте — до 70 генераций в день, в мобильном приложении — без ограничений; на бесплатных работах водяной знак.",
    registration: "Яндекс ID.",
    regionTag: "RU"
  },
  "rudalle": {
    description: "Kandinsky от Сбера — нейросеть картинок и коротких видео, понимающая русский язык и культурный контекст; Kandinsky 6.0 встроена в GigaChat.",
    accessTier: "free",
    pricing: "Бесплатно.",
    limits: "Генерации в GigaChat бесплатны и без счётчика; вход по Сбер ID.",
    registration: "Сбер ID.",
    regionTag: "RU"
  },
  "sourcecraft": {
    description: "Платформа Сбера для совместной разработки с AI-ассистентом: код, ревью и документация в одном пространстве.",
    accessTier: "freemium",
    pricing: "Есть бесплатный тариф; расширенные возможности — по условиям платформы.",
    limits: "Базовые репозитории и AI-подсказки доступны бесплатно; точные лимиты — в личном кабинете.",
    registration: "Аккаунт SourceCraft (Сбер ID или почта).",
    regionTag: "RU"
  },
  "zai-chat": {
    description: "Z.ai — чат на моделях GLM от Zhipu AI (Китай) с веб-поиском и агентными режимами.",
    accessTier: "freemium",
    pricing: "Бесплатно · GLM Coding Plan и API — платно.",
    limits: "Бесплатно: Flash-модели GLM и ограниченные квоты на старшие модели; лимиты отображаются в консоли.",
    registration: "Почта или Google; карта не нужна для бесплатных моделей.",
    regionTag: "CN"
  },
  "doubao": {
    description: "Ассистент ByteDance (Китай): чат, голос, картинки и генерация видео Seedance.",
    accessTier: "freemium",
    pricing: "Бесплатно · API платно.",
    limits: "Бесплатно с щедрыми дневными квотами (в API — миллионы токенов в день на модель).",
    registration: "Китайский номер телефона (+86) или аккаунт ByteDance.",
    regionTag: "CN"
  },
  "tencent-yuanbao": {
    description: "AI-ассистент Tencent на моделях Hunyuan (Китай).",
    accessTier: "free",
    pricing: "Бесплатно.",
    limits: "Полностью бесплатный чат; отдельные функции требуют подписки.",
    registration: "Китайский номер телефона или WeChat.",
    regionTag: "CN"
  },
  "kling": {
    description: "Генерация видео по тексту и картинкам от Kuaishou (Kling AI).",
    accessTier: "freemium",
    pricing: "Basic $0 · Standard $10/мес · Pro $37/мес · Premier $207/мес.",
    limits: "Бесплатные кредиты начисляются при входе раз в месяц (сумма не публикуется); водяной знак, 1080p/4K и коммерческое использование — на платных тарифах.",
    registration: "Почта или Google; карта не нужна для бесплатного тарифа.",
    regionTag: "CN"
  },
  "hailuo": {
    description: "Генерация видео от MiniMax (Китай).",
    accessTier: "trial",
    pricing: "Платные подписки — на сайте hailuoai.video.",
    limits: "Бесплатно только приветственный пакет кредитов (сгорает через 3 дня); до 3 задач в очереди, одно видео за раз, водяной знак.",
    registration: "Почта; карта не нужна для регистрации.",
    regionTag: "CN"
  },
  "pixverse": {
    description: "Короткие видео и эффекты по тексту или фото (Китай).",
    accessTier: "freemium",
    pricing: "Basic $0 · Standard $10/мес · Pro $30/мес · Premium $60/мес.",
    limits: "Бесплатный Basic: 60 стартовых кредитов и 30 ежедневно (сгорают в конце дня), до 540p, водяной знак.",
    registration: "Почта или Google.",
    regionTag: "CN"
  },
  "vidu": {
    description: "Генерация видео от Shengshu (Китай) с акцентом на аниме и референсы.",
    accessTier: "freemium",
    pricing: "Платные подписки — на сайте vidu.com.",
    limits: "Пробные кредиты при регистрации и ежедневные кредиты за вход; до 720p, водяной знак, без коммерческого использования.",
    registration: "Почта или Google.",
    regionTag: "CN"
  },
  "capcut": {
    description: "Видеоредактор с AI-функциями от ByteDance: автосубтитры, удаление фона, генерация видео и озвучки.",
    accessTier: "freemium",
    pricing: "Бесплатно с водяным знаком · Pro по подписке.",
    limits: "Бесплатные AI-функции ограничены и меняются; часть эффектов и экспортов — только в Pro.",
    registration: "TikTok, Google, Apple или почта.",
    regionTag: "CN"
  },
  "zhipu-api": {
    description: "OpenAI-совместимый API Zhipu AI (BigModel) с моделями GLM.",
    accessTier: "freemium",
    pricing: "Flash-модели бесплатны · старшие GLM — по токенам.",
    limits: "Бесплатные модели GLM-4.7-Flash, GLM-4.5-Flash и GLM-4.6V-Flash без заявленного срока окончания; лимиты видны в консоли; новичкам — 20 млн бесплатных токенов.",
    registration: "Почта; карта не нужна.",
    regionTag: "CN"
  },
  "siliconflow-api": {
    description: "SiliconFlow (Китай) — API с моделями DeepSeek, Qwen, GLM, FLUX и эмбеддингами.",
    accessTier: "freemium",
    pricing: "Бесплатные модели и стартовые бонусы · остальное — по токенам.",
    limits: "Международная площадка — пробный $1; китайская — бесплатные модели, 1000 запросов/мин, 50K токенов/мин и ваучер 16 CNY.",
    registration: "Почта; карта не обязательна.",
    regionTag: "CN"
  },
  "brave": {
    description: "Приватный поиск Brave с собственной независимой поисковой базой и AI-ответами.",
    accessTier: "free",
    pricing: "Поиск бесплатный · Search API: $5 бесплатных кредитов в месяц, далее $5 за 1000 запросов.",
    limits: "Поиск — бесплатно и без регистрации; для Search API нужна карта (не списывается, пока действуют бесплатные кредиты).",
    registration: "Не требуется.",
    regionTag: "US"
  },
  "bing": {
    description: "Поиск Bing от Microsoft с AI-ответами Copilot в выдаче.",
    accessTier: "free",
    pricing: "Бесплатно.",
    limits: "Поиск — бесплатно без регистрации; AI-ответы ограничены квотами Copilot.",
    registration: "Не требуется.",
    regionTag: "US"
  },
  "google-search": {
    description: "Поиск Google: веб-выдача, картинки, новости и AI-обзор.",
    accessTier: "free",
    pricing: "Бесплатно.",
    limits: "Поиск бесплатный без регистрации; Custom Search JSON API закрыт для новых клиентов и отключается 1 января 2027 года.",
    registration: "Не требуется.",
    regionTag: "US"
  },
  "duckduckgo": {
    description: "Приватный поиск без отслеживания; есть AI Chat с моделями разных лабораторий.",
    accessTier: "free",
    pricing: "Бесплатно.",
    limits: "Поиск — бесплатно без регистрации; DuckDuckGo AI Chat — бесплатно с суточным лимитом.",
    registration: "Не требуется.",
    regionTag: "US"
  },
  "yandex": {
    description: "Поиск Яндекс с Алисой и нейро-ответами в выдаче.",
    accessTier: "freemium",
    pricing: "Бесплатно · часть AI-функций входит в Яндекс Плюс.",
    limits: "Поиск — бесплатно; персональные AI-функции требуют Яндекс ID и местами подписки Плюс.",
    registration: "Не требуется (для персональных функций — Яндекс ID).",
    regionTag: "RU"
  },
  "deepl-write": {
    description: "AI-редактор DeepL: исправляет грамматику и пунктуацию, предлагает варианты формулировок и меняет стиль текста.",
    accessTier: "freemium",
    pricing: "Бесплатно до 1 500 символов за текст без аккаунта · Write Pro $7,49–9,49/чел. в месяц (как дополнение к DeepL Pro).",
    limits: "Бесплатно: до 1 500 символов за один текст без входа, до 2 000 символов с аккаунтом; Write Pro снимает ограничение на длину текста.",
    registration: "Для бесплатного Write аккаунт не обязателен; Write Pro оформляется поверх тарифа DeepL Pro.",
    regionTag: "EU"
  },
  "languagetool": {
    description: "Проверка грамматики, орфографии и стиля более чем на 30 языках, включая русский, плюс AI-перефразирование предложений.",
    accessTier: "freemium",
    pricing: "Бесплатно · Premium от ~$5,83/мес при годовой оплате (около $69,90/год).",
    limits: "Бесплатно: до 2 000 символов в одном тексте, 3 AI-перефразирования предложений в день; часть стилевых проверок и браузерное расширение — в Premium.",
    registration: "Для веб-редактора не требуется; аккаунт нужен для Premium и расширений.",
    regionTag: "EU"
  },
  "quillbot": {
    description: "Перефразирование, сокращение и переписывание текста в разных режимах, проверка грамматики, суммаризатор и генератор цитирований.",
    accessTier: "freemium",
    pricing: "Бесплатно · Premium $19,95/мес, $39,95 за 3 месяца или $99,95/год ($8,33/мес).",
    limits: "Бесплатно: перефраз до ~100–125 слов за раз в двух режимах (Standard и Fluency), базовая проверка грамматики; все режимы и плагиат-чек — в Premium.",
    registration: "Почта или Google. Карта не нужна для бесплатного тарифа.",
    regionTag: "US"
  },
  "wordtune": {
    description: "Переписывание и улучшение предложений: формальный или разговорный тон, расширение и сокращение текста, исправление орфографии.",
    accessTier: "freemium",
    pricing: "Бесплатно (Basic) · Advanced $6,99/мес · Unlimited $9,99/мес (дешевле при годовой оплате).",
    limits: "Бесплатно: 10 переписываний и AI-подсказок в день, 3 саммари в месяц, неограниченная проверка орфографии; проверка грамматики — на платных тарифах.",
    registration: "Почта или Google. Для бесплатного Basic карта не нужна.",
    regionTag: "US"
  },
  "grammarly": {
    description: "Проверка грамматики, орфографии и тональности, переписывание предложений и генеративные ответы прямо в поле ввода.",
    accessTier: "freemium",
    pricing: "Бесплатно · Pro $30/мес или $144/год ($12/мес).",
    limits: "Бесплатно: исправление ошибок, определение тона и 100 AI-запросов в месяц; полные переписывания предложений и расширенные подсказки — в Pro.",
    registration: "Почта, Google или Apple. Карта не нужна для бесплатного тарифа.",
    regionTag: "US"
  },
};

export function createDefaultCatalog(): CatalogState {
  return {
    version: 1,
    catalogSeedVersion: 8,
    categories: DEFAULT_CATEGORIES.map((item) => ({ ...item })),
    providers: DEFAULT_WEBSITES.map((item) => {
      const facts = DEFAULT_PROVIDER_INFO[item.id];
      return {
        ...item,
        type: "website" as const,
        categoryIds: [...item.categoryIds],
        favorite: false,
        enabled: POPULAR_PROVIDER_IDS.includes(item.id),
        profileId: item.id,
        apiBaseUrl: item.apiBaseUrl,
        description: facts?.description ?? ("Веб-интерфейс сервиса " + item.name + "."),
        limits: facts?.limits ?? "Точные лимиты не опубликованы; проверьте актуальные условия на сайте.",
        pricing: facts?.pricing,
        registration: facts?.registration,
        accessTier: facts?.accessTier,
        regionTag: facts?.regionTag
      };
    })
  };
}

function requireText(value: string, field: string): string {
  const normalized = value.trim();
  if (!normalized) {
    throw new CatalogError("INVALID_INPUT", field + " must not be empty");
  }
  return normalized;
}

function ensureUniqueName(
  name: string,
  values: Array<{ id: string; name: string }>,
  exceptId?: string
): void {
  const normalized = name.toLocaleLowerCase();
  if (values.some((value) => value.id !== exceptId && value.name.toLocaleLowerCase() === normalized)) {
    throw new CatalogError("DUPLICATE_NAME", "An item with this name already exists");
  }
}

function requireCategoryIds(state: CatalogState, categoryIds: string[]): string[] {
  const unique = [...new Set(categoryIds)];
  if (unique.length !== categoryIds.length) {
    throw new CatalogError("DUPLICATE_CATEGORY", "Category assignment contains duplicates");
  }
  for (const id of unique) {
    if (!state.categories.some((category) => category.id === id)) {
      throw new CatalogError("UNKNOWN_CATEGORY", "Unknown category: " + id);
    }
  }
  return unique;
}

function validateHost(hostInput: string): string {
  const host = requireText(hostInput, "Host");
  if (/[/\\\s?#@]/.test(host) || /^[a-z][a-z\d+.-]*:/i.test(host)) {
    throw new CatalogError("INVALID_HOST", "Host must contain only a hostname or IP address");
  }

  const urlHost = host.includes(":") && !host.startsWith("[") ? "[" + host + "]" : host;
  try {
    const parsed = new URL("http://" + urlHost + ":11434");
    if (!parsed.hostname) throw new Error("missing hostname");
  } catch {
    throw new CatalogError("INVALID_HOST", "Host is not a valid hostname or IP address");
  }
  return host;
}

function validatePort(port: number): number {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new CatalogError("INVALID_PORT", "Port must be an integer from 1 to 65535");
  }
  return port;
}

export function addCategory(
  state: CatalogState,
  nameInput: string,
  idFactory: IdFactory = randomUUID
): CatalogState {
  const name = requireText(nameInput, "Category name");
  ensureUniqueName(name, state.categories);
  const id = idFactory();
  if (state.categories.some((category) => category.id === id) || state.providers.some((provider) => provider.id === id)) {
    throw new CatalogError("DUPLICATE_ID", "Generated identifier already exists");
  }
  return { ...state, categories: [...state.categories, { id, name }] };
}

export function renameCategory(state: CatalogState, id: string, nameInput: string): CatalogState {
  const current = state.categories.find((category) => category.id === id);
  if (!current) throw new CatalogError("NOT_FOUND", "Category was not found");
  const name = requireText(nameInput, "Category name");
  ensureUniqueName(name, state.categories, id);
  return {
    ...state,
    categories: state.categories.map((category) => category.id === id ? { ...category, name } : category)
  };
}

export function deleteCategory(state: CatalogState, id: string): CatalogState {
  if (!state.categories.some((category) => category.id === id)) {
    throw new CatalogError("NOT_FOUND", "Category was not found");
  }
  return {
    ...state,
    categories: state.categories.filter((category) => category.id !== id),
    providers: state.providers.map((provider) => ({
      ...provider,
      categoryIds: provider.categoryIds.filter((categoryId) => categoryId !== id)
    }))
  };
}

export interface AddWebsiteInput {
  name: string;
  url: string;
  categoryIds?: string[];
}

export function addWebsiteProvider(
  state: CatalogState,
  input: AddWebsiteInput,
  idFactory: IdFactory = randomUUID
): CatalogState {
  const name = requireText(input.name, "Website name");
  ensureUniqueName(name, state.providers);
  const url = normalizeWebsiteUrl(input.url);
  if (!url) throw new CatalogError("INVALID_URL", "Only valid HTTP or HTTPS website URLs are supported");

  const categoryIds = requireCategoryIds(state, input.categoryIds ?? ["chatbot"]);
  const id = idFactory();
  if (state.providers.some((provider) => provider.id === id) || state.categories.some((category) => category.id === id)) {
    throw new CatalogError("DUPLICATE_ID", "Generated identifier already exists");
  }

  const provider: WebsiteProvider = {
    id, name, type: "website", url, categoryIds, favorite: false, enabled: true, profileId: id
  };
  return { ...state, providers: [...state.providers, provider] };
}

export interface AddLocalApiInput {
  name: string;
  apiType?: "openai";
  host: string;
  port: number;
  categoryIds?: string[];
}

export function addLocalApiProvider(
  state: CatalogState,
  input: AddLocalApiInput,
  idFactory: IdFactory = randomUUID
): CatalogState {
  const name = requireText(input.name, "Connection name");
  ensureUniqueName(name, state.providers);
  if (input.apiType !== undefined && input.apiType !== "openai") {
    throw new CatalogError("UNSUPPORTED_API", "Only OpenAI-compatible API is currently supported");
  }

  const host = validateHost(input.host);
  const port = validatePort(input.port);
  const categoryIds = requireCategoryIds(state, input.categoryIds ?? ["local-ai"]);
  const id = idFactory();
  if (state.providers.some((provider) => provider.id === id) || state.categories.some((category) => category.id === id)) {
    throw new CatalogError("DUPLICATE_ID", "Generated identifier already exists");
  }

  const provider: LocalApiProvider = {
    id, name, type: "local-api", apiType: "openai", host, port,
    categoryIds, favorite: false, enabled: true, models: []
  };
  return { ...state, providers: [...state.providers, provider] };
}

export type ProviderUpdate =
  | { type: "website"; name: string; url: string; categoryIds: string[] }
  | { type: "local-api"; name: string; host: string; port: number; categoryIds: string[] };

export function updateProvider(
  state: CatalogState,
  id: string,
  update: ProviderUpdate
): CatalogState {
  const current = state.providers.find((provider) => provider.id === id);
  if (!current) throw new CatalogError("NOT_FOUND", "Connection was not found");

  const name = requireText(update.name, "Connection name");
  ensureUniqueName(name, state.providers, id);
  const categoryIds = requireCategoryIds(state, update.categoryIds);

  let updated: Provider;
  if (current.type === "website" && update.type === "website") {
    const url = normalizeWebsiteUrl(update.url);
    if (!url) throw new CatalogError("INVALID_URL", "Only valid HTTP or HTTPS website URLs are supported");
    updated = { ...current, name, url, categoryIds };
  } else if (current.type === "local-api" && update.type === "local-api") {
    const host = validateHost(update.host);
    const port = validatePort(update.port);
    updated = { ...current, name, host, port, categoryIds };
  } else {
    throw new CatalogError("TYPE_MISMATCH", "Connection type cannot be changed");
  }

  return { ...state, providers: state.providers.map((provider) => provider.id === id ? updated : provider) };
}


export function updateLocalModels(
  state: CatalogState,
  id: string,
  modelIds: string[]
): CatalogState {
  const provider = state.providers.find((item) => item.id === id);
  if (!provider) throw new CatalogError("NOT_FOUND", "Connection was not found");
  if (provider.type !== "local-api") {
    throw new CatalogError("TYPE_MISMATCH", "Model discovery is only available for Local AI connections");
  }
  if (!Array.isArray(modelIds) || modelIds.some((model) => typeof model !== "string" || !model.trim())) {
    throw new CatalogError("INVALID_MODELS", "Discovered model identifiers must be non-empty strings");
  }

  const models = [...new Set(modelIds.map((model) => model.trim()))];
  const selectedModel = provider.selectedModel && models.includes(provider.selectedModel)
    ? provider.selectedModel
    : models[0];

  return {
    ...state,
    providers: state.providers.map((item) => item.id === id && item.type === "local-api"
      ? { ...item, models, selectedModel }
      : item)
  };
}

export function selectLocalModel(
  state: CatalogState,
  id: string,
  modelId: string
): CatalogState {
  const provider = state.providers.find((item) => item.id === id);
  if (!provider) throw new CatalogError("NOT_FOUND", "Connection was not found");
  if (provider.type !== "local-api") {
    throw new CatalogError("TYPE_MISMATCH", "Model selection is only available for Local AI connections");
  }
  if (!provider.models.includes(modelId)) {
    throw new CatalogError("UNKNOWN_MODEL", "Selected model is not present in the discovered model list");
  }

  return {
    ...state,
    providers: state.providers.map((item) => item.id === id && item.type === "local-api"
      ? { ...item, selectedModel: modelId }
      : item)
  };
}

export function deleteProvider(state: CatalogState, id: string): CatalogState {
  if (!state.providers.some((provider) => provider.id === id)) {
    throw new CatalogError("NOT_FOUND", "Connection was not found");
  }
  return { ...state, providers: state.providers.filter((provider) => provider.id !== id) };
}

export function setProviderFavorite(state: CatalogState, id: string, favorite: boolean): CatalogState {
  if (!state.providers.some((provider) => provider.id === id)) {
    throw new CatalogError("NOT_FOUND", "Connection was not found");
  }
  return {
    ...state,
    providers: state.providers.map((provider) => provider.id === id ? { ...provider, favorite } : provider)
  };
}

export function setEnabledProviders(state: CatalogState, enabledProviderIds: string[]): CatalogState {
  const selected = new Set(enabledProviderIds);
  if (selected.size !== enabledProviderIds.length) {
    throw new CatalogError("DUPLICATE_PROVIDER", "Provider selection contains duplicates");
  }
  const knownIds = new Set(state.providers.map((provider) => provider.id));
  for (const id of selected) {
    if (!knownIds.has(id)) throw new CatalogError("NOT_FOUND", "Connection was not found: " + id);
  }
  return {
    ...state,
    providers: state.providers.map((provider) => ({ ...provider, enabled: selected.has(provider.id) }))
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function assertCatalogState(value: unknown): asserts value is CatalogState {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.categories) || !Array.isArray(value.providers)) {
    throw new CatalogError("INVALID_CATALOG", "Catalog document has an unsupported structure or version");
  }

  if (value.catalogSeedVersion !== undefined &&
      (typeof value.catalogSeedVersion !== "number" || !Number.isInteger(value.catalogSeedVersion) || value.catalogSeedVersion < 1)) {
    throw new CatalogError("INVALID_CATALOG", "Catalog seed version is invalid");
  }

  const categoryIds = new Set<string>();
  const categoryNames = new Set<string>();
  for (const item of value.categories) {
    if (!isRecord(item) || typeof item.id !== "string" || !item.id || typeof item.name !== "string" || !item.name.trim()) {
      throw new CatalogError("INVALID_CATALOG", "Catalog contains an invalid category");
    }
    if (categoryIds.has(item.id) || categoryNames.has(item.name.toLocaleLowerCase())) {
      throw new CatalogError("INVALID_CATALOG", "Catalog contains duplicate category identifiers or names");
    }
    categoryIds.add(item.id);
    categoryNames.add(item.name.toLocaleLowerCase());
  }

  const providerIds = new Set<string>();
  const providerNames = new Set<string>();
  for (const item of value.providers) {
    if (!isRecord(item) || typeof item.id !== "string" || !item.id || typeof item.name !== "string" ||
        !item.name.trim() || !Array.isArray(item.categoryIds) || typeof item.favorite !== "boolean" ||
        typeof item.enabled !== "boolean") {
      throw new CatalogError("INVALID_CATALOG", "Catalog contains an invalid connection");
    }
    if (providerIds.has(item.id) || providerNames.has(item.name.toLocaleLowerCase()) || categoryIds.has(item.id)) {
      throw new CatalogError("INVALID_CATALOG", "Catalog contains duplicate connection identifiers or names");
    }
    providerIds.add(item.id);
    providerNames.add(item.name.toLocaleLowerCase());

    for (const categoryId of item.categoryIds) {
      if (typeof categoryId !== "string" || !categoryIds.has(categoryId)) {
        throw new CatalogError("INVALID_CATALOG", "Connection references a missing category");
      }
    }

    for (const field of ["description", "limits", "pricing", "registration", "regionTag", "apiBaseUrl", "sourceUrl", "lastVerified"] as const) {
      if (item[field] !== undefined && typeof item[field] !== "string") {
        throw new CatalogError("INVALID_CATALOG", "Catalog provider metadata contains an invalid " + field);
      }
    }
    if (item.accessTier !== undefined && !PROVIDER_ACCESS_TIERS.includes(item.accessTier as ProviderAccessTier)) {
      throw new CatalogError("INVALID_CATALOG", "Catalog provider access tier is invalid");
    }
    if (item.apiBaseUrl !== undefined && (typeof item.apiBaseUrl !== "string" || !normalizeWebsiteUrl(item.apiBaseUrl))) {
      throw new CatalogError("INVALID_CATALOG", "Catalog provider API base URL is invalid");
    }
    if (item.sourceUrl !== undefined && (typeof item.sourceUrl !== "string" || !normalizeWebsiteUrl(item.sourceUrl))) {
      throw new CatalogError("INVALID_CATALOG", "Catalog provider source URL is invalid");
    }
    if (item.catalogSource !== undefined &&
        !["builtin-ru-cn", "github-no-cost-ai", "github-free-apis"].includes(String(item.catalogSource))) {
      throw new CatalogError("INVALID_CATALOG", "Catalog provider source identifier is invalid");
    }
    if (item.modelDetails !== undefined) {
      if (!Array.isArray(item.modelDetails) || item.modelDetails.some((model) =>
        !isRecord(model) || typeof model.id !== "string" || !model.id.trim() ||
        typeof model.name !== "string" || !model.name.trim() ||
        ["description", "context", "maxOutput", "modality", "limits"].some((field) =>
          model[field] !== undefined && typeof model[field] !== "string"
        )
      )) {
        throw new CatalogError("INVALID_CATALOG", "Catalog provider contains invalid model details");
      }
    }

    if (item.type === "website") {
      if (typeof item.url !== "string" || !normalizeWebsiteUrl(item.url) ||
          typeof item.profileId !== "string" || !item.profileId) {
        throw new CatalogError("INVALID_CATALOG", "Catalog contains an invalid website connection");
      }
    } else if (item.type === "local-api") {
      if (item.apiType !== "openai" || typeof item.host !== "string" ||
          typeof item.port !== "number" || !Array.isArray(item.models) ||
          item.models.some((model) => typeof model !== "string" || !model.trim()) ||
          new Set(item.models).size !== item.models.length) {
        throw new CatalogError("INVALID_CATALOG", "Catalog contains an invalid local API connection");
      }
      validateHost(item.host);
      validatePort(item.port);
      if (item.selectedModel !== undefined &&
          (typeof item.selectedModel !== "string" || !item.models.includes(item.selectedModel))) {
        throw new CatalogError("INVALID_CATALOG", "Selected model must exist in the discovered model list");
      }
    } else {
      throw new CatalogError("INVALID_CATALOG", "Catalog contains an unknown connection type");
    }
  }
}
