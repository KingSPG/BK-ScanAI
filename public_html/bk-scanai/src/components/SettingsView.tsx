import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, FolderOpen, Save, SlidersHorizontal } from 'lucide-react';
import type { SystemSettings } from '../types.ts';
import { apiFetch } from '../lib/apiClient.ts';

interface SettingsViewProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

interface CmsInfoPayload {
  connected: boolean;
  projectRoot: string;
  adminUrl: string;
  settingsUrl: string;
  pipelineUrl: string;
  publicHtmlUrl: string;
}

export function SettingsView({ darkMode, onToggleDarkMode }: SettingsViewProps) {
  const [settings, setSettings] = useState<SystemSettings>({
    ocrConfidenceThreshold: 0.78,
    mathTolerance: 0.02,
    autoFlagDuplicates: true,
    batchConcurrency: 2,
    maxPagesPerChunk: 25,
    semanticWeight: 0.45,
  });
  const [cmsInfo, setCmsInfo] = useState<CmsInfoPayload>({
    connected: false,
    projectRoot: 'public_html/bk-scanai',
    adminUrl: '/ws-admin/',
    settingsUrl: '/ws-admin/plugin-page?slug=bk-scanai-settings',
    pipelineUrl: '/ws-admin/plugin-page?slug=bk-scanai-pipeline',
    publicHtmlUrl: '/ws-admin/public-html?dir=bk-scanai',
  });
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    apiFetch('/api/settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) setSettings(d.settings);
      })
      .catch(() => {});
    fetch('/api/cms/info')
      .then((r) => r.json())
      .then((d: Partial<CmsInfoPayload>) => {
        if (d && typeof d.adminUrl === 'string') {
          setCmsInfo((prev) => ({ ...prev, ...d }));
        }
      })
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(false);
    try {
      const res = await apiFetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Pipeline & Validation Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure OCR confidence thresholds, numeric tolerances, PDF chunking, and worker
          concurrency.
        </p>
      </div>

      <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-5 dark:border-blue-900/60 dark:bg-blue-950/30">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Managed via Workshop CMS (<span className="font-mono text-xs">{cmsInfo.projectRoot}</span>)
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Manage site branding, domain routing, environment variables, and plugin settings
              directly from the Workshop CMS admin console.
            </p>
          </div>
          <a
            href={cmsInfo.adminUrl}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <span>Open Workshop CMS</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href={cmsInfo.settingsUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600" />
            <span>General &amp; Branding</span>
          </a>
          <a
            href={cmsInfo.pipelineUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600" />
            <span>CMS Pipeline Rules</span>
          </a>
          <a
            href={cmsInfo.publicHtmlUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FolderOpen className="h-3.5 w-3.5 text-blue-600" />
            <span>Public HTML File Manager</span>
          </a>
        </div>
      </div>

      <div className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Minimum OCR Confidence Threshold (0.30 – 0.99)
            </label>
            <input
              type="number"
              step="0.01"
              min="0.3"
              max="0.99"
              value={settings.ocrConfidenceThreshold}
              onChange={(e) =>
                setSettings({ ...settings, ocrConfidenceThreshold: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Financial Math Tolerance (± Currency Units)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="10"
              value={settings.mathTolerance}
              onChange={(e) => setSettings({ ...settings, mathTolerance: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              PDF Chunk Size (Pages per Worker Pass)
            </label>
            <input
              type="number"
              min="5"
              max="100"
              value={settings.maxPagesPerChunk}
              onChange={(e) =>
                setSettings({ ...settings, maxPagesPerChunk: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Background Queue Concurrency (1 – 5)
            </label>
            <input
              type="number"
              min="1"
              max="5"
              value={settings.batchConcurrency}
              onChange={(e) =>
                setSettings({ ...settings, batchConcurrency: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
            Semantic Vector Weight in Hybrid Search ({Math.round(settings.semanticWeight * 100)}%)
          </label>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.semanticWeight}
            onChange={(e) => setSettings({ ...settings, semanticWeight: Number(e.target.value) })}
            className="w-full accent-blue-600"
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <label className="flex items-center justify-between gap-4 text-xs">
            <span className="font-medium text-slate-800 dark:text-slate-200">
              Automatically flag duplicate invoice numbers and SHA-256 file hashes
            </span>
            <input
              type="checkbox"
              checked={settings.autoFlagDuplicates}
              onChange={(e) =>
                setSettings({ ...settings, autoFlagDuplicates: e.target.checked })
              }
              className="h-4 w-4 accent-blue-600"
            />
          </label>

          <label className="flex items-center justify-between gap-4 text-xs">
            <span className="font-medium text-slate-800 dark:text-slate-200">
              Dark Interface Theme
            </span>
            <input
              type="checkbox"
              checked={darkMode}
              onChange={onToggleDarkMode}
              className="h-4 w-4 accent-blue-600"
            />
          </label>
        </div>

        <div className="flex items-center justify-between pt-2">
          <div>
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                <CheckCircle2 className="h-4 w-4" /> Configuration saved
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
