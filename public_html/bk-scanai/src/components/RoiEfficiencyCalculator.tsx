import { useState } from 'react';
import { ArrowRight, Calculator, CheckCircle2, Clock, DollarSign, Sparkles, TrendingUp, Zap } from 'lucide-react';
import type { NavTab } from './Sidebar.tsx';

export function RoiEfficiencyCalculator({
  onSelectTab,
}: {
  onSelectTab: (tab: NavTab) => void;
}) {
  const [docVolume, setDocVolume] = useState<number>(15000);

  // Math models:
  // Manual processing: ~6 minutes per invoice/packet (0.1 hours), labor cost ~$35/hr.
  // BK ScanAI automated processing: 2.4s per document, reduces human effort by 92%.
  const manualHours = Math.round(docVolume * 0.1);
  const automatedHours = Math.round(manualHours * 0.08);
  const hoursSaved = manualHours - automatedHours;
  const dollarsSaved = Math.round(hoursSaved * 35);
  const errorReduction = '99.8%';

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-16 sm:px-6 sm:py-20">
      <div className="relative overflow-hidden rounded-3xl border border-blue-500/20 bg-gradient-to-br from-[#06143B] via-[#091F56] to-[#0D2E7C] p-7 text-white shadow-2xl sm:p-10 lg:p-12">
        {/* Ambient Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-80 w-80 rounded-full bg-[#00E5FF]/15 blur-[100px]"
        />

        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left Column: Description & Interactive Slider */}
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-950/70 px-3.5 py-1 text-xs font-semibold text-[#38BDF8]">
              <Calculator className="h-3.5 w-3.5" />
              <span>Interactive ROI & Efficiency Calculator</span>
            </div>

            <h2 className="mt-4 font-display text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl [text-wrap:balance]">
              Calculate Your Enterprise <span className="text-[#00D2FF]">Processing Savings</span>
            </h2>

            <p className="mt-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
              Estimate your monthly operational savings, audit acceleration, and hours saved by
              replacing manual data entry with BK ScanAI multimodal extraction.
            </p>

            {/* Volume Slider Control */}
            <div className="mt-8 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200">Monthly Document Ingestion</span>
                <span className="font-mono text-lg font-black tabular-nums text-[#00E5FF]">
                  {docVolume.toLocaleString()} docs / month
                </span>
              </div>

              <input
                type="range"
                min={2000}
                max={100000}
                step={1000}
                value={docVolume}
                onChange={(e) => setDocVolume(Number(e.target.value))}
                className="mt-4 h-2.5 w-full cursor-pointer appearance-none rounded-lg bg-white/20 accent-[#00E5FF]"
                aria-label="Monthly Document Volume Slider"
              />

              <div className="mt-2 flex justify-between text-[11px] text-slate-400">
                <span>2,000 docs</span>
                <span>50,000 docs</span>
                <span>100,000+ docs</span>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-4">
              <button
                type="button"
                onClick={() => onSelectTab('subscription')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0066FF] px-6 py-3 text-xs font-bold text-white shadow-lg shadow-[#0066FF]/35 hover:bg-[#0052D6]"
              >
                <span>View Enterprise Subscription</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('upload')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-xs font-semibold text-white hover:bg-white/15"
              >
                <span>Upload Sample Batch</span>
              </button>
            </div>
          </div>

          {/* Right Column: 4 Real-time Calculated Stat Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
            {/* Card 1: Monthly Cost Savings */}
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/40 p-5 shadow-lg backdrop-blur-md">
              <div className="flex items-center justify-between text-emerald-400">
                <span className="text-xs font-bold uppercase tracking-wider">Estimated Savings</span>
                <DollarSign className="h-4 w-4" />
              </div>
              <div className="mt-2 font-display text-3xl font-black tabular-nums text-white">
                ${dollarsSaved.toLocaleString()}
              </div>
              <div className="mt-1 text-[11px] text-emerald-300">
                Saved in labor, data entry & audit costs monthly
              </div>
            </div>

            {/* Card 2: Manual Hours Saved */}
            <div className="rounded-2xl border border-blue-400/30 bg-blue-950/40 p-5 shadow-lg backdrop-blur-md">
              <div className="flex items-center justify-between text-sky-400">
                <span className="text-xs font-bold uppercase tracking-wider">Hours Saved</span>
                <Clock className="h-4 w-4" />
              </div>
              <div className="mt-2 font-display text-3xl font-black tabular-nums text-white">
                {hoursSaved.toLocaleString()} hrs
              </div>
              <div className="mt-1 text-[11px] text-sky-200">
                Reallocated to strategic financial review
              </div>
            </div>

            {/* Card 3: Error Rate Reduction */}
            <div className="rounded-2xl border border-violet-400/30 bg-violet-950/40 p-5 shadow-lg backdrop-blur-md">
              <div className="flex items-center justify-between text-violet-300">
                <span className="text-xs font-bold uppercase tracking-wider">Error Elimination</span>
                <TrendingUp className="h-4 w-4" />
              </div>
              <div className="mt-2 font-display text-3xl font-black tabular-nums text-white">
                {errorReduction}
              </div>
              <div className="mt-1 text-[11px] text-violet-200">
                Eliminates invoice calculation & entry errors
              </div>
            </div>

            {/* Card 4: Turnaround Speedup */}
            <div className="rounded-2xl border border-amber-400/30 bg-amber-950/40 p-5 shadow-lg backdrop-blur-md">
              <div className="flex items-center justify-between text-amber-300">
                <span className="text-xs font-bold uppercase tracking-wider">Throughput Speed</span>
                <Zap className="h-4 w-4" />
              </div>
              <div className="mt-2 font-display text-3xl font-black tabular-nums text-white">
                12x Faster
              </div>
              <div className="mt-1 text-[11px] text-amber-200">
                2.4 seconds per doc vs 6.5 mins manual entry
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
