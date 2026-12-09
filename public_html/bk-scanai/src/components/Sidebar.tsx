import {
  ArrowLeft,
  BarChart3,
  CheckSquare,
  Code2,
  CreditCard,
  ExternalLink,
  FileCheck2,
  GitCompareArrows,
  Keyboard,
  LayoutDashboard,
  Lock,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  DEFAULT_PLATFORM_CONFIG,
  type DashboardCustomization,
  type SubscriptionPlanId,
  type UserDashboardTab,
  type UserProfileRecord,
} from '../types.ts';
import { BkLogo } from './BkLogo.tsx';

export type NavTab = UserDashboardTab;

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  reviewCount: number;
  totalPagesProcessed: number;
  onOpenDocs: () => void;
  onBackToLanding: () => void;
  onOpenWorkshopAdmin?: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  userName?: string | null;
  userEmail?: string | null;
  userPhotoUrl?: string | null;
  userProfile?: UserProfileRecord | null;
  onSignOut?: () => void;
  dashboardConfig?: DashboardCustomization;
  siteName?: string;
}

const PLAN_RANK: Record<string, number> = {
  starter: 1,
  professional: 2,
  enterprise: 3,
};

type SidebarSectionGroup = 'core' | 'workflows' | 'governance';

const TAB_GROUP_MAP: Record<NavTab, SidebarSectionGroup> = {
  dashboard: 'core',
  upload: 'core',
  documents: 'core',
  data_entry: 'workflows',
  validation: 'workflows',
  cross_verify: 'workflows',
  search: 'workflows',
  analytics: 'governance',
  subscription: 'governance',
  settings: 'governance',
  data_entry_admin: 'governance',
};

export function Sidebar({
  activeTab,
  onSelectTab,
  reviewCount,
  totalPagesProcessed,
  onOpenDocs,
  onBackToLanding,
  onOpenWorkshopAdmin,
  mobileOpen,
  onCloseMobile,
  userName,
  userEmail,
  userPhotoUrl,
  userProfile,
  onSignOut,
  dashboardConfig = DEFAULT_PLATFORM_CONFIG.dashboard,
  siteName = 'BK ScanAI',
}: SidebarProps) {
  const mods = dashboardConfig.modules;
  const userPlan: SubscriptionPlanId = userProfile?.plan ?? 'starter';
  const userRole = userProfile?.role;
  const bypassRestrictions = userRole === 'super_admin' || userRole === 'admin';

  const isRoleAllowed = (allowedRoles?: string[]) => {
    if (bypassRestrictions || !userRole) return true;
    if (!Array.isArray(allowedRoles) || allowedRoles.length === 0) return true;
    return allowedRoles.includes(userRole);
  };

  const rawNavItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    enabled: boolean;
    order: number;
    minPlan: SubscriptionPlanId;
    allowedRoles?: string[];
    maintenanceMode?: boolean;
    group: SidebarSectionGroup;
  }> = [
    {
      id: 'dashboard',
      label: mods.dashboard.label,
      icon: LayoutDashboard,
      enabled: mods.dashboard.enabled,
      order: mods.dashboard.order ?? 1,
      minPlan: mods.dashboard.minPlan ?? 'starter',
      allowedRoles: mods.dashboard.allowedRoles,
      maintenanceMode: mods.dashboard.maintenanceMode,
      group: TAB_GROUP_MAP.dashboard,
    },
    {
      id: 'upload',
      label: mods.upload.label,
      icon: UploadCloud,
      enabled: mods.upload.enabled,
      order: mods.upload.order ?? 2,
      minPlan: mods.upload.minPlan ?? 'starter',
      allowedRoles: mods.upload.allowedRoles,
      maintenanceMode: mods.upload.maintenanceMode,
      group: TAB_GROUP_MAP.upload,
    },
    {
      id: 'data_entry',
      label: mods.data_entry?.label || 'BK Data Entry',
      icon: Keyboard,
      enabled: mods.data_entry?.enabled ?? true,
      order: mods.data_entry?.order ?? 3,
      minPlan: mods.data_entry?.minPlan ?? 'starter',
      allowedRoles: mods.data_entry?.allowedRoles,
      maintenanceMode: mods.data_entry?.maintenanceMode,
      group: TAB_GROUP_MAP.data_entry,
    },
    {
      id: 'documents',
      label: mods.documents.label,
      icon: FileCheck2,
      enabled: mods.documents.enabled,
      order: mods.documents.order ?? 4,
      minPlan: mods.documents.minPlan ?? 'starter',
      allowedRoles: mods.documents.allowedRoles,
      maintenanceMode: mods.documents.maintenanceMode,
      group: TAB_GROUP_MAP.documents,
    },
    {
      id: 'validation',
      label: mods.validation.label,
      icon: CheckSquare,
      badge: reviewCount,
      enabled: mods.validation.enabled,
      order: mods.validation.order ?? 5,
      minPlan: mods.validation.minPlan ?? 'starter',
      allowedRoles: mods.validation.allowedRoles,
      maintenanceMode: mods.validation.maintenanceMode,
      group: TAB_GROUP_MAP.validation,
    },
    {
      id: 'cross_verify',
      label: mods.cross_verify.label,
      icon: GitCompareArrows,
      enabled: mods.cross_verify.enabled,
      order: mods.cross_verify.order ?? 6,
      minPlan: mods.cross_verify.minPlan ?? 'starter',
      allowedRoles: mods.cross_verify.allowedRoles,
      maintenanceMode: mods.cross_verify.maintenanceMode,
      group: TAB_GROUP_MAP.cross_verify,
    },
    {
      id: 'search',
      label: mods.search.label,
      icon: Search,
      enabled: mods.search.enabled,
      order: mods.search.order ?? 7,
      minPlan: mods.search.minPlan ?? 'starter',
      allowedRoles: mods.search.allowedRoles,
      maintenanceMode: mods.search.maintenanceMode,
      group: TAB_GROUP_MAP.search,
    },
    {
      id: 'analytics',
      label: mods.analytics.label,
      icon: BarChart3,
      enabled: mods.analytics.enabled,
      order: mods.analytics.order ?? 8,
      minPlan: mods.analytics.minPlan ?? 'starter',
      allowedRoles: mods.analytics.allowedRoles,
      maintenanceMode: mods.analytics.maintenanceMode,
      group: TAB_GROUP_MAP.analytics,
    },
    {
      id: 'subscription',
      label: mods.subscription.label,
      icon: CreditCard,
      enabled: mods.subscription.enabled,
      order: mods.subscription.order ?? 9,
      minPlan: mods.subscription.minPlan ?? 'starter',
      allowedRoles: mods.subscription.allowedRoles,
      maintenanceMode: mods.subscription.maintenanceMode,
      group: TAB_GROUP_MAP.subscription,
    },
    {
      id: 'settings',
      label: mods.settings.label,
      icon: Settings,
      enabled: mods.settings.enabled,
      order: mods.settings.order ?? 10,
      minPlan: mods.settings.minPlan ?? 'starter',
      allowedRoles: mods.settings.allowedRoles,
      maintenanceMode: mods.settings.maintenanceMode,
      group: TAB_GROUP_MAP.settings,
    },
    ...(userProfile && ['super_admin', 'admin', 'ai_service_manager', 'doc_processing_manager'].includes(userProfile.role)
      ? [
          {
            id: 'data_entry_admin' as NavTab,
            label: mods.data_entry_admin?.label || 'Data Entry Admin',
            icon: Sliders,
            enabled: mods.data_entry_admin?.enabled ?? true,
            order: mods.data_entry_admin?.order ?? 11,
            minPlan: mods.data_entry_admin?.minPlan ?? 'starter',
            allowedRoles: mods.data_entry_admin?.allowedRoles ?? ['super_admin', 'admin', 'ai_service_manager', 'doc_processing_manager'],
            maintenanceMode: mods.data_entry_admin?.maintenanceMode,
            group: 'governance' as SidebarSectionGroup,
          },
        ]
      : []),
  ];

  const navItems = rawNavItems
    .filter((item) => item.enabled && isRoleAllowed(item.allowedRoles))
    .sort((a, b) => a.order - b.order);

  const sectionDefs: Array<{ key: SidebarSectionGroup; label: string }> = [
    { key: 'core', label: 'Workspace' },
    { key: 'workflows', label: 'AI Pipelines' },
    { key: 'governance', label: 'Account & Control' },
  ];

  const renderNavItem = (item: (typeof navItems)[number]) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    const userPlanRank = PLAN_RANK[userPlan] ?? 2;
    const minPlanRank = PLAN_RANK[item.minPlan] ?? 1;
    const isPlanLocked = userProfile && !bypassRestrictions && userPlanRank < minPlanRank;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectTab(isPlanLocked ? 'subscription' : item.id);
          onCloseMobile();
        }}
        title={
          isPlanLocked
            ? `Requires ${item.minPlan} plan`
            : item.maintenanceMode
              ? 'Module is under scheduled maintenance'
              : undefined
        }
        className={`group relative flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
          isActive
            ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-sm'
            : 'text-slate-300 hover:bg-white/10 hover:text-white'
        }`}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r bg-sky-300"
          />
        )}
        <span className="flex min-w-0 items-center gap-3">
          <Icon
            className={`h-[18px] w-[18px] shrink-0 ${
              isActive ? 'text-white' : 'text-slate-400 group-hover:text-white'
            }`}
          />
          <span className="truncate whitespace-nowrap">{item.label}</span>
        </span>
        {isPlanLocked ? (
          <Lock className="ml-2 h-3.5 w-3.5 shrink-0 text-amber-400" />
        ) : item.maintenanceMode ? (
          <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
            Maint
          </span>
        ) : typeof item.badge === 'number' && item.badge > 0 ? (
          <span className="ml-2 inline-flex min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white">
            {item.badge}
          </span>
        ) : null}
      </button>
    );
  };

  const content = (
    <aside className="flex h-full w-64 flex-col justify-between border-r border-white/10 bg-gradient-to-b from-[#071436] via-[#0B1C49] to-[#081538] text-slate-200">
      <div className="overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-5">
          <button
            type="button"
            onClick={() => {
              onBackToLanding();
              onCloseMobile();
            }}
            className="rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="Return to Landing Page"
          >
            <BkLogo
              size={32}
              lightText
              subtitle={siteName === 'BK ScanAI' ? 'AI Document Intelligence' : siteName}
            />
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

        <nav className="mt-1 space-y-4 px-3 pb-3" aria-label="Workspace navigation">
          {sectionDefs.map((sec) => {
            const groupItems = navItems.filter((item) => item.group === sec.key);
            if (groupItems.length === 0) return null;
            return (
              <div key={sec.key} className="space-y-1">
                <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400/80">
                  {sec.label}
                </div>
                {groupItems.map(renderNavItem)}
              </div>
            );
          })}

          <div className="space-y-1 border-t border-white/10 pt-3">
            {bypassRestrictions && onOpenWorkshopAdmin && (
              <button
                type="button"
                onClick={() => {
                  onOpenWorkshopAdmin();
                  onCloseMobile();
                }}
                className="group flex w-full items-center justify-between rounded-xl border border-sky-400/25 bg-sky-500/15 px-3.5 py-2.5 text-sm font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 hover:text-white"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-sky-300" />
                  <span className="truncate whitespace-nowrap">Workshop Admin</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-sky-300" />
              </button>
            )}

            {mods.apiDocs.enabled && isRoleAllowed(mods.apiDocs.allowedRoles) && (
              <button
                type="button"
                onClick={() => {
                  onOpenDocs();
                  onCloseMobile();
                }}
                className="group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Code2 className="h-[18px] w-[18px] shrink-0 text-slate-400 group-hover:text-white" />
                <span className="truncate whitespace-nowrap">{mods.apiDocs.label}</span>
              </button>
            )}

            {mods.landingLink.enabled && (
              <button
                type="button"
                onClick={() => {
                  onBackToLanding();
                  onCloseMobile();
                }}
                className="group flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-sky-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <ArrowLeft className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate whitespace-nowrap">{mods.landingLink.label}</span>
              </button>
            )}
          </div>
        </nav>
      </div>

      <div className="space-y-3 p-4">
        {dashboardConfig.topbar.showSidebarPromoCard && (
          <div className="rounded-xl border border-white/15 bg-gradient-to-br from-blue-600/30 to-indigo-700/30 p-3.5">
            <div className="font-display text-xs font-bold text-white">
              {dashboardConfig.promoTitle}
            </div>
            <div className="mt-1 text-[11px] tabular-nums text-slate-300">
              {userProfile
                ? `${userProfile.creditsBalance.toLocaleString()} credits · ${userProfile.plan.toUpperCase()} plan`
                : `${totalPagesProcessed.toLocaleString()} pages processed`}
            </div>
            <button
              type="button"
              onClick={() => {
                onSelectTab('subscription');
                onCloseMobile();
              }}
              className="mt-3 w-full whitespace-nowrap rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
            >
              {dashboardConfig.promoButtonText}
            </button>
          </div>
        )}

        {dashboardConfig.topbar.showUserProfile && (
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
                  {userProfile?.displayName || userName || 'BK ScanAI User'}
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
        )}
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
