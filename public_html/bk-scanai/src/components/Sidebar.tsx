import {
  ArrowLeft,
  BarChart3,
  CheckSquare,
  Code2,
  CreditCard,
  FileCheck2,
  GitCompareArrows,
  LayoutDashboard,
  LogOut,
  Search,
  Server,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  UploadCloud,
  X,
} from 'lucide-react';
import { BkLogo } from './BkLogo.tsx';

export type NavTab =
  | 'dashboard'
  | 'admin'
  | 'upload'
  | 'search'
  | 'validation'
  | 'documents'
  | 'cross_verify'
  | 'analytics'
  | 'subscription'
  | 'settings';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  reviewCount: number;
  totalPagesProcessed: number;
  onOpenDocs: () => void;
  onBackToLanding: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  userName?: string | null;
  userEmail?: string | null;
  userPhotoUrl?: string | null;
  onSignOut?: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  reviewCount,
  totalPagesProcessed,
  onOpenDocs,
  onBackToLanding,
  mobileOpen,
  onCloseMobile,
  userName,
  userEmail,
  userPhotoUrl,
  onSignOut,
}: SidebarProps) {
  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'admin', label: 'Platform Management', icon: ShieldCheck },
    { id: 'upload', label: 'Upload Documents', icon: UploadCloud },
    { id: 'validation', label: 'Validation Center', icon: CheckSquare, badge: reviewCount },
    { id: 'cross_verify', label: 'Comparison', icon: GitCompareArrows },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'documents', label: 'Processed Docs', icon: FileCheck2 },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'subscription', label: 'Subscription & Plans', icon: CreditCard },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const content = (
    <aside className="flex h-full w-64 flex-col justify-between bg-gradient-to-b from-[#071436] via-[#0B1C49] to-[#081538] text-slate-200 border-r border-white/10">
      <div className="overflow-y-auto">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-5 py-5">
          <button
            type="button"
            onClick={() => {
              onBackToLanding();
              onCloseMobile();
            }}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg"
            title="Return to Landing Page"
          >
            <BkLogo size={32} lightText subtitle="AI Document Intelligence" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="mt-1 space-y-1 px-3" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`group flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      isActive ? 'text-white' : 'text-slate-400 group-hover:text-white'
                    }`}
                  />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="ml-2 inline-flex min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              onOpenDocs();
              onCloseMobile();
            }}
            className="group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Code2 className="h-[18px] w-[18px] shrink-0 text-slate-400 group-hover:text-white" />
            <span className="truncate whitespace-nowrap">API & Integrations</span>
          </button>

          <a
            href="/ws-admin/plugin-page?slug=bk-scanai-settings"
            onClick={onCloseMobile}
            className="group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <SlidersHorizontal className="h-[18px] w-[18px] shrink-0 text-slate-400 group-hover:text-white" />
            <span className="truncate whitespace-nowrap">Workshop CMS Admin</span>
          </a>

          <button
            type="button"
            onClick={() => {
              onBackToLanding();
              onCloseMobile();
            }}
            className="group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-sky-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-[18px] w-[18px] shrink-0" />
            <span className="truncate whitespace-nowrap">Landing Page</span>
          </button>
        </nav>
      </div>

      {/* Bottom Promo + User Profile */}
      <div className="space-y-3 p-4">
        <div className="rounded-xl border border-white/15 bg-gradient-to-br from-blue-600/30 to-indigo-700/30 p-3.5">
          <div className="font-display text-xs font-bold text-white">
            Go Paperless with BK ScanAI
          </div>
          <div className="mt-1 text-[11px] text-slate-300 tabular-nums">
            {totalPagesProcessed.toLocaleString()} pages processed · Automate. Validate. Verify.
          </div>
          <button
            type="button"
            onClick={() => {
              onSelectTab('analytics');
              onCloseMobile();
            }}
            className="mt-3 w-full rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
          >
            View Benchmarks
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={userPhotoUrl || '/src/assets/images/avatar_admin_user_1796669024348.jpg'}
              alt={userName || 'Account'}
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/25"
            />
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-white">
                {userName || 'BK ScanAI User'}
              </div>
              <div className="truncate text-[11px] text-slate-400">
                {userEmail || 'Authenticated'}
              </div>
            </div>
          </div>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block lg:shrink-0">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
