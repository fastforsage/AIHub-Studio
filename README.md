# AIHub Studio

Cross-platform desktop workspace for cloud AI websites and local OpenAI-compatible models. The shared application is Electron + bundled Chromium + React + TypeScript.

> **Alpha 0.1.12:** This is an early test release. Expect bugs and provider-specific incompatibilities. See the [Russian documentation](docs/README.ru.md), [English documentation](docs/README.en.md), and [Alpha release notes](ALPHA-RELEASE-NOTES.md).

## Download

**[Download AIHub Studio 0.1.12 (Alpha) — Windows 10/11 x64](https://github.com/fastforsage/AIHub-Studio/releases/tag/v0.1.12)** · [Linux x64 bundle](https://github.com/fastforsage/AIHub-Studio/releases/tag/v0.1.12)

The GitHub Release provides:

- Windows 10/11 x64 installer (NSIS): `AIHubStudio-Setup-0.1.12-win-x64.exe`
- Linux x64 bundle: `AIHubStudio-0.1.12-linux-x64.tar.gz`

Previous releases: [AIHub Studio 0.1.10-alpha.1](https://github.com/fastforsage/AIHub-Studio/releases/tag/AIHubStudio-Setup-x64).

## Documentation

- [Документация на русском](docs/README.ru.md)
- [Documentation in English](docs/README.en.md)
- [Alpha release notes](ALPHA-RELEASE-NOTES.md)

## UI and functionality

- Persistent left AI catalog with collapsible categories, search and Favorites (49 built-in providers at seed version 6, including a dedicated Chinese services category).
- GitHub catalog auto-sync (daily) from `zebbern/no-cost-ai` and `mnfst/awesome-free-llm-apis`, plus a manual "Refresh catalog" button in Settings.
- Per-provider metadata: description, limits, region, API base URL and model details.
- Add / Change / Del actions for categories and providers directly in the sidebar.
- Cloud AI websites open as tabs in one shared workspace, with persistent Chromium profile and cookies.
- Local AI connections use OpenAI-compatible `/v1/models` discovery and `/v1/chat/completions`.
- Configurable HTTP, HTTPS, SOCKS4 and SOCKS5 proxy.
- Frameless window with a custom title bar, resizable/collapsible sidebar and tabbed Settings workspace.
- Diagnostics and log viewer; TLS ECH opt-out via `AIHUB_DISABLE_TLS_ECH=1`.
- Secure renderer isolation and validated IPC bridge.

## Windows 10/11 x64

The Windows build uses the same UI and Electron/Chromium runtime as Linux. App configuration is stored under `%APPDATA%\AIHubStudio`; browser data under `%LOCALAPPDATA%\AIHubStudio\Data`; logs under `%LOCALAPPDATA%\AIHubStudio\Logs`.

GitHub Actions workflow **Build Windows x64** mirrors the Linux CI (**Linux CI**): it runs unit tests, TypeScript checks, the Electron build and the Chromium smoke test, then packages a Windows x64 installer with electron-builder (NSIS). The Linux CI workflow also builds the shared Linux bundle and runs tests, typecheck and build for the standalone `linux/` project.

## Releases

Pushing a `v*` tag (for example `v0.1.12`) runs the **Release** workflow: it creates (or updates) the GitHub pre-release from `ALPHA-RELEASE-NOTES.md`, builds the Windows NSIS installer and the Linux x64 bundle in parallel, verifies them, and uploads both as release assets. The tag can also be dispatched manually via **Actions → Release → Run workflow**.

## Linux

AIHub Studio is a cross-platform project; both application lines are maintained and kept in sync:

- **Shared root application (`src/`, `tests/`)** — the cross-platform codebase used for the Windows installer and for the Linux bundle (`npm run package:linux`, CI artifact `AIHub-Studio-Linux-x64-...`). Linux paths follow XDG directories.
- **Standalone Linux project (`linux/`)** — the Linux/Arch edition with its own `package.json` (`aihub-studio-linux`), lockfile and Arch/CachyOS packaging (`linux/packaging/arch/PKGBUILD`). Its `src/` and `tests/` mirror the root application and are verified by the **Linux CI** workflow in a separate job.

When adding a feature, update both `src/` and `linux/src/` (and the matching tests) so the two builds keep the same functionality.

## Scope notes

The current alpha does not include automatic conversation capture/archive, SQLite chat history, attachment extraction/export, Dockhand integration or remote GPU telemetry.
## License

This project is distributed under the [MIT License](LICENSE). Third-party dependencies and provider trademarks remain subject to their respective licenses and terms.

---

## Отказ от ответственности / Disclaimer

**Русский.** AIHub Studio — независимое стороннее приложение; оно не является официальным продуктом, представителем или партнёром перечисленных AI-провайдеров, если прямо не указано обратное. Все названия и товарные знаки принадлежат их правообладателям.

Пользователь самостоятельно отвечает за законность доступа к сайтам и API сторонних AI-провайдеров, а также за сбор, просмотр, копирование, хранение, экспорт, передачу и дальнейшую обработку любых полученных данных. Пользователь обязан соблюдать условия использования каждого провайдера и применимое законодательство, получить необходимые разрешения, согласия и иные правовые основания, а также не обходить технические ограничения, лимиты запросов и средства защиты. Пользователь несёт ответственность за безопасность своих учётных записей, cookies, токенов, локального профиля браузера и резервных копий.

Разработчики не контролируют сторонние сервисы, их доступность, ответы, политики, изменения интерфейсов, блокировки учётных записей или решения об ограничении доступа. Программа предоставляется «КАК ЕСТЬ» и «ПО МЕРЕ ДОСТУПНОСТИ», без гарантий бесперебойной работы или совместимости с конкретным провайдером. В максимально допустимой законом степени разработчики не отвечают за действия пользователя при работе со сторонними сервисами, нарушения пользователем правил провайдеров и неправомерный сбор или обработку данных пользователем. Ничто здесь не исключает ответственность или права, которые не могут быть ограничены законом. Этот текст не является юридической консультацией.

**English.** AIHub Studio is an independent third-party application. It is not an official product, representative, or partner of any listed AI provider unless expressly stated. All provider names and trademarks belong to their respective owners.

The user is solely responsible for ensuring that access to third-party AI provider websites and APIs, and the collection, viewing, copying, storage, export, disclosure, and further processing of any data obtained from them, are lawful. The user must comply with each provider's terms and applicable laws, obtain all required permissions, consents, and other lawful bases, and must not circumvent technical restrictions, rate limits, or security controls. The user is responsible for securing their accounts, cookies, tokens, local browser profile, and backups.

The developers do not control third-party services, their availability, responses, policies, interface changes, account suspensions, or access decisions. The software is provided **“AS IS” and “AS AVAILABLE”**, without warranties of uninterrupted operation or compatibility with any particular provider. To the maximum extent permitted by law, the developers disclaim liability for the user's conduct when using third-party services, the user's violations of provider terms, and unlawful data collection or processing by the user. Nothing in this notice excludes liability or rights that cannot legally be excluded or limited. This notice is not legal advice.
