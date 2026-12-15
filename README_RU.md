# AIHub Studio — Windows 10/11 x64 (Alpha 0.1.12)

Кроссплатформенная desktop-оболочка для облачных AI-сайтов и локальных OpenAI-совместимых моделей. Приложение построено на Electron + встроенный Chromium + React + TypeScript — тот же код, что и в Linux-версии.

## Статус
Это ранний прототип (alpha). Полноценный редактор кода, встроенный терминал, менеджер проектов и собственный Docker API-клиент пока не реализованы.

## Возможности
- Каталог из 49 AI-провайдеров (seed v6), категории со сворачиванием, поиск и избранное; малоизвестные китайские сервисы вынесены в отдельную категорию «Chinese services».
- Автообновление каталога из GitHub-списков `zebbern/no-cost-ai` и `mnfst/awesome-free-llm-apis` (раз в сутки при запуске) и кнопка «Обновить каталог» в настройках.
- Описание, лимиты, регион, API endpoint и список моделей у провайдеров.
- Безрамочное окно с собственной строкой заголовка, изменяемая ширина и сворачивание боковой панели, вкладки в настройках.
- Проверка доступности сервисов через Chromium-сессию и proxy; междоменные редиректы помечаются как «защита / вход».
- Отключение TLS ECH переменной окружения `AIHUB_DISABLE_TLS_ECH=1`.

## Архитектура
- Общее приложение: Electron + Chromium + React + TypeScript (каталог `src/`).
- Облачные AI-сайты открываются вкладками в едином рабочем пространстве с постоянным профилем Chromium и cookies.
- Локальные модели подключаются через OpenAI-совместимые `/v1/models` и `/v1/chat/completions`.
- Linux-сервер с GPU: отдельный FastAPI-агент телеметрии AMD ROCm (каталог `agent/`).
- Адреса серверов задаются локально в настройках. Приватные DNS-имена, IP и порты в репозитории не публикуются.

## Хранилище данных Windows
- Конфигурация приложения: `%APPDATA%\AIHubStudio`.
- Данные браузера: `%LOCALAPPDATA%\AIHubStudio\Data`.
- Логи: `%LOCALAPPDATA%\AIHubStudio\Logs`.

## Сборка Windows-установщика
Сборка унифицирована с Linux и выполняется через electron-builder — отдельный WiX/MSI-тулчейн больше не используется.

- Локально (из исходников нужен Node.js 24.x):
  ```bash
  npm install
  npm run package:win
  ```
  Установщик появится в `release/AIHubStudio-Setup-<version>-win-x64.exe` (формат NSIS).
  Для распакованного приложения без установщика: `npm run package:win:dir` → `release/win-unpacked/`.
- В CI: GitHub Actions → workflow **Build Windows x64**. Он прогоняет audit, unit-тесты, typecheck, Electron-сборку и Chromium smoke-тест, затем собирает установщик и публикует artifact `AIHub-Studio-Windows-x64-...`.
- Linux-пакет (`release/linux-unpacked`) собирается скриптом `npm run package:linux` и workflow **Linux CI** (artifact `AIHub-Studio-Linux-x64-...`).

## Релизы
Релиз публикуется тегом `v*` (например `v0.1.12`):

```bash
git tag v0.1.12
git push origin v0.1.12
```

Тег запускает workflow **Release**: он создаёт (или обновляет) GitHub pre-release с текстом из `ALPHA-RELEASE-NOTES.md`, параллельно собирает Windows NSIS-установщик и Linux-бандл, проверяет их и прикрепляет к релизу:
- `AIHubStudio-Setup-0.1.12-win-x64.exe` — установщик Windows 10/11 x64;
- `AIHubStudio-0.1.12-linux-x64.tar.gz` — распакованный Linux-бандл.

Также workflow можно запустить вручную: **Actions → Release → Run workflow** (тег по умолчанию — `v<версия из package.json>`).

## Кроссплатформенность и две сборки
Проект кроссплатформенный, поддерживаются обе линии приложения и они синхронизируются по функциональности:
- **Общее корневое приложение** (`src/`, `tests/`, `package.json`) — код для Windows-установщика и Linux-бандла; пути в Linux соответствуют XDG.
- **Самостоятельный Linux-проект** (`linux/`) — Linux/Arch-редакция со своим `package.json` (`aihub-studio-linux`), своим `package-lock.json` и Arch/CachyOS-упаковкой (`linux/packaging/arch/PKGBUILD`). Его `src/` и `tests/` повторяют корневые и отдельно проверяются в workflow **Linux CI**.

При добавлении функции обновляйте и `src/`, и `linux/src/` (и соответствующие тесты), чтобы обе сборки оставались одинаковыми по возможностям.

## Настройка серверов
Во вкладке **Настройки** задаются протокол, DNS/IP и порт отдельно для:
- Dockhand;
- Open WebUI;
- GPU-мониторинга (Linux ROCm Agent).

Для GPU Agent также задаётся Bearer Token. Не коммитьте локальный файл настроек, токены и пароли.

## Безопасность
GPU Agent должен быть доступен только по доверенной локальной сети или VPN. Не публикуйте его и Docker API напрямую в интернет.

## Linux ROCm Agent

```bash
cd agent
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export GPU_AGENT_TOKEN='replace-with-a-long-random-secret'
uvicorn server:app --host 0.0.0.0 --port 8765
```

Ограничьте доступ к порту агента правилами firewall.
