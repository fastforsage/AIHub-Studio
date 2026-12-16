# AIHub Studio Linux — архитектура

## Принцип разделения
Приложение делится на Electron Main, Preload, React Renderer, Browser Manager, Local AI Manager и Configuration Manager. Веб-контент не получает Node.js API.

## Компоненты

### Electron Main
Жизненный цикл приложения, окна, файловые пути XDG, управление сессиями, безопасные IPC-операции.

### Preload
Минимальный bridge через contextBridge. Экспортирует только явно разрешённые методы. Не предоставляет произвольные файловые, shell или Node.js API.

### React Renderer
Sidebar, категории, каталог, формы Add / Change / Del, вкладки, рабочая область и настройки.

### Browser Manager
Chromium-вкладки через WebContentsView, изолированные persistent session partitions, навигация и cookies/site storage. Каждый Cloud Site получает собственный профиль; вкладки одного provider используют один профиль.

Глобальный proxy хранится отдельно в browser-settings.json и применяется ко всем существующим и новым профилям. Пустое значение включает системный proxy mode. Поддерживаются HTTP, HTTPS, SOCKS4 и SOCKS5 без встроенных credentials.

### Local AI Manager
OpenAI-compatible HTTP client в Electron Main Process. Выполняет GET /v1/models для обнаружения моделей и POST /v1/chat/completions для запроса ответа. Renderer получает только типизированные IPC-команды. Временная история локального чата хранится в React state и не записывается на диск.

### Configuration Manager
Постоянные настройки категорий и подключений в catalog.json, browser proxy в browser-settings.json. Обе конфигурации хранятся атомарно с правами владельца и отдельно от временной истории локального чата.

## Модель каталога
Общий базовый Provider:
- id;
- name;
- type: website или local-api;
- categoryIds;
- favorite;
- enabled;
- description, limits, regionTag, apiBaseUrl, modelDetails, catalogSource, sourceUrl, lastVerified (метаданные провайдера, заполняются для встроенных сервисов и при синхронизации с GitHub).

Website Provider содержит URL и profileId.

Local API Provider содержит API type, host, port, обнаруженные модели и выбранную модель.

Seed-версия каталога — 8 (54 встроенных веб-провайдера). Категории имеют русские отображаемые названия при неизменных идентификаторах (`chatbot`, `writing-helper`, `api-providers`, `cn-services` и др.); при переходе 7→8 нетронутые английские названия встроенных категорий переводятся на русский, а пользовательские переименования сохраняются. Seed 7 обновил факты о сервисах (стоимость, лимиты, регистрация), seed 8 добавил пять сервисов для «Помощника для текста» (DeepL Write, LanguageTool, QuillBot, Wordtune, Grammarly). Удалённые пользователем провайдеры не восстанавливаются. Store восстанавливает недостающие встроенные категории из частичных файлов каталога и удаляет устаревшую псевдо-категорию `ru-cn-direct`.

### CatalogUpdater
Автоматически синхронизирует каталог из `zebbern/no-cost-ai` (README) и `mnfst/awesome-free-llm-apis` (data.json) не чаще раза в сутки при запуске через Chromium-сессию и настроенный proxy. Ручной запуск — IPC `catalog:sync` (кнопка «Обновить каталог» в настройках). Пользовательские записи и выбор пользователя не перезаписываются.

### Window IPC
Безрамочное окно (`frame: false`) с собственной строкой заголовка: `window:minimize`, `window:toggle-maximize`, `window:close`, `window:is-maximized` и событие `window:maximized-changed`.

## Данные и XDG
- Конфигурация: XDG_CONFIG_HOME/AIHubStudio (по умолчанию ~/.config/AIHubStudio).
- Данные/профили: XDG_DATA_HOME/AIHubStudio (по умолчанию ~/.local/share/AIHubStudio).
- Состояние и журналы: XDG_STATE_HOME/AIHubStudio (по умолчанию ~/.local/state/AIHubStudio).

## Безопасность
- contextIsolation: true.
- nodeIntegration: false.
- sandbox: true.
- webSecurity: true.
- Только разрешённый preload bridge.
- IPC валидируется в Main.
- Не хранить секреты в логах.
- Внешний веб-контент не считается доверенным.

## Packaging

Нативный Arch-пакет создаётся electron-builder pacman target. CI ставит пакет в чистый Arch Linux container и проверяет pacman metadata, desktop entry и приложение. Pacman target upstream отмечен как beta, поэтому требуется проверка на целевой CachyOS.

## Отложенные подсистемы
Capture Engine, извлечение сообщений, нормализация, архив переписок, дедупликация, Dockhand и GPU мониторинг не входят в текущую реализацию. Текущие компоненты не должны требовать их наличия.
