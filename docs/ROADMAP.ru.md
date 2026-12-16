# AIHub Studio — роадмап

Рабочий список идей и задач, которые ещё не вошли в релиз. Порядок — не обязательство: пункты уточняются по мере обратной связи. Сделано — вычёркиваем (или переносим в release notes).

## 0.1.15 — кандидаты

### Принудительное выделение текста и правая кнопка (override) — отложено

**Запрос:** «включить принудительно выделение и правую кнопку на сайтах, где это запрещено».

**Что мешает сейчас:**
- сайты запрещают выделение через CSS `user-select: none` (часто с `!important`), `-webkit-user-select`, `pointer-events`/оверлеи;
- сайты глушат контекстное меню через `oncontextmenu="return false"`, `addEventListener("contextmenu", e => e.preventDefault())`, а также `selectstart`/`mousedown`;
- если страница отменяет `contextmenu` через `preventDefault()`, Chromium не запрашивает у Electron нативное меню, и наш `pageContextMenu` не срабатывает.

**План реализации (уже исследовано, код не писался):**
1. **CSS.** На `dom-ready` каждой вкладки сайта вызывать `webContents.insertCSS(PAGE_OVERRIDE_CSS, { cssOrigin: "user" })` (Electron 45 поддерживает `user`-origin; user-`!important` перебивает author-`!important`). Правило: `* { user-select: text !important; -webkit-user-select: text !important; }`. Ключ от `insertCSS` хранить на вкладке и снимать при уходе со страницы/закрытии при желании. Приложение-рендерер не трогать — только вкладки сайтов (`WebContentsView`).
2. **События.** Session-preload `src/preload/pageOverride.ts` (третий input в `electron.vite.config.ts`, по образцу `googleAuthPage.ts`), регистрация `registerPreloadScript({ id: "aihub-page-override", type: "frame", matches: ["http://*/*", "https://*/*"] })` в `configureSession`. В capture-фазе на `window` вешать слушатель `contextmenu` и `selectstart`, который делает `stopImmediatePropagation()` **без** `preventDefault()` — обработчики страницы (включая `oncontextmenu="return false"` и `preventDefault`) не выполняются, а Chromium всё равно открывает нативное меню и начинает выделение. Изолированный мир + порядок регистрации на document-start дают приоритет над скриптами страницы. `mousedown`/`mouseup`/`dragstart` не глушить, иначе ломаются редакторы, drag&drop и фокус.
   - Проверить на живой Electron: приходит ли `context-menu` в main, когда в capture-фазе вызван `stopImmediatePropagation()` (ожидается да).
3. **Меню.** В `src/browser/pageContextMenu.ts` при пустом правом клике (не по ссылке, не в поле, без выделения) сейчас меню не открывается. Для override добавить fallback: «Назад», «Вперёд», «Обновить», «Выделить всё» (`contents.navigationHistory.canGoBack()/goBack()`, `reload()`, `selectAll()`), чтобы меню было всегда — сайт его больше не отменяет.
4. **Настройка и тесты.** Тумблер в настройках (по умолчанию включено) на случай конфликтов с онлайн-редакторами; юнит-тесты на `installPageEventGuard`/`neutralizePageEvent` (синтетические `Event` в node), на CSS-константу и регистрацию preload; зеркало в `linux/src`; при необходимости строка в smoke-тесте (страница с `user-select:none` и `oncontextmenu="return false"`).

**Риски:** сайты, где правая кнопка — часть UX (игровые канвасы, онлайн-редакторы), могут вести себя иначе; лечится тумблером.

## 0.1.15 — переводчик для китайских сайтов (в работе, исследование)

См. раздел «Локальный перевод» ниже — разбор `dsh-russian-lang`, вариантов движка и рекомендованной архитектуры.

## Локальный перевод (китайские сайты)

**Зачем:** в каталоге есть китайские сервисы (Doubao, Tencent Yuanbao, Qwen, Kimi, Z.ai/GLM, Kling, Hailuo, PixVerse, Vidu, CapCut, ModelScope и др.) — их интерфейсы и ответы часто только на китайском.

### Что взято из `dsh-russian-lang` (GooDAnDReaDY)

Репозиторий: https://github.com/GooDAnDReaDY/dsh-russian-lang (MIT; 100% русская локализация DeepSeek Harness, плагин, не приложение).

Идеи, которые переносим (не код — он завязан на плагинную систему DSH):
- **Словарь вместо машинного перевода для интерфейса**: пары «оригинал → перевод» с ручной вычиткой, точечные оверрайды, применение мгновенно к DOM по `MutationObserver` (батчинг + debounce ~16–80 мс, чтобы не тормозить стриминг).
- **Что не трогаем при обходе DOM**: `script/style/code/pre/textarea/input/select/kbd/samp`, `contenteditable`, `role="textbox"`, поля ввода композера, элементы с `data-no-translate`, активное выделение пользователя.
- **Перевод ответов ассистента по кнопке** (а не автоматически всё подряд): в DSH это кнопка `[ RU ↗ ]` на ходе ассистента, шлёт текст на собственный backend `/translate`, результат показывается отдельным блоком под сообщением; вложенные блоки кода/``` оставляются как есть.
- **Движки как выбор**: `off` → локальный (LibreTranslate) → LLM. Google-эндпоинт `translate.googleapis.com/translate_a/single?client=gtx` — неофициальный, текст уходит третьим лицам; для нас как «облако» не подходит по умолчанию, только как явный opt-in на будущее.
- **Браузерный спелчек**: `lang="ru-RU"`/spellcheck для русских полей.
- **Inspector/оверрайды** (Alt+Click в DSH) — удобная идея для нашего будущего редактора словаря, но не в первую очередь.
- **Docker-контейнер LibreTranslate** (dsh сам запускает `libretranslate/libretranslate:v1.5.3` с `--load-only en,ru,zh`, ~600 МБ RAM) — требует Docker и Python-образ; нам это нежелательно как обязательная зависимость.

### Варианты движка (локально, без облака)

| Вариант | Как встроить | Плюсы | Минусы |
|---|---|---|---|
| **LibreTranslate** (AGPL-3.0, CTranslate2/Argos, Python) | Отдельный сервер `127.0.0.1:5000`, приложение обращается по HTTP `POST /translate` (`q, source, target, format`) + `GET /languages` | Готовый REST и веб-UI; ru/en/zh-модели; язык `auto`; можно поставить как сервис/через Docker; протокол простой | Нужен Python 3.11+/Docker вне приложения; модели tiny-класса (zh→ru идёт **через английский**, ~71 МБ zh-en + 149/187 МБ en-ru), потолок качества «понять смысл», ~150 токенов на сегмент, ~500–700 МБ RAM; AGPL (при отдельном процессе — не вирус для нашего MIT-кода, но надо явно описать) |
| **Argos Translate** (MIT, Python-библиотека под LibreTranslate) | Встраивание `argostranslate` напрямую (subprocess/CLI) | Тот же движок без лишнего HTTP; MIT | Всё равно Python-зависимость; качество как у LT |
| **NLLB-200 distilled 600M int8** (Meta, CC-BY-NC 4.0, ~419 МБ энкодер + ~471 МБ декодер = ~0.9–1.1 ГБ) | ONNX Runtime (Node/native) или CTranslate2; в браузере — Transformers.js `Xenova/nllb-200-distilled-600M` | 200 языков, **прямая** пара `zho_Hans → rus_Cyrl` без английского прокси; один файл модели | Лицензия **NC** — только некоммерческое использование (наш проект MIT — юридическая несовместимость для поставки по умолчанию; только как опциональная скачиваемая модель с явным предупреждением); заметно тяжелее и медленнее на CPU |
| **OPUS-MT (Helsinki-NLP)** `opus-mt-zh-en` (77M) + `opus-mt-tc-big-en-zle` (en→рус, int8) | Marian/ONNX/CTranslate2 | Открытые лицензии (CC-BY), лёгкие, быстрые на CPU; **есть готовые int8 CTranslate2-сборки** | Прямой пары zh→ru нет (через en), качество на коротких фразах среднее |
| **Hy-MT3 (Tencent, Apache 2.0, ноябрь 2026)** 1.8B / 7B / 30B-A3B | Через **Ollama** (`localhost:11434`, у нас уже есть Local AI-клиент) или llama.cpp | Лучшее качество из локальных MT на 2026 для zh↔ru (102 языка, заявлено −43% ошибок к Hy-MT2), Apache 2.0, GGUF Q4_K_M 1.8B ≈ **1.35 ГБ**, контекст 8192; «fast-thinking» — быстрый ответ без CoT; уже есть Ollama-теги | Нужен установленный Ollama/llama.cpp + скачать ~1.4–2 ГБ (или 7B ~4–5 ГБ); не входит в установщик; чуть медленнее классического MT; вероятно, требует свежий llama.cpp |
| **TranslateGemma (Google, Gemma Terms, январь 2026)** 4B/12B/27B | Ollama/llama.cpp | 55 языков (zh/ru в списке), сильное качество (WMT24++), есть GGUF Q4_K_M 4B ≈ 2.5–3.3 ГБ | Лицензия Gemma (не OSI, но коммерческое использование разрешено с условиями); больше по размеру; 2K контекста на вызов |
| **Локальная LLM через собственный Local AI** | Уже есть `src/local-ai/localAiManager.ts` (`/v1/chat/completions`, Ollama-совместимо) | Ноль новых зависимостей: любой пользователь с Ollama/Qwen/DeepSeek локально может переводить сразу | Качество зависит от модели (не все хороши в MT и в соблюдении «переведи только текст»); скорость; нужно выделять промпт-обёртку и защищать от галлюцинаций/лишних пояснений |
| Google Translate gtx | Облако | Лучшее качество среди «бесплатных» | **Не облако** — не подходит; только как явный opt-in с предупреждением (как в DSH) |

### Рекомендуемая архитектура (многоуровневая, всё локально)

1. **Уровень 0 — «Local AI» как бесплатный бонус (без новых зависимостей).** Настройка «Переводчик»: движок **Ollama/Local AI**. Если у пользователя уже поднят Ollama (порт 11434) — использовать модель из списка (рекомендовать `Hy-MT3-1.8B`/`7B`, подтягивать по имени `hy-mt3`, `translategemma`, или любую чат-модель) с жёстким переводческим промптом и постобработкой (срезать «Вот перевод:», кавычки). Протокол OpenAI-совместимый уже поддержан в `local-ai`.
2. **Уровень 1 — LibreTranslate как внешний локальный сервис (простой адаптер).** Настройка «URL локального переводчика» (по умолчанию `http://127.0.0.1:5000`): приложение проверяет `GET /languages`, шлёт `POST /translate`. Ноль Python внутри — пользователь ставит LT сам (pip/Docker/готовый бинарник), как DSH. Дёшево по времени разработки, документируется как «движок MT для быстрых подписей и кнопок».
3. **Уровень 2 (позже, качество) — встроенный ONNX-раннтайм** (node-onnxruntime / Transformers.js в main или utility-процессе) с **закачиваемой** моделью (OPUS-MT-пара или Hy-MT3-1.8B GGUF через llama.cpp-биндинг). Модели не кладём в установщик (MIT-совместимость!), качаем по кнопке в настройках, показываем лицензию и размер. NLLB — только явным выбором с пометкой NC.

**Порядок внедрения:**
1. Модуль `src/translate/` (чистый TS): сегментация текста (абзацы/предложения, сохранение кода ```...``` и inline-кода), кэш переводов (LRU+диск, по хэшу текста+пары языков), нормализация ответа, детект языка (простая эвристика по доле CJK).
2. Движки: `LocalLlmTranslator` (через существующий `LocalAiManager`) и `LibreTranslateClient` (`POST /translate`, `GET /languages`, таймаут, ретраи), интерфейс `Translator { translate(texts, from, to) }`.
3. Встраивание в страницу (preload вкладки сайтов, по образцу `googleAuthPage.ts`):
   - **Перевод выделенного**: в нативном контекстном меню (`pageContextMenu.ts`) пункт «Перевести на русский» рядом с «Спросить у AI»; показывает перевод в модалке/плашке поверх страницы (Shadow DOM), с кнопкой «Копировать».
   - **Перевод ответов/чатов**: кнопка `[ RU ]`/пункт меню «Перевести сообщение» на блоке — читаем текст блока, сохраняя код-блоки, отправляем частями, рендерим перевод под оригиналом (или заменяем с переключателем «Оригинал/Перевод»).
   - **Словарь интерфейса** (как в DSH, по желанию): словарь zh/en→ru для частых кнопок китайских сервисов (Войти, Отправить, Настройки, Модель…), точечные оверрайды, `MutationObserver` с батчингом; по умолчанию выключено.
4. Настройки: выбор движка (`off`/`local-ai`/`libreTranslate`), URL LT, модель LLM, целевой язык (ru), авто-перевод ответов вкл/выкл; тумблер «переводить интерфейс сайтов».
5. Безопасность: переводы не уходят никуда, кроме `127.0.0.1`; никаких внешних запросов; кэш — в профиле приложения; лимит размера текста и таймауты; санитизация HTML при вставке перевода (только текст, не innerHTML).

**Что проверить перед стартом:** запросы к `http://127.0.0.1:5000` (и `11434`) должны идти мимо прокси/корректно с ним; CSP страниц не мешает нашему Shadow-DOM UI (preload изолирован); скорость перевода длинных ответов по частям и отмена при навигации.


### ONNX-рантайм вне приложения: результаты исследования (декабрь 2026)

Цель: локальный переводчик zh→ru «из коробки», без Docker/Python и без облака, с закачиваемыми моделями.

**Что проверено в песочнице (Node 22, Linux x64):**
- `onnxruntime-node@1.31.1` ставится за ~5 с, весит **294 МБ** распакованным и содержит бинарники **всех платформ сразу**: `linux/x64` 46 МБ (`libonnxruntime.so.1` 47 МБ + `onnxruntime_binding.node`), `linux/arm64` 25 МБ, `win32/x64` 66 МБ (`onnxruntime.dll` + `DirectML.dll` + `dxcompiler.dll`), `win32/arm64` 71 МБ, `darwin/arm64` 87 МБ. Из-за этого в установщик попадут ~250 МБ чужих платформ, если не вырезать лишние каталоги `bin/napi-v6/{linux,win32,darwin}/*` в electron-builder (`afterPack`) — для Windows-сборки оставлять только `win32/x64`, для Linux — только `linux/x64`.
- `onnxruntime-node` — N-API v6, **Electron rebuild не нужен** (N-API стабильный ABI; подтверждено внешним опытом: onnxruntime-node 1.30 загружается под Electron 44/45 без `@electron/rebuild`, с `npmRebuild: false`).
- `@huggingface/transformers@4.3.2` (Transformers.js v4): `transformers.node.cjs` — CJS-сборка, грузится через `require()`, значит **не конфликтует с electron-vite** (main собирается в CJS; electron-vite 6 по умолчанию внешнилизирует `dependencies`, `require("@huggingface/transformers")` останется в out/main/index.js). Внутри `requireFromHere("onnxruntime-node")` — обычный require, резолвится из `node_modules` приложения.
- Зависимости Transformers.js: `onnxruntime-node@1.30.0` (своя копия, 288 МБ), `onnxruntime-web@1.31.0-dev...` (141 МБ — не нужна в Node, но ставится), `sharp` (нужен только для картинок/аудио, но **импортируется на верхнем уровне** `transformers.node.mjs` строкой `import sharp from "sharp"` — при отсутствии упадёт; `sharp` тянет `@img/sharp-linux-x64` + `@img/sharp-libvips-linux-x64` 19 МБ), `@huggingface/tokenizers` (625 КБ, чистый JS/WASM), `@huggingface/jinja` (484 КБ). Итого `node_modules` после `npm i @huggingface/transformers` — **~776 МБ** (два экземпляра onnxruntime-node + onnxruntime-web + sharp). Хуже: `npm overrides` `{"@huggingface/transformers": {"onnxruntime-node": "$onnxruntime-node"}}` **не сработал** — npm всё равно поставил вложенный 1.30.0 и ругается ELSPROBLEMS. Чистый способ — не ставить Transformers.js целиком, а использовать **`onnxruntime-node` + `@huggingface/tokenizers` + `@huggingface/jinja` напрямую** (или `pnpm`/`npm dedupe` после установки, но это хрупко).
- `@huggingface/transformers` по умолчанию в Node: `device: "cpu"` (EP `cpu`), `supportedDevices` в Node — `["dml"(win) | "cuda"(linux x64) | "coreml"(darwin), "webgpu", "cpu"]`; `env.backends.onnx.executionProviders` по умолчанию `['cpu']`; `env.localModelPath` и `env.cacheDir` выставляются программно, `env.allowRemoteModels = false` отключает сеть (модель должна лежать на диске).
- `onnxruntime-node` 1.31.1 **сам блокирует event loop** на `session.run()` (известный issue microsoft/onnxruntime#19611: «настоящего async run нет»; CPU-инференс выполняется синхронно на нативном threadpool внутри V8-вызова). Для Electron main это значит: **инференс нужно выносить в `utilityProcess`** (Node-процесс Electron, без GUI) — main шлёт IPC `translate`, процесс отвечает; при зависании/падении модели main не встаёт и приложение не умирает. В `utilityProcess` доступен `require("onnxruntime-node")` (обычный Node, ESM/CJS), модели — в `app.getPath("userData")/models/<id>`.
- `session.run()` + ручной цикл генерации — реально, но писать детокенизацию/beam search/семплинг руками не хочется: для seq2seq-моделей (Marian/OPUS-MT, NLLB) нужен только greedy-цикл encoder→decoder с KV-кэшем (это ~80 строк: `AutoTokenizer`, `encoder` один раз, затем `decoder_model_merged` в цикле с `past_key_values`), для decoder-only LLM (Hy-MT3) — тот же цикл + chat-шаблон из `tokenizer_config.json` (Jinja через `@huggingface/jinja`).
- **Лицензии/опыт сообщества:** NLLB-200 600M — CC-BY-NC (нельзя в MIT-продукт по умолчанию). Hy-MT3 — Apache 2.0 (1.8B, 7B, 30B-A3B; GGUF Q4 1.8B ≈ 1.35 ГБ; контекст 8192; «fast-thinking», без CoT). TranslateGemma 4B/12B/27B — Gemma Terms (коммерческое использование разрешено с условиями), 55 языков, WMT24++ сильный, но 2K контекста на вызов; на HF есть ONNX-конверсии (`onnx-community/translategemma-text-4b-it-ONNX`, int4-варианты). Argos/LibreTranslate — MIT/AGPL, модели tiny, zh→ru только через английский. OPUS-MT zh-en (77M) + en-ru (77M) — CC-BY, быстрые на CPU, но через английский; прямой `opus-mt-zh-ru` в официальном OPUS-MT отсутствует (есть сторонние обученные `Hosstia/opus-mt-zh-ru`, Apache-2.0, пока только MNN-веса, ONNX нет).
- **Ограничения CPU-EP для LLM-моделей:** q4f16-графы (MatMulNBits с fp16-скейлами + GroupQueryAttention) на CPU у ONNX Runtime работают, но медленно; сообщество фиксирует падения/артефакты q4f16 на CPU у мелких моделей (transformers.js#1567: «q4f16 is a known limitation in ONNXRuntime when running q4f16 on CPU»), а ONNX Runtime 1.31.1 имеет регрессию CPU MatMulNBits accuracy_level=4 для fp16 (issue #34216: возвращает нули на fp16-активациях). Вывод: для CPU-пути надёжнее **int8/q8-модели seq2seq** (OPUS-MT, NLLB) или **q4 int8-activation** без fp16; для Hy-MT3 — ориентироваться на запуск через Ollama/llama.cpp или GPU (DML/CUDA/WebGPU), а не на CPU-ONNX.
- **MTranServer (xxnuo, Apache-2.0, ~4.8k★)** — готовый локальный сервер перевода: C++ движок + ONNX, модели Firefox NMT (по направлениям, ~50 мс/запрос на CPU) и **Hy-MT3 1.8B в ONNX Q4/FP16 (~969 МБ)** с автоматической загрузкой и SHA-256; интерфейсы `/translate`, `/translate/batch`, `/languages`, `/detect`, OpenAI-совместимый `/v1/models` (`fast` = NMT, `balanced` = Hy-MT3 1.8B, `accurate` = Hy-MT3 30B-A3B), порт 8989; есть готовые сборки под Win/Linux/macOS (202 МБ exe, 180 МБ AppImage), npm-пакет `mtranserver` (npx) и Docker. Это **готовый внешний процесс**, который можно рекомендовать как «локальный сервер перевода» наравне с LibreTranslate — наш адаптер тогда один: POST `/translate` JSON `{from, to, text}` → `{result}`. Встраивать сам движок MTranServer в приложение не нужно (C++/Node-сервер, Apache-2.0, но тянет 100–200 МБ бинарников и свои модели).
- **Модели под Transformers.js (проверено по HF API):**
  - `Xenova/opus-mt-zh-en`: `encoder_model_quantized.onnx` 53 МБ + `decoder_model_merged_quantized.onnx` 60 МБ + tokenizer (6 МБ) ≈ **119 МБ**; `Xenova/opus-mt-en-ru`: encoder 51 МБ + decoder 59 МБ ≈ **110 МБ**; итого пара zh→ru через en ≈ **230 МБ** диска, int8, Marian — CPU-дружелюбно.
  - `konstbet/Hy-MT3-1.8B-ONNX` (Apache-2.0): только `onnx/model_q4f16.onnx` + `.onnx_data` 1.07 ГБ (плюс tokenizer 9.5 МБ), заявлен WebGPU; CPU-вариант — `skywood/realtrans-hy-mt3-1.8b-onnx-cpu` (int4, 1.25 ГБ, формат ONNX Runtime **GenAI**, не чистый ORT; npm-пакета `onnxruntime-genai` в реестре нет — только Python/C++/Unity) и `onnx-community/HY-MT1.5-1.8B-ONNX` (q4 1.4 ГБ + q4f16 1.23 ГБ, старый 1.5). `noxymon/Hy-MT3-7B-ONNX` q4f16 ~4.3 ГБ.
  - `ONNX` для NLLB-600M int8: encoder 415 МБ + decoder 729 МБ (2 файла) — тяжело и NC-лицензия.

**Итоговая рекомендация по «встроенному ONNX»:**
1. **Не тащить `@huggingface/transformers` в зависимости приложения** — 776 МБ node_modules и лишние 400+ МБ в установщике. Вместо этого: `onnxruntime-node` (294 МБ, из которых оставить только свою платформу → ~46–66 МБ) + `@huggingface/tokenizers` + `@huggingface/jinja` (~1 МБ). Свой минимальный цикл генерации (greedy, KV-кэш) на ~150–200 строк TS — он же даёт контроль над таймаутами, отменой и стримингом.
2. **Первый ONNX-движок: OPUS-MT int8 (zh→en→ru, ~230 МБ, CC-BY, Marian)** — быстрый на CPU, простой seq2seq, предсказуемое качество «понять смысл»; качается двумя архивами по кнопке в настройках, SHA-256 проверяем. Он закрывает 90% сценария «китайский интерфейс/ответ → русский» без GPU.
3. **Качественный движок для тех, у кого есть GPU/сильный CPU:** Hy-MT3-1.8B — но через **Ollama/llama.cpp** (уже поддержано Local AI) или через **MTranServer** как внешний локальный сервис (его `/translate` тривиален), а не через ONNX на CPU в main-процессе. Если хочется именно ONNX в приложении — рассматривать только q4 без fp16 для CPU (напр. jiangzhuo9357 q4 1.25 ГБ) после бенчмарка на целевом железе и с оговоркой по регрессии ORT 1.31.1.
4. **Запуск**: `utilityProcess.fork` (Electron) с `onnxruntime-node`; IPC: `load(modelId)`, `translate({text, from, to})`, `cancel()`, `status()`. Модели в `userData/models/<id>/{encoder,decoder,tokenizer}`, скачивание — отдельным модулем (fetch с прогрессом, докачка, проверка SHA-256), без телеметрии.
5. **Упаковка**: electron-builder `asarUnpack: ["**/node_modules/onnxruntime-node/**"]`, `npmRebuild: false`; `afterPack`-хук вырезает `bin/napi-v6/{linux,win32,darwin}` не для целевой платформы и `DirectML.dll`/`dxcompiler.dll`, если не используется DML; в `.npmrc` проекта — `onnxruntime-node-install=skip` (не тянуть CUDA/TensorRT 260 МБ на Linux), либо `*install=skip`. Проверка: в CI `require("onnxruntime-node")` под упакованным Electron (`ELECTRON_RUN_AS_NODE=1`) и прогон крошечного ONNX-графа (Add) — как в примере из practice (Stoltembergg/modus PR #259).
6. **Осторожно с Windows-зависимостями**: `onnxruntime.dll` требует VC++ 2015–2022 Redistributable (`MSVCP140.dll`, `VCRUNTIME140_1.dll`); на чистой Windows без него загрузка упадёт — либо ship этих DLL через electron-builder, либо graceful fallback на внешний движок с понятным сообщением.

**Что осталось проверить на живом железе (в песочнице нет Electron и доступа к Hugging Face):** реальный запуск OPUS-MT int8 через `onnxruntime-node` (скорость на CPU, качество zh→ru), загрузка `onnxruntime-node` внутри упакованного Electron на Windows и Linux, расход памяти (~300–500 МБ на OPUS-MT, ~1.5–2.5 ГБ на Hy-MT3-1.8B q4), поведение при отмене.

## Идеи на потом (без привязки к версии)

- Автоматическое архивирование переписки, SQLite-архив, дедупликация сообщений.
- Экспорт/извлечение вложений.
- Интеграция Dockhand, удалённый мониторинг AMD MI50/GPU.
- Единый API-менеджмент облачных моделей.
- Редактор словаря перевода интерфейса с инспектором (Alt+Click), как в `dsh-russian-lang`.
