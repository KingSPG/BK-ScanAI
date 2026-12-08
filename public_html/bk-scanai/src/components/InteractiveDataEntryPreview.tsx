import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Keyboard,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { NavTab } from './Sidebar.tsx';
import scanBlurryImg from '../assets/images/scan_blurry_invoice_1796739991306.jpg';
import scanRestoredImg from '../assets/images/scan_restored_invoice_1796739988720.jpg';

type ScenarioId = 'archival' | 'table' | 'handwritten';
type OutputTab = 'layout' | 'json' | 'xlsx';
type ViewMode = 'visual' | 'data';

interface FieldHighlight {
  id: string;
  label: string;
  value: string;
  confidence: number;
  uncertain?: boolean;
  box: { top: number; left: number; width: number; height: number };
}

interface ScenarioData {
  id: ScenarioId;
  label: string;
  subtitle: string;
  originalTitle: string;
  originalLines: string[];
  enhancements: string;
  reconstructedTitle: string;
  reconstructedMeta: string;
  fields: FieldHighlight[];
  jsonSnippet: string;
  tableHeaders: string[];
  tableRows: string[][];
  hasImageVisual?: boolean;
}

const SCENARIOS: Record<ScenarioId, ScenarioData> = {
  archival: {
    id: 'archival',
    label: 'Archival Shipping Bill & Invoice',
    subtitle: 'Sharpening & contrast boost · Typewriter OCR · Clean tabular export',
    originalTitle: 'OCEANIC SHIPPING LINES — BILL OF LADING',
    originalLines: [
      'Bill No: OSL-2026-884-A',
      'Vessel: MV Pacific Trader · Port 04',
      'Consignee: Global Freight Hub Inc.',
      'Total Amount: $270.13 (Inc. Terminal Fee)',
    ],
    enhancements: '2x Bilinear Upscale · Unsharp Deblur · Contrast Stretch · Shadow Stripping',
    reconstructedTitle: 'Oceanic Shipping Lines — Bill of Lading',
    reconstructedMeta: 'English Commercial Scan · Reconstructed Fidelity 99.8%',
    fields: [
      {
        id: 'bill_no',
        label: 'Bill Number',
        value: 'OSL-2026-884-A',
        confidence: 99.8,
        box: { top: 16, left: 14, width: 38, height: 12 },
      },
      {
        id: 'carrier',
        label: 'Carrier / Vessel',
        value: 'MV Pacific Trader (Hub 04)',
        confidence: 99.6,
        box: { top: 32, left: 14, width: 44, height: 12 },
      },
      {
        id: 'consignee',
        label: 'Consignee',
        value: 'Global Freight Hub Inc.',
        confidence: 99.9,
        box: { top: 48, left: 14, width: 48, height: 12 },
      },
      {
        id: 'total',
        label: 'Net Settled Total',
        value: '$270.13 USD',
        confidence: 99.8,
        box: { top: 76, left: 52, width: 40, height: 14 },
      },
    ],
    jsonSnippet: `{
  "document_type": "shipping_bill_of_lading",
  "bill_id": "OSL-2026-884-A",
  "carrier": "MV Pacific Trader",
  "consignee": "Global Freight Hub Inc.",
  "currency": "USD",
  "total_settlement": 270.13,
  "confidence_score": 0.998,
  "uncertain_tokens": []
}`,
    tableHeaders: ['Service / Description', 'Unit', 'Amount (USD)'],
    tableRows: [
      ['Ocean Freight Container 40ft', '1 FCL', '195.00'],
      ['Terminal Cargo Handling Fee', '1', '45.13'],
      ['Port Inspection & Clearance', '1', '30.00'],
    ],
    hasImageVisual: true,
  },
  table: {
    id: 'table',
    label: 'Complex Multi-Column Schedule',
    subtitle: 'Border inference · Merged cell alignment · Typed numeric XLSX',
    originalTitle: 'Q4 CONSOLIDATED AP SCHEDULE',
    originalLines: [
      'Vendor: Pacific Freight Services Ltd.',
      'Region: Asia-Pacific Logistics Hub',
      'Rows: 14 Line Items Verified',
      'Variance: $0.00 (Cross-matched)',
    ],
    enhancements: 'Deskew (-1.4°) · Grid Line Inpainting · Numeric Column Guard',
    reconstructedTitle: 'Q4 Consolidated AP Schedule',
    reconstructedMeta: 'English Financial · Table Grid Fidelity 99.9%',
    fields: [
      {
        id: 'vendor',
        label: 'Vendor Entity',
        value: 'Pacific Freight Services Ltd.',
        confidence: 99.9,
        box: { top: 18, left: 15, width: 46, height: 12 },
      },
      {
        id: 'teu',
        label: 'Container Units',
        value: '18 TEU Heavy Freight',
        confidence: 99.7,
        box: { top: 36, left: 15, width: 40, height: 12 },
      },
      {
        id: 'port_fee',
        label: 'Port Handling Fee',
        value: '$4,320.00 USD',
        confidence: 99.8,
        box: { top: 54, left: 15, width: 36, height: 12 },
      },
      {
        id: 'net_total',
        label: 'Net Settlement Total',
        value: '$36,820.00 USD',
        confidence: 99.9,
        box: { top: 78, left: 50, width: 42, height: 14 },
      },
    ],
    jsonSnippet: `{
  "table_count": 1,
  "columns_detected": 3,
  "merged_cells": [{ "row": 0, "col": 0, "colSpan": 2 }],
  "rows_parsed": 14,
  "net_settlement_usd": 36820.00,
  "formula_audit": "verified_match"
}`,
    tableHeaders: ['Cost Center / Leg', 'Units', 'Amount (USD)'],
    tableRows: [
      ['Trans-Pacific Transit', '18 TEU', '32,500.00'],
      ['Terminal Port Handling', '1 Leg', '4,320.00'],
    ],
    hasImageVisual: false,
  },
  handwritten: {
    id: 'handwritten',
    label: 'Handwritten Voucher + Review Guard',
    subtitle: 'Zero-hallucination review · Uncertain token suggestions',
    originalTitle: 'PETTY CASH RECEIPT #419',
    originalLines: [
      'Paid To: North Star Engineering',
      'Purpose: Electrical Wiring & Tools',
      'Amount: $34?.00 (Ink smudge on digit 3)',
      'Approved: Operations Lead Signature',
    ],
    enhancements: 'Extreme Recovery · Adaptive Ink Boost · Local Region Zoom',
    reconstructedTitle: 'Petty Cash Receipt #419',
    reconstructedMeta: 'Handwriting OCR · 1 Smudged Token Flagged For Review',
    fields: [
      {
        id: 'paid_to',
        label: 'Paid To',
        value: 'North Star Engineering',
        confidence: 96.4,
        box: { top: 20, left: 16, width: 44, height: 12 },
      },
      {
        id: 'purpose',
        label: 'Purpose',
        value: 'Electrical Wiring & Tools',
        confidence: 94.8,
        box: { top: 38, left: 16, width: 46, height: 12 },
      },
      {
        id: 'smudge_amount',
        label: 'Amount (Flagged)',
        value: '$34[?].00 (Suggestions: $345, $348)',
        confidence: 58.0,
        uncertain: true,
        box: { top: 56, left: 16, width: 48, height: 14 },
      },
      {
        id: 'signoff',
        label: 'Sign-off',
        value: 'Lead Engineer Signature Detected',
        confidence: 97.5,
        box: { top: 76, left: 45, width: 45, height: 14 },
      },
    ],
    jsonSnippet: `{
  "document_type": "handwritten_receipt",
  "status": "requires_human_verification",
  "uncertain_words": [
    {
      "token": "$34[?].00",
      "confidence": 0.58,
      "candidate_suggestions": ["$345.00", "$348.00"],
      "bounding_box": [142, 380, 260, 415]
    }
  ]
}`,
    tableHeaders: ['Field', 'Extracted Value', 'Verification Status'],
    tableRows: [
      ['Paid To', 'North Star Engineering', 'Verified (96.4%)'],
      ['Amount', '$34[?].00', 'Requires Review (58.0%)'],
      ['Sign-off', 'Lead Engineer Signature', 'Verified Stamp (97.5%)'],
    ],
    hasImageVisual: false,
  },
};

export function InteractiveDataEntryPreview({
  lang,
  onSelectTab,
}: {
  lang: 'en' | 'bn';
  onSelectTab: (tab: NavTab) => void;
}) {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('archival');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [outputTab, setOutputTab] = useState<OutputTab>('layout');
  const [viewMode, setViewMode] = useState<ViewMode>('visual');

  // Dynamic Movement & Interactivity states
  const [isAutoSweeping, setIsAutoSweeping] = useState<boolean>(true);
  const [activeHighlight, setActiveHighlight] = useState<string | null>('bill_no');
  const [isMagnifierActive, setIsMagnifierActive] = useState<boolean>(false);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const [isDeblurActive, setIsDeblurActive] = useState<boolean>(true);
  const [isContrastActive, setIsContrastActive] = useState<boolean>(true);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const sweepDirRef = useRef<number>(1);

  // Animated continuous auto-sweep oscillation
  useEffect(() => {
    if (!isAutoSweeping) return;
    const interval = window.setInterval(() => {
      setSplitPercent((prev) => {
        let next = prev + sweepDirRef.current * 0.45;
        if (next >= 82) {
          sweepDirRef.current = -1;
          next = 82;
        } else if (next <= 18) {
          sweepDirRef.current = 1;
          next = 18;
        }
        return next;
      });
    }, 28);
    return () => window.clearInterval(interval);
  }, [isAutoSweeping]);

  const active = SCENARIOS[scenarioId];
  const highlightedField = active.fields.find((f) => f.id === activeHighlight);

  const handlePointerMoveCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setMousePos({ x, y });
  };

  const handleTriggerExport = (fmt: string) => {
    setExportNotice(`Exporting structured ${fmt} with verified layout...`);
    window.setTimeout(() => {
      setExportNotice(`${active.reconstructedTitle}.${fmt.toLowerCase()} ready!`);
      window.setTimeout(() => setExportNotice(null), 2400);
    }, 800);
  };

  return (
    <section className="relative mx-auto max-w-[1360px] overflow-hidden px-4 py-16 sm:px-6 sm:py-24">
      {/* Dynamic Animated Ambient Glow Orbs moving in background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 top-20 h-80 w-80 rounded-full bg-[#0066FF]/15 blur-[120px] animate-ambient-float"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 bottom-20 h-96 w-96 rounded-full bg-[#00E5FF]/15 blur-[140px] animate-float-reverse"
      />

      <div className="relative rounded-3xl border border-slate-200/90 bg-white/95 p-6 shadow-xl backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 sm:p-10">
        {/* Top Row: Editorial Header + Scenario Selector + Live Sweep Toggle */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#0066FF] dark:text-sky-400">
              <span className="flex h-2 w-2 rounded-full bg-[#0066FF] animate-ping" />
              <span>BK Data Entry · Intelligent Recovery Lab</span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl [text-wrap:balance]">
              {lang === 'bn'
                ? 'ঝাপসা স্ক্যান থেকে নির্ভুল ডিজিটাল ডকুমেন্ট'
                : 'Recover Blurry Scans Into Exact Digital Documents'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Watch real-time computer vision enhancement, live split comparison, bounding-box field inspection, and zero-hallucination structure reconstruction.
            </p>
          </div>

          {/* Interactive Controls Bar: Scenario Pills + Auto-Sweep Button */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
              {(Object.keys(SCENARIOS) as ScenarioId[]).map((id) => {
                const s = SCENARIOS[id];
                const isSelected = id === scenarioId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setScenarioId(id);
                      setActiveHighlight(s.fields[0]?.id || null);
                    }}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#0066FF] text-white shadow-sm ring-1 ring-sky-400/40'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>

            {/* Auto-Sweep Live Oscillating Toggle */}
            <button
              type="button"
              onClick={() => setIsAutoSweeping((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                isAutoSweeping
                  ? 'border-[#0066FF] bg-[#0066FF]/10 text-[#0066FF] shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
              title="Toggle Live Sweep Motion"
            >
              {isAutoSweeping ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isAutoSweeping ? 'Auto-Sweep Active' : 'Start Auto-Sweep'}</span>
            </button>
          </div>
        </div>

        {/* Live Filter Controls Strip */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-y border-slate-100 py-3 text-xs text-slate-600 dark:border-slate-800/80 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-slate-900 dark:text-white">Active CV Pipelines:</span>
            <button
              type="button"
              onClick={() => setIsDeblurActive((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                isDeblurActive
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-100 text-slate-400 border border-slate-200 dark:bg-slate-800'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>Unsharp Mask Deblur</span>
            </button>

            <button
              type="button"
              onClick={() => setIsContrastActive((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                isContrastActive
                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
                  : 'bg-slate-100 text-slate-400 border border-slate-200 dark:bg-slate-800'
              }`}
            >
              <Zap className="h-3 w-3" />
              <span>Contrast Stretch & Equalize</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMagnifierActive((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                isMagnifierActive
                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                  : 'bg-slate-100 text-slate-400 border border-slate-200 dark:bg-slate-800'
              }`}
            >
              <Search className="h-3 w-3" />
              <span>Inspect Grain (Loupe)</span>
            </button>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500">
            <span>Split Wipe:</span>
            <span className="font-bold tabular-nums text-[#0066FF]">{splitPercent.toFixed(0)}%</span>
            <button
              type="button"
              onClick={() => {
                setIsAutoSweeping(false);
                setSplitPercent(50);
              }}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
              title="Reset split"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Main Split Interactive Workspace */}
        <div className="mt-6 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          {/* Left: Interactive Before/After Recovery Slider with Dynamic Laser & Bounding Box */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950 lg:col-span-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#0066FF]" />
                <span>Original Raw Scan vs Restored Digital Document</span>
              </span>
              {active.hasImageVisual && (
                <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 text-[11px] font-semibold dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setViewMode('visual')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                      viewMode === 'visual'
                        ? 'bg-white text-[#0066FF] shadow-2xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    <span>Real Scan</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('data')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                      viewMode === 'data'
                        ? 'bg-white text-[#0066FF] shadow-2xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Layers className="h-3 w-3" />
                    <span>Typography</span>
                  </button>
                </div>
              )}
            </div>

            {/* Interactive Split Canvas with Pointer Handlers */}
            <div
              ref={containerRef}
              onPointerMove={handlePointerMoveCanvas}
              onPointerDown={() => setIsAutoSweeping(false)}
              className="relative h-[310px] w-full cursor-crosshair overflow-hidden rounded-xl border border-slate-200 bg-white select-none shadow-inner dark:border-slate-800 dark:bg-slate-900"
            >
              {active.hasImageVisual && viewMode === 'visual' ? (
                <>
                  {/* Underneath Layer: Clean Restored Commercial Invoice */}
                  <div className="absolute inset-0">
                    <img
                      src={scanRestoredImg}
                      alt="Restored modern digital commercial invoice"
                      className="h-full w-full object-cover object-top"
                      style={{
                        filter: isContrastActive ? 'contrast(1.08) brightness(1.02)' : 'none',
                      }}
                    />
                    <div className="absolute top-3 right-3 rounded-md bg-emerald-600/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-xs backdrop-blur-xs">
                      AI RESTORED DIGITAL COPY
                    </div>
                  </div>

                  {/* Clipped Overlying Layer: Vintage Raw Blurry Typewriter Shipping Bill */}
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                  >
                    <img
                      src={scanBlurryImg}
                      alt="Raw unenhanced blurry shipping bill scan"
                      className="h-full w-full object-cover object-top"
                      style={{
                        filter: isDeblurActive
                          ? 'blur(0.2px) contrast(0.92)'
                          : 'blur(1.6px) contrast(0.72) brightness(0.9)',
                      }}
                    />
                    <div className="absolute top-3 left-3 rounded-md bg-amber-700/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-xs backdrop-blur-xs">
                      ORIGINAL UNTOUCHED SCAN
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Layer A (Full Width Underneath): Clean Enhanced Text Structure */}
                  <div className="absolute inset-0 flex flex-col justify-between bg-white p-5 text-slate-900 dark:bg-slate-900 dark:text-white">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-slate-800">
                      <div>
                        <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          ENHANCED WORKING COPY
                        </div>
                        <div className="font-display text-sm font-bold">{active.originalTitle}</div>
                      </div>
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    </div>
                    <div className="space-y-2 py-1 font-mono text-xs">
                      {active.originalLines.map((line) => (
                        <div
                          key={line}
                          className="rounded-md bg-slate-50 px-3 py-1.5 font-semibold text-slate-800 dark:bg-slate-800/80 dark:text-slate-100"
                        >
                          {line}
                        </div>
                      ))}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {active.enhancements}
                    </div>
                  </div>

                  {/* Layer B (Clipped Left): Raw Archival Text */}
                  <div
                    className="absolute inset-0 overflow-hidden bg-[#ECE6D8] text-slate-700"
                    style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                  >
                    <div
                      className="flex h-full w-full flex-col justify-between p-5"
                      style={{
                        filter: isDeblurActive
                          ? 'blur(0.3px) contrast(0.88)'
                          : 'blur(1.2px) contrast(0.76) brightness(0.92)',
                        transform: 'rotate(-0.8deg) scale(1.008)',
                      }}
                    >
                      <div className="flex items-center justify-between border-b border-stone-400/50 pb-2.5">
                        <div>
                          <div className="text-[10px] font-semibold text-amber-800">
                            RAW ARCHIVAL SOURCE (UNMODIFIED)
                          </div>
                          <div className="font-display text-sm font-bold text-stone-800">
                            {active.originalTitle}
                          </div>
                        </div>
                      </div>
                      <div className="space-y-2 py-1 font-mono text-xs">
                        {active.originalLines.map((line) => (
                          <div
                            key={line}
                            className="rounded-md bg-stone-300/60 px-3 py-1.5 text-stone-700"
                          >
                            {line}
                          </div>
                        ))}
                      </div>
                      <div className="text-[11px] text-stone-600">
                        Low-res faded typewriter ink · Background grain & skew preserved
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Dynamic Targeted Field Bounding Box Overlay */}
              {highlightedField && (
                <div
                  className="pointer-events-none absolute z-25 rounded-md border-2 border-[#00E5FF] bg-[#00E5FF]/20 shadow-[0_0_15px_#00E5FF] transition-all duration-200"
                  style={{
                    top: `${highlightedField.box.top}%`,
                    left: `${highlightedField.box.left}%`,
                    width: `${highlightedField.box.width}%`,
                    height: `${highlightedField.box.height}%`,
                  }}
                >
                  <span className="absolute -top-5 left-0 rounded-xs bg-[#0066FF] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white shadow-xs whitespace-nowrap">
                    {highlightedField.label} · {highlightedField.confidence.toFixed(1)}%
                  </span>
                </div>
              )}

              {/* 2.2x Interactive Grain Magnifier Loupe */}
              {isMagnifierActive && (
                <div
                  className="pointer-events-none absolute z-40 h-28 w-28 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-2 border-white shadow-[0_10px_35px_rgba(0,0,0,0.5)] ring-2 ring-[#0066FF]"
                  style={{
                    left: `${mousePos.x}%`,
                    top: `${mousePos.y}%`,
                  }}
                >
                  <div
                    className="relative h-full w-full bg-cover"
                    style={{
                      backgroundImage: `url(${mousePos.x < splitPercent ? scanBlurryImg : scanRestoredImg})`,
                      backgroundPosition: `${mousePos.x}% ${mousePos.y}%`,
                      backgroundSize: '240%',
                    }}
                  >
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="h-3 w-3 rounded-full border border-[#00E5FF] shadow-[0_0_8px_#00E5FF]" />
                    </div>
                    <span className="absolute bottom-1 right-2 rounded-xs bg-black/80 px-1 py-0.5 font-mono text-[8px] text-white">
                      2.2x
                    </span>
                  </div>
                </div>
              )}

              {/* Laser Scanning Sweep Beam across Canvas */}
              <div className="pointer-events-none absolute inset-x-0 top-0 z-30 h-16">
                <div className="animate-scan-sweep h-full w-full">
                  <div className="h-0.5 w-full bg-gradient-to-r from-transparent via-[#00D2FF] to-transparent shadow-[0_0_12px_#00D2FF]" />
                  <div className="h-8 w-full bg-gradient-to-b from-[#00D2FF]/15 to-transparent" />
                </div>
              </div>

              {/* Vertical Wipe Split Bar with Pulsing Glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 z-30 w-0.5 bg-[#0066FF] shadow-[0_0_15px_#0066FF]"
                style={{ left: `${splitPercent}%` }}
              >
                <div className="absolute top-1/2 -left-4 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#0066FF] text-[11px] font-bold text-white shadow-lg transition-transform hover:scale-110">
                  ↔
                </div>
              </div>
            </div>

            {/* Range Slider Control */}
            <div className="mt-4">
              <input
                type="range"
                min={5}
                max={95}
                value={splitPercent}
                onChange={(e) => {
                  setIsAutoSweeping(false);
                  setSplitPercent(Number(e.target.value));
                }}
                aria-label="Comparison split slider"
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-[#0066FF] dark:bg-slate-800"
              />
              <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                <span>Original Raw Scan</span>
                <span className="font-medium text-slate-600 dark:text-slate-400">
                  Drag slider or toggle Auto-Sweep above
                </span>
                <span>Restored Digital Copy</span>
              </div>
            </div>
          </div>

          {/* Right: Structured Output Inspector with Interactive Field Targets */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950 lg:col-span-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div>
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {active.reconstructedTitle}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {active.reconstructedMeta}
                  </div>
                </div>

                {/* Output Format Tabs */}
                <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-semibold dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setOutputTab('layout')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                      outputTab === 'layout'
                        ? 'bg-white text-[#0066FF] shadow-2xs font-bold dark:bg-slate-800 dark:text-sky-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <FileText className="h-3 w-3" />
                    <span>Fields</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputTab('xlsx')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                      outputTab === 'xlsx'
                        ? 'bg-white text-[#0066FF] shadow-2xs font-bold dark:bg-slate-800 dark:text-sky-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <FileSpreadsheet className="h-3 w-3" />
                    <span>Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputTab('json')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                      outputTab === 'json'
                        ? 'bg-white text-[#0066FF] shadow-2xs font-bold dark:bg-slate-800 dark:text-sky-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <FileCode2 className="h-3 w-3" />
                    <span>JSON</span>
                  </button>
                </div>
              </div>

              {/* Toast Notice */}
              {exportNotice && (
                <div className="mt-3 flex items-center justify-between rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 animate-fadeIn">
                  <span>{exportNotice}</span>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </div>
              )}

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${scenarioId}-${outputTab}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-3.5"
                >
                  {outputTab === 'layout' && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Hover or click any field to target its bounding box on the original scan:
                      </div>
                      {active.fields.map((f) => {
                        const isHovered = activeHighlight === f.id;
                        return (
                          <div
                            key={f.id}
                            onPointerEnter={() => setActiveHighlight(f.id)}
                            onClick={() => setActiveHighlight(f.id)}
                            className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2 text-xs transition-all ${
                              isHovered
                                ? 'border-[#0066FF] bg-blue-50/80 shadow-xs ring-1 ring-[#0066FF]/30 dark:border-sky-400 dark:bg-blue-950/40'
                                : f.uncertain
                                ? 'border-amber-300 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30'
                                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                            }`}
                          >
                            <div className="min-w-0 pr-3">
                              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                <span>{f.label}</span>
                                {isHovered && (
                                  <span className="font-mono text-[9px] text-[#0066FF] dark:text-sky-400">
                                    [TARGETED ON SCAN]
                                  </span>
                                )}
                              </div>
                              <div className="truncate font-semibold text-slate-900 dark:text-white">
                                {f.value}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 font-mono text-[11px] font-bold tabular-nums ${
                                f.uncertain
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {f.confidence.toFixed(1)}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {outputTab === 'xlsx' && (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          <tr>
                            {active.tableHeaders.map((h) => (
                              <th key={h} className="px-3 py-2 font-semibold">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {active.tableRows.map((r, i) => (
                            <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                              {r.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="px-3 py-2.5 font-mono tabular-nums text-slate-800 dark:text-slate-200"
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {outputTab === 'json' && (
                    <pre className="max-h-[200px] overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-3.5 font-mono text-[11px] leading-relaxed text-sky-300 dark:border-slate-800">
                      {active.jsonSnippet}
                    </pre>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Bottom Actions: Micro-Export Buttons + Enter BK Data Entry */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3.5 dark:border-slate-800">
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Instant Export:</span>
                <button
                  type="button"
                  onClick={() => handleTriggerExport('DOCX')}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 transition-colors hover:border-[#0066FF] hover:text-[#0066FF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  DOCX
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerExport('XLSX')}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 transition-colors hover:border-[#0066FF] hover:text-[#0066FF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  XLSX
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerExport('PDF')}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 transition-colors hover:border-[#0066FF] hover:text-[#0066FF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  PDF
                </button>
              </div>

              <button
                type="button"
                onClick={() => onSelectTab('data_entry')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0066FF] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#0052D6] whitespace-nowrap shrink-0"
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Open BK Data Entry</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
