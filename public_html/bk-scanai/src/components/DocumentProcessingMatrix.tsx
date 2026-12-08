import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileCheck2,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Filter,
  Image as ImageIcon,
  Layers,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { NavTab } from './Sidebar.tsx';
import { OcrEngineComparisonArena } from './OcrEngineComparisonArena.tsx';

type FormatFilter = 'all' | 'images' | 'documents' | 'sheets';

interface FormatItem {
  ext: string;
  category: 'images' | 'documents' | 'sheets';
  name: string;
  color: string;
  borderColor: string;
  spec: string;
  reconstruction: string;
  latency: string;
  accuracy: string;
  floatClass: string;
}

const FORMAT_ITEMS: FormatItem[] = [
  {
    ext: 'PDF',
    category: 'documents',
    name: 'Multi-Page Adobe PDF',
    color: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
    borderColor: 'border-rose-500/30 hover:border-rose-500',
    spec: 'Up to 500 pages · Vector & Raster scans',
    reconstruction: 'Formatted DOCX, Searchable PDF, XLSX',
    latency: '0.8s',
    accuracy: '99.9%',
    floatClass: 'animate-float-slow',
  },
  {
    ext: 'JPG / JPEG',
    category: 'images',
    name: 'Camera & Mobile Scans',
    color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    borderColor: 'border-amber-500/30 hover:border-amber-500',
    spec: 'Severe blur, shadows, rotated, low-res',
    reconstruction: 'Bilinear 2x upscale · Deblurred Copy',
    latency: '1.1s',
    accuracy: '99.4%',
    floatClass: 'animate-float-reverse',
  },
  {
    ext: 'PNG',
    category: 'images',
    name: 'Lossless Digital Screenshots',
    color: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    borderColor: 'border-sky-500/30 hover:border-sky-500',
    spec: 'Alpha channels · UI captures · Receipts',
    reconstruction: 'Clean vector tabular structure',
    latency: '0.5s',
    accuracy: '99.8%',
    floatClass: 'animate-float-slow',
  },
  {
    ext: 'TIFF / BMP',
    category: 'images',
    name: 'Archival Flatbed Scans',
    color: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
    borderColor: 'border-purple-500/30 hover:border-purple-500',
    spec: 'High DPI uncompressed archival records',
    reconstruction: 'Exact margin & stamp preservation',
    latency: '1.4s',
    accuracy: '99.7%',
    floatClass: 'animate-float-reverse',
  },
  {
    ext: 'XLSX / XLS',
    category: 'sheets',
    name: 'Excel Workbooks & Ledgers',
    color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    borderColor: 'border-emerald-500/30 hover:border-emerald-500',
    spec: 'Formulas, multi-sheet, merged cells',
    reconstruction: 'Native cell types & typed sums',
    latency: '0.4s',
    accuracy: '100%',
    floatClass: 'animate-float-slow',
  },
  {
    ext: 'CSV',
    category: 'sheets',
    name: 'Comma-Separated Data',
    color: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    borderColor: 'border-blue-500/30 hover:border-blue-500',
    spec: 'Large batch vendor payout schedules',
    reconstruction: 'Validated JSON & relational DB rows',
    latency: '0.5s',
    accuracy: '99.8%',
    floatClass: 'animate-float-reverse',
  },
  {
    ext: 'DOCX / RTF',
    category: 'documents',
    name: 'Word & Rich Text Documents',
    color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    borderColor: 'border-indigo-500/30 hover:border-indigo-500',
    spec: 'Headers, footers, indented legal clauses',
    reconstruction: 'Styled Word output with typography',
    latency: '0.7s',
    accuracy: '99.9%',
    floatClass: 'animate-float-slow',
  },
  {
    ext: 'WEBP',
    category: 'images',
    name: 'Modern Web Document Images',
    color: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
    borderColor: 'border-teal-500/30 hover:border-teal-500',
    spec: 'High-compression receipts & vouchers',
    reconstruction: 'Contrast boost & cleaned background',
    latency: '0.6s',
    accuracy: '99.6%',
    floatClass: 'animate-float-reverse',
  },
];

export function DocumentProcessingMatrix({
  onSelectTab,
}: {
  onSelectTab: (tab: NavTab) => void;
}) {
  const [filter, setFilter] = useState<FormatFilter>('all');
  const [activeTestExt, setActiveTestExt] = useState<string>('PDF');
  const [pipelineStage, setPipelineStage] = useState<number>(1);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Active testing sample
  const activeItem = FORMAT_ITEMS.find((item) => item.ext.startsWith(activeTestExt)) || FORMAT_ITEMS[0];

  const handleRunSimulator = (ext: string) => {
    setActiveTestExt(ext);
    setIsProcessing(true);
    setPipelineStage(1);

    window.setTimeout(() => setPipelineStage(2), 350);
    window.setTimeout(() => setPipelineStage(3), 700);
    window.setTimeout(() => {
      setPipelineStage(4);
      setIsProcessing(false);
    }, 1100);
  };

  const filteredItems = FORMAT_ITEMS.filter((item) => {
    if (filter === 'all') return true;
    return item.category === filter;
  });

  return (
    <section className="relative mx-auto max-w-[1360px] overflow-hidden px-4 py-16 sm:px-6 sm:py-24">
      {/* Dynamic Animated Ambient Background Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 top-1/3 h-96 w-96 rounded-full bg-[#0066FF]/10 blur-[130px] animate-ambient-float"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 top-2/3 h-96 w-96 rounded-full bg-[#00D2FF]/10 blur-[130px] animate-float-reverse"
      />

      {/* Editorial Header */}
      <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#0066FF] dark:text-sky-400">
            <Cpu className="h-3.5 w-3.5 animate-spin" style={{ animationDuration: '8s' }} />
            <span>Universal Input Ingestion · Exact Format Output</span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl [text-wrap:balance]">
            Universal Input Ingestion · Exact Format Output
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Click any format card below to see live pipeline routing, automated preprocessing, font topology mapping, and pixel-accurate format reconstruction.
          </p>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
          {(
            [
              { id: 'all', label: 'All Formats', icon: Filter },
              { id: 'images', label: 'Images (5)', icon: ImageIcon },
              { id: 'documents', label: 'Documents (3)', icon: FileText },
              { id: 'sheets', label: 'Sheets (2)', icon: FileSpreadsheet },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const isSelected = filter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-[#0066FF] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. Interactive Live Ingestion Pipeline Simulator with Animated Movement */}
      <div className="relative mt-8 overflow-hidden rounded-3xl border border-blue-200/80 bg-gradient-to-br from-[#061438] via-[#081F54] to-[#040C24] p-6 text-white shadow-2xl dark:border-blue-900/60 sm:p-8">
        {/* Subtle Animated SVG Conduit Line */}
        <svg
          viewBox="0 0 1000 80"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 w-full opacity-30"
          aria-hidden="true"
        >
          <path
            d="M 50 40 L 950 40"
            fill="none"
            stroke="#00E5FF"
            strokeWidth="2"
            className="animate-dash-flow"
          />
        </svg>

        <div className="relative z-10 flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#00E5FF]">
              <span className="flex h-2 w-2 rounded-full bg-[#00E5FF] animate-pulse" />
              <span>Interactive Pipeline Routing Simulator</span>
            </div>
            <div className="mt-1 font-display text-lg font-bold">
              Active Format: <span className="text-[#00E5FF]">{activeItem.name}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-300">Test Format:</span>
            {['PDF', 'JPG', 'XLSX', 'TIFF', 'CSV'].map((ext) => (
              <button
                key={ext}
                type="button"
                onClick={() => handleRunSimulator(ext)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-all ${
                  activeTestExt.startsWith(ext)
                    ? 'bg-[#00E5FF] text-slate-900 shadow-md ring-2 ring-white/40'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {ext}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleRunSimulator(activeTestExt)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0066FF] px-3 py-1 text-xs font-bold text-white shadow-md transition-all hover:bg-[#0052D6]"
              title="Re-run Pipeline Simulation"
            >
              <RefreshCw className={`h-3 w-3 ${isProcessing ? 'animate-spin' : ''}`} />
              <span>{isProcessing ? 'Routing...' : 'Run Simulation'}</span>
            </button>
          </div>
        </div>

        {/* 4 Interactive Animated Chambers */}
        <div className="relative z-10 mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Chamber 1: Upload & Ingestion */}
          <div
            className={`rounded-2xl border p-4 transition-all duration-300 ${
              pipelineStage >= 1
                ? 'border-[#00E5FF]/60 bg-white/10 shadow-[0_0_20px_rgba(0,229,255,0.2)]'
                : 'border-white/10 bg-white/5 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-[10px] text-slate-400">CHAMBER 01</span>
              <CheckCircle2
                className={`h-4 w-4 ${pipelineStage >= 1 ? 'text-[#00E5FF]' : 'text-slate-500'}`}
              />
            </div>
            <div className="mt-2 font-display text-sm font-bold text-white">
              Boundary & Skew Ingestion
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Rotational deskew, margin isolation & 2x Bilinear upscaling.
            </p>
            <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>Status</span>
              <span className="text-emerald-400">Verified Input</span>
            </div>
          </div>

          {/* Chamber 2: Preprocessing & Deblur */}
          <div
            className={`rounded-2xl border p-4 transition-all duration-300 ${
              pipelineStage >= 2
                ? 'border-[#00E5FF]/60 bg-white/10 shadow-[0_0_20px_rgba(0,229,255,0.2)]'
                : 'border-white/10 bg-white/5 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-[10px] text-slate-400">CHAMBER 02</span>
              <CheckCircle2
                className={`h-4 w-4 ${pipelineStage >= 2 ? 'text-[#00E5FF]' : 'text-slate-500'}`}
              />
            </div>
            <div className="mt-2 font-display text-sm font-bold text-white">
              Neural Deblur & Contrast
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Shadow erasure, ink thresholding & adaptive background cleanup.
            </p>
            <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>Latency</span>
              <span className="text-sky-300">{activeItem.latency}</span>
            </div>
          </div>

          {/* Chamber 3: OCR & Layout Topology */}
          <div
            className={`rounded-2xl border p-4 transition-all duration-300 ${
              pipelineStage >= 3
                ? 'border-[#00E5FF]/60 bg-white/10 shadow-[0_0_20px_rgba(0,229,255,0.2)]'
                : 'border-white/10 bg-white/5 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-[10px] text-slate-400">CHAMBER 03</span>
              <CheckCircle2
                className={`h-4 w-4 ${pipelineStage >= 3 ? 'text-[#00E5FF]' : 'text-slate-500'}`}
              />
            </div>
            <div className="mt-2 font-display text-sm font-bold text-white">
              Multi-Engine Topology
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Table border inpainting, font matching & zero-hallucination guard.
            </p>
            <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>Confidence</span>
              <span className="font-bold text-emerald-400">{activeItem.accuracy}</span>
            </div>
          </div>

          {/* Chamber 4: Exact Reconstructed Output */}
          <div
            className={`rounded-2xl border p-4 transition-all duration-300 ${
              pipelineStage >= 4
                ? 'border-emerald-400/80 bg-emerald-950/30 shadow-[0_0_25px_rgba(52,211,153,0.3)]'
                : 'border-white/10 bg-white/5 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-[10px] text-emerald-300">CHAMBER 04</span>
              <Sparkles className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-2 font-display text-sm font-bold text-white">
              Exact Format Output
            </div>
            <p className="mt-1 text-xs text-slate-300">{activeItem.reconstruction}</p>
            <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-emerald-300">
              <span>Ready for Export</span>
              <span className="font-bold">100% Fidelity</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Grid of Organic Floating Format Cards with Ambient Motion */}
      <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {filteredItems.map((item, idx) => (
          <motion.div
            key={item.ext}
            layout
            whileHover={{ y: -6, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => handleRunSimulator(item.ext.split(' ')[0])}
            className={`group relative flex cursor-pointer flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition-all hover:shadow-xl dark:bg-slate-900 ${
              item.borderColor
            } ${item.floatClass}`}
            style={{
              animationDelay: `${idx * 0.4}s`,
            }}
          >
            <div>
              <div className="flex items-center justify-between">
                <span
                  className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold tracking-tight ${item.color} ${item.borderColor}`}
                >
                  {item.ext}
                </span>
                <span className="font-mono text-[10px] font-semibold text-slate-400 tabular-nums">
                  {item.latency}
                </span>
              </div>
              <h3 className="mt-3 font-display text-sm font-bold text-slate-900 transition-colors group-hover:text-[#0066FF] dark:text-white dark:group-hover:text-sky-400">
                {item.name}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.spec}</p>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                <span>Output Format</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  {item.accuracy} Match
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {item.reconstruction}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400 opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100 group-hover:text-[#0066FF]" />
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* 3. High-Standard Interactive OCR Capability Showdown Arena */}
      <OcrEngineComparisonArena onSelectTab={onSelectTab} />
    </section>
  );
}
