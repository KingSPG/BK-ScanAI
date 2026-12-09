import { useEffect, useState } from 'react';
import { Eye, Filter, Loader2, Search as SearchIcon, Sparkles } from 'lucide-react';
import {
  DEFAULT_PLATFORM_CONFIG,
  type DocumentRecord,
  type SearchConfigPolicy,
  type SearchResultItem,
} from '../types.ts';
import { apiFetch } from '../lib/apiClient.ts';
import { StatusLabel } from './DashboardView.tsx';

interface SearchViewProps {
  initialQuery: string;
  onInspectDocument: (doc: DocumentRecord) => void;
  searchConfig?: SearchConfigPolicy;
}

export function SearchView({
  initialQuery,
  onInspectDocument,
  searchConfig = DEFAULT_PLATFORM_CONFIG.searchConfig,
}: SearchViewProps) {
  const enabledModes = (['hybrid', 'semantic', 'keyword'] as const).filter((m) => {
    if (m === 'keyword') return searchConfig.keywordEnabled;
    if (m === 'semantic') return searchConfig.semanticEnabled;
    return searchConfig.keywordEnabled || searchConfig.semanticEnabled;
  });

  const preferredDefault = enabledModes.includes(searchConfig.defaultMode)
    ? searchConfig.defaultMode
    : (enabledModes[0] ?? 'hybrid');

  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<'hybrid' | 'semantic' | 'keyword'>(preferredDefault);
  const [fileType, setFileType] = useState('all');
  const [status, setStatus] = useState('all');
  const [currency, setCurrency] = useState('all');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (!enabledModes.includes(mode)) {
      setMode(preferredDefault);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchConfig.defaultMode, searchConfig.keywordEnabled, searchConfig.semanticEnabled]);

  const executeSearch = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      params.set('mode', mode);
      if (fileType !== 'all') params.set('fileType', fileType);
      if (searchConfig.filters.status && status !== 'all') params.set('status', status);
      if (searchConfig.filters.currency && currency !== 'all') params.set('currency', currency);
      if (searchConfig.filters.amountRange && minAmount !== '') params.set('minAmount', minAmount);
      if (searchConfig.filters.amountRange && maxAmount !== '') params.set('maxAmount', maxAmount);

      const res = await apiFetch(`/api/documents/search?${params.toString()}`);
      const data = await res.json();
      setResults(Array.isArray(data.results) ? data.results : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      executeSearch();
    }, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, mode, fileType, status, currency, minAmount, maxAmount]);

  const filtersCfg = searchConfig.filters;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Document Search & Semantic Retrieval
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Combine exact keyword filtering with vector embeddings across invoice numbers,
          suppliers, line items, and OCR transcripts.
        </p>
      </div>

      {/* Search & Filter Panel */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Try "cloud security", "INV-2025-001", "freight pallet", or "ABC Corporation"...'
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 shrink-0">
            {enabledModes.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === m
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                {m === 'semantic' && <Sparkles className="h-3 w-3 text-blue-600" />}
                <span className="capitalize">{m}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Structured Filters */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 dark:border-slate-800 sm:grid-cols-5">
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <Filter className="h-3 w-3" /> Format
            </label>
            <select
              value={fileType}
              onChange={(e) => setFileType(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="all">All Formats</option>
              <option value="PDF">PDF</option>
              <option value="JPG">JPG</option>
              <option value="PNG">PNG</option>
              <option value="TIFF">TIFF</option>
              <option value="XLSX">XLSX</option>
              <option value="XLS">XLS</option>
              <option value="CSV">CSV</option>
            </select>
          </div>

          {filtersCfg.status && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="all">All Statuses</option>
                <option value="completed">Completed</option>
                <option value="needs_review">Needs Review</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          )}

          {filtersCfg.currency && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="all">Any Currency</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
          )}

          {filtersCfg.amountRange && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Min Total</label>
                <input
                  type="number"
                  value={minAmount}
                  onChange={(e) => setMinAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Max Total</label>
                <input
                  type="number"
                  value={maxAmount}
                  onChange={(e) => setMaxAmount(e.target.value)}
                  placeholder="50000.00"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Results List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            {loading ? 'Searching index...' : `${results.length} matching document(s)`}
          </span>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-blue-600" />}
        </div>

        {!loading && results.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              No matching documents found
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Try broadening your search terms or switching to Hybrid / Semantic mode.
            </p>
          </div>
        ) : (
          results.map((item) => (
            <div
              key={item.document.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 transition-colors hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-700 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onInspectDocument(item.document)}
                    className="font-display text-sm font-bold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                  >
                    {item.document.filename}
                  </button>
                  <span className="text-xs text-slate-400">·</span>
                  <span className="font-mono text-xs text-slate-500">{item.document.fileType}</span>
                  <span className="text-xs text-slate-400">·</span>
                  <StatusLabel status={item.document.status} />
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <span>
                    Invoice:{' '}
                    <strong className="font-mono">
                      {item.document.extractedData?.invoiceNumber || 'N/A'}
                    </strong>
                  </span>
                  <span>
                    Supplier:{' '}
                    <strong>{item.document.extractedData?.supplierName || 'Unknown'}</strong>
                  </span>
                  <span className="font-mono tabular-nums">
                    Total:{' '}
                    <strong>
                      {item.document.extractedData?.total !== null &&
                      item.document.extractedData?.total !== undefined
                        ? `${item.document.extractedData.currency || 'USD'} ${item.document.extractedData.total.toFixed(2)}`
                        : '—'}
                    </strong>
                  </span>
                </div>

                {item.snippet && (
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {item.snippet}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-4 shrink-0">
                {query.trim() && (
                  <div className="text-right font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    <div className="font-semibold text-blue-600 dark:text-blue-400">
                      Score {Math.round(item.score * 100)}%
                    </div>
                    <div>
                      KW {Math.round(item.keywordScore * 100)}% · Sem{' '}
                      {Math.round(item.semanticScore * 100)}%
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onInspectDocument(item.document)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 whitespace-nowrap"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Inspect</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
