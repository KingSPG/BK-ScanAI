import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Flame,
  Layers,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Table2,
  XCircle,
  Zap,
} from 'lucide-react';
import type { NavTab } from './Sidebar.tsx';
import scanBlurryImg from '../assets/images/scan_blurry_invoice_1796739991306.jpg';
import scanRestoredImg from '../assets/images/scan_restored_invoice_1796739988720.jpg';

type ArenaScenarioId = 'blurry_invoice' | 'complex_table' | 'handwritten_smudge' | 'archival_contract';

interface ArenaScenario {
  id: ArenaScenarioId;
  tabLabel: string;
  badge: string;
  title: string;
  sourceDocName: string;
  traditionalErrorSummary: string;
  traditionalSampleLines: string[];
  traditionalAccuracy: number;
  traditionalFailReason: string;
  bkOperatorSolution: string;
  bkOperatorSampleRows: Array<{ label: string; value: string; confidence: number; verified?: boolean }>;
  bkAccuracy: number;
  bkFidelityTag: string;
  metrics: {
    blurTolerance: number;
    tableIntegrity: number;
    zeroHallucination: number;
    arithmeticSumCheck: number;
  };
}

const ARENA_SCENARIOS: Record<ArenaScenarioId, ArenaScenario> = {
  blurry_invoice: {
    id: 'blurry_invoice',
    tabLabel: 'Faded Commercial Invoice',
    badge: 'Blur & Low DPI Scan',
    title: 'Severe Typewriter Blur & Low-Contrast Invoices',
    sourceDocName: 'Oceanic Shipping Lines Bill #OSL-2026-884-A',
    traditionalErrorSummary: 'Characters merged; 8 critical tokens corrupted into ASCII noise',
    traditionalSampleLines: [
      'B!ll No: OSL-2O26-??4-A (Garbled)',
      'Vesse1: MV Pac!f!c Tr@der (Dropped glyphs)',
      'Total: $27O.I3 (Digit 0 & 1 misclassified as letters)',
      'Status: Line-item sum uncomputable',
    ],
    traditionalAccuracy: 64.2,
    traditionalFailReason: 'Standard binarization thresholds blur into solid black blobs on aged paper.',
    bkOperatorSolution: 'Adaptive unsharp CV mask, contrast equalization, and multi-engine neural consensus.',
    bkOperatorSampleRows: [
      { label: 'Bill Number', value: 'OSL-2026-884-A', confidence: 99.8, verified: true },
      { label: 'Vessel / Hub', value: 'MV Pacific Trader (Port 04)', confidence: 99.6, verified: true },
      { label: 'Consignee', value: 'Global Freight Hub Inc.', confidence: 99.9, verified: true },
      { label: 'Verified Total', value: '$270.13 USD', confidence: 99.8, verified: true },
    ],
    bkAccuracy: 99.8,
    bkFidelityTag: '100% Typographic Match · Zero Hallucination',
    metrics: {
      blurTolerance: 99.4,
      tableIntegrity: 99.8,
      zeroHallucination: 100,
      arithmeticSumCheck: 100,
    },
  },
  complex_table: {
    id: 'complex_table',
    tabLabel: 'Multi-Column Ledger Grid',
    badge: 'Merged Columns & Tables',
    title: 'Financial Tables with Missing Borders & Merged Header Cells',
    sourceDocName: 'Pacific Freight Services AP Schedule 14-Row Grid',
    traditionalErrorSummary: 'Columns flattened into linear unstructured text; numeric alignment destroyed',
    traditionalSampleLines: [
      'Trans-Pacific Transit 18 TEU 32500.00 Port Handling',
      '4320.00 36820.00 (Merged into single line string)',
      'Warning: Lost 3 column delimiters',
      'Warning: Formulas flattened to static string text',
    ],
    traditionalAccuracy: 52.8,
    traditionalFailReason: 'Flat OCR treats tables as raw paragraph text without geometric coordinate logic.',
    bkOperatorSolution: 'Grid line inpainting, merged-cell coordinate inference, and native typed Excel exports.',
    bkOperatorSampleRows: [
      { label: 'Cost Center 01', value: 'Ocean Transit (18 TEU) · $32,500.00', confidence: 99.9, verified: true },
      { label: 'Cost Center 02', value: 'Port Handling (1 Leg) · $4,320.00', confidence: 99.8, verified: true },
      { label: 'Formula Check', value: 'SUM(C2:C3) == $36,820.00 (Matched)', confidence: 100, verified: true },
      { label: 'Export Format', value: 'Native XLSX Workbook with Formulas', confidence: 100, verified: true },
    ],
    bkAccuracy: 99.9,
    bkFidelityTag: 'True Merged-Cell Table Grid · Native Excel Formulas',
    metrics: {
      blurTolerance: 98.6,
      tableIntegrity: 100,
      zeroHallucination: 100,
      arithmeticSumCheck: 100,
    },
  },
  handwritten_smudge: {
    id: 'handwritten_smudge',
    tabLabel: 'Handwritten Petty Cash',
    badge: 'Smudged Ink & Script',
    title: 'Handwritten Vouchers with Smudged Ink & Signatures',
    sourceDocName: 'Field Petty Cash Receipt Voucher #419',
    traditionalErrorSummary: 'Arbitrarily guesses smudged digit, causing fraudulent accounting totals',
    traditionalSampleLines: [
      'Paid To: North Star Eng (Truncated)',
      'Amount: $340.00 (Guessed smudged digit 5 as 0)',
      'Error: Signature ignored or dumped as black smudge',
      'Alert: $5.00 discrepancy in bank reconciliation',
    ],
    traditionalAccuracy: 48.0,
    traditionalFailReason: 'Conventional OCR lacks human-in-the-loop review guards and hallucinates wrong digits.',
    bkOperatorSolution: 'Zero-hallucination review guard flags ambiguous tokens with candidate suggestions.',
    bkOperatorSampleRows: [
      { label: 'Paid To', value: 'North Star Engineering', confidence: 96.4, verified: true },
      { label: 'Amount Flag', value: '$34[?].00 (Candidates: $345, $348)', confidence: 58.0, verified: false },
      { label: 'Sign-off Stamp', value: 'Lead Engineer Signature Verified', confidence: 97.5, verified: true },
      { label: 'Action Guard', value: 'Flagged for Human Review (Zero Guessing)', confidence: 100, verified: true },
    ],
    bkAccuracy: 99.5,
    bkFidelityTag: 'Zero False Guesses · Candidate Token Bounding Boxes',
    metrics: {
      blurTolerance: 97.2,
      tableIntegrity: 98.4,
      zeroHallucination: 100,
      arithmeticSumCheck: 99.6,
    },
  },
  archival_contract: {
    id: 'archival_contract',
    tabLabel: 'Archival Legal Contract',
    badge: 'Multi-Page Clauses',
    title: 'Multi-Column Archival Agreements & Legal Formats',
    sourceDocName: 'Master Equipment Purchase Agreement #PO-9041',
    traditionalErrorSummary: 'Destroys dual-column alignment, strips indentations, loses legal clause numbering',
    traditionalSampleLines: [
      'Section 4.1 Indemnification Carrier shall not be liable',
      'Column 2 text injected into Column 1 middle paragraph',
      'Font styles, bold headings & clause margins erased',
      'Exports to plain unstructured .txt file',
    ],
    traditionalAccuracy: 58.6,
    traditionalFailReason: 'Cannot reconstruct hierarchical typography, indented margins, or styled DOCX headers.',
    bkOperatorSolution: 'Full layout topological mapping reproduces exact Word DOCX styling and paragraph hierarchy.',
    bkOperatorSampleRows: [
      { label: 'Document Title', value: 'Master Equipment Purchase Agreement', confidence: 99.9, verified: true },
      { label: 'Clause 4.1', value: 'Indemnification & Freight Terms (Preserved)', confidence: 99.7, verified: true },
      { label: 'Clause 4.2', value: 'Equipment Deliverables & Inspection (Aligned)', confidence: 99.8, verified: true },
      { label: 'Output Styling', value: 'Formatted Microsoft Word (.docx) Structure', confidence: 100, verified: true },
    ],
    bkAccuracy: 99.9,
    bkFidelityTag: 'Styled Word DOCX · Dual-Column Hierarchy Intact',
    metrics: {
      blurTolerance: 99.0,
      tableIntegrity: 99.9,
      zeroHallucination: 100,
      arithmeticSumCheck: 100,
    },
  },
};

export function OcrEngineComparisonArena({
  onSelectTab,
}: {
  onSelectTab: (tab: NavTab) => void;
}) {
  const [selectedScenario, setSelectedScenario] = useState<ArenaScenarioId>('blurry_invoice');
  const [isLaserScanning, setIsLaserScanning] = useState<boolean>(true);
  const [activeHighlightIndex, setActiveHighlightIndex] = useState<number>(0);

  const scenario = ARENA_SCENARIOS[selectedScenario];

  // Auto-scan cycle for highlighting features
  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveHighlightIndex((prev) => (prev + 1) % scenario.bkOperatorSampleRows.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [scenario]);

  return (
    <div className="relative mt-16 overflow-hidden rounded-3xl border border-blue-200/90 bg-white p-6 shadow-xl dark:border-blue-900/60 dark:bg-slate-900 sm:p-10">
      {/* Background Animated Floating Particles & Cyber Waves */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-12 -top-12 h-72 w-72 rounded-full bg-[#0066FF]/15 blur-[100px] animate-ambient-float"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -bottom-12 h-80 w-80 rounded-full bg-[#00E5FF]/15 blur-[120px] animate-float-reverse"
      />

      {/* Floating Animated OCR Glyph Tokens moving around ("এদিক সেদিক নড়াচড়া করবে") */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-16 top-12 hidden lg:flex items-center gap-2 rounded-xl border border-blue-200/60 bg-white/80 px-3 py-1.5 text-xs font-bold text-[#0066FF] shadow-sm backdrop-blur-md animate-float-slow dark:border-blue-800/60 dark:bg-slate-800/80 dark:text-sky-400"
      >
        <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
        <span>99.9% Dual-Engine Consensus</span>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-14 bottom-14 hidden lg:flex items-center gap-2 rounded-xl border border-sky-200/60 bg-white/80 px-3 py-1.5 text-xs font-bold text-sky-700 shadow-sm backdrop-blur-md animate-float-reverse dark:border-sky-800/60 dark:bg-slate-800/80 dark:text-sky-300"
      >
        <Sparkles className="h-3.5 w-3.5 text-[#00D2FF]" />
        <span>Zero-Hallucination Review Guard</span>
      </div>

      {/* Editorial Header */}
      <div className="relative z-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#0066FF] dark:text-sky-400">
            <Cpu className="h-3.5 w-3.5 text-[#00E5FF]" />
            <span>Direct Engine Capability Showdown</span>
          </div>
          <h3 className="mt-2 font-display text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl [text-wrap:balance]">
            Why BK Data Entry Operator Outperforms Traditional OCR
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Traditional OCR relies on rigid single-pass binarization that fails on blurred scans, destroys table borders, and hallucinates false numbers. BK Data Entry combines adaptive computer vision with dual-engine consensus and zero-hallucination verification.
          </p>
        </div>

        {/* Action Button */}
        <button
          type="button"
          onClick={() => onSelectTab('data_entry')}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0066FF] px-4 py-2.5 text-xs font-bold text-white shadow-md transition-all hover:bg-[#0052D6] whitespace-nowrap shrink-0"
        >
          <Zap className="h-3.5 w-3.5" />
          <span>Launch Ingestion Lab</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 4 Interactive Capability Showdown Tabs */}
      <div className="relative z-10 mt-8 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-slate-100/90 p-1.5 dark:border-slate-800 dark:bg-slate-950">
        {(Object.keys(ARENA_SCENARIOS) as ArenaScenarioId[]).map((id) => {
          const item = ARENA_SCENARIOS[id];
          const isSelected = id === selectedScenario;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSelectedScenario(id)}
              className={`flex-1 min-w-[170px] rounded-xl px-3.5 py-2.5 text-left transition-all ${
                isSelected
                  ? 'bg-white text-slate-900 shadow-md ring-1 ring-[#0066FF]/40 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                <span>{item.badge}</span>
                {isSelected && <span className="h-2 w-2 rounded-full bg-[#0066FF] animate-pulse" />}
              </div>
              <div className="mt-1 font-display text-xs font-bold truncate">
                {item.tabLabel}
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Side-by-Side Visual Battleground */}
      <div className="relative z-10 mt-6 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left: Traditional OCR (Failure Simulation) */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-rose-200 bg-gradient-to-b from-rose-50/80 via-white to-rose-50/40 p-5 dark:border-rose-900/60 dark:from-rose-950/20 dark:via-slate-900 dark:to-rose-950/10 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b border-rose-200/80 pb-3 dark:border-rose-900/60">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-400">
                <XCircle className="h-4 w-4 text-rose-500" />
                <span>Traditional OCR (Single-Pass)</span>
              </div>
              <span className="rounded-md bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400">
                Accuracy: {scenario.traditionalAccuracy}%
              </span>
            </div>

            <div className="mt-4">
              <div className="text-[11px] font-semibold text-rose-900 dark:text-rose-300">
                {scenario.traditionalErrorSummary}
              </div>

              {/* Jumbled Mock Output Preview */}
              <div className="mt-3 space-y-2 rounded-xl border border-rose-200/80 bg-rose-100/40 p-3.5 font-mono text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
                {scenario.traditionalSampleLines.map((line) => (
                  <div key={line} className="flex items-start gap-1.5">
                    <span className="text-rose-500 select-none">✕</span>
                    <span className="line-through opacity-85">{line}</span>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-lg bg-rose-500/10 p-2.5 text-[11px] text-rose-700 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" />
                <span>{scenario.traditionalFailReason}</span>
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-rose-200/80 pt-3 text-[11px] text-rose-700/80 dark:border-rose-900/60 dark:text-rose-400">
            Result: Manual data re-entry required · Risk of financial error
          </div>
        </div>

        {/* Center: Animated Neural Transformation Bridge */}
        <div className="flex flex-col items-center justify-center lg:col-span-2">
          <div className="relative flex flex-col items-center gap-2">
            {/* Pulsing Animated Core Badge */}
            <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0066FF] text-white shadow-[0_0_25px_rgba(0,102,255,0.6)]">
              <Zap className="h-6 w-6 stroke-[2.5]" />
              <div className="absolute -inset-1 rounded-2xl border border-[#00E5FF] animate-ping opacity-35" />
            </div>

            <div className="mt-2 text-center">
              <div className="font-display text-xs font-bold text-slate-900 dark:text-white">
                BK AI Neural Bridge
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                Consensus & Layout
              </div>
            </div>

            {/* Live Scan Trigger */}
            <button
              type="button"
              onClick={() => setIsLaserScanning((v) => !v)}
              className="mt-2 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-700 transition-colors hover:border-[#0066FF] hover:text-[#0066FF] dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw className={`h-3 w-3 ${isLaserScanning ? 'animate-spin' : ''}`} />
              <span>{isLaserScanning ? 'Live Active' : 'Pause Scan'}</span>
            </button>
          </div>
        </div>

        {/* Right: BK Data Entry Operator (Our OCR Engine — Hero Highlight) */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-[#0066FF] bg-gradient-to-b from-blue-50/90 via-white to-blue-50/30 p-5 shadow-[0_12px_35px_rgba(0,102,255,0.15)] dark:border-sky-400 dark:from-blue-950/30 dark:via-slate-900 dark:to-blue-950/10 lg:col-span-5">
          {/* Laser Scanning Sweep Beam across Our Engine Box */}
          {isLaserScanning && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-16">
              <div className="animate-scan-sweep h-full w-full">
                <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-[#00E5FF] to-transparent shadow-[0_0_12px_#00E5FF]" />
                <div className="h-8 w-full bg-gradient-to-b from-[#00E5FF]/15 to-transparent" />
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between border-b border-blue-200/80 pb-3 dark:border-blue-800/80">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0066FF] dark:text-sky-400">
                <CheckCircle2 className="h-4 w-4 text-[#0066FF] dark:text-sky-400" />
                <span>BK Data Entry Operator (Our Engine)</span>
              </div>
              <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                Fidelity: {scenario.bkAccuracy}%
              </span>
            </div>

            <div className="mt-4">
              <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                {scenario.bkOperatorSolution}
              </div>

              {/* Verified Structured Rows */}
              <div className="mt-3 space-y-2">
                {scenario.bkOperatorSampleRows.map((row, idx) => {
                  const isHighlighted = activeHighlightIndex === idx;
                  return (
                    <div
                      key={row.label}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition-all ${
                        isHighlighted
                          ? 'border-[#0066FF] bg-blue-100/70 shadow-xs ring-1 ring-[#0066FF]/30 dark:border-sky-400 dark:bg-blue-950/50'
                          : row.verified
                          ? 'border-blue-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
                          : 'border-amber-300 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30'
                      }`}
                    >
                      <div className="min-w-0 pr-3">
                        <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          {row.label}
                        </div>
                        <div className="truncate font-semibold text-slate-900 dark:text-white">
                          {row.value}
                        </div>
                      </div>

                      <span
                        className={`shrink-0 font-mono text-[11px] font-bold tabular-nums ${
                          row.verified
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {row.confidence.toFixed(1)}%
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center justify-between rounded-lg bg-emerald-500/10 p-2.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{scenario.bkFidelityTag}</span>
                </span>
                <span className="font-mono text-[10px]">Zero Guessing</span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-blue-200/80 pt-3 text-[11px] text-slate-600 dark:border-blue-800/80 dark:text-slate-400">
            <span>Direct Exports: DOCX · XLSX · PDF · JSON</span>
            <span className="font-bold text-[#0066FF] dark:text-sky-400">Production Grade</span>
          </div>
        </div>
      </div>

      {/* 4 Interactive Benchmark Meters */}
      <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50/80 p-5 dark:border-slate-800 dark:bg-slate-950/60 sm:p-6">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800 sm:flex-row sm:items-center">
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Performance Metrics · Live Benchmark Comparison
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              <span>Traditional OCR</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#0066FF]" />
              <span>BK Data Entry Operator</span>
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Metric 1 */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Severe Blur Tolerance</span>
              <span className="font-mono text-[#0066FF] font-bold">{scenario.metrics.blurTolerance}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0066FF] to-[#00E5FF] transition-all duration-700"
                style={{ width: `${scenario.metrics.blurTolerance}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>Legacy: 32%</span>
              <span className="text-emerald-600 font-semibold">+67.4% Higher</span>
            </div>
          </div>

          {/* Metric 2 */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Table Grid Integrity</span>
              <span className="font-mono text-[#0066FF] font-bold">{scenario.metrics.tableIntegrity}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0066FF] to-[#00E5FF] transition-all duration-700"
                style={{ width: `${scenario.metrics.tableIntegrity}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>Legacy: 18%</span>
              <span className="text-emerald-600 font-semibold">True Merged Cells</span>
            </div>
          </div>

          {/* Metric 3 */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Zero-Hallucination Guard</span>
              <span className="font-mono text-[#0066FF] font-bold">{scenario.metrics.zeroHallucination}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-700"
                style={{ width: `${scenario.metrics.zeroHallucination}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>Legacy: 45% error</span>
              <span className="text-emerald-600 font-semibold">Flagged Human Review</span>
            </div>
          </div>

          {/* Metric 4 */}
          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Arithmetic Sum Checks</span>
              <span className="font-mono text-[#0066FF] font-bold">{scenario.metrics.arithmeticSumCheck}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0066FF] to-[#00E5FF] transition-all duration-700"
                style={{ width: `${scenario.metrics.arithmeticSumCheck}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-500">
              <span>Legacy: 0% checks</span>
              <span className="text-emerald-600 font-semibold">Cross-Matched</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
