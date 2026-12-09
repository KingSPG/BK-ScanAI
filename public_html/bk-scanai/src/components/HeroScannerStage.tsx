import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import {
  Check,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  Table2,
} from 'lucide-react';

type FormatKey = 'PDF' | 'JPG' | 'XLS' | 'CSV' | 'PO';

interface FormatSample {
  key: FormatKey;
  badgeText: string;
  label: string;
  docTitle: string;
  docNumber: string;
  vendor: string;
  subtotal: string;
  tax: string;
  total: string;
  confidence: string;
  latency: string;
  checkLabel: string;
  badgeBg: string;
  tableRows: Array<{ col1: string; col2: string; col3: string }>;
}

const SAMPLES: Record<FormatKey, FormatSample> = {
  PDF: {
    key: 'PDF',
    badgeText: 'PDF',
    label: 'Multi-Page PDF',
    docTitle: 'INVOICE',
    docNumber: 'INV-2026-0842',
    vendor: 'Apex Logistics & Freight Ltd.',
    subtotal: '$11,400.00',
    tax: '$1,080.00',
    total: '$12,480.00',
    confidence: '99.9%',
    latency: '1.1s',
    checkLabel: 'Line-item sum verified',
    badgeBg: 'bg-[#FF3B30]',
    tableRows: [
      { col1: 'Ocean Freight FCL', col2: '4', col3: '$8,400.00' },
      { col1: 'Customs Audit', col2: '1', col3: '$3,000.00' },
    ],
  },
  JPG: {
    key: 'JPG',
    badgeText: 'JPG',
    label: 'Blurry Scan OCR',
    docTitle: 'RECEIPT OCR',
    docNumber: 'RCP-4491-ENHANCED',
    vendor: 'Northbridge Supply Co.',
    subtotal: '$840.00',
    tax: '$67.20',
    total: '$907.20',
    confidence: '99.4%',
    latency: '1.4s',
    checkLabel: '2x upscale & deblur applied',
    badgeBg: 'bg-[#8B5CF6]',
    tableRows: [
      { col1: 'Thermal Paper Units', col2: '12', col3: '$540.00' },
      { col1: 'Express Dispatch', col2: '1', col3: '$300.00' },
    ],
  },
  XLS: {
    key: 'XLS',
    badgeText: 'XLS',
    label: 'Excel Ledger',
    docTitle: 'AP LEDGER.XLSX',
    docNumber: 'SHEET 1 · ROW 42',
    vendor: 'Global Cloud Systems',
    subtotal: '$24,000.00',
    tax: '$2,160.00',
    total: '$26,160.00',
    confidence: '100%',
    latency: '0.4s',
    checkLabel: '1:1 Invoice Cross-Match',
    badgeBg: 'bg-[#10B981]',
    tableRows: [
      { col1: 'Compute Cluster Q4', col2: '8', col3: '$19,200.00' },
      { col1: 'PostgreSQL Replica', col2: '2', col3: '$4,800.00' },
    ],
  },
  CSV: {
    key: 'CSV',
    badgeText: 'CSV',
    label: 'Batch Payout CSV',
    docTitle: 'PAYOUTS.CSV',
    docNumber: 'BATCH-Q4-119',
    vendor: 'Vendor Settlement Pool',
    subtotal: '$82,500.00',
    tax: '$6,600.00',
    total: '$89,100.00',
    confidence: '99.8%',
    latency: '0.6s',
    checkLabel: '0 duplicate records found',
    badgeBg: 'bg-[#0066FF]',
    tableRows: [
      { col1: 'Tier-1 Suppliers', col2: '34', col3: '$64,500.00' },
      { col1: 'Carrier Retainers', col2: '12', col3: '$18,000.00' },
    ],
  },
  PO: {
    key: 'PO',
    badgeText: 'PO/DOC',
    label: 'BK Data Entry',
    docTitle: 'BILL VOUCHER #9041',
    docNumber: 'DE-PO-0094',
    vendor: 'Metro Trading Corporation',
    subtotal: '$42,000.00',
    tax: '$6,300.00',
    total: '$48,300.00',
    confidence: '99.7%',
    latency: '1.2s',
    checkLabel: 'Archival layout strictly preserved',
    badgeBg: 'bg-[#0EA5E9]',
    tableRows: [
      { col1: 'Modular Server Rack', col2: '2', col3: '$30,000.00' },
      { col1: 'Fiber Optical Network', col2: '1', col3: '$12,000.00' },
    ],
  },
};

const FORMAT_ORDER: FormatKey[] = ['PDF', 'XLS', 'JPG', 'PO', 'CSV'];

export function HeroScannerStage({ lang }: { lang: 'en' | 'bn' }) {
  const [activeFormat, setActiveFormat] = useState<FormatKey>('PDF');
  const [autoRotate, setAutoRotate] = useState(true);
  const [viewMode, setViewMode] = useState<'summary' | 'table'>('summary');
  const [scanPulse, setScanPulse] = useState(0);

  // Subtle GPU-composited pointer tilt
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 24 });
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-6, 6]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [5, -5]);

  useEffect(() => {
    if (!autoRotate) return;
    const timer = window.setInterval(() => {
      setActiveFormat((prev) => {
        const idx = FORMAT_ORDER.indexOf(prev);
        return FORMAT_ORDER[(idx + 1) % FORMAT_ORDER.length];
      });
    }, 3800);
    return () => window.clearInterval(timer);
  }, [autoRotate]);

  const active = SAMPLES[activeFormat];

  const handleSelect = (fmt: FormatKey) => {
    setAutoRotate(false);
    setActiveFormat(fmt);
    setScanPulse((n) => n + 1);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(nx);
    mouseY.set(ny);
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative mx-auto flex min-h-[500px] w-full max-w-[640px] flex-col items-center justify-center sm:min-h-[560px]"
    >
      {/* Background Cyber Glowing Circles, Radar Pulse & Data Rays */}
      <svg
        viewBox="0 0 600 540"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="cyberGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#00A3FF" stopOpacity="0.45" />
            <stop offset="60%" stopColor="#0052CC" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#0052CC" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="laserBeam" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#00A3FF" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#00E5FF" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        <circle cx="300" cy="260" r="235" fill="url(#cyberGlow)" />

        {/* Radar Pulse Ring */}
        <circle
          cx="300"
          cy="260"
          r="185"
          fill="none"
          stroke="#00E5FF"
          strokeWidth="1.2"
          className="animate-radar-pulse"
        />

        {/* Concentric Scan Rings */}
        <circle
          cx="300"
          cy="260"
          r="205"
          fill="none"
          stroke="#00D2FF"
          strokeWidth="1.4"
          strokeDasharray="6 8"
          opacity="0.5"
        />
        <circle
          cx="300"
          cy="260"
          r="158"
          fill="none"
          stroke="#0088FF"
          strokeWidth="1.2"
          opacity="0.4"
        />

        {/* Dynamic Data Conduits */}
        <path
          d="M 118 115 Q 215 178 260 225"
          fill="none"
          stroke="url(#laserBeam)"
          strokeWidth="2"
          className="animate-dash-flow"
        />
        <path
          d="M 102 325 Q 190 300 240 270"
          fill="none"
          stroke="url(#laserBeam)"
          strokeWidth="2"
          className="animate-dash-flow"
        />
        <path
          d="M 482 115 Q 385 178 340 225"
          fill="none"
          stroke="url(#laserBeam)"
          strokeWidth="2"
          className="animate-dash-flow"
        />
        <path
          d="M 498 325 Q 410 300 360 270"
          fill="none"
          stroke="url(#laserBeam)"
          strokeWidth="2"
          className="animate-dash-flow"
        />

        {/* Pedestal Base Ellipses */}
        <ellipse
          cx="300"
          cy="438"
          rx="185"
          ry="32"
          fill="none"
          stroke="#00E5FF"
          strokeWidth="2"
          opacity="0.75"
        />
        <ellipse
          cx="300"
          cy="438"
          rx="225"
          ry="44"
          fill="none"
          stroke="#0066FF"
          strokeWidth="1.5"
          strokeDasharray="8 6"
          opacity="0.48"
        />
      </svg>

      {/* 4 Orbiting Interactive Format Cards */}
      {/* 1. Top-Left: Red PDF */}
      <motion.button
        type="button"
        onClick={() => handleSelect('PDF')}
        whileHover={{ scale: 1.06, y: -3 }}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: 0.16 }}
        className={`absolute left-2 top-8 z-30 flex w-24 flex-col items-center rounded-2xl border bg-white/95 p-3 shadow-[0_12px_30px_rgba(239,68,68,0.28)] backdrop-blur-md transition-colors sm:left-5 sm:top-10 sm:w-28 ${
          activeFormat === 'PDF'
            ? 'border-[#FF3B30] ring-2 ring-[#FF3B30]/45'
            : 'border-white/40 hover:border-[#FF3B30]'
        }`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="rounded-md bg-[#FF3B30] px-2 py-0.5 font-display text-[10px] font-bold text-white">
            PDF
          </span>
          <FileText className="h-4 w-4 text-[#FF3B30]" />
        </div>
        <div className="mt-2.5 w-full space-y-1">
          <div className="h-1.5 w-full rounded-full bg-slate-200" />
          <div className="h-1.5 w-4/5 rounded-full bg-slate-200" />
          <div className="h-1.5 w-3/5 rounded-full bg-rose-200" />
        </div>
      </motion.button>

      {/* 2. Bottom-Left: Purple JPG / Blurry Recovery */}
      <motion.button
        type="button"
        onClick={() => handleSelect('JPG')}
        whileHover={{ scale: 1.06, y: -3 }}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: 0.16 }}
        className={`absolute bottom-28 left-2 z-30 flex w-24 flex-col items-center rounded-2xl border bg-white/95 p-3 shadow-[0_12px_30px_rgba(139,92,246,0.28)] backdrop-blur-md transition-colors sm:bottom-32 sm:left-4 sm:w-28 ${
          activeFormat === 'JPG'
            ? 'border-[#8B5CF6] ring-2 ring-[#8B5CF6]/45'
            : 'border-white/40 hover:border-[#8B5CF6]'
        }`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="rounded-md bg-[#8B5CF6] px-2 py-0.5 font-display text-[10px] font-bold text-white">
            JPG
          </span>
          <ImageIcon className="h-4 w-4 text-[#8B5CF6]" />
        </div>
        <div className="mt-2.5 w-full space-y-1">
          <div className="h-1.5 w-full rounded-full bg-slate-200" />
          <div className="h-1.5 w-3/4 rounded-full bg-purple-200" />
        </div>
      </motion.button>

      {/* 3. Top-Right: Green XLS */}
      <motion.button
        type="button"
        onClick={() => handleSelect('XLS')}
        whileHover={{ scale: 1.06, y: -3 }}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: 0.16 }}
        className={`absolute right-2 top-8 z-30 flex w-24 flex-col items-center rounded-2xl border bg-white/95 p-3 shadow-[0_12px_30px_rgba(16,185,129,0.28)] backdrop-blur-md transition-colors sm:right-5 sm:top-10 sm:w-28 ${
          activeFormat === 'XLS'
            ? 'border-[#10B981] ring-2 ring-[#10B981]/45'
            : 'border-white/40 hover:border-[#10B981]'
        }`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="rounded-md bg-[#10B981] px-2 py-0.5 font-display text-[10px] font-bold text-white">
            XLS
          </span>
          <FileSpreadsheet className="h-4 w-4 text-[#10B981]" />
        </div>
        <div className="mt-2.5 grid w-full grid-cols-3 gap-1">
          <div className="h-2 rounded-xs bg-emerald-100" />
          <div className="h-2 rounded-xs bg-emerald-200" />
          <div className="h-2 rounded-xs bg-emerald-100" />
          <div className="h-2 rounded-xs bg-slate-200" />
          <div className="h-2 rounded-xs bg-slate-200" />
          <div className="h-2 rounded-xs bg-emerald-200" />
        </div>
      </motion.button>

      {/* 4. Bottom-Right: PO / CSV Toggle */}
      <motion.button
        type="button"
        onClick={() => handleSelect(activeFormat === 'PO' ? 'CSV' : 'PO')}
        whileHover={{ scale: 1.06, y: -3 }}
        whileTap={{ scale: 0.96 }}
        transition={{ duration: 0.16 }}
        className={`absolute bottom-28 right-2 z-30 flex w-24 flex-col items-center rounded-2xl border bg-white/95 p-3 shadow-[0_12px_30px_rgba(0,102,255,0.28)] backdrop-blur-md transition-colors sm:bottom-32 sm:right-4 sm:w-28 ${
          activeFormat === 'PO' || activeFormat === 'CSV'
            ? 'border-[#00A3FF] ring-2 ring-[#00A3FF]/45'
            : 'border-white/40 hover:border-[#00A3FF]'
        }`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="rounded-md bg-[#0066FF] px-2 py-0.5 font-display text-[10px] font-bold text-white">
            {activeFormat === 'PO' ? 'PO' : 'CSV'}
          </span>
          {activeFormat === 'PO' ? (
            <Layers className="h-4 w-4 text-[#0066FF]" />
          ) : (
            <Table2 className="h-4 w-4 text-[#0066FF]" />
          )}
        </div>
        <div className="mt-2.5 w-full space-y-1">
          <div className="h-1.5 w-full rounded-full bg-sky-100" />
          <div className="h-1.5 w-4/5 rounded-full bg-slate-200" />
        </div>
      </motion.button>

      {/* Center 3D Tilting Illuminated Document Sheet */}
      <div className="relative z-20 flex flex-col items-center" style={{ perspective: 900 }}>
        <motion.div
          style={{ rotateX, rotateY }}
          className="relative w-[275px] overflow-hidden rounded-2xl border-2 border-white/85 bg-white p-5 text-slate-900 shadow-[0_28px_65px_rgba(0,163,255,0.42)] sm:w-[315px] sm:p-6"
        >
          {/* Continuous Laser Scan Sweep */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-40">
            <div className="animate-scan-sweep h-full w-full">
              <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-[#00E5FF] to-transparent shadow-[0_0_15px_#00E5FF]" />
              <div className="h-12 w-full bg-gradient-to-b from-[#00E5FF]/20 to-transparent" />
            </div>
          </div>

          {/* Interactive View Toggle + Re-scan Trigger */}
          <div className="relative z-20 mb-3 flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('summary')}
                className={`rounded-md px-2 py-1 transition-colors whitespace-nowrap ${
                  viewMode === 'summary' ? 'bg-white text-[#0066FF] shadow-2xs font-bold' : 'text-slate-600'
                }`}
              >
                Fields
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`rounded-md px-2 py-1 transition-colors whitespace-nowrap ${
                  viewMode === 'table' ? 'bg-white text-[#0066FF] shadow-2xs font-bold' : 'text-slate-600'
                }`}
              >
                Table Grid
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setAutoRotate(false);
                setScanPulse((n) => n + 1);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 transition-colors hover:border-[#0066FF] hover:text-[#0066FF] whitespace-nowrap"
              title="Trigger Live Scan"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{lang === 'bn' ? 'স্ক্যান' : 'Scan'}</span>
            </button>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={`${active.key}-${viewMode}-${scanPulse}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* Top Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="min-w-0">
                  <div className="truncate font-display text-base font-black tracking-tight text-[#0066FF]">
                    {active.docTitle}
                  </div>
                  <div className="font-mono text-[10px] font-semibold text-slate-400">
                    {active.docNumber} · {active.latency}
                  </div>
                </div>
                <div
                  className={`flex h-7 shrink-0 items-center justify-center rounded-lg px-2 ${active.badgeBg} text-[10px] font-bold text-white`}
                >
                  {active.badgeText}
                </div>
              </div>

              {viewMode === 'summary' ? (
                <div className="mt-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="truncate font-medium">{active.vendor}</span>
                    <span className="font-mono text-[10px] font-bold text-emerald-600 tabular-nums">
                      {active.confidence}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <span className="text-[11px] font-semibold text-slate-500">Subtotal</span>
                    <span className="font-mono font-bold tabular-nums text-slate-800">
                      {active.subtotal}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-500">Tax</span>
                    <span className="font-mono font-bold tabular-nums text-slate-800">
                      {active.tax}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-2 font-bold">
                    <span className="text-slate-900">Total</span>
                    <span className="font-mono text-base font-extrabold tabular-nums text-[#0066FF]">
                      {active.total}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="mt-3.5 overflow-hidden rounded-lg border border-slate-200 text-[11px]">
                  <div className="grid grid-cols-12 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-500">
                    <span className="col-span-6">Item</span>
                    <span className="col-span-2 text-right">Qty</span>
                    <span className="col-span-4 text-right">Amount</span>
                  </div>
                  {active.tableRows.map((row) => (
                    <div
                      key={row.col1}
                      className="grid grid-cols-12 border-t border-slate-100 px-2.5 py-1.5 text-slate-700"
                    >
                      <span className="col-span-6 truncate font-medium">{row.col1}</span>
                      <span className="col-span-2 text-right font-mono tabular-nums">{row.col2}</span>
                      <span className="col-span-4 text-right font-mono font-semibold tabular-nums">
                        {row.col3}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between border-t border-slate-200 bg-blue-50/50 px-2.5 py-1.5 font-bold text-[#0066FF]">
                    <span>Verified Total</span>
                    <span className="font-mono tabular-nums">{active.total}</span>
                  </div>
                </div>
              )}

              {/* Verified Audit Footer */}
              <div className="mt-4 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
                <span className="truncate">{active.checkLabel}</span>
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-white">
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* 3D Holographic Docking Pedestal */}
        <div className="relative -mt-3 flex flex-col items-center">
          <div className="h-4 w-60 rounded-t-2xl border-x-2 border-t-2 border-[#00D2FF]/60 bg-gradient-to-b from-[#00A3FF]/40 to-[#071F5E] shadow-[0_0_25px_rgba(0,163,255,0.6)]" />
          <div className="relative flex h-14 w-68 items-center justify-center rounded-xl border border-[#00A3FF] bg-gradient-to-r from-[#031138] via-[#0A266D] to-[#031138] shadow-[0_15px_45px_rgba(0,102,255,0.65)]">
            <div className="absolute inset-x-4 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#00E5FF] to-transparent" />
            <span className="font-display text-base font-extrabold tracking-tight text-white">
              BK <span className="text-[#00E5FF]">ScanAI</span>
            </span>
          </div>
          <div className="h-3 w-76 rounded-b-2xl border-x-2 border-b-2 border-[#0066FF]/60 bg-[#020A24] shadow-[0_20px_50px_rgba(0,102,255,0.5)]" />
        </div>
      </div>

      {/* Bottom Interactive Format Bar */}
      <div className="relative z-30 mt-5 flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#030A20]/75 p-1.5 backdrop-blur-md">
        {FORMAT_ORDER.map((fmt) => {
          const s = SAMPLES[fmt];
          const isCurrent = fmt === activeFormat;
          return (
            <button
              key={fmt}
              type="button"
              onClick={() => handleSelect(fmt)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 ${
                isCurrent
                  ? 'bg-[#0066FF] text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
