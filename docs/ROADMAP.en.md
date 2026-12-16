# AIHub Studio — Roadmap

A working list of ideas and tasks not yet shipped. Order is not a commitment; items are refined as feedback arrives. Done items move to release notes.

## 0.1.15 — candidates

### Force text selection and right-click (override) — deferred

**Request:** "force-enable text selection and the right-click menu on sites that block them".

**Why it is blocked today:**
- sites disable selection with CSS (`user-select: none`, often `!important`, `-webkit-user-select`, `pointer-events` overlays);
- sites suppress the context menu with `oncontextmenu="return false"`, `addEventListener("contextmenu", e => e.preventDefault())`, `selectstart`/`mousedown` handlers;
- when the page cancels `contextmenu` with `preventDefault()`, Chromium never asks Electron for the native menu and our `pageContextMenu` does not run.

**Planned implementation (researched, no code written yet):**
1. **CSS.** On each website tab's `dom-ready`, call `webContents.insertCSS(PAGE_OVERRIDE_CSS, { cssOrigin: "user" })` (Electron 45 supports user-origin CSS; user `!important` beats author `!important`). Rule: `* { user-select: text !important; -webkit-user-select: text !important; }`. Keep the returned key per tab so it can be removed; never touch the application renderer, only website `WebContentsView`s.
2. **Events.** Session preload `src/preload/pageOverride.ts` (third input in `electron.vite.config.ts`, same pattern as `googleAuthPage.ts`), registered via `registerPreloadScript({ id: "aihub-page-override", type: "frame", matches: ["http://*/*", "https://*/*"] })` in `configureSession`. In the capture phase on `window`, listen for `contextmenu` and `selectstart` and call `stopImmediatePropagation()` **without** `preventDefault()` — page handlers (including `oncontextmenu="return false"` and `preventDefault`) never run, while Chromium's own default action (opening the native menu, starting selection) still happens. Isolated world + document-start registration order beats page scripts. Do not stop `mousedown`/`mouseup`/`dragstart`, otherwise editors, drag & drop and focus break.
   - Verify in real Electron that the `context-menu` event still reaches main when the capture listener calls `stopImmediatePropagation()` (expected: yes).
3. **Menu.** `src/browser/pageContextMenu.ts` currently opens nothing for an empty right-click (no link, not editable, no selection). For the override add fallback items: Back, Forward, Reload, Select All (`contents.navigationHistory.canGoBack()/goBack()`, `reload()`, `selectAll()`), so a menu is always available.
4. **Setting and tests.** A settings toggle (default on) for conflicts with online editors; unit tests for `installPageEventGuard`/`neutralizePageEvent` (synthetic `Event` in Node), the CSS constant and preload registration; mirror to `linux/src`; optionally a smoke-test page with `user-select:none` and `oncontextmenu="return false"`.

**Risks:** sites where right-click is part of the UX (game canvases, online editors) may behave differently; the toggle covers that.

## 0.1.15 — translator for Chinese sites (research in progress)

See "Local translation" below for the `dsh-russian-lang` review, engine options and the recommended architecture.

## Local translation (Chinese sites)

**Why:** the catalog includes Chinese services (Doubao, Tencent Yuanbao, Qwen, Kimi, Z.ai/GLM, Kling, Hailuo, PixVerse, Vidu, CapCut, ModelScope and others) whose UI and replies are often Chinese-only.

### Notes from `dsh-russian-lang` (GooDAnDReaDY)

Repo: https://github.com/GooDAnDReaDY/dsh-russian-lang (MIT; a 100 % Russian localization plugin for DeepSeek Harness, not a standalone app).

Ideas worth reusing (not the code — it is bound to the DSH plugin system):
- **Dictionary instead of machine translation for UI**: hand-reviewed "source → translation" pairs, per-key overrides applied to the DOM immediately via `MutationObserver` (batched + debounced ~16–80 ms so LLM streaming is not slowed down).
- **What the DOM walker never touches**: `script/style/code/pre/textarea/input/select/kbd/samp`, `contenteditable`, `role="textbox"`, chat composer inputs, `[data-no-translate]`, and the user's active selection.
- **Translate assistant replies on demand** (not everything automatically): DSH has a `[ RU ↗ ]` button on an assistant turn that sends text to its own `/translate` backend and shows a separate block under the message, keeping fenced code intact.
- **Engines as a choice**: `off` → local (LibreTranslate) → LLM. The Google endpoint `translate.googleapis.com/translate_a/single?client=gtx` is unofficial and sends text to a third party; not acceptable as a default for us (explicit opt-in only).
- **Browser spellcheck**: `lang="ru-RU"`/spellcheck for Russian inputs.
- **Inspector / live overrides** (Alt+Click in DSH) — a good idea for a future dictionary editor, but not first priority.
- **LibreTranslate Docker container** (DSH runs `libretranslate/libretranslate:v1.5.3 --load-only en,ru,zh`, ~600 MB RAM) — requires Docker; we do not want that as a mandatory dependency.

### Engine options (local, no cloud)

| Option | Integration | Pros | Cons |
|---|---|---|---|
| **LibreTranslate** (AGPL-3.0, CTranslate2/Argos, Python) | Separate server on `127.0.0.1:5000`; app calls `POST /translate` (`q, source, target, format`) and `GET /languages` | Ready REST + web UI; ru/en/zh models; `auto` source; can run as a service or in Docker; trivial protocol | Needs Python 3.11+/Docker outside the app; tiny-tier models (zh→ru **pivots via English**, ~71 MB zh-en + 149/187 MB en-ru), "understand the gist" quality ceiling, ~150 tokens per chunk, ~500–700 MB RAM; AGPL (as a separate process it does not infect our MIT code, but must be documented) |
| **Argos Translate** (MIT, Python library under LibreTranslate) | Embed `argostranslate` directly (subprocess/CLI) | Same engine without HTTP; MIT | Still a Python dependency; same quality as LT |
| **NLLB-200 distilled 600M int8** (Meta, CC-BY-NC 4.0, ~419 MB encoder + ~471 MB decoder = ~0.9–1.1 GB) | ONNX Runtime (Node/native) or CTranslate2; in browser via Transformers.js `Xenova/nllb-200-distilled-600M` | 200 languages, **direct** `zho_Hans → rus_Cyrl` without English pivot; single model | **NC** licence — non-commercial only (incompatible with shipping in an MIT product by default; optional download with explicit notice at most); much heavier/slower on CPU |
| **OPUS-MT (Helsinki-NLP)** `opus-mt-zh-en` (77M) + `opus-mt-tc-big-en-zle` (en→ru, int8) | Marian/ONNX/CTranslate2 | Open licences (CC-BY), light and fast on CPU; prebuilt int8 CTranslate2 conversions exist | No direct zh→ru pair (via en); average quality on short phrases |
| **Hy-MT3 (Tencent, Apache 2.0, Nov 2026)** 1.8B / 7B / 30B-A3B | Via **Ollama** (`localhost:11434`, our existing Local AI client) or llama.cpp | Best local MT quality for zh↔ru as of 2026 (102 languages, claimed −43 % mistranslations vs Hy-MT2), Apache 2.0, Q4_K_M 1.8B ≈ **1.35 GB**, 8192-token context, "fast-thinking" (no CoT); Ollama tags available | Requires Ollama/llama.cpp plus ~1.4–2 GB download (7B ~4–5 GB); not bundled; slightly slower than classic MT; likely needs a recent llama.cpp |
| **TranslateGemma (Google, Gemma Terms, Jan 2026)** 4B/12B/27B | Ollama/llama.cpp | 55 languages (zh/ru included), strong quality (WMT24++), GGUF Q4_K_M 4B ≈ 2.5–3.3 GB | Gemma licence (not OSI, commercial use allowed with conditions); larger; 2K context per call |
| **Local LLM via our existing Local AI** | `src/local-ai/localAiManager.ts` already does `/v1/chat/completions` (Ollama-compatible) | Zero new dependencies: anyone with Ollama/Qwen/DeepSeek locally can translate right away | Quality depends on the model; speed; needs a strict translation prompt and output cleanup |
| Google Translate gtx | Cloud | Best free quality | **Not local** — explicit opt-in only (same caveat as DSH) |

### Recommended architecture (multi-tier, fully local)

1. **Tier 0 — Local AI as a free bonus (no new dependencies).** A "Translator" setting with engine **Ollama/Local AI**. If the user already runs Ollama (port 11434), use a model from the list (recommend `Hy-MT3-1.8B`/`7B`, discover tags like `hy-mt3`, `translategemma`, or any chat model) with a strict translation prompt and post-processing (strip "Here is the translation:", quotes). The OpenAI-compatible protocol is already supported in `local-ai`.
2. **Tier 1 — LibreTranslate as an external local service (simple adapter).** Setting "Local translator URL" (default `http://127.0.0.1:5000`): app checks `GET /languages`, posts to `POST /translate`. No Python inside — the user installs LT (pip/Docker/binary), as DSH does. Cheap to build, documented as "MT engine for quick labels and buttons".
3. **Tier 2 (later, quality) — bundled ONNX runtime** (node onnxruntime / Transformers.js in main or a utility process) with a **downloadable** model (an OPUS-MT pair or Hy-MT3-1.8B GGUF via llama.cpp bindings). Models are not shipped in the installer (licence/MIT compatibility), downloaded by a settings button with licence and size shown. NLLB only as an explicit NC-labelled choice.

**Implementation order:**
1. `src/translate/` module (pure TS): text segmentation (paragraphs/sentences, preserving fenced and inline code), translation cache (LRU + disk, keyed by text hash + language pair), response cleanup, simple language detection (CJK ratio heuristic).
2. Engines: `LocalLlmTranslator` (through the existing `LocalAiManager`) and `LibreTranslateClient` (`POST /translate`, `GET /languages`, timeout, retries), behind a `Translator { translate(texts, from, to) }` interface.
3. Page integration (website-tab preload, same pattern as `googleAuthPage.ts`):
   - **Translate selection**: a "Перевести на русский" item in the native context menu (`pageContextMenu.ts`) next to "Спросить у AI"; shows the translation in an overlay (Shadow DOM) with a Copy button.
   - **Translate replies/chats**: a `[ RU ]` button or menu item on a message block — collect the block text keeping code blocks, send in chunks, render the translation under the original (or replace with an Original/Translation toggle).
   - **UI dictionary** (DSH-style, optional): zh/en→ru entries for frequent buttons of Chinese services (Log in, Send, Settings, Model…), per-text overrides, batched `MutationObserver`; off by default.
4. Settings: engine choice (`off`/`local-ai`/`libreTranslate`), LT URL, LLM model, target language (ru), auto-translate replies on/off, "translate website UI" toggle.
5. Security: translations never leave `127.0.0.1`; no external requests; cache lives in the app profile; text size limits and timeouts; insert translations as plain text, never `innerHTML`.

**Check before starting:** `http://127.0.0.1:5000` (and `11434`) requests must bypass the proxy or work with it; page CSP must not break the Shadow-DOM overlay (it is injected from the isolated world); throughput and cancellation when navigating away mid-translation.

## Later (unscheduled)

- Automatic conversation archiving, SQLite archive, message deduplication.
- Attachment extraction/export.
- Dockhand integration, remote AMD MI50/GPU monitoring.
- Unified cloud-model API management.
- UI dictionary editor with Alt+Click inspector (as in `dsh-russian-lang`).
