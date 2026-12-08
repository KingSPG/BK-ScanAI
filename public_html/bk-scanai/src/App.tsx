import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Loader2, LogIn, ShieldCheck, X } from 'lucide-react';
import type { DashboardMetrics, DocumentRecord, ExtractedInvoice } from './types.ts';
import type { NavTab } from './components/Sidebar.tsx';
import { LandingPage, type CmsBranding } from './components/LandingPage.tsx';
import { BkLogo } from './components/BkLogo.tsx';
import { useAuth } from './context/AuthContext.tsx';
import { apiFetch } from './lib/apiClient.ts';

const Sidebar = lazy(() =>
  import('./components/Sidebar.tsx').then((m) => ({ default: m.Sidebar }))
);
const TopBar = lazy(() => import('./components/TopBar.tsx').then((m) => ({ default: m.TopBar })));
const DashboardView = lazy(() =>
  import('./components/DashboardView.tsx').then((m) => ({ default: m.DashboardView }))
);
const PlatformAdminView = lazy(() =>
  import('./components/PlatformAdminView.tsx').then((m) => ({ default: m.PlatformAdminView }))
);
const UploadView = lazy(() =>
  import('./components/UploadView.tsx').then((m) => ({ default: m.UploadView }))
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

export default function App() {
  const { user, loading: authLoading, authError, signInWithGoogle, signOutUser, getIdToken } =
    useAuth();

  const [surface, setSurface] = useState<'landing' | 'workspace'>('landing');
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

  const showToast = useCallback((type: 'info' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const refreshData = useCallback(async () => {
    if (!user) return;
    try {
      const [docsRes, metricsRes] = await Promise.all([
        apiFetch('/api/documents'),
        apiFetch('/api/metrics'),
      ]);
      if (!docsRes.ok || !metricsRes.ok) return;
      const docsJson = await docsRes.json();
      const metricsJson = await metricsRes.json();
      if (Array.isArray(docsJson.documents)) {
        setDocuments(docsJson.documents);
      }
      if (metricsJson && typeof metricsJson.totalDocuments === 'number') {
        setMetrics(metricsJson);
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

  const enterDashboard = (tab: NavTab = 'dashboard') => {
    setActiveTab(tab);
    setSurface('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
        <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB] p-4 dark:bg-slate-950">
          <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-8 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <BkLogo size={32} subtitle="Document Intelligence" />
              <button
                type="button"
                onClick={() => setSurface('landing')}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            </div>

            <div className="mt-6">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                <ShieldCheck className="h-4 w-4" />
                <span>{lang === 'bn' ? 'সুরক্ষিত ওয়ার্কস্পেস' : 'Protected Workspace'}</span>
              </div>
              <h1 className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'BK ScanAI-এ সাইন ইন করুন' : 'Sign in to BK ScanAI'}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'আপনার ডকুমেন্ট আপলোড, এআই এক্সট্র্যাকশন, ক্রস-ভেরিফিকেশন এবং ডেটা সংরক্ষণ করতে গুগল অ্যাকাউন্ট দিয়ে সাইন ইন করুন।'
                  : 'Sign in with Google to upload financial documents, extract structured invoice fields, run cross-verification, and manage your workspace.'}
              </p>
            </div>

            {authError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
            >
              <LogIn className="h-4 w-4" />
              <span>{lang === 'bn' ? 'গুগল দিয়ে সাইন ইন করুন' : 'Sign in with Google'}</span>
            </button>
          </div>
        </div>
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
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
            userName={user.displayName}
            userEmail={user.email}
            userPhotoUrl={user.photoURL}
            onSignOut={() => void signOutUser()}
          />

          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <TopBar
              searchQuery={searchQuery}
              onSearchChange={(val) => setSearchQuery(val)}
              onSearchSubmit={(val) => {
                setSearchQuery(val);
                setActiveTab('search');
              }}
              alertDocuments={alertDocuments}
              onInspectDocument={(doc) => setSelectedDoc(doc)}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              lang={lang}
              onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
              userName={user.displayName}
              userPhotoUrl={user.photoURL}
              onSignOut={() => void signOutUser()}
            />

            <main className="flex-1 overflow-y-auto p-4 sm:p-6">
              <div className="mx-auto max-w-[1400px]">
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
                    />
                  )}
                  {activeTab === 'admin' && <PlatformAdminView />}
                  {activeTab === 'upload' && (
                    <UploadView
                      documents={documents}
                      onUploadFiles={handleUploadFiles}
                      onRunSampleBatch={handleRunSampleBatch}
                      onReprocess={handleReprocess}
                      onInspectDocument={(doc) => setSelectedDoc(doc)}
                      uploading={uploading}
                    />
                  )}
                  {activeTab === 'search' && (
                    <SearchView
                      initialQuery={searchQuery}
                      onInspectDocument={(doc) => setSelectedDoc(doc)}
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
                  {activeTab === 'subscription' && <SubscriptionView />}
                  {activeTab === 'settings' && (
                    <SettingsView
                      darkMode={darkMode}
                      onToggleDarkMode={() => setDarkMode((d) => !d)}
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
          onInspectDocument={(doc) => {
            setSelectedDoc(doc);
          }}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          lang={lang}
          onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
          cmsBranding={cmsBranding}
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
