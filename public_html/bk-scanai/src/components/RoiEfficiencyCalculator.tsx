import { useState } from 'react';
import { ArrowRight, Calculator, Clock, DollarSign, TrendingUp, Zap } from 'lucide-react';
import type { NavTab } from './Sidebar.tsx';

const VOLUME_PRESETS = [5000, 15000, 40000, 100000];

export function RoiEfficiencyCalculator({
  onSelectTab,
}: {
  onSelectTab: (tab: NavTab) => void;
}) {
  const [docVolume, setDocVolume] = useState<number>(15000);

  // Manual processing: ~6 minutes per document (0.1 hr) at $35/hr.
  // Automated processing: 2.4s per document, cutting manual effort by 92%.
  const manualHours = Math.round(docVolume * 0.1);
  const automatedHours = Math.round(manualHours * 0.08);
  const hoursSaved = manualHours - automatedHours;
  const dollarsSaved = Math.round(hoursSaved * 35);
  const errorReduction = '99.8%';

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-16 sm:px-6 sm:py-20">
      <div className="relative overflow-hidden rounded-3xl border border-blue-500/20 bg-gradient-to-br from-[#06143B] via-[#091F56] to-[#0D2E7C] p-7 text-white shadow-xl sm:p-10 lg:p-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-80 w-80 rounded-full bg-[#00E5FF]/15 blur-[100px]"
        />

        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left: Volume Controls */}
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#38BDF8]">
              <Calculator className="h-3.5 w-3.5" />
              <span>Interactive ROI & Efficiency Calculator</span>
            </div>

            <h2 className="mt-3 font-display text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl [text-wrap:balance]">
              Calculate Your Monthly <span className="text-[#00D2FF]">Processing Savings</span>
            </h2>

            <p className="mt-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
              Adjust monthly document volume to estimate labor savings, turnaround reduction, and manual review elimination with BK ScanAI and BK Data Entry.
            </p>

            {/* Interactive Volume Card */}
            <div className="mt-7 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-200">Monthly Document Volume</span>
                <span className="font-mono text-lg font-black tabular-nums text-[#00E5FF]">
                  {docVolume.toLocaleString()} docs / mo
                </span>
              </div>

              {/* Quick Volume Presets */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {VOLUME_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDocVolume(preset)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold transition-colors whitespace-nowrap ${
                      docVolume === preset
                        ? 'bg-[#00E5FF] text-slate-950'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {(preset / 1000).toFixed(0)}K
                  </button>
                ))}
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

              <div className="mt-2 flex justify-between text-[11px] tabular-nums text-slate-400">
                <span>2,000 docs</span>
                <span>50,000 docs</span>
                <span>100,000+ docs</span>
              </div>

              {/* Visual Manual vs Automated Comparison Bar */}
              <div className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-[11px]">
                <div className="flex justify-between text-slate-300">
                  <span>Manual Effort ({manualHours.toLocaleString()} hrs)</span>
                  <span className="font-mono text-[#00E5FF]">Automated: {automatedHours.toLocaleString()} hrs</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] to-[#10B981] transition-transform duration-200"
                    style={{ width: '8%' }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onSelectTab('subscription')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0066FF] px-5 py-3 text-xs font-bold text-white shadow-lg shadow-[#0066FF]/35 transition-colors hover:bg-[#0052D6] whitespace-nowrap"
              >
                <span>View Subscription Plans</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSelectTab('data_entry')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-white/15 whitespace-nowrap"
              >
                <span>Try BK Data Entry</span>
              </button>
            </div>
          </div>

          {/* Right: 4 Real-time Calculated KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/40 p-5 backdrop-blur-md">
              <div className="flex items-center justify-between text-emerald-400">
                <span className="text-xs font-semibold">Estimated Monthly Savings</span>
                <DollarSign className="h-4 w-4" />
              </div>
              <div className="mt-2 font-display text-3xl font-black tabular-nums text-white">
                ${dollarsSaved.toLocaleString()}
              </div>
              <div className="mt-1 text-[11px] text-emerald-300">
                Saved in labor, entry & audit overhead
              </div>
            </div>

            <div className="rounded-2xl border border-blue-400/30 bg-blue-950/40 p-5 backdrop-blur-md">
              <div className="flex items-center justify-between text-sky-400">
                <span className="text-xs font-semibold">Hours Reclaimed</span>
                <Clock className="h-4 w-4" />
              </div>
              <div className="mt-2 font-display text-3xl font-black tabular-nums text-white">
                {hoursSaved.toLocaleString()} hrs
              </div>
              <div className="mt-1 text-[11px] text-sky-200">
                Reallocated to strategic verification
              </div>
            </div>

            <div className="rounded-2xl border border-violet-400/30 bg-violet-950/40 p-5 backdrop-blur-md">
              <div className="flex items-center justify-between text-violet-300">
                <span className="text-xs font-semibold">Error Elimination</span>
                <TrendingUp className="h-4 w-4" />
              </div>
              <div className="mt-2 font-display text-3xl font-black tabular-nums text-white">
                {errorReduction}
              </div>
              <div className="mt-1 text-[11px] text-violet-200">
                Prevents arithmetic & data-entry drift
              </div>
            </div>

            <div className="rounded-2xl border border-amber-400/30 bg-amber-950/40 p-5 backdrop-blur-md">
              <div className="flex items-center justify-between text-amber-300">
                <span className="text-xs font-semibold">Throughput Speed</span>
                <Zap className="h-4 w-4" />
              </div>
              <div className="mt-2 font-display text-3xl font-black tabular-nums text-white">
                12x Faster
              </div>
              <div className="mt-1 text-[11px] text-amber-200">
                2.4s average vs 6.5 mins manual entry
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
