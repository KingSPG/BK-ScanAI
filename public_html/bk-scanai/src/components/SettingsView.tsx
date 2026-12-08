import { useEffect, useState } from 'react';
import { CheckCircle2, LifeBuoy, Save, Send, User } from 'lucide-react';
import type { SystemSettings, UserProfileRecord } from '../types.ts';
import { apiFetch } from '../lib/apiClient.ts';

interface SettingsViewProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
  lang?: 'en' | 'bn';
  onToggleLang?: () => void;
  userProfile?: UserProfileRecord | null;
  onProfileUpdated?: (profile: UserProfileRecord) => void;
}

export function SettingsView({
  darkMode,
  onToggleDarkMode,
  lang = 'en',
  onToggleLang,
  userProfile,
  onProfileUpdated,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(userProfile?.displayName ?? '');
  const [semanticWeight, setSemanticWeight] = useState(0.45);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [sendingSupport, setSendingSupport] = useState(false);
  const [supportSent, setSupportSent] = useState(false);

  useEffect(() => {
    setDisplayName(userProfile?.displayName ?? '');
  }, [userProfile?.displayName]);

  useEffect(() => {
    apiFetch('/api/settings')
      .then((r) => r.json())
      .then((d: { settings?: SystemSettings }) => {
        if (typeof d.settings?.semanticWeight === 'number') {
          setSemanticWeight(d.settings.semanticWeight);
        }
      })
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(false);
    try {
      const [prefRes, profRes] = await Promise.all([
        apiFetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ semanticWeight }),
        }),
        apiFetch('/api/me/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ displayName }),
        }),
      ]);
      if (prefRes.ok) {
        const d = await prefRes.json();
        if (typeof d?.settings?.semanticWeight === 'number') {
          setSemanticWeight(d.settings.semanticWeight);
        }
      }
      if (profRes.ok) {
        const p = await profRes.json();
        if (p?.profile && onProfileUpdated) {
          onProfileUpdated(p.profile);
        }
      }
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportSubject.trim() || !supportMessage.trim()) return;
    setSendingSupport(true);
    setSupportSent(false);
    try {
      const res = await apiFetch('/api/me/support-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: supportSubject.trim(),
          message: supportMessage.trim(),
        }),
      });
      if (res.ok) {
        setSupportSubject('');
        setSupportMessage('');
        setSupportSent(true);
        setTimeout(() => setSupportSent(false), 4500);
      }
    } finally {
      setSendingSupport(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Account & Personal Preferences
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage your profile details, theme, language, and personal hybrid search preferences.
        </p>
      </div>

      {/* Account Profile & Search Preferences */}
      <div className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3 dark:border-slate-800">
          <User className="h-4 w-4 text-blue-600" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Profile & Workspace Experience
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your full name"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Account Email
            </label>
            <input
              type="email"
              value={userProfile?.email ?? ''}
              disabled
              className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
            Semantic Vector Weight in AI Search ({Math.round(semanticWeight * 100)}%)
          </label>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={semanticWeight}
            onChange={(e) => setSemanticWeight(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Higher semantic weight prioritizes conceptual meaning; lower weight prioritizes exact
            invoice IDs and keywords.
          </p>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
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

          {onToggleLang && (
            <label className="flex items-center justify-between gap-4 text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                Interface Language ({lang === 'bn' ? 'বাংলা (BN)' : 'English (EN)'})
              </span>
              <button
                type="button"
                onClick={onToggleLang}
                className="rounded-lg border border-slate-200 px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Switch to {lang === 'en' ? 'বাংলা' : 'English'}
              </button>
            </label>
          )}
        </div>

        <div className="flex items-center justify-between pt-2">
          <div>
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                <CheckCircle2 className="h-4 w-4" /> Preferences saved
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
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
        </div>
      </div>

      {/* Support Request Form */}
      <form
        onSubmit={handleSupportSubmit}
        className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3 dark:border-slate-800">
          <LifeBuoy className="h-4 w-4 text-blue-600" />
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Contact Workspace Support
          </h2>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Subject
          </label>
          <input
            type="text"
            value={supportSubject}
            onChange={(e) => setSupportSubject(e.target.value)}
            placeholder="Quota request, OCR question, or billing help..."
            required
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Message
          </label>
          <textarea
            rows={3}
            value={supportMessage}
            onChange={(e) => setSupportMessage(e.target.value)}
            placeholder="Describe how we can help..."
            required
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div className="flex items-center justify-between">
          <div>
            {supportSent && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                <CheckCircle2 className="h-4 w-4" /> Support ticket logged
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={sendingSupport}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:border-slate-700 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sendingSupport ? 'Sending...' : 'Submit Ticket'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
