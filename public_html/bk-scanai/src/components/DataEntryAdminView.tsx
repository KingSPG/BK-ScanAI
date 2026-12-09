import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileOutput,
  Gauge,
  History,
  Layers,
  Loader2,
  RefreshCw,
  Save,
  ShieldAlert,
  Sliders,
  Sparkles,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  DEFAULT_DATA_ENTRY_SETTINGS,
  type AiProviderRecord,
  type DataEntryLogEntry,
  type DataEntrySettings,
} from '../types.ts';
import { apiFetch } from '../lib/apiClient.ts';

type AdminSection =
  | 'general'
  | 'ocr'
  | 'enhancement'
  | 'reconstruction'
  | 'formats_limits'
  | 'prompts'
  | 'analytics'
  | 'dashboard_gating'
  | 'logs';

interface DataEntryAnalytics {
  totalJobs: number;
  totalDocs: number;
  totalPages: number;
  avgConfidence: number;
  completedRate: number;
  failedDocs?: number;
  reviewRequiredDocs?: number;
  avgProcessingTimeMs?: number;
  totalEstimatedCostUsd?: number;
  totalInputTokens?: number;
  totalOutputTokens?: number;
  formatDistribution: Record<string, number>;
  languageDistribution: Record<string, number>;
  engineDistribution?: Record<string, number>;
}

interface DataEntryAdminViewProps {
  onOpenWorkshopAdmin?: () => void;
}

export function DataEntryAdminView({ onOpenWorkshopAdmin }: DataEntryAdminViewProps = {}) {
  const [section, setSection] = useState<AdminSection>('general');
  const [settings, setSettings] = useState<DataEntrySettings>(DEFAULT_DATA_ENTRY_SETTINGS);
  const [analytics, setAnalytics] = useState<DataEntryAnalytics | null>(null);
  const [logs, setLogs] = useState<DataEntryLogEntry[]>([]);
  const [providers, setProviders] = useState<AiProviderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResultMsg, setTestResultMsg] = useState<string | null>(null);
  const [logLevelFilter, setLogLevelFilter] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [setRes, anaRes, logRes, provRes] = await Promise.all([
        apiFetch('/api/admin/data-entry/settings'),
        apiFetch('/api/admin/data-entry/analytics'),
        apiFetch(`/api/admin/data-entry/logs${logLevelFilter ? `?level=${logLevelFilter}` : ''}`),
        apiFetch('/api/admin/ai-providers').catch(() => null),
      ]);

      if (setRes.ok) {
        const d = await setRes.json();
        if (d.settings) setSettings(d.settings);
      } else if (setRes.status === 403) {
        setErrorMsg('Administrator permissions required to manage BK Data Entry.');
      }
      if (anaRes.ok) {
        const d = await anaRes.json();
        if (d.analytics) setAnalytics(d.analytics);
      }
      if (logRes.ok) {
        const d = await logRes.json();
        if (Array.isArray(d.logs)) setLogs(d.logs);
      }
      if (provRes && provRes.ok) {
        const d = await provRes.json();
        if (Array.isArray(d.providers)) setProviders(d.providers);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load admin configuration');
    } finally {
      setLoading(false);
    }
  }, [logLevelFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async () => {
    try {
      setSaving(true);
      setErrorMsg(null);
      const res = await apiFetch('/api/admin/data-entry/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save admin configuration');
      if (data.settings) setSettings(data.settings);
      setSuccessMsg('Workshop Administration configuration saved & persisted.');
      void loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleTestProvider = async (payload: { providerId?: string; customOcrEndpoint?: string; label: string }) => {
    try {
      setTestingProvider(payload.label);
      setTestResultMsg(null);
      const res = await apiFetch('/api/admin/data-entry/providers/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Test failed');
      const r = data.result;
      setTestResultMsg(
        `${payload.label}: ${r.ok ? 'OK' : 'WARN'} (${r.status || 'checked'}, ${r.latencyMs ?? 0}ms) — ${r.message || ''}`
      );
    } catch (err) {
      setTestResultMsg(`${payload.label}: ${err instanceof Error ? err.message : 'Connection failed'}`);
    } finally {
      setTestingProvider(null);
    }
  };

  const NAV_ITEMS: Array<{ id: AdminSection; label: string; icon: typeof Sliders }> = [
    { id: 'general', label: 'A. General', icon: Sliders },
    { id: 'ocr', label: 'B/C. OCR & AI', icon: Cpu },
    { id: 'enhancement', label: 'D. Enhancement', icon: Sparkles },
    { id: 'reconstruction', label: 'E. Reconstruction', icon: Layers },
    { id: 'formats_limits', label: 'F/G. Exports & Limits', icon: FileOutput },
    { id: 'prompts', label: 'H. Prompts', icon: Terminal },
    { id: 'analytics', label: 'I. Usage & Cost', icon: BarChart3 },
    { id: 'dashboard_gating', label: 'J. Dashboard & Plans', icon: Wrench },
    { id: 'logs', label: 'K. Monitoring & Logs', icon: Activity },
  ];

  return (
    <div className="space-y-5">
      {/* Admin Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-5 text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-400" />
            <h1 className="text-lg font-extrabold tracking-tight">Workshop Administration — BK Data Entry</h1>
          </div>
          <p className="text-xs text-slate-300 mt-0.5">
            Centralized governance for OCR engines, AI routing, enhancement pipelines, layout reconstruction, export policies, plan limits & live logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenWorkshopAdmin && (
            <button
              type="button"
              onClick={onOpenWorkshopAdmin}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/20 px-3 py-2 text-xs font-bold text-sky-100 hover:bg-sky-500/30 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Full ws-admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-bold whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-bold shadow disabled:opacity-50 whitespace-nowrap"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>Save All Settings</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-900/50 p-3 text-xs text-red-700 dark:text-red-300 flex justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-bold underline">Dismiss</button>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900/50 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex justify-between">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="font-bold underline">Dismiss</button>
        </div>
      )}
      {testResultMsg && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/40 dark:border-blue-900/50 p-3 text-xs font-mono text-blue-800 dark:text-blue-200 flex justify-between">
          <span>{testResultMsg}</span>
          <button type="button" onClick={() => setTestResultMsg(null)} className="font-bold underline">Close</button>
        </div>
      )}

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                section === item.id
                  ? 'bg-blue-600 text-white shadow'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Section A: General Configuration */}
      {section === 'general' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">A. General Service Configuration</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
              <div>
                <div className="font-bold">Enable BK Data Entry</div>
                <div className="text-[11px] text-slate-500">Controls availability across User Dashboard & APIs</div>
              </div>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings((s) => ({ ...s, enabled: e.target.checked }))}
                className="h-4 w-4 rounded text-blue-600"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
              <div>
                <div className="font-bold">Maintenance Mode</div>
                <div className="text-[11px] text-slate-500">Pauses new non-admin uploads while keeping exports active</div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(settings.maintenanceMode)}
                onChange={(e) => setSettings((s) => ({ ...s, maintenanceMode: e.target.checked }))}
                className="h-4 w-4 rounded text-amber-600"
              />
            </label>

            <div>
              <label className="block font-bold mb-1">Service Display Name</label>
              <input
                value={settings.serviceName}
                onChange={(e) => setSettings((s) => ({ ...s, serviceName: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Default Processing Language</label>
              <select
                value={settings.defaultLanguage}
                onChange={(e) => setSettings((s) => ({ ...s, defaultLanguage: e.target.value as DataEntrySettings['defaultLanguage'] }))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              >
                <option value="auto">Auto-Detect</option>
                <option value="bn">Bengali</option>
                <option value="en">English</option>
                <option value="ar">Arabic</option>
                <option value="hi">Hindi</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold mb-1">Service Description</label>
              <input
                value={settings.description}
                onChange={(e) => setSettings((s) => ({ ...s, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
            </div>
          </div>
        </div>
      )}

      {/* Section B & C: OCR Engine & AI Provider Management */}
      {section === 'ocr' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 text-xs">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">B & C. OCR Engine & AI Provider Management</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold mb-1">Primary OCR / Vision Model</label>
              <select
                value={settings.ocrSettings.primaryEngine}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, ocrSettings: { ...s.ocrSettings, primaryEngine: e.target.value } }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              >
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Recommended Fast Multimodal)</option>
                <option value="gemini-4-neon">gemini-4-neon (Complex Handwriting & Dense Layouts)</option>
                <option value="gemini-4-argon">gemini-4-argon (High-Throughput Batch)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Fallback Engine</label>
              <select
                value={settings.ocrSettings.fallbackEngine}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, ocrSettings: { ...s.ocrSettings, fallbackEngine: e.target.value } }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              >
                <option value="heuristic-ocr">Local Layout & Heuristic OCR Baseline</option>
                <option value="none">Strict Failover Only</option>
              </select>
            </div>

            <div className="md:col-span-2 flex flex-wrap gap-3">
              {(
                [
                  { key: 'geminiVisionEnabled', label: 'Gemini Multimodal OCR Enabled' },
                  { key: 'heuristicFallbackEnabled', label: 'Offline Heuristic Fallback Enabled' },
                  { key: 'handwritingMode', label: 'Handwriting Recognition Engine' },
                  { key: 'multiEngineCompare', label: 'Multi-Engine Disambiguation Compare' },
                ] as const
              ).map((item) => (
                <label key={item.key} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.ocrEngineConfig?.[item.key])}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        ocrEngineConfig: { ...s.ocrEngineConfig!, [item.key]: e.target.checked },
                      }))
                    }
                  />
                  <span className="font-semibold">{item.label}</span>
                </label>
              ))}
            </div>

            <div className="md:col-span-2 flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[240px]">
                <label className="block font-bold mb-1">Custom Self-Hosted OCR Webhook / Endpoint (Optional)</label>
                <input
                  value={settings.ocrEngineConfig?.customOcrEndpoint || ''}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      ocrEngineConfig: { ...s.ocrEngineConfig!, customOcrEndpoint: e.target.value },
                    }))
                  }
                  placeholder="https://ocr.internal.example/v1/recognize"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono"
                />
              </div>
              <button
                type="button"
                disabled={testingProvider !== null}
                onClick={() =>
                  void handleTestProvider({
                    customOcrEndpoint: settings.ocrEngineConfig?.customOcrEndpoint,
                    label: settings.ocrEngineConfig?.customOcrEndpoint ? 'Custom OCR Endpoint' : 'Server Gemini Key',
                  })
                }
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
              >
                {testingProvider ? 'Testing...' : 'Test Connection'}
              </button>
            </div>
          </div>

          {providers.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-700 dark:text-slate-300">Configured Platform AI Providers</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {providers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 p-3"
                  >
                    <div>
                      <div className="font-bold">{p.name} ({p.defaultModel})</div>
                      <div className="text-[11px] text-slate-500">
                        {p.providerType.toUpperCase()} · {p.enabled ? 'Enabled' : 'Disabled'} · {p.lastStatus || 'Ready'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleTestProvider({ providerId: p.id, label: p.name })}
                      className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold"
                    >
                      Test
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section D: Image Enhancement Settings */}
      {section === 'enhancement' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">D. Image Enhancement & Recovery Pipeline</h2>
          <p className="text-slate-500">Enhancements create clean working copies without ever altering the uploaded original file.</p>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {(
              [
                { key: 'sharpening', label: 'Unsharp Mask Sharpening' },
                { key: 'denoise', label: '3x3 Noise Reduction' },
                { key: 'contrast', label: 'Percentile Contrast Stretch' },
                { key: 'deskew', label: 'Deskew & Orientation Check' },
                { key: 'upscale', label: '2x Bilinear Low-Res Upscale' },
                { key: 'adaptiveThreshold', label: 'Adaptive Ink Thresholding' },
              ] as const
            ).map((t) => (
              <label key={t.key} className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                <input
                  type="checkbox"
                  checked={Boolean(settings.enhancementToggles[t.key])}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      enhancementToggles: { ...s.enhancementToggles, [t.key]: e.target.checked },
                    }))
                  }
                />
                <span className="font-semibold">{t.label}</span>
              </label>
            ))}

            {(
              [
                { key: 'brightness', label: 'Brightness Normalization' },
                { key: 'backgroundCleanup', label: 'Background Cleanup' },
                { key: 'shadowRemoval', label: 'Shadow Illumination Fix' },
                { key: 'blurReduction', label: 'Blur Recovery Pass' },
                { key: 'perspectiveCorrection', label: 'Boundary & Perspective Check' },
              ] as const
            ).map((t) => (
              <label key={t.key} className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                <input
                  type="checkbox"
                  checked={Boolean(settings.enhancementSettings?.[t.key])}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      enhancementSettings: { ...s.enhancementSettings!, [t.key]: e.target.checked },
                    }))
                  }
                />
                <span className="font-semibold">{t.label}</span>
              </label>
            ))}
          </div>

          <div className="max-w-xs">
            <label className="block font-bold mb-1">Adaptive Threshold Intensity</label>
            <select
              value={settings.enhancementSettings?.autoThresholdStrength || 'balanced'}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  enhancementSettings: {
                    ...s.enhancementSettings!,
                    autoThresholdStrength: e.target.value as 'gentle' | 'balanced' | 'aggressive',
                  },
                }))
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
            >
              <option value="gentle">Gentle (Archival / Delicate Ink)</option>
              <option value="balanced">Balanced (Default)</option>
              <option value="aggressive">Aggressive (Severely Faded Scans)</option>
            </select>
          </div>
        </div>
      )}

      {/* Section E: Document Reconstruction & Thresholds */}
      {section === 'reconstruction' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 text-xs">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">E. Exact Structure Reconstruction & Confidence Thresholds</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold mb-1">High Confidence Threshold ({settings.confidenceThresholds.high})</label>
              <input
                type="number"
                step="0.01"
                min="0.5"
                max="1"
                value={settings.confidenceThresholds.high}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    confidenceThresholds: { ...s.confidenceThresholds, high: Number(e.target.value) },
                  }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Medium Confidence Threshold ({settings.confidenceThresholds.medium})</label>
              <input
                type="number"
                step="0.01"
                min="0.3"
                max="0.95"
                value={settings.confidenceThresholds.medium}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    confidenceThresholds: { ...s.confidenceThresholds, medium: Number(e.target.value) },
                  }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Review Required Below ({settings.confidenceThresholds.reviewRequired})</label>
              <input
                type="number"
                step="0.01"
                min="0.2"
                max="0.9"
                value={settings.confidenceThresholds.reviewRequired}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    confidenceThresholds: { ...s.confidenceThresholds, reviewRequired: Number(e.target.value) },
                  }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {(
              [
                { key: 'preserveFormatting', label: 'Preserve Font & Heading Styles' },
                { key: 'preserveTables', label: 'Preserve Tables & Merged Cells' },
                { key: 'preserveLineBreaks', label: 'Preserve Original Line Breaks' },
                { key: 'preserveHeadersFooters', label: 'Preserve Headers & Footers' },
                { key: 'preserveNumberingAndLists', label: 'Preserve Bullets & Numbering' },
                { key: 'flagUncertainTokens', label: 'Highlight Uncertain Tokens' },
                { key: 'antiHallucinationStrict', label: 'Strict Zero-Hallucination Guard' },
              ] as const
            ).map((r) => (
              <label key={r.key} className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                <input
                  type="checkbox"
                  checked={Boolean(settings.reconstructionSettings?.[r.key])}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      reconstructionSettings: { ...s.reconstructionSettings!, [r.key]: e.target.checked },
                    }))
                  }
                />
                <span className="font-semibold">{r.label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Section F & G: Output Formats & Processing Limits */}
      {section === 'formats_limits' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 text-xs">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">F & G. Output Format Policies & Processing Limits</h2>
          <div>
            <div className="font-bold mb-2">Allowed Export Formats</div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              {(['txt', 'json', 'docx', 'xlsx', 'pdf', 'zip'] as const).map((fmt) => (
                <label key={fmt} className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 font-bold uppercase">
                  <input
                    type="checkbox"
                    checked={settings.enabledExportFormats[fmt]}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        enabledExportFormats: { ...s.enabledExportFormats, [fmt]: e.target.checked },
                      }))
                    }
                  />
                  <span>{fmt}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {(
              [
                { key: 'maxUploadMb', label: 'Max File Size (MB)' },
                { key: 'maxFilesPerBatch', label: 'Max Files / Batch' },
                { key: 'maxPdfPages', label: 'Max PDF Pages' },
                { key: 'processingTimeoutSec', label: 'Timeout (sec)' },
                { key: 'workerConcurrency', label: 'Worker Concurrency' },
              ] as const
            ).map((lim) => (
              <div key={lim.key}>
                <label className="block font-bold mb-1">{lim.label}</label>
                <input
                  type="number"
                  min={1}
                  value={settings.processingLimits[lim.key]}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      processingLimits: { ...s.processingLimits, [lim.key]: Number(e.target.value) },
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Section H: Prompt Management & Versioning */}
      {section === 'prompts' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">H. Prompt Engineering & Version History</h2>
          {(
            [
              { key: 'transcription', label: 'Primary Transcription & Exact Layout Prompt' },
              { key: 'handwriting', label: 'Handwriting Recognition Prompt' },
              { key: 'tableReconstruction', label: 'Table Grid Reconstruction Prompt' },
              { key: 'uncertaintyReview', label: 'Uncertainty & Faded Token Review Prompt' },
            ] as const
          ).map((p) => (
            <div key={p.key}>
              <label className="block font-bold mb-1">{p.label}</label>
              <textarea
                rows={2}
                value={settings.promptTemplates[p.key]}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    promptTemplates: { ...s.promptTemplates, [p.key]: e.target.value },
                  }))
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 font-mono"
              />
            </div>
          ))}

          {(settings.promptVersions?.length ?? 0) > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-blue-600" /> Previous Prompt Versions
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {settings.promptVersions!.map((pv) => (
                  <div key={pv.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 p-2">
                    <div className="min-w-0">
                      <div className="font-bold">{pv.key} v{pv.version} · {new Date(pv.updatedAt).toLocaleString()}</div>
                      <div className="truncate text-slate-500 font-mono">{pv.prompt}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          promptTemplates: { ...s.promptTemplates, [pv.key]: pv.prompt },
                        }))
                      }
                      className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-600 hover:text-white font-bold"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section I: Usage & Cost Analytics */}
      {section === 'analytics' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 text-xs">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">I. Usage, Accuracy & Cost Analytics</h2>
          {analytics ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {[
                  { label: 'Total Jobs', value: analytics.totalJobs },
                  { label: 'Total Documents', value: analytics.totalDocs },
                  { label: 'Total Pages', value: analytics.totalPages },
                  { label: 'Avg Confidence', value: `${(analytics.avgConfidence * 100).toFixed(1)}%` },
                  { label: 'Completion Rate', value: `${analytics.completedRate}%` },
                  { label: 'Needs Review Docs', value: analytics.reviewRequiredDocs ?? 0 },
                  { label: 'Failed Docs', value: analytics.failedDocs ?? 0 },
                  { label: 'Avg Processing Time', value: `${analytics.avgProcessingTimeMs ?? 0} ms` },
                  { label: 'Total Tokens', value: ((analytics.totalInputTokens ?? 0) + (analytics.totalOutputTokens ?? 0)).toLocaleString() },
                  { label: 'Est. AI Cost (USD)', value: `$${(analytics.totalEstimatedCostUsd ?? 0).toFixed(4)}` },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5">
                    <div className="text-[11px] text-slate-500">{kpi.label}</div>
                    <div className="mt-1 text-base font-extrabold tabular-nums">{kpi.value}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                  <div className="font-bold mb-2">Formats Processed</div>
                  {Object.entries(analytics.formatDistribution).map(([k, v]) => (
                    <div key={k} className="flex justify-between py-0.5 font-mono">
                      <span>{k}</span>
                      <span className="font-bold">{v}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                  <div className="font-bold mb-2">Languages Detected</div>
                  {Object.entries(analytics.languageDistribution).map(([k, v]) => (
                    <div key={k} className="flex justify-between py-0.5 font-mono">
                      <span>{k.toUpperCase()}</span>
                      <span className="font-bold">{v}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                  <div className="font-bold mb-2">OCR / Parser Engines</div>
                  {Object.entries(analytics.engineDistribution || {}).map(([k, v]) => (
                    <div key={k} className="flex justify-between py-0.5 font-mono">
                      <span className="truncate pr-2">{k}</span>
                      <span className="font-bold">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="text-slate-400">Loading analytics...</div>
          )}
        </div>
      )}

      {/* Section J: User Dashboard Configuration & Plan Gating */}
      {section === 'dashboard_gating' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 text-xs">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">J. User Dashboard Controls & Plan Gating</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                { key: 'showToolsHome', label: 'Show Operator Tools Home' },
                { key: 'allowUserQualitySelection', label: 'Allow User Quality Mode Choice' },
                { key: 'allowUserEnhancementToggle', label: 'Allow User Enhancement Toggles' },
                { key: 'allowReprocess', label: 'Allow Document Reprocessing' },
                { key: 'allowManualBlockAdd', label: 'Allow Adding Missing Blocks' },
              ] as const
            ).map((opt) => (
              <label key={opt.key} className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                <input
                  type="checkbox"
                  checked={Boolean(settings.userDashboardConfig?.[opt.key])}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      userDashboardConfig: { ...s.userDashboardConfig!, [opt.key]: e.target.checked },
                    }))
                  }
                />
                <span className="font-semibold">{opt.label}</span>
              </label>
            ))}
          </div>

          <div className="space-y-3">
            <div className="font-bold">Subscription Plan Quota Gating</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(['starter', 'professional', 'enterprise'] as const).map((planKey) => {
                const gating = settings.userDashboardConfig?.planGating?.[planKey] || {
                  maxFilesPerBatch: 10,
                  maxUploadMb: 25,
                  extremeRecoveryAllowed: true,
                  allowedExports: ['txt', 'json', 'docx', 'xlsx', 'pdf', 'zip'],
                };
                return (
                  <div key={planKey} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                    <div className="font-bold uppercase text-blue-600">{planKey} Plan</div>
                    <div>
                      <label className="block text-[11px] text-slate-500">Max Files / Batch</label>
                      <input
                        type="number"
                        value={gating.maxFilesPerBatch}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            userDashboardConfig: {
                              ...s.userDashboardConfig!,
                              planGating: {
                                ...s.userDashboardConfig!.planGating,
                                [planKey]: { ...gating, maxFilesPerBatch: Number(e.target.value) },
                              },
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500">Max Upload Size (MB)</label>
                      <input
                        type="number"
                        value={gating.maxUploadMb}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            userDashboardConfig: {
                              ...s.userDashboardConfig!,
                              planGating: {
                                ...s.userDashboardConfig!.planGating,
                                [planKey]: { ...gating, maxUploadMb: Number(e.target.value) },
                              },
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 font-mono"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Section K: Monitoring & Processing Logs */}
      {section === 'logs' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">K. Monitoring, Error Alerts & Audit Logs</h2>
            <select
              value={logLevelFilter}
              onChange={(e) => setLogLevelFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 font-semibold"
            >
              <option value="">All Levels</option>
              <option value="info">Info</option>
              <option value="warning">Warnings</option>
              <option value="error">Errors</option>
            </select>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
            {logs.map((log) => (
              <div key={log.id} className="p-3 flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                        log.level === 'error'
                          ? 'bg-rose-100 text-rose-700'
                          : log.level === 'warning'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {log.level}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 uppercase">{log.category}</span>
                    <span className="font-mono text-[10px] text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
                  </div>
                  <div className="text-slate-800 dark:text-slate-200">{log.message}</div>
                </div>
              </div>
            ))}
            {logs.length === 0 && (
              <div className="p-8 text-center text-slate-400">No BK Data Entry logs recorded yet.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
