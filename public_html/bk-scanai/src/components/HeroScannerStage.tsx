import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, CheckCircle2, FileSpreadsheet, FileText, Image as ImageIcon, Table2 } from 'lucide-react';

type FormatKey = 'PDF' | 'JPG' | 'XLS' | 'CSV';

interface FormatSample {
  key: FormatKey;
  label: string;
  docTitle: string;
  docNumber: string;
  vendor: string;
  subtotal: string;
  tax: string;
  total: string;
  checkLabel: string;
  badgeBg: string;
  iconBg: string;
}

const SAMPLES: Record<FormatKey, FormatSample> = {
  PDF: {
    key: 'PDF',
    label: 'Digital / Scanned PDF',
    docTitle: 'INVOICE',
    docNumber: 'INV-2026-0842',
    vendor: 'Apex Logistics & Freight Ltd.',
    subtotal: '$11,400.00',
    tax: '$1,080.00',
    total: '$12,480.00',
    checkLabel: 'Line-item sum verified',
    badgeBg: 'bg-[#FF3B30]',
    iconBg: 'bg-rose-50 text-rose-600',
  },
  JPG: {
    key: 'JPG',
    label: 'Scanned Image OCR',
    docTitle: 'RECEIPT OCR',
    docNumber: 'RCP-4491-SCAN',
    vendor: 'Northbridge Supply Co.',
    subtotal: '$840.00',
    tax: '$67.20',
    total: '$907.20',
    checkLabel: 'OCR 99.4% confidence',
    badgeBg: 'bg-[#8B5CF6]',
    iconBg: 'bg-purple-50 text-purple-600',
  },
  XLS: {
    key: 'XLS',
    label: 'Excel Spreadsheet',
    docTitle: 'AP LEDGER.XLSX',
    docNumber: 'SHEET 1 · ROW 42',
    vendor: 'Global Cloud Systems',
    subtotal: '$24,000.00',
    tax: '$2,160.00',
    total: '$26,160.00',
    checkLabel: '1:1 Invoice Match',
    badgeBg: 'bg-[#10B981]',
    iconBg: 'bg-emerald-50 text-emerald-600',
  },
  CSV: {
    key: 'CSV',
    label: 'Batch Payout CSV',
    docTitle: 'PAYOUTS.CSV',
    docNumber: 'BATCH-Q4-119',
    vendor: 'Vendor Settlement Pool',
    subtotal: '$82,500.00',
    tax: '$6,600.00',
    total: '$89,100.00',
    checkLabel: '0 duplicate records',
    badgeBg: 'bg-[#0066FF]',
    iconBg: 'bg-blue-50 text-blue-600',
  },
};

export function HeroScannerStage({ lang }: { lang: 'en' | 'bn' }) {
  const [activeFormat, setActiveFormat] = useState<FormatKey>('PDF');
  const [autoRotate, setAutoRotate] = useState(true);

  useEffect(() => {
    if (!autoRotate) return;
    const order: FormatKey[] = ['PDF', 'XLS', 'JPG', 'CSV'];
    const timer = window.setInterval(() => {
      setActiveFormat((prev) => {
        const idx = order.indexOf(prev);
        return order[(idx + 1) % order.length];
      });
    }, 4200);
    return () => window.clearInterval(timer);
  }, [autoRotate]);

  const active = SAMPLES[activeFormat];

  const handleSelect = (fmt: FormatKey) => {
    setAutoRotate(false);
    setActiveFormat(fmt);
  };

  return (
    <div className="relative mx-auto flex min-h-[480px] w-full max-w-[620px] items-center justify-center sm:min-h-[540px]">
      {/* Background Cyber Glowing Circles & Data Rays */}
      <svg
        viewBox="0 0 600 540"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="cyberGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#00A3FF" stopOpacity="0.45" />
            <stop offset="60%" stopColor="#0052CC" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#0052CC" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="laserBeam" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#00A3FF" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#00E5FF" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        {/* Ambient Radial Core */}
        <circle cx="300" cy="270" r="230" fill="url(#cyberGlow)" />

        {/* Glowing concentric cyber scan rings */}
        <circle
          cx="300"
          cy="260"
          r="195"
          fill="none"
          stroke="#00D2FF"
          strokeWidth="1.5"
          strokeDasharray="6 8"
          opacity="0.55"
        />
        <circle
          cx="300"
          cy="260"
          r="155"
          fill="none"
          stroke="#0088FF"
          strokeWidth="1.2"
          opacity="0.4"
        />

        {/* Dynamic connecting data streams to chips */}
        <path
          d="M 125 120 Q 220 180 260 230"
          fill="none"
          stroke="url(#laserBeam)"
          strokeWidth="2"
          className="animate-dash-flow"
        />
        <path
          d="M 105 320 Q 190 300 240 270"
          fill="none"
          stroke="url(#laserBeam)"
          strokeWidth="2"
          className="animate-dash-flow"
        />
        <path
          d="M 480 120 Q 385 180 340 230"
          fill="none"
          stroke="url(#laserBeam)"
          strokeWidth="2"
          className="animate-dash-flow"
        />
        <path
          d="M 495 320 Q 410 300 360 270"
          fill="none"
          stroke="url(#laserBeam)"
          strokeWidth="2"
          className="animate-dash-flow"
        />

        {/* Pedestal Base Glowing Ellipses */}
        <ellipse
          cx="300"
          cy="435"
          rx="180"
          ry="32"
          fill="none"
          stroke="#00E5FF"
          strokeWidth="2"
          opacity="0.8"
        />
        <ellipse
          cx="300"
          cy="435"
          rx="220"
          ry="44"
          fill="none"
          stroke="#0066FF"
          strokeWidth="1.5"
          strokeDasharray="8 6"
          opacity="0.5"
        />
      </svg>

      {/* 4 Orbiting Glowing File Badges (PDF, JPG, XLS, CSV) - Positioned Exactly Like Reference Image */}
      
      {/* 1. Top-Left: Red PDF Badge */}
      <motion.button
        type="button"
        onClick={() => handleSelect('PDF')}
        animate={{ y: [0, -8, 0], rotate: [-2, 0, -2] }}
        transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.96 }}
        className={`absolute left-3 top-8 z-30 flex w-24 flex-col items-center rounded-2xl border bg-white/95 p-3 shadow-[0_10px_30px_rgba(239,68,68,0.35)] backdrop-blur-md transition-all sm:left-6 sm:top-10 sm:w-28 ${
          activeFormat === 'PDF'
            ? 'border-[#FF3B30] ring-2 ring-[#FF3B30]/40'
            : 'border-white/40 hover:border-[#FF3B30]'
        }`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="rounded-md bg-[#FF3B30] px-2 py-0.5 font-display text-[10px] font-bold text-white shadow-xs">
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

      {/* 2. Bottom-Left: Purple JPG Badge */}
      <motion.button
        type="button"
        onClick={() => handleSelect('JPG')}
        animate={{ y: [0, 8, 0], rotate: [2, 4, 2] }}
        transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.96 }}
        className={`absolute bottom-28 left-2 z-30 flex w-24 flex-col items-center rounded-2xl border bg-white/95 p-3 shadow-[0_10px_30px_rgba(139,92,246,0.35)] backdrop-blur-md transition-all sm:bottom-32 sm:left-4 sm:w-28 ${
          activeFormat === 'JPG'
            ? 'border-[#8B5CF6] ring-2 ring-[#8B5CF6]/40'
            : 'border-white/40 hover:border-[#8B5CF6]'
        }`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="rounded-md bg-[#8B5CF6] px-2 py-0.5 font-display text-[10px] font-bold text-white shadow-xs">
            JPG
          </span>
          <ImageIcon className="h-4 w-4 text-[#8B5CF6]" />
        </div>
        <div className="mt-2.5 w-full space-y-1">
          <div className="h-1.5 w-full rounded-full bg-slate-200" />
          <div className="h-1.5 w-3/4 rounded-full bg-purple-200" />
        </div>
      </motion.button>

      {/* 3. Top-Right: Green XLS Badge */}
      <motion.button
        type="button"
        onClick={() => handleSelect('XLS')}
        animate={{ y: [0, -10, 0], rotate: [2, 0, 2] }}
        transition={{ duration: 4.9, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.96 }}
        className={`absolute right-3 top-8 z-30 flex w-24 flex-col items-center rounded-2xl border bg-white/95 p-3 shadow-[0_10px_30px_rgba(16,185,129,0.35)] backdrop-blur-md transition-all sm:right-6 sm:top-10 sm:w-28 ${
          activeFormat === 'XLS'
            ? 'border-[#10B981] ring-2 ring-[#10B981]/40'
            : 'border-white/40 hover:border-[#10B981]'
        }`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="rounded-md bg-[#10B981] px-2 py-0.5 font-display text-[10px] font-bold text-white shadow-xs">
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

      {/* 4. Bottom-Right: Blue CSV Badge */}
      <motion.button
        type="button"
        onClick={() => handleSelect('CSV')}
        animate={{ y: [0, 9, 0], rotate: [-2, -4, -2] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay: 1.1 }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.96 }}
        className={`absolute bottom-28 right-2 z-30 flex w-24 flex-col items-center rounded-2xl border bg-white/95 p-3 shadow-[0_10px_30px_rgba(0,102,255,0.35)] backdrop-blur-md transition-all sm:bottom-32 sm:right-4 sm:w-28 ${
          activeFormat === 'CSV'
            ? 'border-[#0066FF] ring-2 ring-[#0066FF]/40'
            : 'border-white/40 hover:border-[#0066FF]'
        }`}
      >
        <div className="flex w-full items-center justify-between">
          <span className="rounded-md bg-[#0066FF] px-2 py-0.5 font-display text-[10px] font-bold text-white shadow-xs">
            CSV
          </span>
          <Table2 className="h-4 w-4 text-[#0066FF]" />
        </div>
        <div className="mt-2.5 w-full space-y-1">
          <div className="h-1.5 w-full rounded-full bg-blue-100" />
          <div className="h-1.5 w-4/5 rounded-full bg-slate-200" />
        </div>
      </motion.button>

      {/* Center 3D Floating Illuminated Document Sheet */}
      <div className="relative z-20 flex flex-col items-center">
        <motion.div
          animate={{ y: [0, -8, 0] }}
          transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
          className="relative w-[260px] overflow-hidden rounded-2xl border-2 border-white/80 bg-white p-5 text-slate-900 shadow-[0_25px_60px_rgba(0,163,255,0.45)] sm:w-[290px] sm:p-6"
        >
          {/* Laser Scan Sweep Light Line */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-36">
            <div className="animate-scan-sweep h-full w-full">
              <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-[#00E5FF] to-transparent shadow-[0_0_15px_#00E5FF]" />
              <div className="h-12 w-full bg-gradient-to-b from-[#00E5FF]/20 to-transparent" />
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={active.key}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.25 }}
            >
              {/* Top Header of Document */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="font-display text-lg font-black tracking-tight text-[#0066FF]">
                    {active.docTitle}
                  </div>
                  <div className="font-mono text-[10px] font-semibold text-slate-400">
                    {active.docNumber}
                  </div>
                </div>
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-lg ${active.badgeBg} text-[10px] font-bold text-white shadow-xs`}
                >
                  {active.key}
                </div>
              </div>

              {/* Document Mock Rows with Glowing Checked Status */}
              <div className="mt-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="truncate">{active.vendor}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100" />
                <div className="h-1.5 w-4/5 rounded-full bg-slate-100" />

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <span className="text-[11px] font-semibold text-slate-600">Subtotal</span>
                  <span className="font-mono font-bold text-slate-800">{active.subtotal}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600">Tax</span>
                  <span className="font-mono font-bold text-slate-800">{active.tax}</span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 font-bold">
                  <span className="text-slate-900">Total</span>
                  <span className="font-mono text-base font-extrabold text-[#0066FF]">
                    {active.total}
                  </span>
                </div>
              </div>

              {/* Glowing Green Verified Checkmark Pill (like the image) */}
              <div className="mt-4 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
                <span className="truncate">{active.checkLabel}</span>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#10B981] text-white shadow-xs">
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* 3D Holographic Docking Pedestal with Glowing "BK ScanAI" Front Plate */}
        <div className="relative -mt-3 flex flex-col items-center">
          {/* Upper Pedestal Lip */}
          <div className="h-4 w-56 rounded-t-2xl border-x-2 border-t-2 border-[#00D2FF]/60 bg-gradient-to-b from-[#00A3FF]/40 to-[#071F5E] shadow-[0_0_25px_rgba(0,163,255,0.6)]" />

          {/* Front Face with Illuminated "BK ScanAI" Brandmark */}
          <div className="relative flex h-14 w-64 items-center justify-center rounded-xl border border-[#00A3FF] bg-gradient-to-r from-[#031138] via-[#0A266D] to-[#031138] shadow-[0_15px_45px_rgba(0,102,255,0.7)]">
            {/* Glowing neon edge accents */}
            <div className="absolute inset-x-4 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#00E5FF] to-transparent" />
            <span className="font-display text-base font-extrabold tracking-tight text-white drop-shadow-[0_0_12px_rgba(0,210,255,0.9)]">
              BK <span className="text-[#00E5FF]">ScanAI</span>
            </span>
          </div>

          {/* Lower Base Step */}
          <div className="h-3 w-72 rounded-b-2xl border-x-2 border-b-2 border-[#0066FF]/60 bg-[#020A24] shadow-[0_20px_50px_rgba(0,102,255,0.5)]" />
        </div>
      </div>
    </div>
  );
}
