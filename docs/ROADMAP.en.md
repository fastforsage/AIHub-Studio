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


### Embedded ONNX runtime: research findings (December 2026)

Goal: a local zh→ru translator "out of the box", without Docker/Python or cloud, with downloadable models.

**Measured in the sandbox (Node 22, Linux x64):**
- `onnxruntime-node@1.31.1` installs in ~5 s and weighs **294 MB** unpacked, shipping binaries for **all platforms at once**: `linux/x64` 46 MB (`libonnxruntime.so.1` 47 MB + `onnxruntime_binding.node`), `linux/arm64` 25 MB, `win32/x64` 66 MB (`onnxruntime.dll` + `DirectML.dll` + `dxcompiler.dll`), `win32/arm64` 71 MB, `darwin/arm64` 87 MB. Unless stripped in electron-builder (`afterPack`), ~250 MB of foreign-platform binaries would ship in each installer — keep only `win32/x64` for the Windows build and `linux/x64` for Linux.
- `onnxruntime-node` is N-API v6: **no Electron rebuild needed** (stable ABI; external evidence: onnxruntime-node 1.30 loads under packaged Electron 44/45 with `npmRebuild: false`).
- `@huggingface/transformers@4.3.2` (Transformers.js v4): `transformers.node.cjs` is a CJS build that loads with `require()`, so it does not clash with electron-vite (main is CJS; electron-vite 6 externalizes `dependencies` by default, so `require("@huggingface/transformers")` stays in out/main/index.js). Internally it calls `requireFromHere("onnxruntime-node")`.
- Transformers.js dependencies: its own `onnxruntime-node@1.30.0` (288 MB), `onnxruntime-web@1.31.0-dev...` (141 MB, unused in Node but installed), `sharp` (needed only for images/audio, yet **imported at the top level** of `transformers.node.mjs` — `import sharp from "sharp"`; pulls `@img/sharp-linux-x64` + libvips 19 MB), `@huggingface/tokenizers` (625 KB pure JS/WASM), `@huggingface/jinja` (484 KB). Total `node_modules` after `npm i @huggingface/transformers` — **~776 MB** (two onnxruntime-node copies + onnxruntime-web + sharp). Worse: `npm overrides` `{"@huggingface/transformers": {"onnxruntime-node": "$onnxruntime-node"}}` **did not work** — npm still installed a nested 1.30.0. The clean path is **not** to install Transformers.js at all, but use **`onnxruntime-node` + `@huggingface/tokenizers` + `@huggingface/jinja` directly**.
- Defaults in Node: `device: "cpu"` (EP `cpu`); `supportedDevices` in Node = `["dml"(win) | "cuda"(linux x64) | "coreml"(darwin), "webgpu", "cpu"]`; `env.localModelPath` and `env.cacheDir` are settable, `env.allowRemoteModels = false` disables the network (model must be on disk).
- `onnxruntime-node` 1.31.1 **blocks the event loop** in `session.run()` (known issue microsoft/onnxruntime#19611: no true async run; CPU inference runs synchronously on a native thread pool inside the V8 call). For Electron main this means: **run inference in a `utilityProcess`** (GUI-less Node process); main talks to it over IPC (`translate`), so a hung/crashed model cannot freeze or kill the app. `utilityProcess` can `require("onnxruntime-node")`; models live in `app.getPath("userData")/models/<id>`.
- Writing the generation loop by hand is feasible: for seq2seq (Marian/OPUS-MT, NLLB) it's encoder once + greedy decoder loop with KV cache (~80 lines: `AutoTokenizer`, `decoder_model_merged`, `past_key_values`); for decoder-only LLM (Hy-MT3) the same loop plus the chat template from `tokenizer_config.json` (Jinja via `@huggingface/jinja`).
- **Licences / community evidence:** NLLB-200 600M — CC-BY-NC (not usable by default in an MIT product). Hy-MT3 — Apache 2.0 (1.8B/7B/30B-A3B; GGUF Q4 1.8B ≈ 1.35 GB; 8192 context; "fast-thinking", no CoT). TranslateGemma 4B/12B/27B — Gemma Terms (commercial use allowed with conditions), 55 languages, strong WMT24++ results, 2K context per call; ONNX conversions exist (`onnx-community/translategemma-text-4b-it-ONNX`, int4 variants). Argos/LibreTranslate — MIT/AGPL, tiny models, zh→ru pivots via English. OPUS-MT zh-en (77M) + en-ru (77M) — CC-BY, fast on CPU, pivots via English; an official direct `opus-mt-zh-ru` does not exist (third-party `Hosstia/opus-mt-zh-ru`, Apache-2.0, ships only MNN weights so far).
- **CPU-EP caveats for LLM models:** q4f16 graphs (MatMulNBits with fp16 scales + GroupQueryAttention) do run on CPU but slowly; the community reports q4f16-on-CPU failures for small models (transformers.js#1567: "q4f16 is a known limitation in ONNXRuntime when running q4f16 on CPU"), and ONNX Runtime 1.31.1 has a CPU MatMulNBits accuracy_level=4 regression for fp16 (issue #34216: returns zeros). Conclusion: for a CPU path prefer **int8/q8 seq2seq** (OPUS-MT, NLLB) or q4 with int8 activations; for Hy-MT3 rely on Ollama/llama.cpp or a GPU EP (DML/CUDA/WebGPU).
- **MTranServer (xxnuo, Apache-2.0, ~4.8k★)** — a ready local translation server: C++ engine + ONNX, Firefox NMT models per direction (~50 ms/request on CPU) and **Hy-MT3 1.8B as ONNX Q4/FP16 (~969 MB)** with auto-download and SHA-256; endpoints `/translate`, `/translate/batch`, `/languages`, `/detect`, OpenAI-compatible `/v1/models` (`fast` = NMT, `balanced` = Hy-MT3 1.8B, `accurate` = Hy-MT3 30B-A3B), port 8989; prebuilt Win/Linux/macOS binaries (202 MB exe, 180 MB AppImage), npm package `mtranserver` (`npx`) and Docker. It can be recommended as an external local translation server on par with LibreTranslate; our adapter stays trivial: POST `/translate` `{from,to,text}` → `{result}`. Embedding MTranServer itself is unnecessary (C++/Node server, 100–200 MB binaries + its own models).
- **Transformers.js-ready models (HF API):**
  - `Xenova/opus-mt-zh-en`: `encoder_model_quantized.onnx` 53 MB + `decoder_model_merged_quantized.onnx` 60 MB + tokenizer 6 MB ≈ **119 MB**; `Xenova/opus-mt-en-ru`: encoder 51 MB + decoder 59 MB ≈ **110 MB**; the zh→en→ru pair ≈ **230 MB** on disk, int8 Marian, CPU-friendly.
  - `konstbet/Hy-MT3-1.8B-ONNX` (Apache-2.0): only `onnx/model_q4f16.onnx` + `.onnx_data` 1.07 GB + tokenizer 9.5 MB, advertised for WebGPU; CPU variant — `skywood/realtrans-hy-mt3-1.8b-onnx-cpu` (int4, 1.25 GB, ONNX Runtime **GenAI** format, not plain ORT; no `onnxruntime-genai` npm package exists), and `onnx-community/HY-MT1.5-1.8B-ONNX` (q4 1.4 GB + q4f16 1.23 GB, older 1.5). `noxymon/Hy-MT3-7B-ONNX` q4f16 ~4.3 GB.
  - NLLB-600M int8 ONNX: encoder 415 MB + decoder 729 MB — heavy and NC-licensed.

**Conclusion for "embedded ONNX":**
1. **Do not add `@huggingface/transformers` to app dependencies** — 776 MB of node_modules and 400+ MB extra in the installer. Instead: `onnxruntime-node` (294 MB, stripped to the target platform → ~46–66 MB) + `@huggingface/tokenizers` + `@huggingface/jinja` (~1 MB). Own minimal greedy generation loop with KV cache (~150–200 lines of TS) — also gives control over timeouts, cancellation and streaming.
2. **First ONNX engine: OPUS-MT int8 (zh→en→ru, ~230 MB, CC-BY, Marian)** — fast on CPU, simple seq2seq, predictable "get the gist" quality; downloaded as two archives by a settings button with SHA-256 verification. Covers most of "Chinese UI/reply → Russian" without a GPU.
3. **Quality engine for GPUs/strong CPUs:** Hy-MT3-1.8B via **Ollama/llama.cpp** (already supported by Local AI) or via **MTranServer** as an external local service — not via CPU ONNX inside main. If ONNX in-app is a must, consider only non-fp16 q4 for CPU (e.g. jiangzhuo9357 q4 1.25 GB) after benchmarking on target hardware, noting the ORT 1.31.1 regression.
4. **Runtime**: `utilityProcess.fork` (Electron) running `onnxruntime-node`; IPC: `load(modelId)`, `translate({text, from, to})`, `cancel()`, `status()`. Models in `userData/models/<id>/{encoder,decoder,tokenizer}`, download via a separate module (progress, resume, SHA-256), no telemetry.
5. **Packaging**: electron-builder `asarUnpack: ["**/node_modules/onnxruntime-node/**"]`, `npmRebuild: false`; an `afterPack` hook removes `bin/napi-v6/{linux,win32,darwin}` for non-target platforms and `DirectML.dll`/`dxcompiler.dll` when DML is unused; project `.npmrc` with `onnxruntime-node-install=skip` (avoid the 260 MB CUDA/TensorRT download on Linux). CI check: `require("onnxruntime-node")` under the packaged Electron (`ELECTRON_RUN_AS_NODE=1`) and a tiny Add-graph run.
6. **Windows dependency**: `onnxruntime.dll` imports VC++ 2015–2022 Redistributable (`MSVCP140.dll`, `VCRUNTIME140_1.dll`); on a clean Windows without it loading fails — either ship those DLLs via electron-builder or fall back gracefully to an external engine with a clear message.

**Still to verify on real hardware (no Electron and no Hugging Face access in the sandbox):** actual OPUS-MT int8 run through `onnxruntime-node` (CPU speed, zh→ru quality), loading `onnxruntime-node` inside the packaged Electron on Windows and Linux, memory use (~300–500 MB for OPUS-MT, ~1.5–2.5 GB for Hy-MT3-1.8B q4), cancellation behaviour.

## Later (unscheduled)

- Automatic conversation archiving, SQLite archive, message deduplication.
- Attachment extraction/export.
- Dockhand integration, remote AMD MI50/GPU monitoring.
- Unified cloud-model API management.
- UI dictionary editor with Alt+Click inspector (as in `dsh-russian-lang`).
