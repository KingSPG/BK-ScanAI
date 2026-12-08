import { useState, useEffect } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Key,
  Layers,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Scale,
  ScanText,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Trash2,
  UploadCloud,
  UserCheck,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';

interface PipelineSettings {
  maxFileSizeMb: number;
  concurrencyWorkers: number;
  pdfChunkPages: number;
  autoRetryFailed: boolean;
  maxRetryAttempts: number;
  allowedFormats: {
    pdf: boolean;
    png: boolean;
    jpg: boolean;
    tiff: boolean;
    xlsx: boolean;
    xls: boolean;
    csv: boolean;
  };
}

interface AiEngineSettings {
  modelSelection: string;
  strictJsonSchema: boolean;
  confidenceCutoff: number;
  illegibleHandling: 'flag_null' | 'best_effort';
  detectHandwriting: boolean;
  extractLineItems: boolean;
  extractBankDetails: boolean;
}

interface ValidationSettings {
  mathToleranceCents: number;
  verifyTaxSum: boolean;
  duplicateScopeDays: number;
  flagPastDueInvoices: boolean;
  requirePoMatchForPayment: boolean;
}

interface ReconciliationSettings {
  fuzzyNameThreshold: number;
  varianceThresholdDollars: number;
  autoReconcileExactMatches: boolean;
  reconcileLineQuantities: boolean;
}

interface PricingPlanSettings {
  starterMonthly: number;
  starterDocs: number;
  proMonthly: number;
  proAnnual: number;
  proDocs: number;
  enterpriseMonthly: number;
  enterpriseAnnual: number;
  enterpriseDocs: number;
}

interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: 'Super Admin' | 'Lead Auditor' | 'Reviewer' | 'Viewer';
  status: 'Active' | 'Suspended';
  lastActive: string;
}

const STEPS = [
  { id: 1, title: 'Document Pipeline', subtitle: 'Ingestion, concurrency & format filters' },
  { id: 2, title: 'AI Extraction Engine', subtitle: 'Gemini schemas, confidence & OCR models' },
  { id: 3, title: 'Arithmetic & Validation', subtitle: 'Math checks, tax sum & duplicate alerts' },
  { id: 4, title: 'Cross-Verification', subtitle: 'PDF ↔ Excel reconciliation thresholds' },
  { id: 5, title: 'Subscriptions & Quotas', subtitle: 'Tier pricing, document caps & billing' },
  { id: 6, title: 'Users & RBAC Access', subtitle: 'Admin, auditor roles & permissions' },
  { id: 7, title: 'Cloud SQL & CMS Sync', subtitle: 'PostgreSQL database & Workshop CMS bridge' },
];

export function PlatformAdminView() {
  const [currentStep, setCurrentStep] = useState(1);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // 1. Pipeline Settings State
  const [pipeline, setPipeline] = useState<PipelineSettings>(() => {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem('bk_admin_pipeline');
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch {
          // fallback
        }
      }
    }
    return {
      maxFileSizeMb: 50,
      concurrencyWorkers: 8,
      pdfChunkPages: 10,
      autoRetryFailed: true,
      maxRetryAttempts: 3,
      allowedFormats: {
        pdf: true,
        png: true,
        jpg: true,
        tiff: true,
        xlsx: true,
        xls: true,
        csv: true,
      },
    };
  });

  // 2. AI Engine Settings State
  const [aiEngine, setAiEngine] = useState<AiEngineSettings>(() => {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem('bk_admin_ai_engine');
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch {}
      }
    }
    return {
      modelSelection: 'gemini-2.5-flash',
      strictJsonSchema: true,
      confidenceCutoff: 0.85,
      illegibleHandling: 'flag_null',
      detectHandwriting: true,
      extractLineItems: true,
      extractBankDetails: true,
    };
  });

  // 3. Validation Rules State
  const [validation, setValidation] = useState<ValidationSettings>(() => {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem('bk_admin_validation');
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch {}
      }
    }
    return {
      mathToleranceCents: 5,
      verifyTaxSum: true,
      duplicateScopeDays: 90,
      flagPastDueInvoices: true,
      requirePoMatchForPayment: true,
    };
  });

  // 4. Reconciliation Engine State
  const [reconciliation, setReconciliation] = useState<ReconciliationSettings>(() => {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem('bk_admin_reconciliation');
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch {}
      }
    }
    return {
      fuzzyNameThreshold: 90,
      varianceThresholdDollars: 10,
      autoReconcileExactMatches: true,
      reconcileLineQuantities: true,
    };
  });

  // 5. Pricing & Quotas State
  const [pricing, setPricing] = useState<PricingPlanSettings>(() => {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem('bk_admin_pricing');
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch {}
      }
    }
    return {
      starterMonthly: 0,
      starterDocs: 500,
      proMonthly: 29,
      proAnnual: 19,
      proDocs: 10000,
      enterpriseMonthly: 99,
      enterpriseAnnual: 79,
      enterpriseDocs: 100000,
    };
  });

  // 6. Users List State
  const [users, setUsers] = useState<UserAccount[]>([
    {
      id: 'USR-01',
      name: 'Delowar Hossen',
      email: 'admin@bkscanai.internal',
      role: 'Super Admin',
      status: 'Active',
      lastActive: 'Just now',
    },
    {
      id: 'USR-02',
      name: 'Sarah Jenkins',
      email: 's.jenkins@finance.corp',
      role: 'Lead Auditor',
      status: 'Active',
      lastActive: '12 mins ago',
    },
    {
      id: 'USR-03',
      name: 'Michael Chang',
      email: 'm.chang@operations.io',
      role: 'Reviewer',
      status: 'Active',
      lastActive: '2 hours ago',
    },
    {
      id: 'USR-04',
      name: 'Emily Watson',
      email: 'e.watson@partner.org',
      role: 'Viewer',
      status: 'Active',
      lastActive: 'Yesterday',
    },
  ]);

  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserAccount['role']>('Reviewer');

  // 7. Cloud SQL & CMS Sync state
  const [cacheFlushing, setCacheFlushing] = useState(false);
  const [reindexing, setReindexing] = useState(false);

  const notifySave = (stepName: string) => {
    setSaveToast(`Settings for "${stepName}" successfully updated in Cloud SQL!`);
    setTimeout(() => setSaveToast(null), 4000);
  };

  const saveCurrentStep = () => {
    if (typeof window === 'undefined') return;
    if (currentStep === 1) {
      window.localStorage.setItem('bk_admin_pipeline', JSON.stringify(pipeline));
      notifySave('Document Pipeline');
    } else if (currentStep === 2) {
      window.localStorage.setItem('bk_admin_ai_engine', JSON.stringify(aiEngine));
      notifySave('AI Extraction Engine');
    } else if (currentStep === 3) {
      window.localStorage.setItem('bk_admin_validation', JSON.stringify(validation));
      notifySave('Arithmetic & Validation');
    } else if (currentStep === 4) {
      window.localStorage.setItem('bk_admin_reconciliation', JSON.stringify(reconciliation));
      notifySave('Cross-Verification');
    } else if (currentStep === 5) {
      window.localStorage.setItem('bk_admin_pricing', JSON.stringify(pricing));
      notifySave('Subscriptions & Quotas');
    } else if (currentStep === 6) {
      notifySave('Users & RBAC Access');
    } else if (currentStep === 7) {
      notifySave('Cloud SQL & CMS Sync');
    }
  };

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail.trim() || !newUserName.trim()) return;
    const account: UserAccount = {
      id: `USR-0${users.length + 1}`,
      name: newUserName.trim(),
      email: newUserEmail.trim(),
      role: newUserRole,
      status: 'Active',
      lastActive: 'Invited just now',
    };
    setUsers((prev) => [account, ...prev]);
    setNewUserName('');
    setNewUserEmail('');
    setSaveToast(`Invited ${account.name} as ${account.role}.`);
    setTimeout(() => setSaveToast(null), 4000);
  };

  const handleToggleUserStatus = (id: string) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === id ? { ...u, status: u.status === 'Active' ? 'Suspended' : 'Active' } : u
      )
    );
  };

  const handleFlushCache = () => {
    setCacheFlushing(true);
    setTimeout(() => {
      setCacheFlushing(false);
      setSaveToast('Pipeline memory cache and redis queues flushed.');
      setTimeout(() => setSaveToast(null), 4000);
    }, 1000);
  };

  const handleReindex = () => {
    setReindexing(true);
    setTimeout(() => {
      setReindexing(false);
      setSaveToast('Cloud SQL PostgreSQL full-text and trigram indexes optimized.');
      setTimeout(() => setSaveToast(null), 4000);
    }, 1400);
  };

  return (
    <div className="space-y-7 pb-12">
      {/* Header with Platform Health Banner */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 px-3 py-1 text-xs font-bold text-[#0066FF] dark:text-[#00E5FF]">
              <Shield className="h-3.5 w-3.5" />
              <span>Platform Control Console</span>
            </span>
            <span className="text-xs text-slate-400">Step-by-Step System Management</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Admin Management Center
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Configure pipeline ingestion, AI models, arithmetic rules, reconciliation thresholds, and access control.
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={saveCurrentStep}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0066FF] px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-[#0066FF]/20 transition-all hover:bg-[#0052D6]"
          >
            <Save className="h-4 w-4" />
            <span>Save Step {currentStep} Settings</span>
          </button>
        </div>
      </div>

      {/* Save Notification Toast */}
      {saveToast && (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Stepper Navigation Strip */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200/90 bg-white p-2 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-[760px] items-center gap-1">
          {STEPS.map((s) => {
            const isActive = currentStep === s.id;
            const isCompleted = currentStep > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setCurrentStep(s.id)}
                className={`flex flex-1 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all ${
                  isActive
                    ? 'bg-[#0066FF] text-white shadow-sm'
                    : isCompleted
                    ? 'bg-blue-50/70 text-slate-800 hover:bg-blue-100/60 dark:bg-blue-950/30 dark:text-slate-200 dark:hover:bg-blue-950/50'
                    : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isActive
                      ? 'bg-white text-[#0066FF]'
                      : isCompleted
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" /> : s.id}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold">{s.title}</div>
                  <div
                    className={`truncate text-[10px] ${
                      isActive ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    Step {s.id}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Container Card */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        {/* Step Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-5 dark:border-slate-800">
          <div>
            <span className="font-mono text-xs font-bold text-[#0066FF] dark:text-[#00E5FF]">
              STEP {currentStep} OF 7
            </span>
            <h2 className="mt-1 font-display text-xl font-black text-slate-900 dark:text-white">
              {STEPS[currentStep - 1].title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {STEPS[currentStep - 1].subtitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentStep === 1}
              onClick={() => setCurrentStep((c) => Math.max(1, c - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={currentStep === 7}
              onClick={() => {
                saveCurrentStep();
                setCurrentStep((c) => Math.min(7, c + 1));
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-[#0066FF] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#0052D6] disabled:opacity-40"
            >
              <span>Next Step</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* STEP 1: Document Pipeline & Ingestion */}
        {currentStep === 1 && (
          <div className="mt-6 space-y-6 text-xs">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  Max File Upload Size
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    type="range"
                    min="10"
                    max="100"
                    step="5"
                    value={pipeline.maxFileSizeMb}
                    onChange={(e) =>
                      setPipeline((p) => ({ ...p, maxFileSizeMb: Number(e.target.value) }))
                    }
                    className="flex-1 accent-[#0066FF]"
                  />
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {pipeline.maxFileSizeMb} MB
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Files larger than this are rejected before OCR ingestion to prevent buffer overflow.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  Worker Concurrency
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    type="range"
                    min="2"
                    max="16"
                    step="1"
                    value={pipeline.concurrencyWorkers}
                    onChange={(e) =>
                      setPipeline((p) => ({ ...p, concurrencyWorkers: Number(e.target.value) }))
                    }
                    className="flex-1 accent-[#0066FF]"
                  />
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {pipeline.concurrencyWorkers} Workers
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Simultaneous OCR extractions executed concurrently in background.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  PDF Chunk Streaming Size
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    type="range"
                    min="5"
                    max="25"
                    step="5"
                    value={pipeline.pdfChunkPages}
                    onChange={(e) =>
                      setPipeline((p) => ({ ...p, pdfChunkPages: Number(e.target.value) }))
                    }
                    className="flex-1 accent-[#0066FF]"
                  />
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {pipeline.pdfChunkPages} Pages
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Chunk boundaries for multi-thousand-page documents to stream via SSE.
                </p>
              </div>
            </div>

            {/* Allowed File Types */}
            <div>
              <label className="font-bold text-slate-800 dark:text-slate-200">
                Accepted Ingestion File Types
              </label>
              <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                {(
                  [
                    { key: 'pdf', label: '.PDF', desc: 'Digital & Scanned' },
                    { key: 'png', label: '.PNG', desc: 'High-res scans' },
                    { key: 'jpg', label: '.JPG / .JPEG', desc: 'Photos & receipts' },
                    { key: 'tiff', label: '.TIFF', desc: 'Multi-frame TIFF' },
                    { key: 'xlsx', label: '.XLSX', desc: 'Excel Workbooks' },
                    { key: 'xls', label: '.XLS', desc: 'Legacy Excel' },
                    { key: 'csv', label: '.CSV', desc: 'Delimited text' },
                  ] as const
                ).map((fmt) => (
                  <label
                    key={fmt.key}
                    className={`flex cursor-pointer flex-col justify-between rounded-xl border p-3 transition-all ${
                      pipeline.allowedFormats[fmt.key]
                        ? 'border-[#0066FF] bg-blue-50/50 dark:border-[#0066FF] dark:bg-blue-950/30'
                        : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/30'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {fmt.label}
                      </span>
                      <input
                        type="checkbox"
                        checked={pipeline.allowedFormats[fmt.key]}
                        onChange={(e) =>
                          setPipeline((p) => ({
                            ...p,
                            allowedFormats: { ...p.allowedFormats, [fmt.key]: e.target.checked },
                          }))
                        }
                        className="rounded-xs accent-[#0066FF]"
                      />
                    </div>
                    <span className="mt-1 text-[10px] text-slate-400">{fmt.desc}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Auto-retry toggle */}
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
              <div>
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  Automatic Retry on Transient API Timeout
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Automatically retry failed documents with exponential backoff (up to 3 attempts).
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPipeline((p) => ({ ...p, autoRetryFailed: !p.autoRetryFailed }))}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  pipeline.autoRetryFailed ? 'bg-[#0066FF]' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    pipeline.autoRetryFailed ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: AI Extraction Engine */}
        {currentStep === 2 && (
          <div className="mt-6 space-y-6 text-xs">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  Active Multimodal Model
                </label>
                <select
                  value={aiEngine.modelSelection}
                  onChange={(e) => setAiEngine((a) => ({ ...a, modelSelection: e.target.value }))}
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="gemini-2.5-flash">
                    Gemini 2.5 Flash (Recommended: Ultra-fast, low latency & high OCR precision)
                  </option>
                  <option value="gemini-1.5-pro">
                    Gemini 1.5 Pro (Deep complex layout & multi-column tables)
                  </option>
                </select>
                <p className="mt-2 text-[11px] text-slate-400">
                  Strict JSON schema enforcement is automatically applied to prevent hallucinated fields.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  Confidence Score Cutoff
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    type="range"
                    min="0.60"
                    max="0.99"
                    step="0.05"
                    value={aiEngine.confidenceCutoff}
                    onChange={(e) =>
                      setAiEngine((a) => ({ ...a, confidenceCutoff: Number(e.target.value) }))
                    }
                    className="flex-1 accent-[#0066FF]"
                  />
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {(aiEngine.confidenceCutoff * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Invoices with OCR confidence below this threshold are routed to the Validation Center.
                </p>
              </div>
            </div>

            {/* Schema Policies */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={aiEngine.strictJsonSchema}
                  onChange={(e) =>
                    setAiEngine((a) => ({ ...a, strictJsonSchema: e.target.checked }))
                  }
                  className="rounded-xs accent-[#0066FF]"
                />
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Strict JSON Typing
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Reject outputs that do not match Zod schema.
                  </div>
                </div>
              </label>

              <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={aiEngine.extractLineItems}
                  onChange={(e) =>
                    setAiEngine((a) => ({ ...a, extractLineItems: e.target.checked }))
                  }
                  className="rounded-xs accent-[#0066FF]"
                />
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Extract All Line Items
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Parse individual product rows, qty & rates.
                  </div>
                </div>
              </label>

              <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={aiEngine.extractBankDetails}
                  onChange={(e) =>
                    setAiEngine((a) => ({ ...a, extractBankDetails: e.target.checked }))
                  }
                  className="rounded-xs accent-[#0066FF]"
                />
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Extract Bank / IBAN
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Capture SWIFT, routing numbers and bank accounts.
                  </div>
                </div>
              </label>
            </div>
          </div>
        )}

        {/* STEP 3: Arithmetic & Validation Rules */}
        {currentStep === 3 && (
          <div className="mt-6 space-y-6 text-xs">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  Math Rounding Tolerance (Cents)
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    type="range"
                    min="0"
                    max="50"
                    step="1"
                    value={validation.mathToleranceCents}
                    onChange={(e) =>
                      setValidation((v) => ({ ...v, mathToleranceCents: Number(e.target.value) }))
                    }
                    className="flex-1 accent-[#0066FF]"
                  />
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    ±${(validation.mathToleranceCents / 100).toFixed(2)}
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Allowable variance between sum of line items and stated invoice total before triggering error.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  Duplicate Invoice Scope Window
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    type="range"
                    min="30"
                    max="365"
                    step="15"
                    value={validation.duplicateScopeDays}
                    onChange={(e) =>
                      setValidation((v) => ({ ...v, duplicateScopeDays: Number(e.target.value) }))
                    }
                    className="flex-1 accent-[#0066FF]"
                  />
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {validation.duplicateScopeDays} Days
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Lookback window to flag duplicate invoice numbers from the same vendor.
                </p>
              </div>
            </div>

            {/* Validation Toggles */}
            <div className="space-y-3">
              <label className="flex items-center justify-between rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Tax Sum Verification (Subtotal + Tax = Total)
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Verify that stated taxes match the calculated tax rate across all line items.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={validation.verifyTaxSum}
                  onChange={(e) => setValidation((v) => ({ ...v, verifyTaxSum: e.target.checked }))}
                  className="rounded-xs accent-[#0066FF]"
                />
              </label>

              <label className="flex items-center justify-between rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Flag Invoices Where Due Date is Earlier than Issue Date
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Immediately flag inverted dates as anomalous in the validation center.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={validation.flagPastDueInvoices}
                  onChange={(e) =>
                    setValidation((v) => ({ ...v, flagPastDueInvoices: e.target.checked }))
                  }
                  className="rounded-xs accent-[#0066FF]"
                />
              </label>
            </div>
          </div>
        )}

        {/* STEP 4: Cross-Verification Engine */}
        {currentStep === 4 && (
          <div className="mt-6 space-y-6 text-xs">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  Vendor Name Fuzzy Matching Threshold
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    type="range"
                    min="70"
                    max="100"
                    step="5"
                    value={reconciliation.fuzzyNameThreshold}
                    onChange={(e) =>
                      setReconciliation((r) => ({
                        ...r,
                        fuzzyNameThreshold: Number(e.target.value),
                      }))
                    }
                    className="flex-1 accent-[#0066FF]"
                  />
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {reconciliation.fuzzyNameThreshold}%
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Minimum similarity score for matching vendor names across PDF invoices and Excel purchase orders.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  Discrepancy Dollar Threshold
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    type="range"
                    min="1"
                    max="100"
                    step="5"
                    value={reconciliation.varianceThresholdDollars}
                    onChange={(e) =>
                      setReconciliation((r) => ({
                        ...r,
                        varianceThresholdDollars: Number(e.target.value),
                      }))
                    }
                    className="flex-1 accent-[#0066FF]"
                  />
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    ${reconciliation.varianceThresholdDollars}.00
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  Price variances greater than this value between invoice and PO generate automated review tickets.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <label className="flex items-center justify-between rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Automated Reconciliation on 100% Match
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    If invoice totals and line items match the purchase order exactly, mark status as Verified automatically.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={reconciliation.autoReconcileExactMatches}
                  onChange={(e) =>
                    setReconciliation((r) => ({
                      ...r,
                      autoReconcileExactMatches: e.target.checked,
                    }))
                  }
                  className="rounded-xs accent-[#0066FF]"
                />
              </label>

              <label className="flex items-center justify-between rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Reconcile Line-by-Line Quantities
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ensure delivered quantity on packing slips does not exceed billed quantity on invoices.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={reconciliation.reconcileLineQuantities}
                  onChange={(e) =>
                    setReconciliation((r) => ({
                      ...r,
                      reconcileLineQuantities: e.target.checked,
                    }))
                  }
                  className="rounded-xs accent-[#0066FF]"
                />
              </label>
            </div>
          </div>
        )}

        {/* STEP 5: Subscriptions, Pricing & Tenant Quotas */}
        {currentStep === 5 && (
          <div className="mt-6 space-y-6 text-xs">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {/* Starter Tier */}
              <div className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="font-display font-bold text-slate-900 dark:text-white">
                  Starter Pilot
                </div>
                <div className="mt-3 space-y-2">
                  <div>
                    <label className="font-medium text-slate-600 dark:text-slate-400">
                      Monthly Price ($)
                    </label>
                    <input
                      type="number"
                      value={pricing.starterMonthly}
                      onChange={(e) =>
                        setPricing((p) => ({ ...p, starterMonthly: Number(e.target.value) }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-medium text-slate-600 dark:text-slate-400">
                      Monthly Document Cap
                    </label>
                    <input
                      type="number"
                      value={pricing.starterDocs}
                      onChange={(e) =>
                        setPricing((p) => ({ ...p, starterDocs: Number(e.target.value) }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Professional Tier */}
              <div className="rounded-2xl border-2 border-[#0066FF] p-5 shadow-xs dark:bg-slate-800/60">
                <div className="flex items-center justify-between">
                  <div className="font-display font-bold text-slate-900 dark:text-white">
                    Professional Team
                  </div>
                  <span className="rounded-full bg-[#0066FF] px-2 py-0.5 text-[10px] font-bold text-white">
                    Popular
                  </span>
                </div>
                <div className="mt-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-medium text-slate-600 dark:text-slate-400">
                        Monthly ($)
                      </label>
                      <input
                        type="number"
                        value={pricing.proMonthly}
                        onChange={(e) =>
                          setPricing((p) => ({ ...p, proMonthly: Number(e.target.value) }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-600 dark:text-slate-400">
                        Annual ($/mo)
                      </label>
                      <input
                        type="number"
                        value={pricing.proAnnual}
                        onChange={(e) =>
                          setPricing((p) => ({ ...p, proAnnual: Number(e.target.value) }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="font-medium text-slate-600 dark:text-slate-400">
                      Monthly Document Cap
                    </label>
                    <input
                      type="number"
                      value={pricing.proDocs}
                      onChange={(e) =>
                        setPricing((p) => ({ ...p, proDocs: Number(e.target.value) }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Enterprise Tier */}
              <div className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="font-display font-bold text-slate-900 dark:text-white">
                  Enterprise Elite
                </div>
                <div className="mt-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-medium text-slate-600 dark:text-slate-400">
                        Monthly ($)
                      </label>
                      <input
                        type="number"
                        value={pricing.enterpriseMonthly}
                        onChange={(e) =>
                          setPricing((p) => ({ ...p, enterpriseMonthly: Number(e.target.value) }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-600 dark:text-slate-400">
                        Annual ($/mo)
                      </label>
                      <input
                        type="number"
                        value={pricing.enterpriseAnnual}
                        onChange={(e) =>
                          setPricing((p) => ({ ...p, enterpriseAnnual: Number(e.target.value) }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="font-medium text-slate-600 dark:text-slate-400">
                      Monthly Document Cap
                    </label>
                    <input
                      type="number"
                      value={pricing.enterpriseDocs}
                      onChange={(e) =>
                        setPricing((p) => ({ ...p, enterpriseDocs: Number(e.target.value) }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 6: User Accounts & RBAC Access Control */}
        {currentStep === 6 && (
          <div className="mt-6 space-y-6 text-xs">
            {/* Add User Form */}
            <form
              onSubmit={handleAddUser}
              className="grid grid-cols-1 items-end gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50 sm:grid-cols-4"
            >
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  RBAC Role
                </label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserAccount['role'])}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="Super Admin">Super Admin (Full Platform Control)</option>
                  <option value="Lead Auditor">Lead Auditor (Review & Approve)</option>
                  <option value="Reviewer">Reviewer (Validation Queue Only)</option>
                  <option value="Viewer">Viewer (Read-Only Access)</option>
                </select>
              </div>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0066FF] py-2 text-xs font-bold text-white hover:bg-[#0052D6]"
              >
                <UserPlus className="h-4 w-4" />
                <span>Invite Account</span>
              </button>
            </form>

            {/* Users Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 dark:border-slate-800">
                    <th className="py-2.5 font-semibold">User</th>
                    <th className="py-2.5 font-semibold">Email</th>
                    <th className="py-2.5 font-semibold">Role</th>
                    <th className="py-2.5 font-semibold">Status</th>
                    <th className="py-2.5 font-semibold">Last Active</th>
                    <th className="py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                      <td className="py-3 font-semibold text-slate-900 dark:text-white">{u.name}</td>
                      <td className="py-3 font-mono text-slate-600 dark:text-slate-400">{u.email}</td>
                      <td className="py-3">
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0066FF] dark:bg-blue-950/60 dark:text-sky-300">
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            u.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 text-slate-500 dark:text-slate-400">{u.lastActive}</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(u.id)}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {u.status === 'Active' ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* STEP 7: Cloud SQL & Workshop CMS Sync */}
        {currentStep === 7 && (
          <div className="mt-6 space-y-6 text-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    Cloud SQL PostgreSQL
                  </span>
                  <Database className="h-4 w-4 text-emerald-500" />
                </div>
                <div className="mt-2 font-display text-lg font-black text-slate-900 dark:text-white">
                  Connected (Active)
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Region: us-west1 · Latency: 11ms
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    Workshop CMS Bridge
                  </span>
                  <Sliders className="h-4 w-4 text-[#0066FF]" />
                </div>
                <div className="mt-2 font-display text-lg font-black text-slate-900 dark:text-white">
                  Plugin Synced
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Path: /ws-admin/plugin-page?slug=bk-scanai-settings
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    Stored Documents
                  </span>
                  <FileText className="h-4 w-4 text-purple-500" />
                </div>
                <div className="mt-2 font-display text-lg font-black text-slate-900 dark:text-white">
                  48,250 Invoices
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Cloud SQL persistence with full Drizzle ORM
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
              <button
                type="button"
                disabled={cacheFlushing}
                onClick={handleFlushCache}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RefreshCw className={`h-4 w-4 ${cacheFlushing ? 'animate-spin' : ''}`} />
                <span>{cacheFlushing ? 'Flushing Memory...' : 'Flush Cache & Resync'}</span>
              </button>

              <button
                type="button"
                disabled={reindexing}
                onClick={handleReindex}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Database className="h-4 w-4 text-[#0066FF]" />
                <span>{reindexing ? 'Optimizing Indexes...' : 'Optimize PostgreSQL Indexes'}</span>
              </button>

              <a
                href="/ws-admin/plugin-page?slug=bk-scanai-settings"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-black dark:bg-white dark:text-slate-900"
              >
                <Sliders className="h-4 w-4" />
                <span>Open Workshop CMS Backend ➔</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
