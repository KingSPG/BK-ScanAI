import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  FileCheck2,
  FileSearch,
  FileSpreadsheet,
  FileText,
  GitCompare,
  Layers,
  Percent,
  Play,
  RotateCcw,
  Scale,
  ScanText,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { NavTab } from './Sidebar.tsx';

interface FeatureSlide {
  id: string;
  category: string;
  title: string;
  tagline: string;
  description: string;
  tab: NavTab;
  metrics: { label: string; value: string }[];
}

const SLIDES: FeatureSlide[] = [
  {
    id: 'chunking',
    category: 'High-Volume Streaming',
    title: '1,000+ Page Chunked PDF Ingestion',
    tagline: 'Process giant corporate packets without memory exhaustion.',
    description:
      'Engineered with streaming parallel chunk windows (250 pages per chunk). Digital text pages parse instantaneously via headless PDF engines while rasterized scanned pages escalate to vision OCR seamlessly.',
    tab: 'upload',
    metrics: [
      { label: 'Page Throughput', value: '1,000+ pages' },
      { label: 'Chunk Latency', value: '< 1.4s per window' },
      { label: 'Memory Overhead', value: 'Zero UI freeze' },
    ],
  },
  {
    id: 'extraction',
    category: 'Multimodal AI Extraction',
    title: 'Zero-Hallucination Structured JSON',
    tagline: 'Strict schema adherence with field-level confidence ratings.',
    description:
      'Extracts invoice ID, dates, supplier, customer, line items, currency, tax, and totals directly. Illegible or missing figures are never invented, flagged with confidence scores and routed to review.',
    tab: 'documents',
    metrics: [
      { label: 'Field Accuracy', value: '99.9%' },
      { label: 'Schema Enforcement', value: '100% Typed JSON' },
      { label: 'Line Item Capture', value: 'Full detail' },
    ],
  },
  {
    id: 'validation',
    category: 'Arithmetic & Rules Audit',
    title: 'Real-Time Math & Tax Verification',
    tagline: 'Catch math errors, rate mismatches, and duplicate submissions.',
    description:
      'Automated invariant audit cross-verifies every line item sum against reported subtotal + tax. Flags duplicate invoice IDs across historical records and highlights tax deviations instantly.',
    tab: 'validation',
    metrics: [
      { label: 'Math Verification', value: '100% Invariant' },
      { label: 'Duplicate Check', value: 'Sub-second lookup' },
      { label: 'Error Flagging', value: 'Automated queue' },
    ],
  },
  {
    id: 'reconciliation',
    category: 'Reconciliation Engine',
    title: 'PDF ↔ Excel Cross-Verification',
    tagline: 'Side-by-side reconciliation between invoice PDFs and vendor workbooks.',
    description:
      'Reconcile extracted PDF invoice values directly against multi-sheet vendor AP workbooks and payment ledgers. Visual diff highlighting isolates line item variances before ledger disbursement.',
    tab: 'cross_verify',
    metrics: [
      { label: 'Reconciliation Match', value: '99.4% Match Rate' },
      { label: 'Multi-Sheet XLSX', value: 'Supported' },
      { label: 'Discrepancy Highlighting', value: 'Field-level diff' },
    ],
  },
  {
    id: 'search',
    category: 'Enterprise Discovery',
    title: 'Hybrid Keyword & Vector Search',
    tagline: 'Sub-second retrieval across OCR text and PostgreSQL metadata.',
    description:
      'Search millions of financial documents by supplier name, invoice ID, status, or natural language semantic queries (e.g., "Freight bills from November with tax variance") with instant highlighting.',
    tab: 'search',
    metrics: [
      { label: 'Search Latency', value: '< 240ms' },
      { label: 'Vector Indexing', value: 'PostgreSQL Sync' },
      { label: 'OCR Full-Text', value: '100% Indexed' },
    ],
  },
];

export function VerticalFeatureShowcase({
  onSelectTab,
}: {
  onSelectTab: (tab: NavTab) => void;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);

  useEffect(() => {
    if (!autoPlay) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [autoPlay]);

  const currentSlide = SLIDES[activeIdx];

  const handlePrev = () => {
    setAutoPlay(false);
    setActiveIdx((prev) => (prev === 0 ? SLIDES.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setAutoPlay(false);
    setActiveIdx((prev) => (prev + 1) % SLIDES.length);
  };

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-20 sm:px-6 sm:py-24">
      {/* Section Header */}
      <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-semibold text-[#0066FF] dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-sky-400">
            <Zap className="h-3.5 w-3.5" />
            <span>Interactive Technology Deep-Dive</span>
          </div>
          <h2 className="mt-3 font-display text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            Dynamic <span className="text-[#0066FF]">Document Intelligence</span> In Action
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400 sm:text-base">
            Explore how BK ScanAI orchestrates heavy document pipelines from raw multi-page ingestion
            to verified financial reconciliation.
          </p>
        </div>

        {/* Up / Down Navigation Controls */}
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-slate-400">
            0{activeIdx + 1} / 0{SLIDES.length}
          </span>
          <button
            type="button"
            onClick={handlePrev}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Previous slide"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Next slide"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Showcase Grid: Left Vertical Slide Selector & Right Animated Motion Stage */}
      <div className="mt-12 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        {/* Left Vertical List */}
        <div className="space-y-3 lg:col-span-5">
          {SLIDES.map((slide, idx) => {
            const isActive = idx === activeIdx;
            return (
              <button
                key={slide.id}
                type="button"
                onMouseEnter={() => {
                  setAutoPlay(false);
                  setActiveIdx(idx);
                }}
                onClick={() => {
                  setAutoPlay(false);
                  setActiveIdx(idx);
                }}
                className={`group relative flex w-full flex-col rounded-2xl border p-4.5 text-left transition-all duration-200 ${
                  isActive
                    ? 'border-[#0066FF] bg-white shadow-lg shadow-[#0066FF]/10 dark:border-[#0066FF] dark:bg-slate-900'
                    : 'border-slate-200/90 bg-white/70 hover:border-slate-300 hover:bg-white dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:bg-slate-900'
                }`}
              >
                {/* Active Indicator Bar on Left */}
                {isActive && (
                  <div className="absolute left-0 top-3 bottom-3 w-1.5 rounded-r-full bg-[#0066FF]" />
                )}

                <div className="flex items-center justify-between text-xs">
                  <span
                    className={`font-semibold ${
                      isActive
                        ? 'text-[#0066FF] dark:text-[#00E5FF]'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {slide.category}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">0{idx + 1}</span>
                </div>

                <div className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
                  {slide.title}
                </div>

                <div className="mt-1 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                  {slide.tagline}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Animated Motion Stage (Slides Up and Down with Physics) */}
        <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 sm:p-8 lg:col-span-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentSlide.id}
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -28 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="flex h-full flex-col justify-between"
            >
              <div>
                {/* Category & Title */}
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-blue-50 px-3 py-1 font-mono text-xs font-bold text-[#0066FF] dark:bg-blue-950/60 dark:text-sky-300">
                    {currentSlide.category}
                  </span>
                  <span className="font-mono text-xs text-slate-400">
                    Active Architecture Stage
                  </span>
                </div>

                <h3 className="mt-4 font-display text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                  {currentSlide.title}
                </h3>

                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {currentSlide.description}
                </p>

                {/* Dynamic Visual Mock per Slide */}
                <div className="mt-6 rounded-2xl border border-slate-100 bg-[#F7FAFE] p-5 dark:border-slate-800 dark:bg-slate-950">
                  {currentSlide.id === 'chunking' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span>Multi-Page Segment Stream</span>
                        <span className="font-mono text-[#0066FF]">1,000 Total Pages</span>
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {[
                          { name: 'Chunk 1', p: '1-250', status: 'Extracted (1.2s)' },
                          { name: 'Chunk 2', p: '251-500', status: 'Extracted (1.4s)' },
                          { name: 'Chunk 3', p: '501-750', status: 'OCR Stream (1.8s)' },
                          { name: 'Chunk 4', p: '751-1000', status: 'Queued' },
                        ].map((c) => (
                          <div
                            key={c.name}
                            className="rounded-xl border border-blue-200 bg-white p-2.5 text-center text-xs dark:border-slate-800 dark:bg-slate-900"
                          >
                            <div className="font-bold text-slate-800 dark:text-slate-200">
                              {c.name}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">Pages {c.p}</div>
                            <div className="mt-1 font-mono text-[9px] font-semibold text-[#0066FF]">
                              {c.status}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {currentSlide.id === 'extraction' && (
                    <div className="space-y-2 font-mono text-xs text-slate-800 dark:text-slate-200">
                      <div className="flex justify-between border-b border-slate-200 pb-1.5 dark:border-slate-800">
                        <span className="text-slate-400">invoiceNumber:</span>
                        <span className="font-bold text-[#0066FF]">"INV-2026-0842" (100% conf)</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-1.5 dark:border-slate-800">
                        <span className="text-slate-400">supplierName:</span>
                        <span>"Apex Logistics Ltd."</span>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-1.5 dark:border-slate-800">
                        <span className="text-slate-400">taxCalculated:</span>
                        <span className="text-emerald-600 dark:text-emerald-400">$1,080.00 (Verified)</span>
                      </div>
                      <div className="flex justify-between pt-1">
                        <span className="text-slate-400">grandTotal:</span>
                        <span className="text-base font-black text-[#0066FF]">$12,480.00 USD</span>
                      </div>
                    </div>
                  )}

                  {currentSlide.id === 'validation' && (
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between rounded-xl bg-emerald-50 p-2.5 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Line items sum equals subtotal ($11,400.00)</span>
                        </span>
                        <span className="font-mono font-bold">PASS</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-emerald-50 p-2.5 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Subtotal + Tax equals grand total ($12,480.00)</span>
                        </span>
                        <span className="font-mono font-bold">PASS</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl bg-blue-50 p-2.5 text-[#0066FF] dark:bg-blue-950/60 dark:text-sky-300">
                        <span className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4" />
                          <span>Duplicate Invoice ID Check (Database match: 0 found)</span>
                        </span>
                        <span className="font-mono font-bold">UNIQUE</span>
                      </div>
                    </div>
                  )}

                  {currentSlide.id === 'reconciliation' && (
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                        <div className="text-[10px] text-slate-400 font-bold">SOURCE INVOICE (PDF)</div>
                        <div className="mt-1 font-bold text-slate-800 dark:text-white">Apex Logistics</div>
                        <div className="mt-1 font-mono text-sm font-black text-[#0066FF]">$12,480.00</div>
                      </div>
                      <div className="rounded-xl border border-emerald-300 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/40">
                        <div className="text-[10px] text-emerald-700 font-bold">TARGET AP LEDGER (XLSX)</div>
                        <div className="mt-1 font-bold text-slate-800 dark:text-white">Row 42 · Sheet 1</div>
                        <div className="mt-1 font-mono text-sm font-black text-emerald-600 dark:text-emerald-400">
                          $12,480.00 (Match)
                        </div>
                      </div>
                    </div>
                  )}

                  {currentSlide.id === 'search' && (
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2 rounded-xl bg-white p-2.5 shadow-2xs dark:bg-slate-900">
                        <Search className="h-4 w-4 text-[#0066FF]" />
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          &quot;Freight invoices exceeding $10,000 with tax verified&quot;
                        </span>
                      </div>
                      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 text-[11px] text-[#0066FF] dark:border-blue-900 dark:bg-blue-950/50 dark:text-sky-300">
                        Matched 8 historical records in 180ms across PostgreSQL vector embeddings.
                      </div>
                    </div>
                  )}
                </div>

                {/* Metric Badges */}
                <div className="mt-6 grid grid-cols-3 gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
                  {currentSlide.metrics.map((m) => (
                    <div key={m.label}>
                      <div className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {m.value}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {m.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Button */}
              <div className="mt-8 pt-4">
                <button
                  type="button"
                  onClick={() => onSelectTab(currentSlide.tab)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0066FF] px-6 py-3 text-xs font-bold text-white shadow-md shadow-[#0066FF]/25 hover:bg-[#0052D6]"
                >
                  <span>Launch {currentSlide.title}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
