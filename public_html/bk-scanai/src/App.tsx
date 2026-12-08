import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Megaphone, X } from 'lucide-react';
import {
  DEFAULT_PLATFORM_CONFIG,
  type DashboardMetrics,
  type DocumentRecord,
  type ExtractedInvoice,
  type NotificationRecord,
  type PlatformConfig,
  type UserProfileRecord,
} from './types.ts';
import type { NavTab } from './components/Sidebar.tsx';
import { LandingPage, type CmsBranding } from './components/LandingPage.tsx';
import { AuthPage } from './components/AuthPage.tsx';
import { useAuth } from './context/AuthContext.tsx';
import { apiFetch } from './lib/apiClient.ts';

const Sidebar = lazy(() =>
  import('./components/Sidebar.tsx').then((m) => ({ default: m.Sidebar }))
);
const TopBar = lazy(() => import('./components/TopBar.tsx').then((m) => ({ default: m.TopBar })));
const DashboardView = lazy(() =>
  import('./components/DashboardView.tsx').then((m) => ({ default: m.DashboardView }))
);
const UploadView = lazy(() =>
  import('./components/UploadView.tsx').then((m) => ({ default: m.UploadView }))
);
const DataEntryWorkspaceView = lazy(() =>
  import('./components/DataEntryWorkspaceView.tsx').then((m) => ({ default: m.DataEntryWorkspaceView }))
);
const DataEntryAdminView = lazy(() =>
  import('./components/DataEntryAdminView.tsx').then((m) => ({ default: m.DataEntryAdminView }))
);
const SearchView = lazy(() =>
  import('./components/SearchView.tsx').then((m) => ({ default: m.SearchView }))
);
const ValidationQueueView = lazy(() =>
  import('./components/ValidationQueueView.tsx').then((m) => ({ default: m.ValidationQueueView }))
);
const ProcessedDocumentsView = lazy(() =>
  import('./components/ProcessedDocumentsView.tsx').then((m) => ({
    default: m.ProcessedDocumentsView,
  }))
);
const CrossVerificationView = lazy(() =>
  import('./components/CrossVerificationView.tsx').then((m) => ({
    default: m.CrossVerificationView,
  }))
);
const AnalyticsEvalView = lazy(() =>
  import('./components/AnalyticsEvalView.tsx').then((m) => ({ default: m.AnalyticsEvalView }))
);
const SubscriptionView = lazy(() =>
  import('./components/SubscriptionView.tsx').then((m) => ({ default: m.SubscriptionView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView.tsx').then((m) => ({ default: m.SettingsView }))
);
const DocumentInspectorModal = lazy(() =>
  import('./components/DocumentInspectorModal.tsx').then((m) => ({
    default: m.DocumentInspectorModal,
  }))
);

function WorkspaceLoader() {
  return (
    <div className="flex h-64 items-center justify-center text-slate-500 dark:text-slate-400">
      <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
    </div>
  );
}

function mergeModules(
  incomingMods?: Partial<PlatformConfig['dashboard']['modules']>
): PlatformConfig['dashboard']['modules'] {
  const base = DEFAULT_PLATFORM_CONFIG.dashboard.modules;
  return {
    dashboard: { ...base.dashboard, ...(incomingMods?.dashboard ?? {}) },
    upload: { ...base.upload, ...(incomingMods?.upload ?? {}) },
    data_entry: {
      ...base.data_entry,
      ...(incomingMods?.data_entry ?? {}),
      label:
        incomingMods?.data_entry?.label === 'BK Data Entry Operator'
          ? 'BK Data Entry'
          : incomingMods?.data_entry?.label || base.data_entry.label,
    },
    data_entry_admin: { ...(base.data_entry_admin ?? { enabled: true, label: 'Data Entry Admin' }), ...(incomingMods?.data_entry_admin ?? {}) },
    documents: { ...base.documents, ...(incomingMods?.documents ?? {}) },
    validation: { ...base.validation, ...(incomingMods?.validation ?? {}) },
    cross_verify: { ...base.cross_verify, ...(incomingMods?.cross_verify ?? {}) },
    search: { ...base.search, ...(incomingMods?.search ?? {}) },
    analytics: { ...base.analytics, ...(incomingMods?.analytics ?? {}) },
    subscription: { ...base.subscription, ...(incomingMods?.subscription ?? {}) },
    settings: { ...base.settings, ...(incomingMods?.settings ?? {}) },
    apiDocs: { ...base.apiDocs, ...(incomingMods?.apiDocs ?? {}) },
    landingLink: { ...base.landingLink, ...(incomingMods?.landingLink ?? {}) },
  };
}

function mergeClientPlatformConfig(raw: unknown): PlatformConfig {
  const incoming = (raw && typeof raw === 'object' ? raw : {}) as Partial<PlatformConfig>;
  return {
    homepage: {
      ...DEFAULT_PLATFORM_CONFIG.homepage,
      ...(incoming.homepage ?? {}),
      faqs:
        Array.isArray(incoming.homepage?.faqs) && incoming.homepage.faqs.length > 0
          ? incoming.homepage.faqs
          : DEFAULT_PLATFORM_CONFIG.homepage.faqs,
      navLinks: {
        ...DEFAULT_PLATFORM_CONFIG.homepage.navLinks,
        ...(incoming.homepage?.navLinks ?? {}),
      },
      sections: {
        ...DEFAULT_PLATFORM_CONFIG.homepage.sections,
        ...(incoming.homepage?.sections ?? {}),
      },
    },
    dashboard: {
      ...DEFAULT_PLATFORM_CONFIG.dashboard,
      ...(incoming.dashboard ?? {}),
      uploadLimits: {
        ...DEFAULT_PLATFORM_CONFIG.dashboard.uploadLimits,
        ...(incoming.dashboard?.uploadLimits ?? {}),
        maxFileSizeMb:
          incoming.documentProcessing?.maxFileSizeMb ??
          incoming.dashboard?.uploadLimits?.maxFileSizeMb ??
          DEFAULT_PLATFORM_CONFIG.dashboard.uploadLimits.maxFileSizeMb,
        maxFilesPerUpload:
          incoming.documentProcessing?.maxFilesPerUpload ??
          incoming.dashboard?.uploadLimits?.maxFilesPerUpload ??
          DEFAULT_PLATFORM_CONFIG.dashboard.uploadLimits.maxFilesPerUpload,
        allowedFormats:
          Array.isArray(incoming.documentProcessing?.allowedFormats) &&
          incoming.documentProcessing.allowedFormats.length > 0
            ? incoming.documentProcessing.allowedFormats
            : Array.isArray(incoming.dashboard?.uploadLimits?.allowedFormats) &&
                incoming.dashboard.uploadLimits.allowedFormats.length > 0
              ? incoming.dashboard.uploadLimits.allowedFormats
              : DEFAULT_PLATFORM_CONFIG.dashboard.uploadLimits.allowedFormats,
      },
      modules: mergeModules(incoming.dashboard?.modules),
      widgets: {
        ...DEFAULT_PLATFORM_CONFIG.dashboard.widgets,
        ...(incoming.dashboard?.widgets ?? {}),
      },
      topbar: {
        ...DEFAULT_PLATFORM_CONFIG.dashboard.topbar,
        ...(incoming.dashboard?.topbar ?? {}),
      },
    },
    pricing: {
      ...DEFAULT_PLATFORM_CONFIG.pricing,
      ...(incoming.pricing ?? {}),
    },
    subscriptionPlans:
      Array.isArray(incoming.subscriptionPlans) && incoming.subscriptionPlans.length > 0
        ? incoming.subscriptionPlans
        : DEFAULT_PLATFORM_CONFIG.subscriptionPlans,
    aiServices: {
      ...DEFAULT_PLATFORM_CONFIG.aiServices,
      ...(incoming.aiServices ?? {}),
      taskRouting: {
        ...DEFAULT_PLATFORM_CONFIG.aiServices.taskRouting,
        ...(incoming.aiServices?.taskRouting ?? {}),
      },
    },
    documentProcessing: {
      ...DEFAULT_PLATFORM_CONFIG.documentProcessing,
      ...(incoming.documentProcessing ?? {}),
    },
    ocr: {
      ...DEFAULT_PLATFORM_CONFIG.ocr,
      ...(incoming.ocr ?? {}),
      preprocessing: {
        ...DEFAULT_PLATFORM_CONFIG.ocr.preprocessing,
        ...(incoming.ocr?.preprocessing ?? {}),
      },
    },
    spreadsheet: {
      ...DEFAULT_PLATFORM_CONFIG.spreadsheet,
      ...(incoming.spreadsheet ?? {}),
      columnMapping: {
        ...DEFAULT_PLATFORM_CONFIG.spreadsheet.columnMapping,
        ...(incoming.spreadsheet?.columnMapping ?? {}),
      },
    },
    extractionConfig: {
      ...DEFAULT_PLATFORM_CONFIG.extractionConfig,
      ...(incoming.extractionConfig ?? {}),
      enabledFields: {
        ...DEFAULT_PLATFORM_CONFIG.extractionConfig.enabledFields,
        ...(incoming.extractionConfig?.enabledFields ?? {}),
      },
    },
    validationConfig: {
      ...DEFAULT_PLATFORM_CONFIG.validationConfig,
      ...(incoming.validationConfig ?? {}),
      customRules: Array.isArray(incoming.validationConfig?.customRules)
        ? incoming.validationConfig.customRules
        : DEFAULT_PLATFORM_CONFIG.validationConfig.customRules,
    },
    crossVerificationConfig: {
      ...DEFAULT_PLATFORM_CONFIG.crossVerificationConfig,
      ...(incoming.crossVerificationConfig ?? {}),
      matchFields: {
        ...DEFAULT_PLATFORM_CONFIG.crossVerificationConfig.matchFields,
        ...(incoming.crossVerificationConfig?.matchFields ?? {}),
      },
    },
    apiAdminConfig: {
      ...DEFAULT_PLATFORM_CONFIG.apiAdminConfig,
      ...(incoming.apiAdminConfig ?? {}),
      endpoints: {
        ...DEFAULT_PLATFORM_CONFIG.apiAdminConfig.endpoints,
        ...(incoming.apiAdminConfig?.endpoints ?? {}),
      },
    },
    searchConfig: {
      ...DEFAULT_PLATFORM_CONFIG.searchConfig,
      ...(incoming.searchConfig ?? {}),
      filters: {
        ...DEFAULT_PLATFORM_CONFIG.searchConfig.filters,
        ...(incoming.searchConfig?.filters ?? {}),
      },
    },
    queueConfig: {
      ...DEFAULT_PLATFORM_CONFIG.queueConfig,
      ...(incoming.queueConfig ?? {}),
    },
    notificationTemplates: {
      ...DEFAULT_PLATFORM_CONFIG.notificationTemplates,
      ...(incoming.notificationTemplates ?? {}),
    },
    system: {
      ...DEFAULT_PLATFORM_CONFIG.system,
      ...(incoming.system ?? {}),
    },
    roles: {
      ...DEFAULT_PLATFORM_CONFIG.roles,
      ...(incoming.roles ?? {}),
    },
    updatedAt: incoming.updatedAt,
  };
}

export default function App() {
  const { user, loading: authLoading, signOutUser, getIdToken } = useAuth();

  const [surface, setSurface] = useState<'landing' | 'auth' | 'workspace'>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      const h = window.location.hash.toLowerCase();
      if (p.endsWith('/signin') || p.endsWith('/signup') || h === '#/signin' || h === '#/signup') {
        return 'auth';
      }
    }
    return 'landing';
  });
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname.toLowerCase();
      const h = window.location.hash.toLowerCase();
      if (p.endsWith('/signup') || h === '#/signup') return 'signup';
    }
    return 'signin';
  });
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<DocumentRecord | null>(null);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<{ type: 'info' | 'error'; message: string } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [docsModalOpen, setDocsModalOpen] = useState(false);
  const [cmsBranding, setCmsBranding] = useState<CmsBranding | null>(null);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = window.localStorage.getItem('bk_platform_config');
        if (cached) return mergeClientPlatformConfig(JSON.parse(cached));
      } catch {
        // ignore invalid local cache
      }
    }
    return DEFAULT_PLATFORM_CONFIG;
  });
  const [notificationBanner, setNotificationBanner] = useState<{
    enabled: boolean;
    text: string;
  } | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [systemPublic, setSystemPublic] = useState<{
    maintenanceMode: boolean;
    registrationEnabled: boolean;
    requireEmailVerification: boolean;
  }>({
    maintenanceMode: false,
    registrationEnabled: true,
    requireEmailVerification: false,
  });
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('docintel-theme') === 'dark';
    }
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      window.localStorage.setItem('docintel-theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('docintel-theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    fetch('/api/platform-config')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            config?: PlatformConfig & {
              notificationBanner?: { enabled: boolean; text: string };
              systemPublic?: {
                maintenanceMode: boolean;
                registrationEnabled: boolean;
                requireEmailVerification: boolean;
              };
            };
          } | null
        ) => {
          if (!d?.config) return;
          const merged = mergeClientPlatformConfig(d.config);
          setPlatformConfig(merged);
          if (d.config.notificationBanner) {
            setNotificationBanner(d.config.notificationBanner);
          }
          if (d.config.systemPublic) {
            setSystemPublic(d.config.systemPublic);
          }
          try {
            window.localStorage.setItem('bk_platform_config', JSON.stringify(merged));
          } catch {
            // ignore storage quota errors
          }
          if (merged.dashboard.defaultLanguage === 'bn') {
            setLang('bn');
          }
          if (
            typeof window !== 'undefined' &&
            !window.localStorage.getItem('docintel-theme') &&
            merged.dashboard.defaultTheme === 'dark'
          ) {
            setDarkMode(true);
          }
        }
      )
      .catch(() => {});

    fetch('/api/cms/info')
      .then((r) => r.json())
      .then((d: { cmsSettings?: CmsBranding & { defaultLanguage?: string; defaultTheme?: string } }) => {
        const s = d?.cmsSettings;
        if (!s) return;
        setCmsBranding({
          siteName: s.siteName,
          tagline: s.tagline,
          heroTitle: s.heroTitle,
          heroSubtitle: s.heroSubtitle,
        });
        if (s.defaultLanguage === 'BN') {
          setLang('bn');
        }
        if (
          typeof window !== 'undefined' &&
          !window.localStorage.getItem('docintel-theme') &&
          s.defaultTheme === 'dark'
        ) {
          setDarkMode(true);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const seoTitle = platformConfig.homepage.seoTitle?.trim() || platformConfig.homepage.siteName;
    if (seoTitle && typeof document !== 'undefined') {
      document.title = seoTitle;
    }
    const metaDesc = platformConfig.homepage.metaDescription?.trim();
    if (metaDesc && typeof document !== 'undefined') {
      const metaEl = document.querySelector('meta[name="description"]');
      if (metaEl) metaEl.setAttribute('content', metaDesc);
    }
  }, [platformConfig.homepage.seoTitle, platformConfig.homepage.siteName, platformConfig.homepage.metaDescription]);

  useEffect(() => {
    const mod = platformConfig.dashboard.modules[activeTab];
    const role = userProfile?.role;
    const isPrivileged = role === 'super_admin' || role === 'admin';
    const roleDisallowed =
      role &&
      !isPrivileged &&
      Array.isArray(mod?.allowedRoles) &&
      mod.allowedRoles.length > 0 &&
      !mod.allowedRoles.includes(role);
    if (mod && (!mod.enabled || roleDisallowed)) {
      setActiveTab('dashboard');
    }
  }, [activeTab, platformConfig, userProfile?.role]);

  const showToast = useCallback((type: 'info' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const refreshData = useCallback(async () => {
    if (!user) return;
    try {
      const [docsRes, metricsRes, meRes, notifRes] = await Promise.all([
        apiFetch('/api/documents'),
        apiFetch('/api/metrics'),
        apiFetch('/api/me'),
        apiFetch('/api/me/notifications'),
      ]);
      if (docsRes.ok) {
        const docsJson = await docsRes.json();
        if (Array.isArray(docsJson.documents)) {
          setDocuments(docsJson.documents);
        }
      }
      if (metricsRes.ok) {
        const metricsJson = await metricsRes.json();
        if (metricsJson && typeof metricsJson.totalDocuments === 'number') {
          setMetrics(metricsJson);
        }
      }
      if (meRes.ok) {
        const meJson = await meRes.json();
        if (meJson?.profile) {
          setUserProfile(meJson.profile as UserProfileRecord);
        }
      }
      if (notifRes.ok) {
        const notifJson = await notifRes.json();
        if (Array.isArray(notifJson?.notifications)) {
          setNotifications(notifJson.notifications as NotificationRecord[]);
        }
      }
    } catch {
      // ignore transient errors
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setDocuments([]);
      setMetrics(null);
      setSelectedDoc(null);
      setUserProfile(null);
      setNotifications([]);
      return;
    }

    refreshData();

    const controller = new AbortController();
    let cancelled = false;

    const connectSse = async () => {
      const token = await getIdToken();
      if (!token || cancelled) return;
      try {
        const resp = await fetch('/api/events', {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          signal: controller.signal,
        });
        if (!resp.ok || !resp.body) return;

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const lines = frame.split('\n');
            let eventName = 'message';
            let dataLine = '';
            for (const line of lines) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
            }
            if (!dataLine) continue;

            if (eventName === 'document:deleted') {
              void refreshData();
            } else if (
              eventName === 'document:queued' ||
              eventName === 'document:progress' ||
              eventName === 'document:completed' ||
              eventName === 'document:failed'
            ) {
              try {
                const updatedDoc = JSON.parse(dataLine) as DocumentRecord;
                setDocuments((prev) => {
                  const exists = prev.some((d) => d.id === updatedDoc.id);
                  if (exists) return prev.map((d) => (d.id === updatedDoc.id ? updatedDoc : d));
                  return [updatedDoc, ...prev];
                });
                setSelectedDoc((prev) => (prev && prev.id === updatedDoc.id ? updatedDoc : prev));
                apiFetch('/api/metrics')
                  .then((r) => r.json())
                  .then((m) => {
                    if (m && typeof m.totalDocuments === 'number') setMetrics(m);
                  })
                  .catch(() => {});
              } catch {
                // ignore parse errors
              }
            }
          }
        }
      } catch {
        // stream closed or aborted
      }
    };

    void connectSse();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [user, getIdToken, refreshData]);

  const handleUploadFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setUploading(true);
    try {
      const formData = new FormData();
      fileArray.forEach((file) => formData.append('files', file));

      const res = await apiFetch('/api/documents/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Upload failed');
      }
      if (data?.profile) {
        setUserProfile(data.profile as UserProfileRecord);
      }
      const queuedCount = Array.isArray(data.queued) ? data.queued.length : 0;
      const rejectedCount = Array.isArray(data.rejected) ? data.rejected.length : 0;
      if (rejectedCount > 0) {
        showToast(
          'error',
          `Queued ${queuedCount} file(s); rejected ${rejectedCount} unsupported file(s).`
        );
      } else {
        showToast('info', `Queued ${queuedCount} document(s) for background OCR & extraction.`);
      }
      await refreshData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleRunSampleBatch = async () => {
    setUploading(true);
    try {
      const res = await apiFetch('/api/documents/sample-batch', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to enqueue sample batch');
      if (data?.profile) {
        setUserProfile(data.profile as UserProfileRecord);
      }
      showToast(
        'info',
        `Enqueued ${data.queued?.length ?? 4} sample documents (PDF, XLSX, PNG, and corrupt PDF check).`
      );
      await refreshData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Sample batch failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveCorrection = async (
    id: string,
    extractedData: ExtractedInvoice,
    approveOverride: boolean
  ) => {
    const res = await apiFetch(`/api/documents/${id}/correct`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ extractedData, approveOverride }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to save corrections');
    }
    showToast('info', 'Corrections saved and re-validated.');
    await refreshData();
  };

  const handleReprocess = async (id: string) => {
    const res = await apiFetch(`/api/documents/${id}/reprocess`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Unable to reprocess document');
      return;
    }
    showToast('info', 'Document re-queued for background processing.');
    await refreshData();
  };

  const handleDelete = async (id: string) => {
    const res = await apiFetch(`/api/documents/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('info', 'Document deleted.');
      await refreshData();
    }
  };

  const alertDocuments = documents.filter(
    (d) => d.status === 'needs_review' || d.status === 'failed'
  );

  const enterDashboard = (tab?: NavTab) => {
    const targetTab = tab ?? platformConfig.dashboard.defaultTab ?? 'dashboard';
    setActiveTab(targetTab);
    if (!user && !authLoading) {
      setAuthMode('signin');
      setSurface('auth');
    } else {
      setSurface('workspace');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAuthPage = (mode: 'signin' | 'signup' = 'signin') => {
    setAuthMode(mode);
    setSurface('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMarkNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      await apiFetch(`/api/me/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
    } catch {
      // ignore non-critical error
    }
  };

  const handleOpenWorkshopAdmin = async (redirectPath = '/ws-admin/') => {
    try {
      const res = await apiFetch(
        `/api/admin/workshop-sso?redirect=${encodeURIComponent(redirectPath)}`
      );
      const data = await res.json();
      if (res.ok && data?.ssoUrl) {
        window.location.assign(String(data.ssoUrl));
        return;
      }
      showToast('error', data?.error || 'Unable to launch Workshop Admin SSO.');
    } catch {
      window.location.assign(redirectPath);
    }
  };

  const renderWorkspaceContent = () => {
    if (authLoading) {
      return (
        <div className="flex h-screen items-center justify-center bg-[#F4F7FB] dark:bg-slate-950">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
      );
    }

    if (!user) {
      return (
        <AuthPage
          initialMode={authMode}
          lang={lang}
          registrationEnabled={systemPublic.registrationEnabled}
          maintenanceMode={systemPublic.maintenanceMode}
          onBackToHome={() => setSurface('landing')}
          onAuthenticated={() => setSurface('workspace')}
        />
      );
    }

    return (
      <Suspense
        fallback={
          <div className="flex h-screen items-center justify-center bg-[#F4F7FB] dark:bg-slate-950">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          </div>
        }
      >
        <div className="flex h-screen overflow-hidden bg-[#F4F7FB] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
          <Sidebar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            reviewCount={alertDocuments.length}
            totalPagesProcessed={metrics?.totalPagesProcessed ?? 0}
            onOpenDocs={() => setDocsModalOpen(true)}
            onBackToLanding={() => setSurface('landing')}
            onOpenWorkshopAdmin={() => void handleOpenWorkshopAdmin('/ws-admin/')}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
            userName={user.displayName}
            userEmail={user.email}
            userPhotoUrl={user.photoURL}
            userProfile={userProfile}
            onSignOut={() => void signOutUser()}
            dashboardConfig={platformConfig.dashboard}
            siteName={platformConfig.homepage.siteName}
          />

          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <TopBar
              activeTab={activeTab}
              searchQuery={searchQuery}
              onSearchChange={(val) => setSearchQuery(val)}
              onSearchSubmit={(val) => {
                setSearchQuery(val);
                setActiveTab('search');
              }}
              alertDocuments={alertDocuments}
              notifications={notifications}
              onMarkNotificationRead={handleMarkNotificationRead}
              onInspectDocument={(doc) => setSelectedDoc(doc)}
              onOpenBilling={() => setActiveTab('subscription')}
              onOpenWorkshopAdmin={() => void handleOpenWorkshopAdmin('/ws-admin/')}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              lang={lang}
              onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
              userName={user.displayName}
              userPhotoUrl={user.photoURL}
              userProfile={userProfile}
              onSignOut={() => void signOutUser()}
              topbarConfig={platformConfig.dashboard.topbar}
            />

            <main className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="mx-auto max-w-[1400px] space-y-5">
                {systemPublic.maintenanceMode && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Scheduled maintenance mode is active. Document uploads are temporarily paused.
                    </span>
                  </div>
                )}

                {notificationBanner?.enabled &&
                  notificationBanner.text.trim() &&
                  !bannerDismissed && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                      <div className="flex items-center gap-2.5">
                        <Megaphone className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                        <span>{notificationBanner.text}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBannerDismissed(true)}
                        className="rounded-lg p-1 text-blue-600 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-blue-900/50"
                        aria-label="Dismiss announcement"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                {platformConfig.dashboard.modules[activeTab]?.maintenanceMode && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      The {platformConfig.dashboard.modules[activeTab]?.label} module is currently
                      in scheduled maintenance mode. Actions may be restricted.
                    </span>
                  </div>
                )}

                <Suspense fallback={<WorkspaceLoader />}>
                  {activeTab === 'dashboard' && (
                    <DashboardView
                      metrics={metrics}
                      documents={documents}
                      onUploadFiles={handleUploadFiles}
                      onRunSampleBatch={handleRunSampleBatch}
                      onNavigate={setActiveTab}
                      onInspectDocument={(doc) => setSelectedDoc(doc)}
                      uploading={uploading}
                      lang={lang}
                      dashboardConfig={platformConfig.dashboard}
                      userProfile={userProfile}
                    />
                  )}
                  {activeTab === 'upload' && (
                    <UploadView
                      documents={documents}
                      onUploadFiles={handleUploadFiles}
                      onRunSampleBatch={handleRunSampleBatch}
                      onReprocess={handleReprocess}
                      onInspectDocument={(doc) => setSelectedDoc(doc)}
                      uploading={uploading}
                      uploadLimits={platformConfig.dashboard.uploadLimits}
                      userProfile={userProfile}
                    />
                  )}
                  {activeTab === 'data_entry' && (
                    <DataEntryWorkspaceView userProfile={userProfile} />
                  )}
                  {activeTab === 'data_entry_admin' && (
                    <DataEntryAdminView
                      onOpenWorkshopAdmin={() =>
                        void handleOpenWorkshopAdmin(
                          '/ws-admin/plugin-page?slug=bk-scanai-data-entry&section=data-entry-admin'
                        )
                      }
                    />
                  )}
                  {activeTab === 'search' && (
                    <SearchView
                      initialQuery={searchQuery}
                      onInspectDocument={(doc) => setSelectedDoc(doc)}
                      searchConfig={platformConfig.searchConfig}
                    />
                  )}
                  {activeTab === 'validation' && (
                    <ValidationQueueView
                      documents={documents}
                      onInspectDocument={(doc) => setSelectedDoc(doc)}
                      onReprocess={handleReprocess}
                    />
                  )}
                  {activeTab === 'documents' && (
                    <ProcessedDocumentsView
                      documents={documents}
                      onInspectDocument={(doc) => setSelectedDoc(doc)}
                      onReprocess={handleReprocess}
                      onDelete={handleDelete}
                    />
                  )}
                  {activeTab === 'cross_verify' && (
                    <CrossVerificationView documents={documents} />
                  )}
                  {activeTab === 'analytics' && <AnalyticsEvalView metrics={metrics} />}
                  {activeTab === 'subscription' && (
                    <SubscriptionView
                      pricingConfig={platformConfig.pricing}
                      subscriptionPlans={platformConfig.subscriptionPlans}
                      userProfile={userProfile}
                      onProfileUpdated={(profile) => setUserProfile(profile)}
                    />
                  )}
                  {activeTab === 'settings' && (
                    <SettingsView
                      darkMode={darkMode}
                      onToggleDarkMode={() => setDarkMode((d) => !d)}
                      lang={lang}
                      onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
                      userProfile={userProfile}
                      onProfileUpdated={(profile) => setUserProfile(profile)}
                    />
                  )}
                </Suspense>
              </div>
            </main>
          </div>
        </div>
      </Suspense>
    );
  };

  return (
    <>
      {surface === 'landing' ? (
        <LandingPage
          metrics={metrics}
          documents={documents}
          onEnterDashboard={enterDashboard}
          onOpenAuth={openAuthPage}
          onInspectDocument={(doc) => {
            setSelectedDoc(doc);
          }}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          lang={lang}
          onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
          cmsBranding={cmsBranding}
          platformConfig={platformConfig}
        />
      ) : surface === 'auth' && !user ? (
        <AuthPage
          initialMode={authMode}
          lang={lang}
          registrationEnabled={systemPublic.registrationEnabled}
          maintenanceMode={systemPublic.maintenanceMode}
          onBackToHome={() => setSurface('landing')}
          onAuthenticated={() => setSurface('workspace')}
        />
      ) : (
        renderWorkspaceContent()
      )}

      {selectedDoc && (
        <Suspense fallback={null}>
          <DocumentInspectorModal
            document={selectedDoc}
            onClose={() => setSelectedDoc(null)}
            onSaveCorrection={handleSaveCorrection}
            onReprocess={handleReprocess}
            onDelete={handleDelete}
          />
        </Suspense>
      )}

      {docsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                BK ScanAI REST API & Pipeline Guide
              </h2>
              <button
                type="button"
                onClick={() => setDocsModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <p>
                <strong>Supported Formats:</strong> PDF (born-digital & scanned), JPG, PNG, TIFF
                (decoded via UTIF), XLSX, XLS, and CSV.
              </p>
              <p>
                <strong>Anti-Hallucination Extraction:</strong> Powered by Gemini 4 Hydrogen with
                strict JSON schema enforcement; illegible or absent fields return{' '}
                <code className="font-mono">null</code> and trigger Validation Center review.
              </p>
              <div className="rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] text-slate-200">
                <div>POST /api/documents/upload (Authorization: Bearer &lt;token&gt;)</div>
                <div>GET /api/documents/search?q=...&amp;mode=hybrid</div>
                <div>PATCH /api/documents/:id/correct</div>
                <div>POST /api/documents/:id/reprocess</div>
                <div>POST /api/cross-verify</div>
                <div>POST /api/evaluation/run</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200'
              : 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-600"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
