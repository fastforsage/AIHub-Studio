import { CSSProperties, FormEvent, KeyboardEvent as ReactKeyboardEvent, MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import type {
  AddLocalApiInput,
  AddWebsiteInput,
  CatalogState,
  Provider,
  ProviderUpdate
} from "../../catalog/catalogModel";
import { BUILTIN_PROVIDER_DATA_VERIFIED, type ProviderAccessTier } from "../../catalog/providerFacts";
import { POPULAR_PROVIDER_IDS } from "../../catalog/catalogDefaults";
import type { BrowserManagerState } from "../../browser/browserTypes";
import { sessionFromBrowserState } from "../../browser/browserSession";
import type { LocalChatMessage } from "../../local-ai/localAiManager";
import { formatBuildLabel } from "../../shared/versionLabel";
import { buildWorkspaceTabs, planWorkspaceTabClose, type WorkspaceTab } from "../../shared/workspaceTabs";
import {
  getInitiallyExpandedCategories,
  rankProvidersForPalette,
  selectVisibleProviders,
  toggleExpandedCategory,
  type CatalogSortMode
} from "../../shared/catalogNavigation";
import { matchBrowserShortcut, type BrowserShortcutAction } from "../../shared/browserShortcuts";
import { isSecureAddress, resolveAddressInput } from "../../shared/browserAddress";
import type { DiagnosticsStatus, LogEntry, LogLevel, LoggingSettings } from "../../shared/diagnosticsApi";
import type { AvailabilityStatus, ServiceAvailabilityReport } from "../../shared/availabilityApi";
import type { CatalogSyncReport } from "../../shared/catalogApi";
import { ProviderBrandIcon, providerAccentColor } from "./components/ProviderBrandIcon";
import { Icon } from "./components/Icon";

type MenuTarget =
  | { kind: "root" }
  | { kind: "category"; id: string }
  | { kind: "provider"; id: string }
  | { kind: "workspace-tab"; key: string };

type ContextMenuState = { x: number; y: number; target: MenuTarget } | null;

type PaletteItem =
  | { kind: "provider"; key: string; provider: Provider }
  | { kind: "command"; key: string; label: string; hint: string; command: "catalog" | "settings" | "availability" };

type ModalState =
  | { kind: "category-add" }
  | { kind: "category-edit"; id: string }
  | { kind: "website-add"; categoryId?: string }
  | { kind: "local-add"; categoryId?: string }
  | { kind: "provider-edit"; id: string }
  | { kind: "provider-info"; id: string }
  | null;

const EMPTY_CATALOG: CatalogState = {
  version: 1,
  categories: [
    { id: "chatbot", name: "chatbot" },
    { id: "music-generator", name: "music generator" },
    { id: "voice-generator", name: "voice generator" },
    { id: "video-generator", name: "video generator" },
    { id: "writing-helper", name: "writing helper" },
    { id: "research-assistant", name: "research assistant" },
    { id: "presentation-maker", name: "presentation maker" },
    { id: "image-generator", name: "image generator" },
    { id: "many-in-one", name: "many in one" },
    { id: "api-providers", name: "API providers and aggregators" },
    { id: "search", name: "search" },
    { id: "cn-services", name: "Chinese services" },
    { id: "local-ai", name: "Local AI" }
  ],
  providers: []
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected application error";
}


function availabilityLabel(status: AvailabilityStatus): string {
  switch (status) {
    case "available": return "Доступен";
    case "slow": return "Медленно";
    case "protected": return "Защита / вход";
    case "regional-restriction": return "Региональное ограничение";
    case "unavailable": return "Недоступен";
  }
}

const ACCESS_TIER_LABELS: Record<ProviderAccessTier, string> = {
  free: "Бесплатно",
  freemium: "Есть бесплатно",
  trial: "Пробный доступ",
  paid: "Платно"
};

function accessTierLabel(tier: ProviderAccessTier | undefined): string {
  return tier ? ACCESS_TIER_LABELS[tier] : "Условия на сайте";
}

function providerHostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  }
}

function verifiedDateLabel(): string {
  const [year, month, day] = BUILTIN_PROVIDER_DATA_VERIFIED.split("-");
  return [day, month, year].join(".");
}

type ProviderInfoFieldKey = "pricing" | "limits" | "registration";

const PROVIDER_INFO_FIELDS: Array<{ key: ProviderInfoFieldKey; icon: "card" | "gauge" | "user"; label: string; get: (provider: Provider) => string | undefined }> = [
  { key: "pricing", icon: "card", label: "Стоимость", get: (provider) => provider.pricing ?? provider.limits },
  { key: "limits", icon: "gauge", label: "Лимиты", get: (provider) => provider.limits },
  { key: "registration", icon: "user", label: "Регистрация", get: (provider) => provider.registration }
];

function ProviderInfoCard({ provider }: { provider: Provider }) {
  return (
    <span className="provider-info-card">
      <span className="provider-info-head">
        <ProviderBrandIcon providerId={provider.id} name={provider.name} size="medium" />
        <span className="provider-info-title">
          <strong>{provider.name}</strong>
          <small>{provider.type === "website" ? providerHostLabel(provider.url) : provider.host + ":" + provider.port}</small>
        </span>
        <span className={"tier-badge tier-badge-" + (provider.accessTier ?? "unknown")}>{accessTierLabel(provider.accessTier)}</span>
      </span>
      {provider.description && <span className="provider-info-description">{provider.description}</span>}
      {provider.type === "website" && provider.modelDetails && provider.modelDetails.length > 0 && (
        <span className="provider-info-models">
          <strong>Модели</strong>
          {provider.modelDetails.map((model) => (
            <span className="provider-info-model" key={model.id}>
              <span>{model.name}</span>
              <small>{[model.context ? "Контекст " + model.context : "", model.maxOutput ? "Вывод " + model.maxOutput : "", model.modality ?? "", model.limits ?? ""].filter(Boolean).join(" · ")}</small>
            </span>
          ))}
        </span>
      )}
      <span className="provider-info-rows">
        {PROVIDER_INFO_FIELDS.map((field) => {
          const value = field.get(provider);
          if (!value) return null;
          return (
            <span className="provider-info-row" key={field.key}>
              <span className="provider-info-icon"><Icon name={field.icon} size={14} /></span>
              <span className="provider-info-row-text">
                <small>{field.label}</small>
                <span>{value}</span>
              </span>
            </span>
          );
        })}
      </span>
      <span className="provider-info-foot">
        <span>{provider.regionTag ? "Регион " + provider.regionTag : "Регион не указан"}</span>
        <span>Данные проверены {verifiedDateLabel()}</span>
      </span>
    </span>
  );
}

function App() {
  const catalogApi = window.aihub?.catalog;
  const browserApi = window.aihub?.browser;
  const localAiApi = window.aihub?.localAi;
  const diagnosticsApi = window.aihub?.diagnostics;
  const availabilityApi = window.aihub?.availability;
  const browserViewportRef = useRef<HTMLDivElement>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);
  const addressEditing = useRef(false);
  const sessionRestoreStarted = useRef(false);
  const loadedBrowserTabIds = useRef(new Set<string>());
  const settingsReturnMode = useRef<"catalog" | "browser" | "local-chat">("catalog");
  const [catalog, setCatalog] = useState<CatalogState>(EMPTY_CATALOG);
  const [catalogSelection, setCatalogSelection] = useState<string[]>([]);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogFreeOnly, setCatalogFreeOnly] = useState<boolean>(
    () => localStorage.getItem("aihub:catalog-free-only") === "1"
  );
  const [catalogSort, setCatalogSort] = useState<CatalogSortMode>(
    () => localStorage.getItem("aihub:catalog-sort") === "tier" ? "tier" : "default"
  );
  const [catalogSaving, setCatalogSaving] = useState(false);
  const [catalogSyncBusy, setCatalogSyncBusy] = useState(false);
  const [catalogSyncReport, setCatalogSyncReport] = useState<CatalogSyncReport | null>(null);
  const [activeCategory, setActiveCategory] = useState("all");
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<string[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [menu, setMenu] = useState<ContextMenuState>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [formName, setFormName] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [formHost, setFormHost] = useState("localhost");
  const [formPort, setFormPort] = useState("11434");
  const [formCategoryIds, setFormCategoryIds] = useState<string[]>(["chatbot"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [browserState, setBrowserState] = useState<BrowserManagerState>({ tabs: [], activeTabId: null });
  const [addressDraft, setAddressDraft] = useState("");
  const [browserSessionRestored, setBrowserSessionRestored] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [workspaceMode, setWorkspaceMode] = useState<"catalog" | "browser" | "settings" | "local-chat">("catalog");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [availabilityReport, setAvailabilityReport] = useState<ServiceAvailabilityReport | null>(null);
  const [settingsTab, setSettingsTab] = useState<"general" | "catalog" | "connections" | "appearance" | "diagnostics" | "about">("general");
  const [localChatProviderId, setLocalChatProviderId] = useState<string | null>(null);
  const [openLocalTabIds, setOpenLocalTabIds] = useState<string[]>([]);
  const [localChats, setLocalChats] = useState<Record<string, LocalChatMessage[]>>({});
  const [localChatDraft, setLocalChatDraft] = useState("");
  const [localSending, setLocalSending] = useState(false);
  const [discoveringProviderId, setDiscoveringProviderId] = useState<string | null>(null);
  const [proxyServer, setProxyServer] = useState("");
  const [proxySaving, setProxySaving] = useState(false);
  const [proxyNotice, setProxyNotice] = useState<string | null>(null);
  const [loggingSettings, setLoggingSettings] = useState<LoggingSettings>({
    level: "info", fileEnabled: true, maxFileSizeMb: 10, maxFiles: 7, retentionDays: 7
  });
  const [diagnosticsStatus, setDiagnosticsStatus] = useState<DiagnosticsStatus | null>(null);
  const [logEntries, setLogEntries] = useState<LogEntry[]>([]);
  const [logFilter, setLogFilter] = useState<LogLevel | "all">("all");
  const [diagnosticsBusy, setDiagnosticsBusy] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [resizingSidebar, setResizingSidebar] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem("aihub:sidebar-width"));
    return Number.isFinite(saved) && saved >= 200 && saved <= 420 ? saved : 258;
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => localStorage.getItem("aihub:sidebar-collapsed") === "1"
  );

  const settingsPanelRef = useRef<HTMLDivElement>(null);
  const settingsFocusReturnRef = useRef<HTMLElement | null>(null);
  const previousWorkspaceModeRef = useRef(workspaceMode);
  const restoreSettingsFocusRef = useRef(false);
  const shortcutHandlerRef = useRef<(action: BrowserShortcutAction) => void>(() => undefined);

  useEffect(() => {
    localStorage.setItem("aihub:sidebar-width", String(sidebarWidth));
  }, [sidebarWidth]);

  useEffect(() => {
    localStorage.setItem("aihub:sidebar-collapsed", sidebarCollapsed ? "1" : "0");
  }, [sidebarCollapsed]);

  useEffect(() => {
    localStorage.setItem("aihub:catalog-free-only", catalogFreeOnly ? "1" : "0");
  }, [catalogFreeOnly]);

  useEffect(() => {
    localStorage.setItem("aihub:catalog-sort", catalogSort);
  }, [catalogSort]);

  useEffect(() => {
    const windowControls = window.aihub?.windowControls;
    if (!windowControls) return;
    void windowControls.isMaximized().then(setIsMaximized).catch(() => undefined);
    return windowControls.onMaximizedChanged(setIsMaximized);
  }, []);

  // Move focus into the settings surface on open and restore it on close so
  // keyboard and screen-reader users do not lose their place.
  useEffect(() => {
    const previous = previousWorkspaceModeRef.current;
    previousWorkspaceModeRef.current = workspaceMode;
    if (workspaceMode === "settings" && previous !== "settings") {
      settingsPanelRef.current?.focus();
    } else if (previous === "settings" && workspaceMode !== "settings") {
      if (restoreSettingsFocusRef.current) settingsFocusReturnRef.current?.focus();
      restoreSettingsFocusRef.current = false;
      settingsFocusReturnRef.current = null;
    }
  }, [workspaceMode]);

  useEffect(() => {
    if (!diagnosticsApi) return;
    const onWindowError = (event: ErrorEvent) => {
      const details = [event.message, event.filename, event.lineno ? "line " + event.lineno : ""].filter(Boolean).join(" · ");
      void diagnosticsApi.writeLog("error", "renderer", details).catch(() => undefined);
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const details = reason instanceof Error
        ? reason.name + ": " + reason.message + (reason.stack ? "\n" + reason.stack : "")
        : typeof reason === "string" ? reason : JSON.stringify(reason);
      void diagnosticsApi.writeLog("error", "renderer", "Unhandled promise rejection: " + details).catch(() => undefined);
    };
    window.addEventListener("error", onWindowError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    return () => {
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, [diagnosticsApi]);

  useEffect(() => {
    let cancelled = false;
    if (!catalogApi) {
      setError("The secure catalog bridge is unavailable. Restart the application.");
      return () => { cancelled = true; };
    }
    catalogApi.get().then((state) => {
      if (!cancelled) {
        setCatalog(state);
        setCatalogSelection(state.providers.filter((provider) => provider.enabled).map((provider) => provider.id));
        setExpandedCategoryIds(getInitiallyExpandedCategories(state.categories, state.providers));
        setError(null);
      }
    }).catch((reason: unknown) => {
      if (!cancelled) setError(errorMessage(reason));
    });
    return () => { cancelled = true; };
  }, [catalogApi]);

  useEffect(() => {
    if (workspaceMode !== "settings" || !diagnosticsApi) return;
    let mounted = true;
    Promise.all([diagnosticsApi.getStatus(), diagnosticsApi.getRecentLogs(200, logFilter)])
      .then(([status, entries]) => {
        if (!mounted) return;
        setDiagnosticsStatus(status);
        setLoggingSettings(status.settings);
        setLogEntries(entries);
      })
      .catch((reason: unknown) => {
        if (mounted) setError(errorMessage(reason));
      });
    return () => { mounted = false; };
  }, [workspaceMode, diagnosticsApi]);

  useEffect(() => {
    if (workspaceMode !== "settings" || !diagnosticsApi) return;
    let mounted = true;
    diagnosticsApi.getRecentLogs(200, logFilter)
      .then((entries) => { if (mounted) setLogEntries(entries); })
      .catch((reason: unknown) => { if (mounted) setError(errorMessage(reason)); });
    return () => { mounted = false; };
  }, [workspaceMode, diagnosticsApi, logFilter]);

  useEffect(() => {
    if (!browserApi) return;
    let mounted = true;
    const unsubscribe = browserApi.onChanged((state) => {
      if (mounted) setBrowserState(state);
    });
    const unsubscribeShortcut = browserApi.onShortcut((action) => {
      if (mounted) shortcutHandlerRef.current(action);
    });
    browserApi.get().then((state) => {
      if (mounted) setBrowserState(state);
    }).catch((reason: unknown) => {
      if (mounted) setError(errorMessage(reason));
    });
    browserApi.getProxyServer().then((value) => {
      if (mounted) setProxyServer(value ?? "");
    }).catch((reason: unknown) => {
      if (mounted) setError(errorMessage(reason));
    });
    return () => {
      mounted = false;
      unsubscribe();
      unsubscribeShortcut();
    };
  }, [browserApi]);

  const currentBrowserTab = browserState.tabs.find((tab) => tab.id === browserState.activeTabId);
  const showBrowserSkeleton = Boolean(currentBrowserTab?.loading && !loadedBrowserTabIds.current.has(currentBrowserTab.id));

  useEffect(() => {
    for (const tab of browserState.tabs) {
      if (!tab.loading) loadedBrowserTabIds.current.add(tab.id);
    }
    const existing = new Set(browserState.tabs.map((tab) => tab.id));
    for (const id of loadedBrowserTabIds.current) if (!existing.has(id)) loadedBrowserTabIds.current.delete(id);
  }, [browserState.tabs]);

  useEffect(() => {
    if (!browserApi) return;
    const viewport = workspaceMode === "browser" && !menu && !modal && !paletteOpen && !resizingSidebar && !showBrowserSkeleton ? browserViewportRef.current : null;
    if (!viewport) {
      void browserApi.setViewportBounds({ x: 0, y: 0, width: 0, height: 0 }).catch(() => undefined);
      return;
    }

    const updateBounds = () => {
      const rect = viewport.getBoundingClientRect();
      void browserApi.setViewportBounds({
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height
      }).catch((reason: unknown) => setError(errorMessage(reason)));
    };

    updateBounds();
    const observer = new ResizeObserver(updateBounds);
    observer.observe(viewport);
    window.addEventListener("resize", updateBounds);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateBounds);
    };
  }, [browserApi, workspaceMode, browserState.activeTabId, browserState.tabs.length, menu, modal, paletteOpen, resizingSidebar, showBrowserSkeleton]);

  const selectedProvider = catalog.providers.find((provider) => provider.id === selectedProviderId) ?? null;
  const modalProvider = modal?.kind === "provider-edit" ? catalog.providers.find((provider) => provider.id === modal.id) ?? null : null;
  const infoProvider = modal?.kind === "provider-info" ? catalog.providers.find((provider) => provider.id === modal.id) ?? null : null;
  const contextProviderId = menu && menu.target.kind === "provider" ? menu.target.id : null;
  const contextProvider = contextProviderId ? catalog.providers.find((provider) => provider.id === contextProviderId) ?? null : null;
  const activeBrowserTab = browserState.tabs.find((tab) => tab.id === browserState.activeTabId) ?? null;

  useEffect(() => {
    if (addressEditing.current) return;
    setAddressDraft(activeBrowserTab?.url ?? "");
  }, [activeBrowserTab?.id, activeBrowserTab?.url]);

  // Restore the website tabs that were open when the app last closed.
  // The ref guard runs the restore once even when React StrictMode re-runs effects.
  useEffect(() => {
    if (!browserApi || sessionRestoreStarted.current || catalog.providers.length === 0) return;
    sessionRestoreStarted.current = true;
    void (async () => {
      try {
        const session = await browserApi.getSession();
        const current = await browserApi.get();
        if (session.openProviderIds.length === 0 || current.tabs.length > 0) return;
        const byId = new Map(catalog.providers.map((provider) => [provider.id, provider] as const));
        let next = current;
        for (const providerId of session.openProviderIds) {
          const provider = byId.get(providerId);
          if (!provider || provider.type !== "website") continue;
          next = await browserApi.openWebsite(provider.id);
        }
        if (next.tabs.length > 0) {
          const active = session.activeProviderId
            ? next.tabs.find((tab) => tab.providerId === session.activeProviderId) ?? null
            : null;
          if (active) next = await browserApi.activate(active.id);
          setBrowserState(next);
          setWorkspaceMode("browser");
          setSelectedProviderId(active?.providerId ?? next.tabs[0]?.providerId ?? null);
        }
      } catch {
        // Restoring tabs is best-effort: a failure must not block startup.
      } finally {
        setBrowserSessionRestored(true);
      }
    })();
  }, [browserApi, catalog.providers]);

  useEffect(() => {
    if (!browserApi || !browserSessionRestored) return;
    void browserApi.saveSession(sessionFromBrowserState(browserState)).catch(() => undefined);
  }, [browserApi, browserSessionRestored, browserState]);

  const localProviderCandidate = localChatProviderId
    ? catalog.providers.find((item) => item.id === localChatProviderId)
    : undefined;
  const activeLocalProvider = localProviderCandidate?.type === "local-api"
    ? localProviderCandidate
    : null;
  const activeLocalMessages = localChatProviderId ? localChats[localChatProviderId] ?? [] : [];
  const workspaceTabs = useMemo(
    () => buildWorkspaceTabs(browserState.tabs, catalog.providers, openLocalTabIds),
    [browserState.tabs, catalog.providers, openLocalTabIds]
  );
  const contextWorkspaceTabKey = menu && menu.target.kind === "workspace-tab" ? menu.target.key : null;
  const contextWorkspaceTab = contextWorkspaceTabKey
    ? workspaceTabs.find((tab) => tab.key === contextWorkspaceTabKey) ?? null
    : null;
  const activeWorkspaceTabKey = workspaceMode === "settings" && settingsOpen
    ? "settings"
    : workspaceMode === "browser" && activeBrowserTab
      ? "website:" + activeBrowserTab.id
      : workspaceMode === "local-chat" && localChatProviderId
        ? "local:" + localChatProviderId
        : null;
  const availabilityByProviderId = useMemo(
    () => new Map((availabilityReport?.results ?? []).map((result) => [result.providerId, result] as const)),
    [availabilityReport]
  );
  const availabilitySummary = availabilityReport ? {
    available: availabilityReport.results.filter((item) => item.status === "available" || item.status === "slow").length,
    protected: availabilityReport.results.filter((item) => item.status === "protected").length,
    restricted: availabilityReport.results.filter((item) => item.status === "regional-restriction").length,
    unavailable: availabilityReport.results.filter((item) => item.status === "unavailable").length
  } : null;
  const visibleProviders = useMemo(() => selectVisibleProviders(catalog.providers, {
    categoryId: activeCategory,
    query: catalogQuery,
    freeOnly: catalogFreeOnly,
    sort: catalogSort,
    categories: catalog.categories
  }), [catalog, activeCategory, catalogQuery, catalogFreeOnly, catalogSort]);
  const catalogEnabledCount = useMemo(
    () => catalog.providers.filter((provider) => provider.enabled).length,
    [catalog.providers]
  );
  const catalogFiltersActive = catalogQuery.trim().length > 0 || catalogFreeOnly || catalogSort !== "default";
  const paletteItems = useMemo<PaletteItem[]>(() => {
    const query = paletteQuery.trim().toLocaleLowerCase();
    const commands: Array<Extract<PaletteItem, { kind: "command" }>> = [
      { kind: "command", key: "cmd:catalog", label: "Открыть каталог AI", hint: "Раздел", command: "catalog" },
      { kind: "command", key: "cmd:settings", label: "Открыть настройки", hint: "Раздел", command: "settings" },
      { kind: "command", key: "cmd:availability", label: "Проверить доступность AI", hint: "Команда", command: "availability" }
    ];
    const matchedCommands = query
      ? commands.filter((item) => item.label.toLocaleLowerCase().includes(query) || item.command.includes(query))
      : commands;
    const ranked = rankProvidersForPalette(catalog.providers, paletteQuery, catalog.categories)
      .slice(0, query ? 8 : 6);
    const providerItems: PaletteItem[] = ranked.map((provider) => ({
      kind: "provider", key: "provider:" + provider.id, provider
    }));
    return [...providerItems, ...matchedCommands];
  }, [catalog.providers, catalog.categories, paletteQuery]);

  const activeCategoryName = activeCategory === "all"
    ? "All AI"
    : activeCategory === "favorites"
      ? "Favorites"
      : catalog.categories.find((category) => category.id === activeCategory)?.name ?? "All AI";

  async function commit(operation: () => Promise<CatalogState>): Promise<void> {
    if (!catalogApi || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const next = await operation();
      const changedOpenWebsiteIds = browserState.tabs.flatMap((tab) => {
        const previous = catalog.providers.find((provider) => provider.id === tab.providerId);
        const updated = next.providers.find((provider) => provider.id === tab.providerId);
        return previous?.type === "website" && updated?.type === "website" &&
          previous.url !== updated.url ? [updated.id] : [];
      });
      const newlyAddedProviders = next.providers.filter((provider) =>
        !catalog.providers.some((existing) => existing.id === provider.id)
      );
      if (newlyAddedProviders.length > 0) {
        setExpandedCategoryIds((current) => [...new Set([
          ...current,
          ...newlyAddedProviders.flatMap((provider) => provider.categoryIds)
        ])]);
      }
      setCatalog(next);
      setCatalogSelection(next.providers.filter((provider) => provider.enabled).map((provider) => provider.id));
      if (browserApi && changedOpenWebsiteIds.length > 0) {
        for (const providerId of changedOpenWebsiteIds) {
          try {
            setBrowserState(await browserApi.openWebsite(providerId));
          } catch (browserReason) {
            setError("Connection was saved, but the open tab could not be refreshed: " + errorMessage(browserReason));
          }
        }
      }
      setModal(null);
      setMenu(null);
      setNotice("Changes saved");
      if (selectedProviderId && !next.providers.some((provider) => provider.id === selectedProviderId)) {
        setSelectedProviderId(null);
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  function openSettings(): void {
    settingsFocusReturnRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSettingsTab("general");
    if (workspaceMode !== "settings") settingsReturnMode.current = workspaceMode;
    setCatalogSelection(catalog.providers.filter((provider) => provider.enabled).map((provider) => provider.id));
    setCatalogSearch("");
    setSettingsOpen(true);
    setWorkspaceMode("settings");
  }

  function closeSettings(): void {
    setSettingsOpen(false);
    if (workspaceMode === "settings") {
      restoreSettingsFocusRef.current = true;
      setWorkspaceMode(settingsReturnMode.current);
    }
  }

  async function syncCatalogNow(): Promise<void> {
    if (!catalogApi || catalogSyncBusy) return;
    setCatalogSyncBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await catalogApi.sync();
      setCatalog(result.catalog);
      setCatalogSelection(result.catalog.providers.filter((provider) => provider.enabled).map((provider) => provider.id));
      setCatalogSyncReport(result.report);
      setNotice("Каталог обновлён: добавлено " + result.report.added + ", обновлено " + result.report.updated + ".");
    } catch (reason) {
      setError("Не удалось обновить каталог: " + errorMessage(reason));
    } finally {
      setCatalogSyncBusy(false);
    }
  }

  async function checkCatalogAvailability(): Promise<void> {
    if (!availabilityApi || availabilityBusy) return;
    setAvailabilityBusy(true);
    setError(null);
    setNotice(null);
    try {
      const report = await availabilityApi.checkCatalog();
      setAvailabilityReport(report);
      const usable = report.results.filter((item) => item.status === "available" || item.status === "slow").length;
      setNotice("Проверка завершена: " + usable + " из " + report.results.length + " сайтов отвечают.");
    } catch (reason) {
      setError("Не удалось проверить доступность AI-сервисов: " + errorMessage(reason));
    } finally {
      setAvailabilityBusy(false);
    }
  }

  function openModal(next: Exclude<ModalState, null>): void {
    setMenu(null);
    setError(null);
    setNotice(null);
    setModal(next);

    if (next.kind === "provider-info") {
      setFormName("");
    } else if (next.kind === "category-add") {
      setFormName("");
      setFormCategoryIds([]);
    } else if (next.kind === "category-edit") {
      setFormName(catalog.categories.find((item) => item.id === next.id)?.name ?? "");
      setFormCategoryIds([]);
    } else if (next.kind === "website-add") {
      setFormName("");
      setFormUrl("");
      setFormCategoryIds([next.categoryId ?? "chatbot"]);
    } else if (next.kind === "local-add") {
      setFormName("Local LLM");
      setFormHost("localhost");
      setFormPort("11434");
      setFormCategoryIds([next.categoryId ?? "local-ai"]);
    } else {
      const provider = catalog.providers.find((item) => item.id === next.id);
      if (!provider) return;
      setFormName(provider.name);
      setFormCategoryIds([...provider.categoryIds]);
      if (provider.type === "website") {
        setFormUrl(provider.url);
      } else {
        setFormHost(provider.host);
        setFormPort(String(provider.port));
      }
    }
  }

  function showContextMenu(event: MouseEvent, target: MenuTarget): void {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ x: Math.min(event.clientX, window.innerWidth - 220), y: Math.min(event.clientY, window.innerHeight - 270), target });
  }

  useEffect(() => {
    if (!menu && !modal && !paletteOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (paletteOpen) setPaletteOpen(false);
        else if (menu) setMenu(null);
        else if (!busy) setModal(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menu, modal, busy, paletteOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const editing = Boolean(target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)));
      const action = matchBrowserShortcut({
        type: "keyDown",
        key: event.key,
        control: event.ctrlKey,
        meta: event.metaKey,
        alt: event.altKey,
        shift: event.shiftKey
      });
      if (!action) return;
      if (action === "reload" || action === "hard-reload" || action === "back" || action === "forward" || action === "close-tab") {
        if (paletteOpen) return;
      }
      if (editing && action !== "open-palette" && action !== "focus-address") return;
      event.preventDefault();
      shortcutHandlerRef.current(action);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paletteOpen]);

  function onSidebarResizeStart(event: MouseEvent<HTMLDivElement>): void {
    event.preventDefault();
    if (event.button !== 0) return;
    setResizingSidebar(true);
    const startX = event.clientX;
    const startWidth = sidebarWidth;
    const onMove = (moveEvent: globalThis.MouseEvent): void => {
      const next = Math.min(420, Math.max(200, startWidth + (moveEvent.clientX - startX)));
      setSidebarWidth(next);
    };
    const onUp = (): void => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("blur", onUp);
      setResizingSidebar(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    window.addEventListener("blur", onUp);
  }

  function submitModal(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!modal) return;

    if (modal.kind === "category-add") {
      void commit(() => catalogApi!.addCategory(formName));
      return;
    }
    if (modal.kind === "category-edit") {
      void commit(() => catalogApi!.renameCategory(modal.id, formName));
      return;
    }
    if (modal.kind === "website-add") {
      const input: AddWebsiteInput = { name: formName, url: formUrl, categoryIds: formCategoryIds };
      void commit(() => catalogApi!.addWebsite(input));
      return;
    }
    if (modal.kind === "local-add") {
      const port = Number(formPort);
      const input: AddLocalApiInput = {
        name: formName,
        apiType: "openai",
        host: formHost,
        port,
        categoryIds: formCategoryIds
      };
      void commit(() => catalogApi!.addLocalApi(input));
      return;
    }

    const provider = catalog.providers.find((item) => item.id === modal.id);
    if (!provider) return;
    const update: ProviderUpdate = provider.type === "website"
      ? { type: "website", name: formName, url: formUrl, categoryIds: formCategoryIds }
      : { type: "local-api", name: formName, host: formHost, port: Number(formPort), categoryIds: formCategoryIds };
    void commit(() => catalogApi!.updateProvider(provider.id, update));
  }

  async function closeWorkspaceTabsExcept(keepKey: string | null): Promise<void> {
    try {
      let nextBrowser = browserState;
      const { websiteIds, keptTab: kept } = planWorkspaceTabClose(workspaceTabs, keepKey);
      for (const id of websiteIds) {
        if (browserApi) nextBrowser = await browserApi.close(id);
      }
      setBrowserState(nextBrowser);
      setOpenLocalTabIds(kept?.kind === "local-ai" ? [kept.providerId] : []);
      if (keepKey !== "settings") setSettingsOpen(false);
      if (keepKey === "settings") {
        settingsReturnMode.current = "catalog";
        setWorkspaceMode("settings");
      } else if (kept?.kind === "website" && browserApi) {
        setBrowserState(await browserApi.activate(kept.browserTabId));
        setWorkspaceMode("browser");
      } else if (kept?.kind === "local-ai") {
        setLocalChatProviderId(kept.providerId);
        setWorkspaceMode("local-chat");
      } else {
        setWorkspaceMode("catalog");
      }
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  function invokeMenuAction(action: string): void {
    if (!menu) return;
    const target = menu.target;
    if (action === "category-add") openModal({ kind: "category-add" });
    else if (action === "website-add") openModal({ kind: "website-add", categoryId: target.kind === "category" ? target.id : undefined });
    else if (action === "local-add") openModal({ kind: "local-add", categoryId: target.kind === "category" ? target.id : undefined });
    else if (action === "category-edit" && target.kind === "category") openModal({ kind: "category-edit", id: target.id });
    else if (action === "provider-info" && target.kind === "provider") openModal({ kind: "provider-info", id: target.id });
    else if (action === "provider-edit" && target.kind === "provider") openModal({ kind: "provider-edit", id: target.id });
    else if (action === "favorite" && target.kind === "provider") {
      const provider = catalog.providers.find((item) => item.id === target.id);
      if (provider) void commit(() => catalogApi!.setFavorite(provider.id, !provider.favorite));
      setMenu(null);
    } else if (action === "category-delete" && target.kind === "category") {
      const category = catalog.categories.find((item) => item.id === target.id);
      const count = catalog.providers.filter((item) => item.categoryIds.includes(target.id)).length;
      if (category && window.confirm("Delete category " + category.name + "? " + count + " connection(s) will be kept in All AI.")) {
        void commit(() => catalogApi!.deleteCategory(target.id));
        if (activeCategory === target.id) setActiveCategory("all");
      } else {
        setMenu(null);
      }
    } else if (action === "provider-delete" && target.kind === "provider") {
      const provider = catalog.providers.find((item) => item.id === target.id);
      if (provider && window.confirm("Remove " + provider.name + " from the catalog?")) {
        void commit(() => catalogApi!.deleteProvider(target.id));
      } else {
        setMenu(null);
      }
    } else if (action === "tab-close" && target.kind === "workspace-tab") {
      const tab = workspaceTabs.find((item) => item.key === target.key);
      if (target.key === "settings") closeSettings();
      else if (tab) closeWorkspaceTab(tab);
      setMenu(null);
    } else if (action === "tab-close-others" && target.kind === "workspace-tab") {
      setMenu(null);
      void closeWorkspaceTabsExcept(target.key);
    } else if (action === "tab-close-all" && target.kind === "workspace-tab") {
      setMenu(null);
      void closeWorkspaceTabsExcept(null);
    } else if (action === "tab-reload" && target.kind === "workspace-tab") {
      const tab = workspaceTabs.find((item) => item.key === target.key);
      if (tab?.kind === "website" && browserApi) {
        void runBrowserAction(() => browserApi.reload(tab.browserTabId));
      }
      setMenu(null);
    }
  }

  function toggleCategory(id: string): void {
    setFormCategoryIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  }

  async function refreshLocalModels(providerId: string): Promise<void> {
    if (!localAiApi || discoveringProviderId) return;
    setDiscoveringProviderId(providerId);
    setError(null);
    setNotice(null);
    try {
      const next = await localAiApi.discoverModels(providerId);
      setCatalog(next);
      const provider = next.providers.find((item) => item.id === providerId);
      setNotice(provider?.type === "local-api"
        ? provider.models.length + " model(s) discovered"
        : "Model discovery completed");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setDiscoveringProviderId(null);
    }
  }

  async function openLocalChat(provider: Provider): Promise<void> {
    if (provider.type !== "local-api") return;
    setSelectedProviderId(provider.id);
    setLocalChatProviderId(provider.id);
    setOpenLocalTabIds((current) => current.includes(provider.id) ? current : [...current, provider.id]);
    setLocalChatDraft("");
    setWorkspaceMode("local-chat");
    setError(null);
    if (provider.models.length === 0) {
      await refreshLocalModels(provider.id);
    }
  }

  async function chooseLocalModel(providerId: string, modelId: string): Promise<void> {
    if (!localAiApi) return;
    try {
      const next = await localAiApi.selectModel(providerId, modelId);
      setCatalog(next);
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function sendLocalMessage(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!localAiApi || !activeLocalProvider || localSending || !activeLocalProvider.selectedModel) return;
    const text = localChatDraft.trim();
    if (!text) return;

    const previous = localChats[activeLocalProvider.id] ?? [];
    const history = [...previous, { role: "user" as const, content: text }].slice(-100);
    setLocalChats((current) => ({ ...current, [activeLocalProvider.id]: history }));
    setLocalChatDraft("");
    setLocalSending(true);
    setError(null);

    try {
      const result = await localAiApi.completeChat(activeLocalProvider.id, history);
      setLocalChats((current) => ({
        ...current,
        [activeLocalProvider.id]: [...(current[activeLocalProvider.id] ?? history), {
          role: "assistant" as const,
          content: result.content
        }].slice(-100)
      }));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLocalSending(false);
    }
  }

  function clearLocalChat(): void {
    if (!localChatProviderId) return;
    setLocalChats((current) => ({ ...current, [localChatProviderId]: [] }));
    setError(null);
  }


  async function runBrowserAction(operation: () => Promise<BrowserManagerState>): Promise<void> {
    try {
      const next = await operation();
      setBrowserState(next);
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function openWebsite(provider: Provider): Promise<void> {
    if (provider.type !== "website" || !browserApi) return;
    setError(null);
    try {
      const next = await browserApi.openWebsite(provider.id);
      setBrowserState(next);
      setSelectedProviderId(provider.id);
      setWorkspaceMode("browser");
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function openProviderFromSearch(provider: Provider): Promise<void> {
    if (provider.type === "website") await openWebsite(provider);
    else await openLocalChat(provider);
  }

  function submitAddressBar(event?: FormEvent<HTMLFormElement>): void {
    event?.preventDefault();
    if (!browserApi || !activeBrowserTab) return;
    const resolved = resolveAddressInput(addressDraft);
    if (!resolved) {
      setError("Адрес не поддерживается: разрешены только HTTP и HTTPS.");
      return;
    }
    addressEditing.current = false;
    setAddressDraft(resolved.url);
    addressInputRef.current?.blur();
    void runBrowserAction(() => browserApi.navigate(activeBrowserTab.id, resolved.url));
  }

  function focusAddressBar(): void {
    if (workspaceMode !== "browser" || !activeBrowserTab) {
      setPaletteOpen(true);
      setPaletteQuery("");
      setPaletteIndex(0);
      return;
    }
    addressEditing.current = true;
    setAddressDraft(activeBrowserTab.url);
    addressInputRef.current?.focus();
    addressInputRef.current?.select();
  }

  function reloadActiveBrowserTab(hard = false): void {
    if (!browserApi || !activeBrowserTab) return;
    void runBrowserAction(() => browserApi.reload(activeBrowserTab.id, hard));
  }

  function runBrowserShortcut(action: BrowserShortcutAction): void {
    if (paletteOpen && action !== "open-palette") return;
    if (action === "open-palette") {
      setPaletteQuery("");
      setPaletteIndex(0);
      setPaletteOpen((open) => !open);
      return;
    }
    if (!browserApi) return;
    if (action === "close-tab") {
      if (workspaceMode === "browser" && activeBrowserTab) closeBrowserTab(activeBrowserTab.id);
      return;
    }
    if (action === "focus-address") {
      focusAddressBar();
      return;
    }
    if (workspaceMode !== "browser" || !activeBrowserTab) {
      if (action === "home") {
        setWorkspaceMode("catalog");
        setActiveCategory("all");
      }
      return;
    }
    if (action === "back") void runBrowserAction(() => browserApi.back(activeBrowserTab.id));
    else if (action === "forward") void runBrowserAction(() => browserApi.forward(activeBrowserTab.id));
    else if (action === "reload") reloadActiveBrowserTab(false);
    else if (action === "hard-reload") reloadActiveBrowserTab(true);
    else if (action === "home") {
      const provider = catalog.providers.find((item) => item.id === activeBrowserTab.providerId);
      if (provider?.type === "website") void runBrowserAction(() => browserApi.navigate(activeBrowserTab.id, provider.url));
    }
  }
  useEffect(() => {
    shortcutHandlerRef.current = runBrowserShortcut;
  });

  async function executePaletteItem(item: PaletteItem): Promise<void> {
    setPaletteOpen(false);
    setPaletteQuery("");
    setPaletteIndex(0);
    setError(null);
    if (item.kind === "provider") {
      await openProviderFromSearch(item.provider);
      return;
    }
    if (item.command === "catalog") {
      setWorkspaceMode("catalog");
      setActiveCategory("all");
    } else if (item.command === "settings") {
      openSettings();
    } else if (item.command === "availability") {
      setWorkspaceMode("catalog");
      setActiveCategory("all");
      await checkCatalogAvailability();
    }
  }

  function openQuickPalette(): void {
    setPaletteQuery("");
    setPaletteIndex(0);
    setPaletteOpen(true);
  }

  function onPaletteKeyDown(event: ReactKeyboardEvent<HTMLInputElement>): void {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setPaletteIndex((index) => paletteItems.length === 0 ? 0 : (index + 1) % paletteItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setPaletteIndex((index) => paletteItems.length === 0 ? 0 : (index - 1 + paletteItems.length) % paletteItems.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const index = Math.min(paletteIndex, Math.max(0, paletteItems.length - 1));
      const item = paletteItems[index];
      if (item) void executePaletteItem(item);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setPaletteOpen(false);
    }
  }

  async function saveCatalogSelection(): Promise<void> {
    if (!catalogApi || catalogSaving) return;
    setCatalogSaving(true);
    setError(null);
    setNotice(null);
    try {
      const next = await catalogApi.setEnabledProviders(catalogSelection);
      setCatalog(next);
      setCatalogSelection(next.providers.filter((provider) => provider.enabled).map((provider) => provider.id));
      setExpandedCategoryIds(getInitiallyExpandedCategories(next.categories, next.providers.filter((provider) => provider.enabled)));
      if (selectedProviderId && !next.providers.some((provider) => provider.id === selectedProviderId && provider.enabled)) setSelectedProviderId(null);
      setNotice("Catalog selection saved");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setCatalogSaving(false);
    }
  }

  function toggleCatalogProvider(providerId: string): void {
    setCatalogSelection((current) => current.includes(providerId)
      ? current.filter((id) => id !== providerId)
      : [...current, providerId]);
  }

  function setCategorySelection(categoryId: string, selected: boolean): void {
    const ids = catalog.providers.filter((provider) => provider.categoryIds.includes(categoryId)).map((provider) => provider.id);
    setCatalogSelection((current) => selected
      ? [...new Set([...current, ...ids])]
      : current.filter((id) => !ids.includes(id)));
  }

  async function refreshDiagnostics(): Promise<void> {
    if (!diagnosticsApi) return;
    setDiagnosticsBusy(true);
    try {
      const [status, entries] = await Promise.all([
        diagnosticsApi.getStatus(),
        diagnosticsApi.getRecentLogs(200, logFilter)
      ]);
      setDiagnosticsStatus(status);
      setLoggingSettings(status.settings);
      setLogEntries(entries);
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setDiagnosticsBusy(false);
    }
  }

  async function saveLoggingSettings(): Promise<void> {
    if (!diagnosticsApi || diagnosticsBusy) return;
    setDiagnosticsBusy(true);
    try {
      const saved = await diagnosticsApi.updateSettings(loggingSettings);
      setLoggingSettings(saved);
      setDiagnosticsStatus(await diagnosticsApi.getStatus());
      setNotice("Logging settings saved");
      setError(null);
      setLogEntries(await diagnosticsApi.getRecentLogs(200, logFilter));
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setDiagnosticsBusy(false);
    }
  }

  async function exportApplicationLogs(): Promise<void> {
    if (!diagnosticsApi || diagnosticsBusy) return;
    setDiagnosticsBusy(true);
    try {
      const destination = await diagnosticsApi.exportLogs();
      if (destination) setNotice("Logs exported to " + destination);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setDiagnosticsBusy(false);
    }
  }

  async function collectDiagnosticReport(): Promise<void> {
    if (!diagnosticsApi || diagnosticsBusy) return;
    setDiagnosticsBusy(true);
    try {
      const destination = await diagnosticsApi.collectReport();
      if (destination) setNotice("Diagnostic report saved to " + destination);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setDiagnosticsBusy(false);
    }
  }

  async function clearApplicationLogs(): Promise<void> {
    if (!diagnosticsApi || diagnosticsBusy || !window.confirm("Delete all current and rotated AIHub Studio log files?")) return;
    setDiagnosticsBusy(true);
    try {
      await diagnosticsApi.clearLogs();
      setLogEntries(await diagnosticsApi.getRecentLogs(200, logFilter));
      setDiagnosticsStatus(await diagnosticsApi.getStatus());
      setNotice("Log files cleared");
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setDiagnosticsBusy(false);
    }
  }

  async function openLogDirectory(): Promise<void> {
    if (!diagnosticsApi) return;
    try {
      const result = await diagnosticsApi.openLogDirectory();
      if (result) setError(result);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  async function saveProxySettings(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!browserApi || proxySaving) return;
    setProxySaving(true);
    setProxyNotice(null);
    setError(null);
    try {
      const normalized = await browserApi.setProxyServer(proxyServer);
      setProxyServer(normalized ?? "");
      setProxyNotice(normalized ? "Proxy applied to all Chromium profiles." : "System proxy settings restored.");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setProxySaving(false);
    }
  }

  function closeBrowserTab(tabId: string): void {
    if (!browserApi) return;
    const wasActive = workspaceMode === "browser" && browserState.activeTabId === tabId;
    void runBrowserAction(async () => {
      const next = await browserApi.close(tabId);
      if (wasActive && !next.activeTabId) {
        const availableLocalIds = openLocalTabIds.filter((id) =>
          catalog.providers.some((provider) => provider.id === id && provider.type === "local-api")
        );
        if (availableLocalIds.length > 0) {
          setLocalChatProviderId(availableLocalIds.at(-1)!);
          setWorkspaceMode("local-chat");
        } else setWorkspaceMode("catalog");
      }
      return next;
    });
  }

  function activateWorkspaceTab(tab: WorkspaceTab): void {
    setError(null);
    if (tab.kind === "website") {
      if (!browserApi) return;
      setWorkspaceMode("browser");
      void runBrowserAction(() => browserApi.activate(tab.browserTabId));
      return;
    }
    setLocalChatProviderId(tab.providerId);
    setLocalChatDraft("");
    setWorkspaceMode("local-chat");
  }

  function closeLocalWorkspaceTab(providerId: string): void {
    const remaining = openLocalTabIds.filter((id) => id !== providerId);
    setOpenLocalTabIds(remaining);
    if (workspaceMode !== "local-chat" || localChatProviderId !== providerId) return;
    const availableLocalIds = remaining.filter((id) =>
      catalog.providers.some((provider) => provider.id === id && provider.type === "local-api")
    );
    if (availableLocalIds.length > 0) {
      setLocalChatProviderId(availableLocalIds.at(-1)!);
      setLocalChatDraft("");
    } else if (browserState.activeTabId && browserApi) {
      setWorkspaceMode("browser");
      void runBrowserAction(() => browserApi.activate(browserState.activeTabId!));
    } else setWorkspaceMode("catalog");
  }

  function closeWorkspaceTab(tab: WorkspaceTab): void {
    if (tab.kind === "website") closeBrowserTab(tab.browserTabId);
    else if (tab.kind === "local-ai") closeLocalWorkspaceTab(tab.providerId);
  }

  return (
    <div className="app-shell">
      <header className="titlebar">
        <div className="titlebar-drag">
          <button className="titlebar-icon-button" type="button" title={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"} aria-label={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"} onClick={() => setSidebarCollapsed((value) => !value)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><line x1="9" y1="4" x2="9" y2="20" /></svg>
          </button>
          <div className="brand-mark">A</div>
          <span className="titlebar-title">AIHub Studio</span>
        </div>
        <div className="window-controls">
          <button className="window-control-button" type="button" title="Minimize" aria-label="Minimize" onClick={() => void window.aihub?.windowControls.minimize()}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><line x1="1" y1="6" x2="11" y2="6" stroke="currentColor" strokeWidth="1.2" /></svg>
          </button>
          <button className="window-control-button" type="button" title={isMaximized ? "Restore" : "Maximize"} aria-label={isMaximized ? "Restore" : "Maximize"} onClick={() => void window.aihub?.windowControls.toggleMaximize().then(setIsMaximized)}>
            {isMaximized
              ? <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="3" y="1.5" width="7.5" height="7.5" fill="none" stroke="currentColor" strokeWidth="1.2" /><path d="M1.5 3v7.5H9" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
              : <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="1.5" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>}
          </button>
          <button className="window-control-button window-control-close" type="button" title="Close" aria-label="Close" onClick={() => void window.aihub?.windowControls.close()}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" stroke="currentColor" strokeWidth="1.2" /></svg>
          </button>
        </div>
      </header>
      <div className="app-body">
      <aside inert={sidebarCollapsed} aria-hidden={sidebarCollapsed} className={sidebarCollapsed ? "sidebar sidebar-collapsed" : "sidebar"} style={{ width: sidebarCollapsed ? 0 : sidebarWidth, minWidth: sidebarCollapsed ? 0 : sidebarWidth }}>
        <button className={workspaceMode === "settings" ? "nav-item nav-item-active sidebar-settings-button" : "nav-item sidebar-settings-button"} type="button" onClick={openSettings}>
          <span className="nav-icon"><Icon name="settings" /></span><span>Настройки</span>
        </button>

        <div className="sidebar-scroll" aria-label="Workspace navigation">
        <div className="sidebar-label">WORKSPACE</div>
        <button className={workspaceMode === "catalog" && activeCategory === "all" ? "nav-item nav-item-active" : "nav-item"} type="button" onClick={() => { setWorkspaceMode("catalog"); setActiveCategory("all"); }}>
          <span className="nav-icon"><Icon name="grid" /></span><span>AI Catalog</span><span className="item-count">{catalog.providers.filter((item) => item.enabled).length}</span>
        </button>
        <button className={workspaceMode === "catalog" && activeCategory === "favorites" ? "nav-item nav-item-active" : "nav-item"} type="button" onClick={() => { setWorkspaceMode("catalog"); setActiveCategory("favorites"); }}>
          <span className="nav-icon favorite-icon"><Icon name="star" /></span><span>Favorites</span><span className="item-count">{catalog.providers.filter((item) => item.enabled && item.favorite).length}</span>
        </button>

        <div className="sidebar-divider" />
        <div className="sidebar-label">LOCAL AI</div>
        {!catalog.providers.some((item) => item.enabled && item.type === "local-api") && <button className="local-add-button" type="button" onClick={() => openModal({ kind: "local-add" })}>Add Local AI</button>}
        {catalog.providers.filter((item) => item.enabled && item.type === "local-api").map((provider) => (
          <button key={provider.id} className={workspaceMode === "local-chat" && localChatProviderId === provider.id ? "category-provider category-provider-active" : "category-provider"} type="button"
            title={provider.name}
            onClick={() => void openLocalChat(provider)}
            onContextMenu={(event) => showContextMenu(event, { kind: "provider", id: provider.id })}>
            <span className="category-provider-icon local-provider-icon"><Icon name="local" size={15} /></span>
            <span className="category-provider-name">{provider.name}</span>
            {provider.favorite && <span className="category-provider-star"><Icon name="star" size={12} /></span>}
          </button>
        ))}

        <div className="sidebar-divider" />
        <div className="category-heading">
          <div className="sidebar-label">CATEGORIES</div>
          <button className="icon-button" type="button" title="Add category" onClick={() => openModal({ kind: "category-add" })} onContextMenu={(event) => showContextMenu(event, { kind: "root" })}><Icon name="add" /></button>
        </div>
        <div className="category-list" aria-label="AI categories">
          {catalog.categories.filter((category) => category.id !== "local-ai").map((category) => {
            const categoryProviders = catalog.providers.filter((provider) => provider.enabled && provider.type === "website" && provider.categoryIds.includes(category.id));
            const expanded = expandedCategoryIds.includes(category.id);
            return (
              <div className="category-tree" key={category.id}>
                <div className={activeCategory === category.id ? "category-tree-row category-tree-row-active" : "category-tree-row"}
                  onContextMenu={(event) => showContextMenu(event, { kind: "category", id: category.id })}>
                  <button className="category-expand" type="button"
                    aria-label={(expanded ? "Collapse " : "Expand ") + category.name}
                    aria-expanded={expanded} disabled={categoryProviders.length === 0}
                    onClick={() => setExpandedCategoryIds((current) =>
                      toggleExpandedCategory(current, category.id)
                    )}><span className={expanded ? "chevron-expanded" : ""}><Icon name="chevron" size={13} /></span></button>
                  <button className={activeCategory === category.id ? "category-item category-item-active" : "category-item"}
                    type="button" onClick={() => { setWorkspaceMode("catalog"); setActiveCategory(category.id); }}
                    onContextMenu={(event) => showContextMenu(event, { kind: "category", id: category.id })}>
                    <span className="folder-icon"><Icon name="folder" /></span>
                    <span className="category-name">{category.name}</span>
                    <span className="item-count">{categoryProviders.length}</span>
                  </button>
                </div>
                {expanded && categoryProviders.length > 0 && (
                  <div className="category-children">
                    {categoryProviders.map((provider) => (
                      <button key={provider.id} className="category-provider" type="button"
                        title={provider.type === "website" ? provider.url : provider.name}
                        onClick={() => {
                          setSelectedProviderId(provider.id);
                          if (provider.type === "website") void openWebsite(provider);
                          else void openLocalChat(provider);
                        }}
                        onContextMenu={(event) => showContextMenu(event, { kind: "provider", id: provider.id })}>
                        {provider.type === "website"
                          ? <ProviderBrandIcon providerId={provider.id} name={provider.name} size="small" />
                          : <span className="category-provider-icon local-provider-icon"><Icon name="local" size={15} /></span>}
                        <span className="category-provider-name">{provider.name}</span>
                        {provider.favorite && <span className="category-provider-star"><Icon name="star" size={12} /></span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        </div>

        <div className="sidebar-footer">
          <span>Chromium workspace · {window.aihub?.platform ?? "unknown"}</span>
          <span className="sidebar-version">{formatBuildLabel(__APP_VERSION__, __APP_BUILD__)}</span>
        </div>
        {!sidebarCollapsed && <div className="sidebar-resizer" onMouseDown={onSidebarResizeStart} role="separator" tabIndex={0} aria-label="Resize sidebar" aria-orientation="vertical" aria-valuemin={200} aria-valuemax={420} aria-valuenow={sidebarWidth} onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            setSidebarWidth((width) => Math.max(200, Math.min(420, width + (event.key === "ArrowRight" ? 10 : -10))));
          }
        }} />}
      </aside>

      <main className="main-area">
        <header className="workspace-topbar">
          <div className="workspace-tabs" role="tablist" aria-label="Open AI workspaces">
            {workspaceTabs.map((tab) => {
              const active = activeWorkspaceTabKey === tab.key;
              return (
                <div key={tab.key} className={active ? "workspace-tab workspace-tab-active" : "workspace-tab"}
                  onContextMenu={(event) => showContextMenu(event, { kind: "workspace-tab", key: tab.key })}>
                  <button className="workspace-tab-select" type="button" role="tab" aria-selected={active}
                    title={tab.kind === "website" ? tab.url : tab.title} onClick={() => activateWorkspaceTab(tab)}>
                    {tab.kind === "local-ai"
                      ? <span className="workspace-tab-icon local-tab-icon"><Icon name="local" size={15} /></span>
                      : <ProviderBrandIcon providerId={browserState.tabs.find((browserTab) => browserTab.id === tab.browserTabId)?.providerId ?? "website"} name={tab.title} size="small" />}
                    <span className="workspace-tab-label">{tab.title}</span>
                    {tab.kind === "website" && tab.loading && <span className="workspace-tab-loading"><Icon name="spinner" size={14} /></span>}
                  </button>
                  <button className="workspace-tab-close" type="button"
                    title={"Close " + tab.title} aria-label={"Close " + tab.title}
                    onClick={() => closeWorkspaceTab(tab)}><Icon name="close" size={14} /></button>
                </div>
              );
            })}
            {settingsOpen && (
              <div className={workspaceMode === "settings" ? "workspace-tab workspace-tab-active settings-workspace-tab" : "workspace-tab settings-workspace-tab"}
                onContextMenu={(event) => showContextMenu(event, { kind: "workspace-tab", key: "settings" })}>
                <button className="workspace-tab-select" type="button" role="tab" aria-selected={workspaceMode === "settings"}
                  onClick={() => {
                    if (workspaceMode !== "settings") {
                      settingsReturnMode.current = workspaceMode;
                      settingsFocusReturnRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
                    }
                    setWorkspaceMode("settings");
                  }}>
                  <span className="workspace-tab-icon settings-tab-icon"><Icon name="settings" /></span>
                  <span className="workspace-tab-label">Настройки</span>
                </button>
                <button className="workspace-tab-close" type="button" title="Закрыть настройки" aria-label="Закрыть настройки"
                  onClick={closeSettings}><Icon name="close" size={14} /></button>
              </div>
            )}
            <button className="workspace-palette-button" type="button" title="Быстрый поиск AI (Ctrl+K)" aria-label="Быстрый поиск AI"
              onClick={openQuickPalette}><Icon name="search" size={15} /><span>Найти AI</span><kbd>Ctrl K</kbd></button>
            <button className="workspace-new-tab" type="button" title="Add website or Local AI" aria-label="Add website or Local AI"
              onClick={(event) => { setWorkspaceMode("catalog"); setActiveCategory("all"); showContextMenu(event, { kind: "root" }); }}><Icon name="add" size={18} /></button>
          </div>
        </header>

        <section className={workspaceMode === "browser" || workspaceMode === "local-chat" ? "content-area content-area-full-workspace" : "content-area"}>
          {workspaceMode === "browser" ? (
            <div className="browser-workspace">
              {activeBrowserTab && (
                <div className="browser-toolbar" role="toolbar" aria-label="Навигация по сайту">
                  <button className="browser-control" type="button" title="Назад (Alt+←)" aria-label="Назад"
                    disabled={!activeBrowserTab.canGoBack || !browserApi}
                    onClick={() => void runBrowserAction(() => browserApi!.back(activeBrowserTab.id))}>
                    <Icon name="back" size={16} />
                  </button>
                  <button className="browser-control" type="button" title="Вперёд (Alt+→)" aria-label="Вперёд"
                    disabled={!activeBrowserTab.canGoForward || !browserApi}
                    onClick={() => void runBrowserAction(() => browserApi!.forward(activeBrowserTab.id))}>
                    <Icon name="forward" size={16} />
                  </button>
                  <button className="browser-control" type="button" title="Обновить (F5)" aria-label="Обновить"
                    disabled={!browserApi} onClick={() => reloadActiveBrowserTab(false)}>
                    <Icon name="reload" size={16} />
                  </button>
                  <button className="browser-control" type="button" title="На главную страницу сервиса (Alt+Home)" aria-label="На главную"
                    disabled={!browserApi}
                    onClick={() => {
                      const provider = catalog.providers.find((item) => item.id === activeBrowserTab.providerId);
                      if (provider?.type === "website" && browserApi) {
                        void runBrowserAction(() => browserApi.navigate(activeBrowserTab.id, provider.url));
                      }
                    }}>
                    <Icon name="home" size={16} />
                  </button>
                  <form className="browser-address-form" onSubmit={submitAddressBar}>
                    <span className={isSecureAddress(addressDraft) ? "address-lock address-lock-secure" : "address-lock"} title={isSecureAddress(addressDraft) ? "Защищённое соединение HTTPS" : "Соединение без HTTPS"}>
                      {isSecureAddress(addressDraft) ? "🔒" : "⚠"}
                    </span>
                    <input
                      ref={addressInputRef}
                      aria-label="Адрес сайта или поисковый запрос"
                      value={addressDraft}
                      spellCheck={false}
                      autoComplete="off"
                      onChange={(event) => { addressEditing.current = true; setAddressDraft(event.target.value); }}
                      onFocus={() => { addressEditing.current = true; }}
                      onBlur={() => { addressEditing.current = false; setAddressDraft(activeBrowserTab.url); }}
                    />
                    <button type="submit" disabled={!addressDraft.trim()}>Перейти</button>
                  </form>
                  <span className="browser-load-state">{activeBrowserTab.loading ? "Загрузка…" : "Готово"}</span>
                </div>
              )}
              {activeBrowserTab?.error && <div className="browser-error" role="alert">{activeBrowserTab.error}</div>}
              {activeBrowserTab?.loading && <div className="browser-loading-bar" aria-hidden="true" />}
              <div className="browser-viewport" ref={browserViewportRef}>
                {showBrowserSkeleton && <div className="browser-skeleton" role="status" aria-live="polite">
                  <div className="browser-skeleton-lines" aria-hidden="true"><i /><i /><i /><i /></div>
                  <span>Загрузка страницы…</span>
                </div>}
                {!activeBrowserTab && <div className="browser-empty">Open a cloud website from the AI catalog.</div>}
              </div>
            </div>
          ) : workspaceMode === "local-chat" ? (
            <div className="local-chat-workspace">
              <div className="local-chat-header">
                <div>
                  <div className="eyebrow">LOCAL AI · OPENAI-COMPATIBLE</div>
                  <h1>{activeLocalProvider?.name ?? "Local AI"}</h1>
                  <p>{activeLocalProvider ? "http://" + activeLocalProvider.host + ":" + activeLocalProvider.port : "Connection is no longer available"}</p>
                </div>
                <div className="local-chat-header-actions">
                  {activeLocalProvider && <button className="secondary-button" type="button" onClick={clearLocalChat}>Clear chat</button>}
                </div>
              </div>

              {activeLocalProvider && (
                <div className="local-model-bar">
                  <label>
                    <span>Model</span>
                    <select
                      value={activeLocalProvider.selectedModel ?? ""}
                      disabled={activeLocalProvider.models.length === 0}
                      onChange={(event) => void chooseLocalModel(activeLocalProvider.id, event.target.value)}
                    >
                      {activeLocalProvider.models.length === 0 && <option value="">No models discovered</option>}
                      {activeLocalProvider.models.map((model) => <option key={model} value={model}>{model}</option>)}
                    </select>
                  </label>
                  <button className="secondary-button" type="button" disabled={discoveringProviderId === activeLocalProvider.id} onClick={() => void refreshLocalModels(activeLocalProvider.id)}>
                    {discoveringProviderId === activeLocalProvider.id ? "Checking…" : "Refresh models"}
                  </button>
                </div>
              )}

              {error && <div className="alert alert-error" role="alert">{error}</div>}
              {notice && <div className="alert alert-success" role="status">{notice}</div>}

              <div className="local-chat-messages" aria-live="polite">
                {!activeLocalProvider && <div className="local-chat-empty">This Local AI connection was removed. Return to the catalog and select another connection.</div>}
                {activeLocalProvider && activeLocalMessages.length === 0 && (
                  <div className="local-chat-empty">
                    <div className="local-chat-empty-icon"><Icon name="local" size={22} /></div>
                    <h2>Start a local conversation</h2>
                    <p>Messages stay in this window session and are not written to a chat archive.</p>
                    {activeLocalProvider.models.length === 0 && <button className="primary-button" type="button" disabled={discoveringProviderId === activeLocalProvider.id} onClick={() => void refreshLocalModels(activeLocalProvider.id)}>Discover models</button>}
                  </div>
                )}
                {activeLocalMessages.map((message, index) => (
                  <article key={activeLocalProvider?.id + "-" + index} className={message.role === "user" ? "local-chat-message local-chat-user" : "local-chat-message local-chat-assistant"}>
                    <div className="local-chat-role">{message.role === "user" ? "YOU" : "LOCAL AI"}</div>
                    <div className="local-chat-content">{message.content}</div>
                  </article>
                ))}
                {localSending && <article className="local-chat-message local-chat-assistant"><div className="local-chat-role">LOCAL AI</div><div className="local-chat-content">Generating response…</div></article>}
              </div>

              <form className="local-chat-composer" onSubmit={sendLocalMessage}>
                <textarea
                  value={localChatDraft}
                  onChange={(event) => setLocalChatDraft(event.target.value)}
                  placeholder={activeLocalProvider?.selectedModel ? "Message your local model…" : "Discover and select a model first…"}
                  disabled={!activeLocalProvider?.selectedModel || localSending}
                  rows={3}
                />
                <div className="local-chat-composer-footer">
                  <span>Requests use the OpenAI-compatible /v1/chat/completions endpoint.</span>
                  <button className="primary-button" type="submit" disabled={!activeLocalProvider?.selectedModel || !localChatDraft.trim() || localSending}>
                    {localSending ? "Sending…" : "Send"}
                  </button>
                </div>
              </form>
            </div>
          ) : workspaceMode === "settings" ? (
            <div className="settings-page" ref={settingsPanelRef} tabIndex={-1}>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">AIHUB STUDIO · SETTINGS</div>
                  <h1>Настройки</h1>
                  <p className="welcome-copy">Параметры приложения, каталога и браузера.</p>
                </div>
              </div>
              <div className="settings-layout">
              <nav className="settings-tabs" aria-label="Разделы настроек">
                {([
                  ["general", "settings", "Основные"], ["catalog", "grid", "Каталог AI"],
                  ["connections", "network", "Сеть и подключения"],
                  ["appearance", "appearance", "Внешний вид"], ["diagnostics", "diagnostics", "Диагностика"],
                  ["about", "info", "О программе"]
                ] as const).map(([id, icon, label]) => (
                  <button key={id} type="button" className={settingsTab === id ? "settings-tab settings-tab-active" : "settings-tab"}
                    onClick={() => setSettingsTab(id)}><span><Icon name={icon} /></span>{label}</button>
                ))}
              </nav>
              <div className="settings-content">
              {error && <div className="alert alert-error" role="alert">{error}</div>}
              {notice && <div className="alert alert-success" role="status">{notice}</div>}
              {proxyNotice && <div className="alert alert-success" role="status">{proxyNotice}</div>}

              {settingsTab === "general" && <>
              <section className="settings-card availability-settings-card" aria-label="AI service availability">
                <div className="settings-card-heading">
                  <div className="settings-card-icon">◉</div>
                  <div>
                    <h2>Проверка доступности AI</h2>
                    <p>Проверить весь каталог через текущую Chromium-сессию и настроенный прокси, включая региональные ограничения.</p>
                  </div>
                </div>
                <div className="availability-settings-toolbar">
                  <div className="availability-settings-region">
                    {availabilityReport ? (
                      <>
                        <strong>
                          Регион выхода: {availabilityReport.detectedCountryName
                            ? availabilityReport.detectedCountryName + " (" + availabilityReport.detectedCountryCode + ")"
                            : "не определён"}
                        </strong>
                        <small>Последняя проверка: {new Date(availabilityReport.checkedAt).toLocaleString()}</small>
                      </>
                    ) : (
                      <>
                        <strong>Проверка ещё не запускалась</strong>
                        <small>Проверка региона выполняется по публичному IP только после нажатия кнопки.</small>
                      </>
                    )}
                  </div>
                  <button className="primary-button availability-check-button" type="button"
                    disabled={availabilityBusy || !availabilityApi} onClick={() => void checkCatalogAvailability()}>
                    {availabilityBusy ? "Проверяем каталог…" : "Проверить все AI"}
                  </button>
                </div>
                {availabilitySummary && (
                  <div className="availability-summary availability-settings-summary">
                    <span className="availability-count-good">Доступно: {availabilitySummary.available}</span>
                    <span className="availability-count-warn">Защита / вход: {availabilitySummary.protected}</span>
                    <span className="availability-count-region">Регион: {availabilitySummary.restricted}</span>
                    <span className="availability-count-bad">Недоступно: {availabilitySummary.unavailable}</span>
                  </div>
                )}
                {availabilityReport ? (
                  <div className="availability-settings-results" aria-live="polite">
                    {availabilityReport.results.map((result) => {
                      const provider = catalog.providers.find((item) => item.id === result.providerId);
                      if (!provider) return null;
                      return (
                        <div className="availability-settings-result" key={result.providerId}>
                          <div className="availability-settings-provider">
                            {provider.type === "website"
                              ? <ProviderBrandIcon providerId={provider.id} name={provider.name} size="small" />
                              : <span className="catalog-local-icon"><Icon name="local" size={15} /></span>}
                            <span>
                              <strong>{provider.name}</strong>
                              <small>{provider.type === "website" ? provider.url : provider.apiType + " · " + provider.host + ":" + provider.port}</small>
                            </span>
                          </div>
                          <span className={"availability-badge availability-" + result.status} title={result.message}>
                            <span className="availability-dot" />{availabilityLabel(result.status)}
                            {result.latencyMs !== null ? " · " + result.latencyMs + " мс" : ""}
                          </span>
                          {result.regionNote && <small className="availability-settings-note" title={result.regionNote}>{result.regionNote}</small>}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="availability-settings-empty">
                    Нажми «Проверить все AI». Будет проверен каждый сервис, в том числе выключенный в левом каталоге.
                  </div>
                )}
                <div className="settings-help">
                  HTTP 401/403/429 означает возможную защиту или требование авторизации, а не гарантированную недоступность сервиса.
                </div>
              </section>

              </>}

              {settingsTab === "catalog" && <>
              <section className="settings-card catalog-sync-settings-card" aria-label="Catalog updates">
                <div className="settings-card-heading">
                  <div className="settings-card-icon">⟳</div>
                  <div>
                    <h2>Обновление каталога AI</h2>
                    <p>Получать актуальные веб-сервисы и OpenAI-совместимые API из двух публичных GitHub-списков.</p>
                  </div>
                </div>
                <div className="catalog-sync-toolbar">
                  <div>
                    <strong>{catalogSyncReport ? "Последняя синхронизация: " + new Date(catalogSyncReport.completedAt).toLocaleString() : "Источники GitHub подключены"}</strong>
                    <small>Обновление выполняется через Chromium session и настроенный прокси.</small>
                  </div>
                  <button className="primary-button" type="button" disabled={catalogSyncBusy || !catalogApi}
                    onClick={() => void syncCatalogNow()}>{catalogSyncBusy ? "Обновляем…" : "Обновить каталог"}</button>
                </div>
                <div className="catalog-sync-sources">
                  <div><strong>zebbern/no-cost-ai</strong><small>Веб-чаты, генераторы, голосовые сервисы и инструменты</small></div>
                  <div><strong>mnfst/awesome-free-llm-apis</strong><small>API-провайдеры, модели, контекст и опубликованные лимиты</small></div>
                </div>
                {catalogSyncReport && (
                  <div className="catalog-sync-result" role="status">
                    <span>Добавлено: {catalogSyncReport.added}</span>
                    <span>Обновлено: {catalogSyncReport.updated}</span>
                    <span>Без изменений: {catalogSyncReport.unchanged}</span>
                    <span>Пропущено: {catalogSyncReport.skipped}</span>
                    {catalogSyncReport.sourceErrors.map((message) => <small className="catalog-sync-warning" key={message}>{message}</small>)}
                  </div>
                )}
                <div className="settings-help">Автосинхронизация выполняется при запуске приложения не чаще одного раза в сутки. Существующие избранные, включённые и пользовательские записи не заменяются.</div>
              </section>

              <section className="settings-card catalog-settings-card">
                <div className="settings-card-heading">
                  <div className="settings-card-icon"><Icon name="grid" size={20} /></div>
                  <div>
                    <h2>AI catalog</h2>
                    <p>Choose which services appear in the left sidebar. Unselected services remain available here.</p>
                  </div>
                </div>
                <div className="catalog-selection-toolbar">
                  <input aria-label="Search catalog" value={catalogSearch}
                    onChange={(event) => setCatalogSearch(event.target.value)} placeholder="Search all AI services…" />
                  <span>{catalogSelection.length} / {catalog.providers.length} selected</span>
                </div>
                <div className="catalog-selection-actions">
                  <button className="secondary-button" type="button"
                    onClick={() => setCatalogSelection([...new Set([...POPULAR_PROVIDER_IDS, ...catalog.providers.filter((provider) => provider.type === "local-api" && provider.enabled).map((provider) => provider.id)])])}>Popular set</button>
                  <button className="secondary-button" type="button" onClick={() => setCatalogSelection(catalog.providers.map((provider) => provider.id))}>Select all</button>
                  <button className="secondary-button" type="button" onClick={() => setCatalogSelection([])}>Clear selection</button>
                </div>
                <div className="catalog-category-list">
                  {catalog.categories.map((category) => {
                    const categoryProviders = catalog.providers.filter((provider) =>
                      provider.categoryIds.includes(category.id) &&
                      provider.name.toLocaleLowerCase().includes(catalogSearch.trim().toLocaleLowerCase())
                    );
                    if (categoryProviders.length === 0) return null;
                    const selectedCount = categoryProviders.filter((provider) => catalogSelection.includes(provider.id)).length;
                    return (
                      <details className="catalog-category" key={category.id} open={catalogSearch.trim().length > 0 ? true : undefined}>
                        <summary>
                          <span className="catalog-category-title">{category.name}</span>
                          <span className="catalog-category-count">{selectedCount} / {categoryProviders.length}</span>
                        </summary>
                        <div className="catalog-category-tools">
                          <button type="button" onClick={() => setCategorySelection(category.id, true)}>Select category</button>
                          <button type="button" onClick={() => setCategorySelection(category.id, false)}>Clear category</button>
                        </div>
                        <div className="catalog-provider-options">
                          {categoryProviders.map((provider) => (
                            <div className="catalog-provider-entry" key={provider.id}>
                            <label className="catalog-provider-option">
                              <input type="checkbox" checked={catalogSelection.includes(provider.id)}
                                onChange={() => toggleCatalogProvider(provider.id)} />
                              {provider.type === "website"
                                ? <ProviderBrandIcon providerId={provider.id} name={provider.name} size="small" />
                                : <span className="catalog-local-icon"><Icon name="local" size={15} /></span>}
                              <span>{provider.name}</span>
                              <small>{provider.type === "website" ? "Website" : "Local API"}</small>
                            </label>
                            {(provider.description || provider.pricing || provider.limits || provider.registration || provider.apiBaseUrl || (provider.type === "website" && provider.modelDetails?.length)) && (
                              <details className="catalog-provider-info">
                                <summary>Описание, стоимость и лимиты</summary>
                                {provider.description && <p>{provider.description}</p>}
                                {provider.pricing && <p><strong>Стоимость:</strong> {provider.pricing}</p>}
                                {provider.limits && <p><strong>Лимиты:</strong> {provider.limits}</p>}
                                {provider.registration && <p><strong>Регистрация:</strong> {provider.registration}</p>}
                                {provider.apiBaseUrl && <p><strong>API endpoint:</strong> <code>{provider.apiBaseUrl}</code></p>}
                                {provider.type === "website" && provider.modelDetails && provider.modelDetails.length > 0 && (
                                  <div className="catalog-model-details">
                                    {provider.modelDetails.map((model) => (
                                      <div className="catalog-model-detail" key={model.id}>
                                        <strong>{model.name}</strong>
                                        <small>{[model.context ? "Контекст " + model.context : "", model.maxOutput ? "Вывод " + model.maxOutput : "", model.modality ?? ""].filter(Boolean).join(" · ")}</small>
                                        <small>{model.description ?? ("Модель " + model.name + " от провайдера " + provider.name + ".")}</small>
                                        {model.limits && <small>Лимиты: {model.limits}</small>}
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {provider.lastVerified && <small>Источник обновлён: {new Date(provider.lastVerified).toLocaleDateString()}</small>}
                              </details>
                            )}
                          </div>
                          ))}
                        </div>
                      </details>
                    );
                  })}
                </div>
                <div className="settings-actions">
                  <button className="primary-button" type="button" disabled={catalogSaving}
                    onClick={() => void saveCatalogSelection()}>{catalogSaving ? "Saving…" : "Apply selection"}</button>
                </div>
              </section>

              </>}

              {settingsTab === "connections" && <>
              <section className="settings-card network-diagnostics-card" aria-label="Сетевые параметры AIHub Studio">
                <div className="settings-card-heading"><div className="settings-card-icon">⌁</div><div><h2>Сетевые параметры AIHub Studio</h2><p>Диагностика Chromium, TLS ECH и загрузки ресурсов через общую сессию приложения.</p></div></div>
                <div className="network-option-row"><div><strong>TLS Encrypted ClientHello (ECH)</strong><small>Экспериментальный режим отключения ECH для проверки совместимости с DPI. По умолчанию выключен; применяется после полного перезапуска.</small></div><span className="availability-badge availability-protected">Опционально</span></div>
                {(() => {
                  const command = window.aihub?.platform === "win32"
                    ? "set AIHUB_DISABLE_TLS_ECH=1 && AIHub Studio.exe"
                    : "AIHUB_DISABLE_TLS_ECH=1 aihub-studio";
                  return <div className="network-command"><code>{command}</code><button className="secondary-button" type="button" onClick={() => void navigator.clipboard.writeText(command)}>Копировать команду</button></div>;
                })()}
                <div className="settings-help">Для возврата к стандартному TLS запустите приложение обычным способом. Отключение ECH меняет сетевое поведение всего Chromium и может снизить приватность соединений.</div>
              </section>
              <form className="settings-card" onSubmit={saveProxySettings}>
                <div className="settings-card-heading">
                  <div className="settings-card-icon">⇄</div>
                  <div>
                    <h2>Browser proxy</h2>
                    <p>One proxy configuration shared by all Cloud Site browser profiles.</p>
                  </div>
                </div>

                <label className="form-field">
                  <span>Proxy server</span>
                  <input
                    value={proxyServer}
                    onChange={(event) => setProxyServer(event.target.value)}
                    placeholder="http://127.0.0.1:8080 or socks5://127.0.0.1:1080"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <div className="settings-help">
                  Supports HTTP, HTTPS, SOCKS4 and SOCKS5. Leave empty to use the system proxy settings.
                  Proxy credentials are not accepted in this field.
                </div>
                <div className="settings-actions">
                  <button className="secondary-button" type="button" disabled={proxySaving} onClick={() => setProxyServer("")}>Clear</button>
                  <button className="primary-button" type="submit" disabled={proxySaving}>{proxySaving ? "Applying…" : "Apply proxy"}</button>
                </div>
              </form>

              </>}

              {settingsTab === "diagnostics" && <>
              {diagnosticsStatus?.lastWriteError && (
                <div className="alert alert-error" role="alert">
                  Failed to write log files: {diagnosticsStatus.lastWriteError}
                </div>
              )}
              <section className="settings-card diagnostics-settings-card" aria-label="Diagnostics and logs">
                <div className="settings-card-heading">
                  <div className="settings-card-icon">▤</div>
                  <div>
                    <h2>Diagnostics and logs</h2>
                    <p>Logging levels, local log storage, automatic rotation and troubleshooting exports.</p>
                  </div>
                </div>

                <div className="diagnostics-settings-grid">
                  <label className="form-field">
                    <span>Logging level</span>
                    <select value={loggingSettings.level}
                      onChange={(event) => setLoggingSettings((current) => ({ ...current, level: event.target.value as LogLevel }))}>
                      <option value="debug">Debug — detailed troubleshooting</option>
                      <option value="info">Info — normal operation</option>
                      <option value="warn">Warning — warnings and errors</option>
                      <option value="error">Error — errors only</option>
                    </select>
                  </label>
                  <label className="diagnostics-toggle">
                    <input type="checkbox" checked={loggingSettings.fileEnabled}
                      onChange={(event) => setLoggingSettings((current) => ({ ...current, fileEnabled: event.target.checked }))} />
                    <span><strong>Write logs to files</strong><small>Store application logs on this device</small></span>
                  </label>
                  <label className="form-field">
                    <span>Maximum file size</span>
                    <select value={String(loggingSettings.maxFileSizeMb)}
                      onChange={(event) => setLoggingSettings((current) => ({ ...current, maxFileSizeMb: Number(event.target.value) }))}>
                      {[5, 10, 25, 50, 100].map((value) => <option key={value} value={value}>{value} MB</option>)}
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Files to keep</span>
                    <select value={String(loggingSettings.maxFiles)}
                      onChange={(event) => setLoggingSettings((current) => ({ ...current, maxFiles: Number(event.target.value) }))}>
                      {[3, 5, 7, 10, 20, 30].map((value) => <option key={value} value={value}>{value} files (including current)</option>)}
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Retention period</span>
                    <select value={String(loggingSettings.retentionDays)}
                      onChange={(event) => setLoggingSettings((current) => ({ ...current, retentionDays: Number(event.target.value) }))}>
                      {[1, 7, 14, 30, 60, 90].map((value) => <option key={value} value={value}>{value} days</option>)}
                    </select>
                  </label>
                </div>

                <div className="diagnostics-actions">
                  <button className="primary-button" type="button" disabled={diagnosticsBusy || !diagnosticsApi}
                    onClick={() => void saveLoggingSettings()}>{diagnosticsBusy ? "Working…" : "Save logging settings"}</button>
                  <button className="secondary-button" type="button" disabled={diagnosticsBusy}
                    onClick={() => void collectDiagnosticReport()}>Collect diagnostics</button>
                  <button className="secondary-button" type="button" disabled={diagnosticsBusy}
                    onClick={() => void exportApplicationLogs()}>Export logs</button>
                  <button className="danger-button" type="button" disabled={diagnosticsBusy}
                    onClick={() => void clearApplicationLogs()}>Clear logs</button>
                </div>

                <div className="diagnostics-path-row">
                  <div><strong>Log directory</strong><small>{diagnosticsStatus?.directory ?? "Loading log location…"}</small></div>
                  <button className="secondary-button" type="button" onClick={() => void openLogDirectory()}>Open folder</button>
                </div>

                <div className="diagnostics-log-heading">
                  <div><h3>Log viewer</h3><p>
                    {diagnosticsStatus
                      ? (diagnosticsStatus.currentFileBytes / 1024 / 1024).toFixed(2) + " MB current file · " + diagnosticsStatus.rotatedFiles + " rotated file(s)"
                      : "Log status unavailable"}
                  </p></div>
                  <div className="diagnostics-log-controls">
                    <select aria-label="Filter log level" value={logFilter} onChange={(event) => setLogFilter(event.target.value as LogLevel | "all")}>
                      <option value="all">All levels</option>
                      <option value="debug">Debug</option>
                      <option value="info">Info</option>
                      <option value="warn">Warning</option>
                      <option value="error">Error</option>
                    </select>
                    <button className="secondary-button" type="button" disabled={diagnosticsBusy}
                      onClick={() => void refreshDiagnostics()}>Refresh</button>
                  </div>
                </div>
                <div className="diagnostics-log-list" aria-live="polite">
                  {logEntries.length === 0 ? (
                    <div className="diagnostics-empty">No log entries for this filter. Try another level or refresh.</div>
                  ) : logEntries.map((entry, index) => (
                    <div className="diagnostics-log-entry" key={entry.timestamp + "-" + index}>
                      <time>{new Date(entry.timestamp).toLocaleString()}</time>
                      <span className={"log-level log-level-" + entry.level}>{entry.level.toUpperCase()}</span>
                      <span className="log-scope">{entry.scope}</span>
                      <span className="log-message">{entry.message}</span>
                    </div>
                  ))}
                </div>
                <div className="settings-help">
                  Authorization headers, API-key fields and common token query parameters are masked before file storage.
                  Log files use owner-only permissions. The default level is Info; switch to Debug temporarily when troubleshooting.
                </div>
              </section>

              </>}

              {settingsTab === "about" && <>
              <section className="settings-card version-card" aria-label="Application version">
                <div className="settings-card-heading">
                  <div className="settings-card-icon">ⓘ</div>
                  <div>
                    <h2>About AIHub Studio</h2>
                    <p>Version details to include when reporting a problem.</p>
                  </div>
                </div>
                <dl className="version-details">
                  <div>
                    <dt>Application version</dt>
                    <dd>v{__APP_VERSION__}</dd>
                  </div>
                  <div>
                    <dt>Build number</dt>
                    <dd>{__APP_BUILD__}</dd>
                  </div>
                  <div>
                    <dt>Platform</dt>
                    <dd>{window.aihub?.platform ?? "unknown"}</dd>
                  </div>
                </dl>
              </section>
              </>}

              {settingsTab === "appearance" && <section className="settings-card appearance-settings-card" aria-label="Внешний вид">
                <div className="settings-card-heading"><div className="settings-card-icon">◐</div><div><h2>Внешний вид</h2><p>Настройки оформления рабочего пространства.</p></div></div>
                <div className="appearance-theme-option"><span className="appearance-theme-preview" aria-hidden="true">Aa</span><span><strong>Тёмная тема</strong><small>Текущая тема интерфейса AIHub Studio.</small></span><span className="availability-badge availability-available"><span className="availability-dot" />Активна</span></div>
                <div className="settings-help">Дополнительные темы и настройка акцентного цвета появятся в следующих обновлениях.</div>
              </section>}

              </div>
            </div>
            </div>
          ) : (
            <>
          <div className="page-heading">
            <div>
              <div className="eyebrow">AI WORKSPACE</div>
              <h1>{activeCategoryName}</h1>
              <p className="welcome-copy">Каталог AI-сервисов: облачные сайты и локальные API в одном месте. Описание, стоимость, лимиты и регистрация — в каждой карточке.</p>
            </div>
            <div className="page-count">{visibleProviders.length} CONNECTIONS</div>
          </div>

          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {notice && <div className="alert alert-success" role="status">{notice}</div>}

          <section className="catalog-discovery" aria-label="Поиск и фильтры каталога">
            <label className="catalog-search-field">
              <Icon name="search" size={16} />
              <input
                type="search"
                aria-label="Поиск по каталогу AI"
                placeholder="Поиск: название, задача, цена, регион…"
                value={catalogQuery}
                onChange={(event) => setCatalogQuery(event.target.value)}
                spellCheck={false}
              />
              {catalogQuery && (
                <button className="catalog-search-clear" type="button" aria-label="Очистить поиск" title="Очистить поиск"
                  onClick={() => setCatalogQuery("")}><Icon name="close" size={13} /></button>
              )}
            </label>
            <label className={catalogFreeOnly ? "catalog-toggle catalog-toggle-active" : "catalog-toggle"}>
              <input type="checkbox" checked={catalogFreeOnly} onChange={(event) => setCatalogFreeOnly(event.target.checked)} />
              <span>Только бесплатные</span>
            </label>
            <label className="catalog-sort-field">
              <span>Сортировка</span>
              <select value={catalogSort} aria-label="Сортировка каталога"
                onChange={(event) => setCatalogSort(event.target.value === "tier" ? "tier" : "default")}>
                <option value="default">По умолчанию</option>
                <option value="tier">Сначала бесплатные</option>
              </select>
            </label>
            {catalogFiltersActive && (
              <button className="catalog-reset-filters" type="button"
                onClick={() => { setCatalogQuery(""); setCatalogFreeOnly(false); setCatalogSort("default"); }}>
                Сбросить фильтры
              </button>
            )}
          </section>

          <section className="availability-toolbar" aria-label="AI service availability">
            <div className="availability-toolbar-copy">
              <strong><span className="availability-pulse" /> Проверка доступности AI</strong>
              <span>
                {availabilityReport
                  ? "Регион: " + (availabilityReport.detectedCountryName
                    ? availabilityReport.detectedCountryName + " (" + availabilityReport.detectedCountryCode + ")"
                    : "не определён") + " · " + new Date(availabilityReport.checkedAt).toLocaleString()
                  : "Проверь доступность сайтов и региональные ограничения для текущего подключения."}
              </span>
              {availabilityReport && availabilitySummary && (
                <div className="availability-summary">
                  <span className="availability-count-good">Доступно: {availabilitySummary.available}</span>
                  <span className="availability-count-warn">Защита: {availabilitySummary.protected}</span>
                  <span className="availability-count-region">Регион: {availabilitySummary.restricted}</span>
                  <span className="availability-count-bad">Недоступно: {availabilitySummary.unavailable}</span>
                </div>
              )}
              <small>Страна определяется по публичному IP через ipwho.is только после нажатия кнопки. HTTP 403/429 отмечается как защита, а не как подтверждённая поломка сайта.</small>
            </div>
            <button className="primary-button availability-check-button" type="button"
              disabled={availabilityBusy || !availabilityApi} onClick={() => void checkCatalogAvailability()}>
              {availabilityBusy ? "Проверяем…" : "Проверить сервисы"}
            </button>
          </section>

          <div className="connection-grid" aria-label="AI connections">
            {visibleProviders.length === 0 && catalogFiltersActive && catalogEnabledCount > 0 ? (
              <div className="empty-state catalog-no-results">
                <div className="empty-icon"><Icon name="search" size={22} /></div>
                <h2>Ничего не найдено</h2>
                <p>
                  {catalogQuery.trim()
                    ? "По запросу «" + catalogQuery.trim() + "» в этом разделе ничего нет. Измените запрос или сбросьте фильтры."
                    : "В этом разделе нет сервисов с бесплатным доступом. Сбросьте фильтр «Только бесплатные»."}
                </p>
                <div className="empty-actions">
                  <button className="secondary-button" type="button"
                    onClick={() => { setCatalogQuery(""); setCatalogFreeOnly(false); setCatalogSort("default"); }}>Сбросить фильтры</button>
                </div>
              </div>
            ) : visibleProviders.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon"><Icon name="add" size={22} /></div>
                <h2>No connections here yet</h2>
                <p>Add a cloud website or a local OpenAI-compatible endpoint.</p>
                <div className="empty-actions">
                  <button className="secondary-button" type="button" onClick={() => openModal({ kind: "website-add" })}>Add website</button>
                  <button className="primary-button" type="button" onClick={() => openModal({ kind: "local-add" })}>Add Local AI</button>
                </div>
              </div>
            ) : visibleProviders.map((provider) => {
              const facts = provider.type === "website"
                ? PROVIDER_INFO_FIELDS
                    .map((field) => ({ key: field.key, icon: field.icon, label: field.label, value: field.get(provider) }))
                    .filter((field): field is { key: ProviderInfoFieldKey; icon: "card" | "gauge" | "user"; label: string; value: string } => Boolean(field.value))
                : [];
              return (
              <article key={provider.id}
                className={[
                  "connection-card",
                  provider.type === "website" ? "connection-card-website" : "connection-card-local",
                  selectedProviderId === provider.id ? "connection-card-selected" : ""
                ].filter(Boolean).join(" ")}
                style={{ "--brand-accent": providerAccentColor(provider.id) } as CSSProperties}
                onContextMenu={(event) => showContextMenu(event, { kind: "provider", id: provider.id })}>
                <div className="connection-card-glow" aria-hidden="true" />
                <button className="connection-open" type="button"
                  onClick={() => provider.type === "website" ? void openWebsite(provider) : void openLocalChat(provider)}
                  title={provider.type === "website" ? "Открыть сайт во вкладке" : "Открыть локальный чат AI"}>
                  {provider.type === "website"
                    ? <ProviderBrandIcon providerId={provider.id} name={provider.name} size="hero" />
                    : <span className="provider-icon local-icon"><Icon name="local" size={18} /></span>}
                  <span className="connection-copy">
                    <span className="provider-name">{provider.name}</span>
                    <span className="provider-subtitle">{provider.type === "website" ? providerHostLabel(provider.url) : provider.apiType + " · " + provider.host + ":" + provider.port}</span>
                    {provider.type === "website" && provider.accessTier && (
                      <span className="connection-badges">
                        <span className={"tier-badge tier-badge-" + provider.accessTier}>{accessTierLabel(provider.accessTier)}</span>
                        {provider.regionTag && <span className="region-badge">{provider.regionTag}</span>}
                      </span>
                    )}
                  </span>
                  <span className={provider.type === "website" ? "type-pill cloud-pill" : "type-pill local-pill"}>{provider.type === "website" ? "CLOUD" : "LOCAL"}</span>
                </button>
                {provider.type === "website" && (provider.description || facts.length > 0) && (
                  <div className="connection-body">
                    {provider.description && (
                      <p className={"connection-description" + (facts.length === 0 ? " connection-description-solo" : "")} title={provider.description}>{provider.description}</p>
                    )}
                    {facts.length > 0 && (
                      <dl className="connection-facts">
                        {facts.map((fact) => (
                          <div className={"connection-fact connection-fact-" + fact.key} key={fact.key}>
                            <dt><span className="connection-fact-icon"><Icon name={fact.icon} size={13} /></span>{fact.label}</dt>
                            <dd title={fact.value}>{fact.value}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                )}
                <div className="connection-card-footer">
                  <div className="connection-hint-stack">
                    {provider.type === "website" ? (() => {
                      const result = availabilityByProviderId.get(provider.id);
                      return result ? (
                        <>
                          <span className={"availability-badge availability-" + result.status} title={result.message}>
                            <span className="availability-dot" />{availabilityLabel(result.status)}
                            {result.latencyMs !== null ? " · " + result.latencyMs + " мс" : ""}
                          </span>
                          {result.regionNote && <small title={result.regionNote}>{result.regionNote}</small>}
                        </>
                      ) : <span className="connection-hint">Доступность не проверена</span>;
                    })() : <span className="connection-hint">{provider.models.length ? provider.models.length + " model(s) discovered" : "Open local chat"}</span>}
                  </div>
                  <div className="connection-actions">
                    {provider.favorite && <span className="provider-star" title="Favorite"><Icon name="star" size={15} /></span>}
                    <button className="connection-menu" type="button" title={"Manage " + provider.name}
                      aria-label={"Manage " + provider.name}
                      onClick={(event) => showContextMenu(event, { kind: "provider", id: provider.id })}><Icon name="more" /></button>
                  </div>
                </div>
              </article>
              );
            })}
          </div>
            </>
          )}
        </section>
      </main>
      </div>

      {paletteOpen && (() => {
        const activeIndex = Math.min(paletteIndex, Math.max(0, paletteItems.length - 1));
        return (
          <div className="modal-backdrop palette-backdrop" onClick={() => setPaletteOpen(false)}>
            <div className="palette-card" role="dialog" aria-modal="true" aria-label="Быстрый поиск AI" onClick={(event) => event.stopPropagation()}>
              <div className="palette-input-row">
                <Icon name="search" size={18} />
                <input
                  autoFocus
                  aria-label="Быстрый поиск AI или команды"
                  placeholder="Найти AI-сервис или команду…"
                  value={paletteQuery}
                  spellCheck={false}
                  onChange={(event) => { setPaletteQuery(event.target.value); setPaletteIndex(0); }}
                  onKeyDown={onPaletteKeyDown}
                />
                <kbd>Esc</kbd>
              </div>
              <div className="palette-results" role="listbox" aria-label="Результаты поиска">
                {paletteItems.length === 0 && (
                  <div className="palette-empty">Ничего не найдено. Попробуйте другое слово или добавьте сайт в каталог.</div>
                )}
                {paletteItems.map((item, index) => {
                  const active = index === activeIndex;
                  return (
                    <button key={item.key} type="button" role="option" aria-selected={active}
                      className={active ? "palette-item palette-item-active" : "palette-item"}
                      onMouseEnter={() => setPaletteIndex(index)}
                      onClick={() => void executePaletteItem(item)}>
                      {item.kind === "provider" ? (
                        <>
                          {item.provider.type === "website"
                            ? <ProviderBrandIcon providerId={item.provider.id} name={item.provider.name} size="small" />
                            : <span className="catalog-local-icon"><Icon name="local" size={14} /></span>}
                          <span className="palette-item-copy">
                            <strong>{item.provider.name}</strong>
                            <small>{item.provider.type === "website"
                              ? (item.provider.description ?? providerHostLabel(item.provider.url))
                              : "Локальный API · " + item.provider.host + ":" + item.provider.port}</small>
                          </span>
                          <span className="palette-item-meta">
                            {item.provider.type === "website" && item.provider.accessTier && (
                              <span className={"tier-badge tier-badge-" + item.provider.accessTier}>{accessTierLabel(item.provider.accessTier)}</span>
                            )}
                            {!item.provider.enabled && <span className="palette-item-off">скрыт</span>}
                            {item.provider.type === "website" && browserState.tabs.some((tab) => tab.providerId === item.provider.id) && (
                              <span className="palette-item-open">открыт</span>
                            )}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="palette-command-icon"><Icon name={item.command === "settings" ? "settings" : item.command === "availability" ? "gauge" : "grid"} size={15} /></span>
                          <span className="palette-item-copy"><strong>{item.label}</strong><small>{item.hint}</small></span>
                          <span className="palette-item-meta"><kbd>↵</kbd></span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="palette-foot"><span>↑↓ — выбор</span><span>Enter — открыть</span><span>Esc — закрыть</span></div>
            </div>
          </div>
        );
      })()}

      {menu && (
        <div className="context-backdrop" onClick={() => setMenu(null)} onContextMenu={(event) => { event.preventDefault(); setMenu(null); }}>
          <div className="context-menu" style={{ left: menu.x, top: menu.y }} onClick={(event) => event.stopPropagation()}>
            {menu.target.kind === "root" && <>
              <button type="button" onClick={() => invokeMenuAction("website-add")}>Add Website</button>
              <button type="button" onClick={() => invokeMenuAction("local-add")}>Add Local AI</button>
              <div className="context-divider" />
              <button type="button" onClick={() => invokeMenuAction("category-add")}>Add Category</button>
            </>}
            {menu.target.kind === "category" && <>
              <button type="button" onClick={() => invokeMenuAction("website-add")}>Add Website</button>
              <button type="button" onClick={() => invokeMenuAction("local-add")}>Add Local AI</button>
              <div className="context-divider" />
              <button type="button" onClick={() => invokeMenuAction("category-edit")}>Change</button>
              <button className="danger-menu-item" type="button" onClick={() => invokeMenuAction("category-delete")}>Delete</button>
            </>}
            {menu.target.kind === "provider" && <>
              {contextProvider?.type === "website" && <button type="button" onClick={() => invokeMenuAction("provider-info")}>О сервисе</button>}
              <button type="button" onClick={() => invokeMenuAction("provider-edit")}>Change</button>
              <button type="button" onClick={() => invokeMenuAction("favorite")}>{contextProvider?.favorite ? "Remove from Favorites" : "Add to Favorites"}</button>
              <div className="context-divider" />
              <button className="danger-menu-item" type="button" onClick={() => invokeMenuAction("provider-delete")}>Delete</button>
            </>}
            {menu.target.kind === "workspace-tab" && <>
              {contextWorkspaceTab?.kind === "website" && <button type="button" onClick={() => invokeMenuAction("tab-reload")}>Reload</button>}
              <button type="button" onClick={() => invokeMenuAction("tab-close")}>Close tab</button>
              <button type="button" onClick={() => invokeMenuAction("tab-close-others")}>Close other tabs</button>
              <div className="context-divider" />
              <button className="danger-menu-item" type="button" onClick={() => invokeMenuAction("tab-close-all")}>Close all tabs</button>
            </>}
          </div>
        </div>
      )}

      {modal?.kind === "provider-info" && !infoProvider && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-card" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="modal-heading">
              <div><div className="eyebrow">СПРАВКА О СЕРВИСЕ</div><h2>Сервис не найден</h2></div>
              <button className="icon-button close-button" type="button" onClick={() => setModal(null)} aria-label="Закрыть"><Icon name="close" /></button>
            </div>
            <p className="welcome-copy">Эта запись каталога была удалена или скрыта. Закройте окно и выберите другой сервис.</p>
            <div className="modal-actions">
              <button className="secondary-button" type="button" onClick={() => setModal(null)}>Закрыть</button>
            </div>
          </div>
        </div>
      )}

      {modal?.kind === "provider-info" && infoProvider && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-card provider-info-modal" role="dialog" aria-modal="true" aria-label={"О сервисе " + infoProvider.name} onClick={(event) => event.stopPropagation()}>
            <div className="modal-heading">
              <div>
                <div className="eyebrow">СПРАВКА О СЕРВИСЕ</div>
                <h2>{infoProvider.name}</h2>
              </div>
              <button className="icon-button close-button" type="button" onClick={() => setModal(null)} aria-label="Закрыть"><Icon name="close" /></button>
            </div>
            <ProviderInfoCard provider={infoProvider} />
            <div className="provider-info-links">
              {infoProvider.type === "website" && (
                <span><strong>Сайт:</strong> <code>{infoProvider.url}</code></span>
              )}
              {infoProvider.apiBaseUrl && (
                <span><strong>API:</strong> <code>{infoProvider.apiBaseUrl}</code></span>
              )}
              {infoProvider.type === "website" && infoProvider.lastVerified && (
                <span><strong>Данные источника:</strong> обновлены {new Date(infoProvider.lastVerified).toLocaleDateString()}</span>
              )}
            </div>
            <div className="modal-actions">
              <button className="secondary-button" type="button" onClick={() => setModal(null)}>Закрыть</button>
              {infoProvider.type === "website" && (
                <button className="primary-button" type="button"
                  onClick={() => { const provider = infoProvider; setModal(null); void openWebsite(provider); }}>Открыть сайт</button>
              )}
            </div>
          </div>
        </div>
      )}

      {modal && modal.kind !== "provider-info" && (
        <div className="modal-backdrop" onClick={() => !busy && setModal(null)}>
          <form className="modal-card" onSubmit={submitModal} onClick={(event) => event.stopPropagation()}>
            <div className="modal-heading">
              <div>
                <div className="eyebrow">CATALOG MANAGEMENT</div>
                <h2>{modal.kind === "category-add" ? "Add category" :
                  modal.kind === "category-edit" ? "Change category" :
                  modal.kind === "website-add" ? "Add website" :
                  modal.kind === "local-add" ? "Add Local AI" : "Change connection"}</h2>
              </div>
              <button className="icon-button close-button" type="button" onClick={() => setModal(null)} aria-label="Close"><Icon name="close" /></button>
            </div>

            <label className="form-field">
              <span>{modal.kind.startsWith("category") ? "Category name" : "Name"}</span>
              <input autoFocus required value={formName} onChange={(event) => setFormName(event.target.value)} placeholder={modal.kind === "category-add" ? "New category" : "Connection name"} />
            </label>

            {(modal.kind === "website-add" || (modal.kind === "provider-edit" && modalProvider?.type === "website")) && (
              <label className="form-field">
                <span>Website URL</span>
                <input required type="text" value={formUrl} onChange={(event) => setFormUrl(event.target.value)} placeholder="https://example.com" />
              </label>
            )}

            {(modal.kind === "local-add" || (modal.kind === "provider-edit" && modalProvider?.type === "local-api")) && <>
              <label className="form-field">
                <span>API type</span>
                <input value="openai (OpenAI-compatible)" readOnly />
              </label>
              <div className="form-grid">
                <label className="form-field">
                  <span>Host</span>
                  <input required value={formHost} onChange={(event) => setFormHost(event.target.value)} placeholder="localhost" />
                </label>
                <label className="form-field">
                  <span>Port</span>
                  <input required inputMode="numeric" value={formPort} onChange={(event) => setFormPort(event.target.value)} placeholder="11434" />
                </label>
              </div>
              <div className="form-note">Models are discovered from the OpenAI-compatible API when you open this connection or refresh its model list.</div>
            </>}

            {(modal.kind === "website-add" || modal.kind === "local-add" || modal.kind === "provider-edit") && (
              <div className="form-field">
                <span>Categories</span>
                <div className="category-checklist">
                  {catalog.categories.map((category) => (
                    <label key={category.id} className="checkbox-row">
                      <input type="checkbox" checked={formCategoryIds.includes(category.id)} onChange={() => toggleCategory(category.id)} />
                      <span>{category.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="modal-actions">
              <button className="secondary-button" type="button" disabled={busy} onClick={() => setModal(null)}>Cancel</button>
              <button className="primary-button" type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;
