import { AlertTriangle, CheckCircle2, Edit3, RefreshCw, XCircle } from 'lucide-react';
import type { DocumentRecord } from '../types.ts';

interface ValidationQueueViewProps {
  documents: DocumentRecord[];
  onInspectDocument: (doc: DocumentRecord) => void;
  onReprocess: (id: string) => Promise<void>;
}

export function ValidationQueueView({
  documents,
  onInspectDocument,
  onReprocess,
}: ValidationQueueViewProps) {
  const flaggedDocs = documents.filter(
    (d) => d.status === 'needs_review' || d.status === 'failed'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Validation & Manual Review Queue
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Review missing fields, subtotal/tax/total mismatches, duplicate invoices, low-quality
            scans, and failed parses.
          </p>
        </div>
        <div className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {flaggedDocs.length} record(s) pending resolution
        </div>
      </div>

      {flaggedDocs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white py-16 text-center dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
            Validation Queue Clear
          </h2>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Every uploaded document has passed field completeness, arithmetic reconciliation, and
            duplicate checks.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {flaggedDocs.map((doc) => (
            <div
              key={doc.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    {doc.status === 'failed' ? (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    )}
                    <h3 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
                      {doc.filename}
                    </h3>
                    <span className="font-mono text-xs text-slate-500">
                      {doc.fileType} · {doc.pageCount}p
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>
                      Invoice: <strong>{doc.extractedData?.invoiceNumber || 'Missing'}</strong>
                    </span>
                    <span>
                      Supplier: <strong>{doc.extractedData?.supplierName || 'Missing'}</strong>
                    </span>
                    <span>
                      Subtotal:{' '}
                      <strong>
                        {doc.extractedData?.subtotal !== null &&
                        doc.extractedData?.subtotal !== undefined
                          ? doc.extractedData.subtotal.toFixed(2)
                          : '—'}
                      </strong>
                    </span>
                    <span>
                      Tax:{' '}
                      <strong>
                        {doc.extractedData?.tax !== null && doc.extractedData?.tax !== undefined
                          ? doc.extractedData.tax.toFixed(2)
                          : '—'}
                      </strong>
                    </span>
                    <span>
                      Total:{' '}
                      <strong>
                        {doc.extractedData?.total !== null && doc.extractedData?.total !== undefined
                          ? `${doc.extractedData.currency || 'USD'} ${doc.extractedData.total.toFixed(2)}`
                          : '—'}
                      </strong>
                    </span>
                  </div>

                  {doc.errorMessage && (
                    <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
                      {doc.errorMessage}
                    </div>
                  )}

                  {doc.validationErrors.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      {doc.validationErrors.map((err) => (
                        <div
                          key={err.id}
                          className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
                        >
                          <span
                            className={`mt-0.5 font-mono text-[10px] font-bold uppercase ${
                              err.severity === 'error' ? 'text-rose-600' : 'text-amber-600'
                            }`}
                          >
                            {err.severity}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">{err.code}:</span>
                          <span className="flex-1">{err.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onReprocess(doc.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Reprocess</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onInspectDocument(doc)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Review & Correct</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
