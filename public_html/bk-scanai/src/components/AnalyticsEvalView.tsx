import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Database,
  Loader2,
  Play,
  Server,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { DashboardMetrics, EvaluationReport } from '../types.ts';
import { apiFetch } from '../lib/apiClient.ts';

interface AnalyticsEvalViewProps {
  metrics: DashboardMetrics | null;
}

export function AnalyticsEvalView({ metrics }: AnalyticsEvalViewProps) {
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [running, setRunning] = useState(false);
  const [subTab, setSubTab] = useState<'evaluation' | 'architecture'>('evaluation');

  useEffect(() => {
    apiFetch('/api/evaluation/latest')
      .then((r) => r.json())
      .then((d) => {
        if (d.report) setReport(d.report);
      })
      .catch(() => {});
  }, []);

  const handleRunEvaluation = async () => {
    setRunning(true);
    try {
      const res = await apiFetch('/api/evaluation/run', { method: 'POST' });
      const data = await res.json();
      if (data.report) setReport(data.report);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Analytics, Evaluation & System Architecture
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Measured benchmark metrics across labeled documents, automated tests, and database
            architecture.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setSubTab('evaluation')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                subTab === 'evaluation'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Benchmark & Tests
            </button>
            <button
              type="button"
              onClick={() => setSubTab('architecture')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                subTab === 'architecture'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Architecture & Schema
            </button>
          </div>

          <button
            type="button"
            disabled={running}
            onClick={handleRunEvaluation}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>Run Labeled Benchmark</span>
          </button>
        </div>
      </div>

      {subTab === 'evaluation' ? (
        <div className="space-y-6">
          {/* Live Telemetry Summary */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Extraction Field Accuracy</div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {report ? `${report.overallFieldAccuracy}%` : '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {report ? `Across ${report.datasetSize} labeled cases` : 'Click Run Benchmark'}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Benchmark Success / Failure</div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-emerald-600">
                {report ? `${report.documentSuccessRate}%` : '—'}
              </div>
              <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-500">
                Failure rate: {report ? `${report.failureRate}%` : '—'}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Validation Recall</div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {report ? `${report.validationRecall}%` : '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Rule checks: {report ? `${report.unitTestsPassed}/${report.unitTestsTotal}` : '—'}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Measured Latency</div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {report ? `${report.avgProcessingTimeMs} ms` : `${metrics?.avgProcessingTimeMs ?? 0} ms`}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Live avg: {((metrics?.avgProcessingTimeMs ?? 0) / 1000).toFixed(2)}s / doc
              </div>
            </div>
          </div>

          {/* Benchmark Cases Table */}
          {!report ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
              <Activity className="mx-auto h-8 w-8 text-blue-600" />
              <h2 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                No Evaluation Report Generated Yet
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Execute the labeled dataset benchmark to measure real extraction field accuracy,
                validation precision, processing speed, and corrupted-file failure isolation.
              </p>
              <button
                type="button"
                onClick={handleRunEvaluation}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Run Evaluation Suite Now</span>
              </button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Labeled Dataset Evaluation Results ({report.id})
                </h2>
                <span className="font-mono text-[11px] text-slate-500">
                  Run at {new Date(report.runAt).toLocaleString()}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                      <th className="px-4 py-2.5">Test Case</th>
                      <th className="px-4 py-2.5">Format</th>
                      <th className="px-4 py-2.5">Expected → Actual</th>
                      <th className="px-4 py-2.5 text-right">Field Accuracy</th>
                      <th className="px-4 py-2.5 text-right">Latency</th>
                      <th className="px-4 py-2.5">Outcome</th>
                      <th className="px-4 py-2.5">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.cases.map((c) => (
                      <tr key={c.caseId}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                          {c.label}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                          {c.fileType}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                          {c.expectedStatus} → {c.actualStatus}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                          {c.fieldAccuracy}% ({c.matchedFields}/{c.totalFields})
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                          {c.latencyMs}ms
                        </td>
                        <td className="px-4 py-2.5">
                          {c.passed ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-600">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Pass
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-rose-600">
                              <XCircle className="h-3.5 w-3.5" /> Fail
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">{c.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* System Architecture Flow */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5">
              <Server className="h-5 w-5 text-blue-600" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                End-to-End Processing Architecture
              </h2>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              {[
                {
                  step: '01. Multipart Ingestion & Integrity Check',
                  detail:
                    'Express + Multer accepts PDF, JPG, PNG, TIFF, XLSX, XLS, CSV batches (up to 50MB/file), validates magic bytes, computes SHA-256 hash, and enqueues async background jobs.',
                },
                {
                  step: '02. Multi-Format & Large PDF Chunked Parsing',
                  detail:
                    'unpdf extracts digital PDF text in 25-page bounded chunks (scaling to 1,000+ page packets) and detects scanned pages; utif + pngjs decodes TIFF frames with contrast/blur heuristics; SheetJS parses multi-sheet Excel & CSV workbooks.',
                },
                {
                  step: '03. Server-Side Gemini OCR & Anti-Hallucination Extraction',
                  detail:
                    'Gemini 4 Hydrogen executes multimodal OCR + structured JSON schema extraction (returning null + uncertainFields when illegible rather than inventing figures).',
                },
                {
                  step: '04. Financial Validation & Cross-Verification',
                  detail:
                    'Audits required fields, line-item math (qty × price = total), subtotal + tax = total, duplicate invoice hashes/numbers, and PDF-to-PDF / PDF-to-Excel reconciliation.',
                },
                {
                  step: '05. PostgreSQL Storage, Vector Embeddings & SSE Streaming',
                  detail:
                    'PostgreSQL with Drizzle ORM persists records, history, and Gemini Embedding 2 vectors for hybrid keyword + semantic search while pushing live progress over SSE (/api/events).',
                },
              ].map((block) => (
                <div
                  key={block.step}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="font-semibold text-slate-900 dark:text-white">{block.step}</div>
                  <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-400">
                    {block.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Database Schema & REST API Spec */}
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2.5">
                <Database className="h-5 w-5 text-blue-600" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  PostgreSQL Relational + Vector Schema
                </h2>
              </div>
              <pre className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-200 dark:border-slate-800">
{`TABLE users (id SERIAL PRIMARY KEY, uid TEXT UNIQUE, email TEXT, display_name TEXT);
TABLE documents (
  id TEXT PRIMARY KEY, user_uid TEXT REFERENCES users(uid),
  filename TEXT, file_type TEXT, file_size_bytes INT,
  page_count INT, sheet_count INT,
  status TEXT, progress_percent INT, current_stage TEXT,
  extracted_text TEXT, extracted_json JSONB,
  spreadsheet_rows_json JSONB, validation_errors_json JSONB,
  processing_history_json JSONB, embedding_json JSONB,
  processing_time_ms INT, ocr_confidence DOUBLE PRECISION,
  file_hash TEXT, is_duplicate_of TEXT,
  created_at TIMESTAMP, updated_at TIMESTAMP
);
TABLE cross_verifications (id, user_uid, mode, doc_a_id, doc_b_id, result_json, created_at);
TABLE evaluation_runs (id, user_uid, report_json, created_at);
TABLE app_settings (key, value_json);`}
              </pre>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  REST API Endpoints
                </h2>
              </div>
              <div className="mt-3 space-y-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                <div>POST /api/documents/upload — Multi-file upload & queue</div>
                <div>GET /api/documents/search — Hybrid keyword + semantic search</div>
                <div>GET /api/documents/:id/status — Job progress polling</div>
                <div>PATCH /api/documents/:id/correct — Human-in-the-loop edit</div>
                <div>POST /api/documents/:id/reprocess — Retry failed/flagged job</div>
                <div>POST /api/cross-verify — PDF↔PDF & PDF↔Excel reconciliation</div>
                <div>POST /api/evaluation/run — Automated benchmark evaluation</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
