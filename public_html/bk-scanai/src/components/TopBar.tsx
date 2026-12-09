import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Coins,
  Globe,
  Info,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_PLATFORM_CONFIG,
  type DashboardCustomization,
  type DocumentRecord,
  type NotificationRecord,
  type UserDashboardTab,
  type UserProfileRecord,
} from '../types.ts';

const TAB_LABELS: Record<UserDashboardTab, string> = {
  dashboard: 'Dashboard',
  upload: 'Upload & Batch',
  data_entry: 'BK Data Entry',
  data_entry_admin: 'Data Entry Admin',
  documents: 'Documents',
  validation: 'Validation Queue',
  cross_verify: 'Cross-Verification',
  search: 'AI Search',
  analytics: 'Analytics',
  subscription: 'Plan & Billing',
  settings: 'Settings',
};

interface TopBarProps {
  activeTab?: UserDashboardTab;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: (value: string) => void;
  alertDocuments: DocumentRecord[];
  notifications?: NotificationRecord[];
  onMarkNotificationRead?: (id: string) => void;
  onInspectDocument: (doc: DocumentRecord) => void;
  onOpenBilling?: () => void;
  onOpenWorkshopAdmin?: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  lang: 'en' | 'bn';
  onToggleLang: () => void;
  onOpenMobileMenu: () => void;
  userName?: string | null;
  userPhotoUrl?: string | null;
  userProfile?: UserProfileRecord | null;
  onSignOut?: () => void;
  topbarConfig?: DashboardCustomization['topbar'];
}

export function TopBar({
  activeTab = 'dashboard',
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  alertDocuments,
  notifications = [],
  onMarkNotificationRead,
  onInspectDocument,
  onOpenBilling,
  onOpenWorkshopAdmin,
  darkMode,
  onToggleDarkMode,
  lang,
  onToggleLang,
  onOpenMobileMenu,
  userName,
  userPhotoUrl,
  userProfile,
  onSignOut,
  topbarConfig = DEFAULT_PLATFORM_CONFIG.dashboard.topbar,
}: TopBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const totalAlertCount = alertDocuments.length + unreadCount;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <span className="hidden shrink-0 items-center rounded-lg border border-slate-200/90 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 md:inline-flex whitespace-nowrap">
          {TAB_LABELS[activeTab] || 'Workspace'}
        </span>

        {topbarConfig.showGlobalSearch && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchSubmit(searchQuery);
            }}
            className="relative w-full max-w-md"
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'ইনভয়েস, সাপ্লায়ার বা ডকুমেন্ট খুঁজুন...'
                  : 'Search invoices, suppliers, or content...'
              }
              aria-label="Search invoices, suppliers, or document content"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2 pl-10 pr-20 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-800"
            />
            <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-400 dark:border-slate-700 dark:bg-slate-900 sm:inline-block">
              Ctrl + K
            </kbd>
          </form>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {(userProfile?.role === 'super_admin' || userProfile?.role === 'admin') && onOpenWorkshopAdmin && (
          <button
            type="button"
            onClick={onOpenWorkshopAdmin}
            className="hidden h-10 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-100 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25 md:inline-flex whitespace-nowrap shrink-0"
            title="Open Workshop Administration (ws-admin)"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>ws-admin</span>
          </button>
        )}

        {userProfile && (
          <button
            type="button"
            onClick={onOpenBilling}
            className="hidden h-10 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 text-xs font-semibold tabular-nums text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 md:inline-flex whitespace-nowrap shrink-0"
            title="Remaining processing credits"
          >
            <Coins className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
            <span>{userProfile.creditsBalance.toLocaleString()} credits</span>
          </button>
        )}

        {(topbarConfig.showAlertBell || topbarConfig.showNotificationsInbox) && (
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setAlertsOpen((v) => !v)}
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              aria-label="Notifications and validation alerts"
            >
              <Bell className="h-[18px] w-[18px]" />
              {totalAlertCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold tabular-nums text-white">
                  {totalAlertCount}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-2 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Notifications & Alerts
                  </span>
                  <span className="text-[11px] tabular-nums text-slate-500">
                    {totalAlertCount} active
                  </span>
                </div>
                <div className="max-h-80 overflow-y-auto py-1">
                  {notifications.length === 0 && alertDocuments.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      All clear — no pending alerts or unread messages.
                    </div>
                  ) : (
                    <>
                      {notifications.slice(0, 6).map((ntf) => (
                        <button
                          key={ntf.id}
                          type="button"
                          onClick={() => onMarkNotificationRead?.(ntf.id)}
                          className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70 ${
                            ntf.isRead ? 'opacity-65' : ''
                          }`}
                        >
                          {ntf.type === 'success' ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          ) : ntf.type === 'warning' || ntf.type === 'alert' ? (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          ) : (
                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {ntf.title}
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                              {ntf.message}
                            </div>
                          </div>
                        </button>
                      ))}

                      {alertDocuments.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => {
                            setAlertsOpen(false);
                            onInspectDocument(doc);
                          }}
                          className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70"
                        >
                          {doc.status === 'failed' ? (
                            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                              {doc.filename}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {doc.status === 'failed'
                                ? doc.errorMessage || 'Processing failed'
                                : `${doc.validationErrors.length} validation flag(s)`}
                            </div>
                          </div>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {topbarConfig.showLanguageToggle && (
          <button
            type="button"
            onClick={onToggleLang}
            className="hidden h-10 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:inline-flex whitespace-nowrap"
            aria-label="Toggle language"
          >
            <Globe className="h-4 w-4" />
            <span>{lang.toUpperCase()}</span>
          </button>
        )}

        {topbarConfig.showThemeToggle && (
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
        )}

        {topbarConfig.showUserProfile && (
          <div className="flex items-center gap-2 pl-1">
            {!avatarError ? (
              <img
                src={userPhotoUrl || '/src/assets/images/avatar_admin_user_1796669024348.jpg'}
                alt={userProfile?.displayName || userName || 'Account'}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="h-9 w-9 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                {(userProfile?.displayName || userName || 'BK').slice(0, 2).toUpperCase()}
              </div>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="hidden h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 sm:inline-flex"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
