import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CheckSquare,
  Code2,
  Coins,
  CreditCard,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  GitCompareArrows,
  Image as ImageIcon,
  Loader2,
  Search,
  Sparkles,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_PLATFORM_CONFIG,
  type DashboardCustomization,
  type DashboardMetrics,
  type DocumentRecord,
  type UserProfileRecord,
} from '../types.ts';
import type { NavTab } from './Sidebar.tsx';

interface DashboardViewProps {
  metrics: DashboardMetrics | null;
  documents: DocumentRecord[];
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onRunSampleBatch: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  onInspectDocument: (doc: DocumentRecord) => void;
  uploading: boolean;
  lang: 'en' | 'bn';
  dashboardConfig?: DashboardCustomization;
  userProfile?: UserProfileRecord | null;
}

function SparklineSvg({ color, points }: { color: string; points: number[] }) {
  const w = 72;
  const h = 28;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points.map((p, idx) => {
    const x = (idx / Math.max(1, points.length - 1)) * w;
    const y = h - 4 - ((p - min) / span) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const polyline = coords.join(' ');
  const area = `0,${h} ${polyline} ${w},${h}`;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible">
      <polygon points={area} fill={color} fillOpacity={0.14} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyline}
      />
    </svg>
  );
}

export function StatusLabel({ status }: { status: DocumentRecord['status'] }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>Completed</span>
      </span>
    );
  }
  if (status === 'needs_review') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>Review Required</span>
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400 whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        <span>Failed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
      <span className="capitalize">{status}</span>
    </span>
  );
}

function FileTypeCell({ type }: { type: DocumentRecord['fileType'] }) {
  const iconClass =
    type === 'PDF'
      ? 'text-rose-600'
      : type === 'XLSX' || type === 'XLS' || type === 'CSV'
        ? 'text-emerald-600'
        : 'text-blue-600';
  const Icon =
    type === 'PDF'
      ? FileText
      : type === 'XLSX' || type === 'XLS' || type === 'CSV'
        ? FileSpreadsheet
        : ImageIcon;

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-slate-700 dark:text-slate-300">
      <Icon className={`h-3.5 w-3.5 ${iconClass}`} />
      <span>{type}</span>
    </span>
  );
}

export function DashboardView({
  metrics,
  documents,
  onUploadFiles,
  onRunSampleBatch,
  onNavigate,
  onInspectDocument,
  uploading,
  lang,
  dashboardConfig = DEFAULT_PLATFORM_CONFIG.dashboard,
  userProfile,
}: DashboardViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [timeframe, setTimeframe] = useState<'7D' | '30D' | '90D' | '1Y'>('30D');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);
  const [shieldImgError, setShieldImgError] = useState(false);
  const wCfg = dashboardConfig.widgets;
  const acceptExt = (
    dashboardConfig.uploadLimits?.allowedFormats ?? ['PDF', 'JPG', 'PNG', 'TIFF', 'XLSX', 'XLS', 'CSV']
  )
    .map((f) => (f === 'JPG' ? '.jpg,.jpeg' : f === 'TIFF' ? '.tif,.tiff' : `.${f.toLowerCase()}`))
    .join(',');

  const totalDocs = metrics?.totalDocuments ?? documents.length;
  const completedCount = metrics?.completedCount ?? 0;
  const needsReviewCount = metrics?.needsReviewCount ?? 0;
  const failedCount = metrics?.failedCount ?? 0;
  const validPct = totalDocs > 0 ? Number(((completedCount / totalDocs) * 100).toFixed(1)) : 100;

  // Donut breakdown
  const breakdown = metrics?.typeBreakdown ?? [
    { type: 'PDF', count: 0, percentage: 0 },
    { type: 'Images', count: 0, percentage: 0 },
    { type: 'Excel', count: 0, percentage: 0 },
    { type: 'CSV', count: 0, percentage: 0 },
  ];
  const donutColors: Record<string, string> = {
    PDF: '#2563EB',
    Images: '#7C3AED',
    Excel: '#F59E0B',
    CSV: '#10B981',
  };
  const totalTypesCount = breakdown.reduce((s, b) => s + b.count, 0) || 1;
  const donutRadius = 40;
  const donutCirc = 2 * Math.PI * donutRadius;
  let accumulatedPct = 0;

  // Trend series points
  const rawTrend = metrics?.trendSeries ?? [];
  const chartPoints =
    rawTrend.length >= 2
      ? rawTrend
      : [
          { label: 'D-4', count: 2, reviewCount: 0, avgMs: 1200 },
          { label: 'D-3', count: 3, reviewCount: 1, avgMs: 1400 },
          { label: 'D-2', count: 4, reviewCount: 0, avgMs: 1100 },
          { label: 'D-1', count: 5, reviewCount: 1, avgMs: 1350 },
          { label: 'Today', count: Math.max(1, totalDocs), reviewCount: needsReviewCount, avgMs: 1250 },
        ];

  const maxY = Math.max(...chartPoints.map((p) => p.count), 4);
  const chartW = 420;
  const chartH = 148;
  const padX = 20;
  const padY = 16;

  const toXY = (idx: number, val: number) => {
    const x = padX + (idx / Math.max(1, chartPoints.length - 1)) * (chartW - padX * 2);
    const y = chartH - padY - (val / maxY) * (chartH - padY * 2);
    return { x, y };
  };

  const processedLine = chartPoints
    .map((p, i) => {
      const { x, y } = toXY(i, p.count);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const successLine = chartPoints
    .map((p, i) => {
      const { x, y } = toXY(i, Math.max(0, p.count - p.reviewCount));
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const flaggedLine = chartPoints
    .map((p, i) => {
      const { x, y } = toXY(i, p.reviewCount);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const downloadJsonDoc = (doc: DocumentRecord) => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement('a');
    a.href = url;
    a.download = `${doc.filename.replace(/\.[^.]+$/, '')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Validation gauge arc
  const valRadius = 46;
  const valCirc = 2 * Math.PI * valRadius;
  const valOffset = valCirc - (validPct / 100) * valCirc;

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={acceptExt}
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* BK ScanAI Hero Banner */}
      {wCfg.showHeroBanner && (
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#081942] via-[#133A8A] to-[#2563EB] p-6 text-white shadow-sm sm:p-7">
          {!heroImgError && (
            <img
              src="/src/assets/images/landing_hero_scanai_1796670011358.jpg"
              alt="BK ScanAI automated processing hub"
              referrerPolicy="no-referrer"
              decoding="async"
              onError={() => setHeroImgError(true)}
              className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-1/2 object-cover object-center opacity-80 lg:block"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081942] via-[#0F2F76]/92 to-[#0F2F76]/40" />

          <div className="relative z-10 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {lang === 'bn' ? 'এআই-চালিত ডকুমেন্ট প্রসেসিং' : dashboardConfig.welcomeBadge}
                </span>
              </div>
              <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
                {dashboardConfig.welcomeTitle}
              </h1>
              <p className="mt-1 text-sm font-medium text-blue-100">
                {lang === 'bn'
                  ? 'স্মার্ট ব্যবসার জন্য স্বয়ংক্রিয় ডকুমেন্ট প্রসেসিং · এক্সট্র্যাক্ট · ভ্যালিডেট · তুলনা · সার্চ'
                  : dashboardConfig.welcomeSubtitle}
              </p>
              {dashboardConfig.helpGuideText && (
                <p className="mt-2 max-w-2xl text-xs leading-relaxed text-sky-200/90">
                  {dashboardConfig.helpGuideText}
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {wCfg.showQuickUploadButton && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-400 disabled:opacity-60 whitespace-nowrap"
                  >
                    {uploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UploadCloud className="h-4 w-4" />
                    )}
                    <span>{uploading ? 'Uploading...' : 'Upload Documents'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
                {wCfg.showSampleBatchButton && (
                  <button
                    type="button"
                    onClick={onRunSampleBatch}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/20 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Run Sample Batch</span>
                  </button>
                )}
              </div>
            </div>

            {wCfg.showCapabilityChecklist && (
              <div className="grid grid-cols-2 gap-2.5 text-xs lg:col-span-5 lg:justify-items-end">
                <div className="w-full max-w-[230px] space-y-2 rounded-xl border border-white/15 bg-[#08173D]/75 p-3.5 backdrop-blur-xs">
                  {[
                    'AI-Powered OCR',
                    'Smart Validation',
                    'Cross-Verification',
                    'Instant Semantic Search',
                  ].map((cap) => (
                    <div key={cap} className="flex items-center gap-2 font-medium text-slate-100">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{cap}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4-Column KPI Row */}
      {wCfg.showKpiCards && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Documents
            </div>
            <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {totalDocs.toLocaleString()}
            </div>
            <div className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
              {(metrics?.totalPagesProcessed ?? 0).toLocaleString()} pages indexed
            </div>
          </div>
          <SparklineSvg color="#2563EB" points={[2, 4, 3, 6, 5, Math.max(6, totalDocs)]} />
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Success Rate
            </div>
            <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics?.successRate ?? 100}%
            </div>
            <div className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
              {completedCount} verified records
            </div>
          </div>
          <SparklineSvg color="#10B981" points={[92, 94, 95, 97, 98, metrics?.successRate ?? 99]} />
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Avg Processing Time
            </div>
            <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {((metrics?.avgProcessingTimeMs ?? 0) / 1000).toFixed(2)}s
            </div>
            <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {metrics?.avgProcessingTimeMs ?? 0} ms avg latency
            </div>
          </div>
          <SparklineSvg color="#7C3AED" points={[2.8, 2.3, 2.0, 2.1, 1.7, 1.5]} />
        </div>

        <button
          type="button"
          onClick={() => onNavigate('validation')}
          className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 text-left transition-colors hover:border-amber-400 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Requires Review
            </div>
            <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics?.requiresReviewRate ?? 0}%
            </div>
            <div className="mt-1 text-xs font-medium text-amber-600 dark:text-amber-400 tabular-nums">
              {needsReviewCount + failedCount} flagged item(s)
            </div>
          </div>
          <SparklineSvg color="#F59E0B" points={[4, 3, 5, 2, 2, Math.max(1, needsReviewCount)]} />
        </button>
        </section>
      )}

      {/* Plan Quota & Credit Balance Strip */}
      {wCfg.showCreditUsageWidget && userProfile && (
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 sm:flex-row sm:items-center sm:px-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <Coins className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Workspace Credits &amp; Quota
                </span>
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold capitalize text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  {userProfile.plan} Plan
                </span>
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {userProfile.creditsBalance.toLocaleString()}
                </span>{' '}
                credits remaining · {userProfile.creditsUsed.toLocaleString()} used ·{' '}
                {userProfile.monthlyDocLimit >= 100000
                  ? 'Unlimited docs/mo'
                  : `${userProfile.monthlyDocLimit.toLocaleString()} docs/mo quota`}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="w-44">
              <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-500 tabular-nums">
                <span>Monthly Utilization</span>
                <span>
                  {Math.min(
                    100,
                    Math.round(
                      (userProfile.creditsUsed /
                        Math.max(1, userProfile.creditsBalance + userProfile.creditsUsed)) *
                        100
                    )
                  )}
                  %
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (userProfile.creditsUsed /
                          Math.max(1, userProfile.creditsBalance + userProfile.creditsUsed)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('subscription')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>Manage Plan</span>
            </button>
          </div>
        </section>
      )}

      {/* 3-Column Middle Row: Processing Analytics + Document Types + Quick Actions */}
      {(wCfg.showProcessingAnalyticsChart || wCfg.showDocumentTypesDonut || wCfg.showQuickActionsGrid) && (
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Processing Analytics (5 cols) */}
          {wCfg.showProcessingAnalyticsChart && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Processing Analytics
              </h2>
              <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-blue-600" /> Processed
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" /> Successful
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-500" /> Flagged
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(['7D', '30D', '90D', '1Y'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                    timeframe === tf
                      ? 'bg-white text-blue-600 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div className="relative mt-4">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-44 w-full overflow-visible">
              {[0.25, 0.5, 0.75, 1].map((frac) => {
                const y = chartH - padY - frac * (chartH - padY * 2);
                return (
                  <line
                    key={frac}
                    x1={padX}
                    y1={y}
                    x2={chartW - padX}
                    y2={y}
                    stroke="currentColor"
                    strokeDasharray="3 3"
                    className="text-slate-200 dark:text-slate-800"
                  />
                );
              })}
              <polyline
                fill="none"
                stroke="#2563EB"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={processedLine}
              />
              <polyline
                fill="none"
                stroke="#10B981"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={successLine}
              />
              <polyline
                fill="none"
                stroke="#F43F5E"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={flaggedLine}
              />

              {chartPoints.map((pt, idx) => {
                const { x, y } = toXY(idx, pt.count);
                return (
                  <g key={pt.label}>
                    <circle
                      cx={x}
                      cy={y}
                      r={hoveredIdx === idx ? 5 : 3.5}
                      fill="#2563EB"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                    <text
                      x={x}
                      y={chartH - 2}
                      textAnchor="middle"
                      className="fill-slate-400 font-mono text-[9px]"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {hoveredIdx !== null && chartPoints[hoveredIdx] && (
              <div className="mt-1 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-[11px] font-mono tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <span>{chartPoints[hoveredIdx].label}</span>
                <span>
                  {chartPoints[hoveredIdx].count} processed · {chartPoints[hoveredIdx].reviewCount}{' '}
                  flagged
                </span>
              </div>
            )}
          </div>
            </div>
          )}

          {/* Document Types Donut (4 cols) */}
          {wCfg.showDocumentTypesDonut && (
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Document Types
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              <span>View Details</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="my-4 flex items-center gap-5">
            <div className="relative h-32 w-32 shrink-0">
              <svg className="h-32 w-32 -rotate-90" viewBox="0 0 100 100">
                {breakdown.map((b) => {
                  const frac = b.count / totalTypesCount;
                  const strokeLen = frac * donutCirc;
                  const offset = -accumulatedPct * donutCirc;
                  accumulatedPct += frac;
                  if (b.count === 0) return null;
                  return (
                    <circle
                      key={b.type}
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="none"
                      stroke={donutColors[b.type] ?? '#64748B'}
                      strokeWidth="12"
                      strokeDasharray={`${strokeLen} ${donutCirc}`}
                      strokeDashoffset={offset}
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                  {totalDocs}
                </span>
                <span className="text-[11px] text-slate-500">Total</span>
              </div>
            </div>

            <div className="flex-1 space-y-2 text-xs">
              {breakdown.map((b) => (
                <div key={b.type} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: donutColors[b.type] ?? '#64748B' }}
                    />
                    <span>{b.type}</span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {b.percentage}%
                  </span>
                </div>
              ))}
            </div>
          </div>
            </div>
          )}

          {/* Quick Actions Grid (3 cols) */}
          {wCfg.showQuickActionsGrid && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-3">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Quick Actions
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {[
              {
                label: 'Upload Docs',
                icon: UploadCloud,
                bg: 'bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300',
                action: () => onNavigate('upload'),
              },
              {
                label: 'Compare Docs',
                icon: GitCompareArrows,
                bg: 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:text-indigo-300',
                action: () => onNavigate('cross_verify'),
              },
              {
                label: 'Search Docs',
                icon: Search,
                bg: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300',
                action: () => onNavigate('search'),
              },
              {
                label: 'View Analytics',
                icon: BarChart3,
                bg: 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300',
                action: () => onNavigate('analytics'),
              },
              {
                label: 'API & Schema',
                icon: Code2,
                bg: 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-950/50 dark:text-sky-300',
                action: () => onNavigate('analytics'),
              },
              {
                label: 'Review Queue',
                icon: CheckSquare,
                bg: 'bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-950/50 dark:text-violet-300',
                action: () => onNavigate('validation'),
              },
            ].map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.label}
                  type="button"
                  onClick={tile.action}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-xl p-3 text-center transition-colors ${tile.bg}`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-[11px] font-semibold leading-tight">{tile.label}</span>
                </button>
              );
            })}
          </div>
            </div>
          )}
        </section>
      )}

      {/* 3-Column Bottom Row: Recent Documents + Validation Summary + Enterprise Security */}
      {(wCfg.showRecentDocumentsTable || wCfg.showValidationSummaryGauge || wCfg.showSecurityCard) && (
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Recent Documents (5 cols) */}
          {wCfg.showRecentDocumentsTable && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Recent Documents
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-2.5 pr-3">Document</th>
                  <th className="pb-2.5 pr-3">Type</th>
                  <th className="pb-2.5 pr-3">Status</th>
                  <th className="pb-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {documents.slice(0, dashboardConfig.recentDocsLimit || 5).map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => onInspectDocument(doc)}
                        className="max-w-[160px] truncate text-left font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100"
                      >
                        {doc.filename}
                      </button>
                    </td>
                    <td className="py-2.5 pr-3">
                      <FileTypeCell type={doc.fileType} />
                    </td>
                    <td className="py-2.5 pr-3">
                      <StatusLabel status={doc.status} />
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onInspectDocument(doc)}
                          className="rounded-lg p-1 text-slate-500 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/60"
                          aria-label={`Inspect ${doc.filename}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadJsonDoc(doc)}
                          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800"
                          aria-label={`Download ${doc.filename} JSON`}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            </div>
          )}

          {/* Validation Summary (4 cols) */}
          {wCfg.showValidationSummaryGauge && (
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Validation Summary
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('validation')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              <span>View Details</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="my-4 flex items-center gap-5">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 110 110">
                <circle
                  cx="55"
                  cy="55"
                  r={valRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="55"
                  cy="55"
                  r={valRadius}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={valCirc}
                  strokeDashoffset={valOffset}
                />
              </svg>
              <div className="absolute text-center">
                <div className="font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                  {validPct}%
                </div>
                <div className="text-[11px] font-medium text-emerald-600">Valid</div>
              </div>
            </div>

            <div className="flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Valid Records
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {completedCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> Review Needed
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {needsReviewCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <XCircle className="h-3.5 w-3.5 text-rose-600" /> Failed Parses
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {failedCount}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              {needsReviewCount + failedCount === 0
                ? 'All records verified without math or duplicate errors.'
                : `${needsReviewCount + failedCount} record(s) queued for manual review.`}
            </span>
          </div>
            </div>
          )}

          {/* Enterprise-Grade Security Card (3 cols) */}
          {wCfg.showSecurityCard && (
            <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-blue-200/70 bg-gradient-to-br from-blue-50 via-indigo-50 to-white p-5 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/40 xl:col-span-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Enterprise-Grade Security
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              API keys remain server-side, SQL queries are parameterized, and every upload is
              SHA-256 verified.
            </p>
          </div>

          {!shieldImgError && (
            <div className="my-3 overflow-hidden rounded-xl border border-blue-100 dark:border-slate-800">
              <img
                src="/src/assets/images/security_shield_3d_1796670012787.jpg"
                alt="Enterprise security shield"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setShieldImgError(true)}
                className="h-28 w-full object-cover"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <span>Architecture & Security</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
