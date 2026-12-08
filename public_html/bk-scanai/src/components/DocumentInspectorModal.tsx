import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { DocumentRecord, ExtractedInvoice, LineItem } from '../types.ts';

interface DocumentInspectorModalProps {
  document: DocumentRecord | null;
  onClose: () => void;
  onSaveCorrection: (
    id: string,
    extractedData: ExtractedInvoice,
    approveOverride: boolean
  ) => Promise<void>;
  onReprocess: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function DocumentInspectorModal({
  document,
  onClose,
  onSaveCorrection,
  onReprocess,
  onDelete,
}: DocumentInspectorModalProps) {
  const [form, setForm] = useState<ExtractedInvoice>({
    invoiceNumber: null,
    invoiceDate: null,
    supplierName: null,
    customerName: null,
    subtotal: null,
    tax: null,
    total: null,
    currency: 'USD',
    lineItems: [],
    uncertainFields: [],
    extractionConfidence: 1,
    rawNotes: null,
  });
  const [activePane, setActivePane] = useState<'preview' | 'raw_text' | 'history'>('preview');
  const [saving, setSaving] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    if (document) {
      setForm(
        document.extractedData ?? {
          invoiceNumber: null,
          invoiceDate: null,
          supplierName: null,
          customerName: null,
          subtotal: null,
          tax: null,
          total: null,
          currency: 'USD',
          lineItems: [],
          uncertainFields: [],
          extractionConfidence: 0.8,
          rawNotes: null,
        }
      );
      setErrorBanner(null);
      setActivePane('preview');
    }
  }, [document]);

  if (!document) return null;

  const updateLineItem = (index: number, patch: Partial<LineItem>) => {
    setForm((prev) => {
      const next = [...prev.lineItems];
      const updatedItem = { ...next[index], ...patch };
      if (
        (patch.quantity !== undefined || patch.unitPrice !== undefined) &&
        updatedItem.quantity !== null &&
        updatedItem.unitPrice !== null
      ) {
        updatedItem.total = Number((updatedItem.quantity * updatedItem.unitPrice).toFixed(2));
      }
      next[index] = updatedItem;
      return { ...prev, lineItems: next };
    });
  };

  const recalculateTotalsFromLines = () => {
    const lineSum = Number(
      form.lineItems.reduce((s, li) => s + (li.total ?? 0), 0).toFixed(2)
    );
    const taxVal = form.tax ?? 0;
    setForm((prev) => ({
      ...prev,
      subtotal: lineSum,
      total: Number((lineSum + taxVal).toFixed(2)),
    }));
  };

  const handleSave = async (approveOverride: boolean) => {
    setSaving(true);
    setErrorBanner(null);
    try {
      await onSaveCorrection(document.id, form, approveOverride);
      onClose();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save corrections');
    } finally {
      setSaving(false);
    }
  };

  const handleReprocess = async () => {
    setReprocessing(true);
    setErrorBanner(null);
    try {
      await onReprocess(document.id);
      onClose();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to reprocess document');
    } finally {
      setReprocessing(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ document, editedData: form }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement('a');
    a.href = url;
    a.download = `${document.filename.replace(/\.[^.]+$/, '')}_extracted.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const lineSum = form.lineItems.reduce((s, li) => s + (li.total ?? 0), 0);
  const expectedTotal = (form.subtotal ?? 0) + (form.tax ?? 0);
  const mathMismatch =
    form.subtotal !== null && form.total !== null && Math.abs(expectedTotal - form.total) > 0.02;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="truncate font-display text-lg font-bold text-slate-900 dark:text-white">
                {document.filename}
              </h2>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {document.fileType} · {document.pageCount} page(s) ·{' '}
                {(document.fileSizeBytes / 1024).toFixed(1)} KB
              </span>
            </div>
            <div className="mt-1 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>ID: {document.id}</span>
              <span>·</span>
              <span>
                Confidence:{' '}
                {document.ocrConfidence !== null
                  ? `${Math.round(document.ocrConfidence * 100)}%`
                  : 'N/A'}
              </span>
              {document.processingTimeMs !== null && (
                <>
                  <span>·</span>
                  <span>Processed in {(document.processingTimeMs / 1000).toFixed(2)}s</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={handleReprocess}
              disabled={reprocessing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reprocessing ? 'animate-spin' : ''}`} />
              <span>Reprocess</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await onDelete(document.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              aria-label="Close inspector"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body Split Pane */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* Left Pane: Source Preview, OCR Text & Validation Flags */}
          <div className="flex flex-col border-b border-slate-200 p-5 dark:border-slate-800 lg:col-span-5 lg:border-b-0 lg:border-r">
            <div className="mb-3 flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['preview', 'raw_text', 'history'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActivePane(tab)}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    activePane === tab
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab === 'preview'
                    ? 'Source & Alerts'
                    : tab === 'raw_text'
                      ? 'Extracted Text'
                      : 'Audit History'}
                </button>
              ))}
            </div>

            {activePane === 'preview' && (
              <div className="space-y-4">
                {document.errorMessage && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/40">
                    <div className="flex items-center gap-2 text-xs font-semibold text-rose-800 dark:text-rose-300">
                      <XCircle className="h-4 w-4 shrink-0" />
                      <span>Processing Error</span>
                    </div>
                    <p className="mt-1 text-xs text-rose-700 dark:text-rose-200">
                      {document.errorMessage}
                    </p>
                  </div>
                )}

                {document.previewImageUrl && (
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                    <img
                      src={document.previewImageUrl}
                      alt={`Preview of ${document.filename}`}
                      referrerPolicy="no-referrer"
                      className="max-h-56 w-full object-contain"
                    />
                  </div>
                )}

                {/* Validation Alerts */}
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Validation Diagnostics ({document.validationErrors.length})
                  </h3>
                  {document.validationErrors.length === 0 ? (
                    <div className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>All required fields and financial math checks passed.</span>
                    </div>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {document.validationErrors.map((issue) => (
                        <div
                          key={issue.id}
                          className={`rounded-xl border p-3 text-xs ${
                            issue.severity === 'error'
                              ? 'border-rose-200 bg-rose-50/70 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200'
                              : 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold">
                            <span className="flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>{issue.code}</span>
                            </span>
                            <span className="font-mono text-[11px] opacity-75">{issue.field}</span>
                          </div>
                          <p className="mt-1 leading-relaxed">{issue.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Spreadsheet Summary if applicable */}
                {document.spreadsheetRows.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Parsed Spreadsheet Rows ({document.spreadsheetRows.length})
                    </h3>
                    <div className="mt-2 max-h-48 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          <tr>
                            <th className="px-2.5 py-1.5">Row</th>
                            <th className="px-2.5 py-1.5">Invoice #</th>
                            <th className="px-2.5 py-1.5">Supplier</th>
                            <th className="px-2.5 py-1.5 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {document.spreadsheetRows.slice(0, 20).map((r, idx) => (
                            <tr key={idx}>
                              <td className="px-2.5 py-1.5 font-mono tabular-nums text-slate-500">
                                {r.sheetName}:{r.rowIndex}
                              </td>
                              <td className="px-2.5 py-1.5 font-medium text-slate-900 dark:text-slate-100">
                                {r.invoiceNumber || '—'}
                              </td>
                              <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300">
                                {r.supplierName || '—'}
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                {r.total !== null && r.total !== undefined ? r.total.toFixed(2) : '—'}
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

            {activePane === 'raw_text' && (
              <pre className="max-h-[55vh] flex-1 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                {document.extractedText || 'No plain text extracted.'}
              </pre>
            )}

            {activePane === 'history' && (
              <div className="space-y-3">
                {document.processingHistory.map((evt, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 p-3 text-xs dark:border-slate-800"
                  >
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {evt.stage}
                        </span>
                        {evt.durationMs !== undefined && (
                          <span className="font-mono text-[11px] tabular-nums text-slate-500">
                            {evt.durationMs}ms
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-400">{evt.message}</p>
                      <div className="mt-1 font-mono text-[10px] text-slate-400">
                        {new Date(evt.timestamp).toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Pane: Editable Structured Extraction Form */}
          <div className="flex flex-col justify-between p-5 lg:col-span-7">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Structured Invoice Data (Editable)
                </h3>
                <button
                  type="button"
                  onClick={recalculateTotalsFromLines}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  Recalculate from Line Items
                </button>
              </div>

              {errorBanner && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                  {errorBanner}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Invoice Number
                  </label>
                  <input
                    type="text"
                    value={form.invoiceNumber ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, invoiceNumber: e.target.value || null })
                    }
                    placeholder="Missing / Uncertain"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Invoice Date
                  </label>
                  <input
                    type="text"
                    value={form.invoiceDate ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, invoiceDate: e.target.value || null })
                    }
                    placeholder="YYYY-MM-DD"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Supplier Name
                  </label>
                  <input
                    type="text"
                    value={form.supplierName ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, supplierName: e.target.value || null })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    value={form.customerName ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, customerName: e.target.value || null })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Financial Totals */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Currency
                  </label>
                  <input
                    type="text"
                    value={form.currency ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, currency: e.target.value.toUpperCase() || null })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Subtotal
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.subtotal ?? ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        subtotal: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Tax
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.tax ?? ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        tax: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Total Amount
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.total ?? ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        total: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className={`w-full rounded-lg border px-3 py-2 font-mono text-sm font-semibold tabular-nums focus:outline-none ${
                      mathMismatch
                        ? 'border-rose-400 bg-rose-50/50 text-rose-900 dark:border-rose-700 dark:bg-rose-950/30 dark:text-rose-200'
                        : 'border-slate-200 bg-white text-slate-900 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white'
                    }`}
                  />
                </div>
              </div>

              {mathMismatch && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 tabular-nums dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                  Live Math Check: Subtotal ({(form.subtotal ?? 0).toFixed(2)}) + Tax (
                  {(form.tax ?? 0).toFixed(2)}) = {expectedTotal.toFixed(2)}, which differs from
                  Total ({(form.total ?? 0).toFixed(2)}).
                </div>
              )}

              {/* Line Items Table */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                    Line Items ({form.lineItems.length}) · Sum: {lineSum.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        lineItems: [
                          ...form.lineItems,
                          { description: 'New Item', quantity: 1, unitPrice: 0, total: 0 },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Line Item</span>
                  </button>
                </div>

                <div className="max-h-52 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="px-3 py-2">Description</th>
                        <th className="w-20 px-2 py-2 text-right">Qty</th>
                        <th className="w-24 px-2 py-2 text-right">Unit Price</th>
                        <th className="w-24 px-2 py-2 text-right">Total</th>
                        <th className="w-10 px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {form.lineItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-3 py-4 text-center text-slate-400 dark:text-slate-500"
                          >
                            No line items extracted.
                          </td>
                        </tr>
                      ) : (
                        form.lineItems.map((item, idx) => (
                          <tr key={idx}>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) =>
                                  updateLineItem(idx, { description: e.target.value })
                                }
                                className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-slate-800"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step="any"
                                value={item.quantity ?? ''}
                                onChange={(e) =>
                                  updateLineItem(idx, {
                                    quantity:
                                      e.target.value === '' ? null : Number(e.target.value),
                                  })
                                }
                                className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-right font-mono tabular-nums text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-slate-800"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step="0.01"
                                value={item.unitPrice ?? ''}
                                onChange={(e) =>
                                  updateLineItem(idx, {
                                    unitPrice:
                                      e.target.value === '' ? null : Number(e.target.value),
                                  })
                                }
                                className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-right font-mono tabular-nums text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-slate-800"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step="0.01"
                                value={item.total ?? ''}
                                onChange={(e) =>
                                  updateLineItem(idx, {
                                    total: e.target.value === '' ? null : Number(e.target.value),
                                  })
                                }
                                className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-right font-mono tabular-nums text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-slate-800"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setForm({
                                    ...form,
                                    lineItems: form.lineItems.filter((_, i) => i !== idx),
                                  })
                                }
                                className="text-slate-400 hover:text-rose-600"
                                aria-label="Remove line item"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Footer Save Actions */}
            <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : 'Save & Re-validate'}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Save & Approve</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
