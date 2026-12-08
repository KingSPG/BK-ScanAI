import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitCompareArrows,
  Loader2,
  MinusCircle,
  XCircle,
} from 'lucide-react';
import type { CrossVerificationResult, DocumentRecord } from '../types.ts';
import { apiFetch } from '../lib/apiClient.ts';

interface CrossVerificationViewProps {
  documents: DocumentRecord[];
}

export function CrossVerificationView({ documents }: CrossVerificationViewProps) {
  const usableDocs = documents.filter((d) => d.status !== 'failed' && d.extractedData !== null);
  const [docAId, setDocAId] = useState<string>('');
  const [docBId, setDocBId] = useState<string>('');
  const [result, setResult] = useState<CrossVerificationResult | null>(null);
  const [history, setHistory] = useState<CrossVerificationResult[]>([]);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (usableDocs.length >= 2 && !docAId && !docBId) {
      const pdfDoc = usableDocs.find((d) => d.fileType === 'PDF') ?? usableDocs[0];
      const ledgerOrSecond =
        usableDocs.find((d) => d.id !== pdfDoc.id && ['XLSX', 'XLS', 'CSV'].includes(d.fileType)) ??
        usableDocs.find((d) => d.id !== pdfDoc.id) ??
        usableDocs[1];
      setDocAId(pdfDoc.id);
      setDocBId(ledgerOrSecond.id);
    }
  }, [usableDocs, docAId, docBId]);

  const loadHistory = async () => {
    try {
      const res = await apiFetch('/api/cross-verify/history');
      const data = await res.json();
      if (Array.isArray(data.history)) {
        setHistory(data.history);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const runVerification = async (overrideA?: string, overrideB?: string) => {
    const idA = overrideA ?? docAId;
    const idB = overrideB ?? docBId;
    if (!idA || !idB) return;

    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/cross-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docAId: idA, docBId: idB }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Cross-verification failed');
      }
      setResult(data.result);
      await loadHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cross-verification error');
    } finally {
      setRunning(false);
    }
  };

  const applyPreset = (idA: string, idB: string) => {
    if (!usableDocs.some((d) => d.id === idA) || !usableDocs.some((d) => d.id === idB)) return;
    setDocAId(idA);
    setDocBId(idB);
    runVerification(idA, idB);
  };

  const hasPdfAndPo =
    usableDocs.some((d) => d.id === 'doc-inv-2025-001') &&
    usableDocs.some((d) => d.id === 'doc-po-2025-001');
  const hasPdfAndExcel =
    usableDocs.some((d) => d.id === 'doc-inv-2025-001') &&
    usableDocs.some((d) => d.id === 'doc-ledger-q4-xlsx');
  const hasReceiptAndExcel =
    usableDocs.some((d) => d.id === 'doc-rcpt-scan-884') &&
    usableDocs.some((d) => d.id === 'doc-ledger-q4-xlsx');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Cross-Document Reconciliation
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Verify PDF-to-PDF (Invoice vs PO) and PDF-to-Excel/CSV ledger entries field-by-field and
            line-by-line.
          </p>
        </div>

        {(hasPdfAndPo || hasPdfAndExcel || hasReceiptAndExcel) && (
          <div className="flex flex-wrap items-center gap-2">
            {hasPdfAndPo && (
              <button
                type="button"
                onClick={() => applyPreset('doc-inv-2025-001', 'doc-po-2025-001')}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
              >
                Preset: PDF ↔ PO Match
              </button>
            )}
            {hasPdfAndExcel && (
              <button
                type="button"
                onClick={() => applyPreset('doc-inv-2025-001', 'doc-ledger-q4-xlsx')}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
              >
                Preset: PDF ↔ Excel Match
              </button>
            )}
            {hasReceiptAndExcel && (
              <button
                type="button"
                onClick={() => applyPreset('doc-rcpt-scan-884', 'doc-ledger-q4-xlsx')}
                className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 whitespace-nowrap"
              >
                Preset: Receipt ↔ Excel Discrepancy
              </button>
            )}
          </div>
        )}
      </div>

      {/* Document Selection Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Source Document A (Primary Invoice / PDF / Scan)
            </label>
            <select
              value={docAId}
              onChange={(e) => setDocAId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {usableDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.fileType}] {d.filename} ({d.extractedData?.invoiceNumber || 'No Inv#'})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Reference Document B (Target PDF / Excel / CSV Ledger)
            </label>
            <select
              value={docBId}
              onChange={(e) => setDocBId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {usableDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.fileType}] {d.filename} ({d.extractedData?.invoiceNumber || 'Multi-row'})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="button"
              disabled={running || usableDocs.length < 2}
              onClick={() => runVerification()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              {running ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GitCompareArrows className="h-4 w-4" />
              )}
              <span>Verify Match</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Verification Output */}
      {result && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3.5">
              {result.overallStatus === 'verified' ? (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
              ) : result.overallStatus === 'discrepancy' ? (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                  <XCircle className="h-6 w-6" />
                </div>
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                  <AlertTriangle className="h-6 w-6" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {result.overallStatus === 'verified'
                      ? 'Reconciliation Verified'
                      : result.overallStatus === 'discrepancy'
                        ? 'Financial Discrepancy Detected'
                        : 'Partial Field Match'}
                  </span>
                  <span className="font-mono text-xs text-slate-500">
                    ({result.mode === 'pdf_vs_spreadsheet' ? 'PDF ↔ Spreadsheet' : 'PDF ↔ PDF'})
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{result.summary}</p>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[11px] font-medium text-slate-500">Field Match Score</div>
              <div className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {result.matchScore}%
              </div>
              {result.matchedSpreadsheetRow && (
                <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                  Matched Ledger Row #{result.matchedSpreadsheetRow}
                </div>
              )}
            </div>
          </div>

          {/* Field-by-Field Matrix */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Field-Level Reconciliation Matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                    <th className="px-4 py-2.5">Field</th>
                    <th className="px-4 py-2.5">{result.docAName}</th>
                    <th className="px-4 py-2.5">{result.docBName}</th>
                    <th className="px-4 py-2.5 text-right">Delta</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Diagnostic Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.fieldComparisons.map((fc) => (
                    <tr key={fc.field}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                        {fc.label}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {fc.valueA !== null ? String(fc.valueA) : '—'}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {fc.valueB !== null ? String(fc.valueB) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">
                        {fc.delta !== null ? (
                          <span className={fc.delta === 0 ? 'text-emerald-600' : 'text-rose-600'}>
                            {fc.delta > 0 ? `+${fc.delta.toFixed(2)}` : fc.delta.toFixed(2)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {fc.status === 'match' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Match
                          </span>
                        ) : fc.status === 'mismatch' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-400">
                            <XCircle className="h-3.5 w-3.5" /> Mismatch
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                            <MinusCircle className="h-3.5 w-3.5" /> {fc.status.replace('_', ' ')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">{fc.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Line Items Comparison */}
          {result.lineItemComparisons.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Line-Item Comparison ({result.lineItemComparisons.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                      <th className="px-4 py-2.5">Source A Item</th>
                      <th className="px-4 py-2.5 text-right">Total A</th>
                      <th className="px-4 py-2.5">Target B Item</th>
                      <th className="px-4 py-2.5 text-right">Total B</th>
                      <th className="px-4 py-2.5">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.lineItemComparisons.map((li, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">
                          {li.descriptionA || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {li.totalA !== null ? li.totalA.toFixed(2) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">
                          {li.descriptionB || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {li.totalB !== null ? li.totalB.toFixed(2) : '—'}
                        </td>
                        <td className="px-4 py-2.5 font-medium">
                          {li.status === 'match' ? (
                            <span className="text-emerald-600">Matched</span>
                          ) : li.status === 'mismatch' ? (
                            <span className="text-rose-600">
                              Delta {li.delta !== null ? li.delta.toFixed(2) : ''}
                            </span>
                          ) : (
                            <span className="text-amber-600">{li.status.replace(/_/g, ' ')}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Past Verifications */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Recent Reconciliation Runs
          </h2>
          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {history.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setResult(item)}
                className="flex w-full items-center justify-between gap-4 py-2.5 text-left text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                  {item.docAName} ↔ {item.docBName}
                </span>
                <span className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                  <span
                    className={
                      item.overallStatus === 'verified'
                        ? 'text-emerald-600'
                        : item.overallStatus === 'discrepancy'
                          ? 'text-rose-600'
                          : 'text-amber-600'
                    }
                  >
                    {item.matchScore}% · {item.overallStatus}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
