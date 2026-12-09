import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FolderOpen,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import {
  DEFAULT_PLATFORM_CONFIG,
  type DashboardCustomization,
  type DocumentRecord,
  type UserProfileRecord,
} from '../types.ts';
import { StatusLabel } from './DashboardView.tsx';

interface UploadViewProps {
  documents: DocumentRecord[];
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onRunSampleBatch: () => Promise<void>;
  onReprocess: (id: string) => Promise<void>;
  onInspectDocument: (doc: DocumentRecord) => void;
  uploading: boolean;
  uploadLimits?: DashboardCustomization['uploadLimits'];
  userProfile?: UserProfileRecord | null;
}

export function UploadView({
  documents,
  onUploadFiles,
  onRunSampleBatch,
  onReprocess,
  onInspectDocument,
  uploading,
  uploadLimits = DEFAULT_PLATFORM_CONFIG.dashboard.uploadLimits,
  userProfile,
}: UploadViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  const acceptExt = uploadLimits.allowedFormats
    .map((f) =>
      f === 'JPG' ? '.jpg,.jpeg' : f === 'TIFF' ? '.tif,.tiff' : `.${f.toLowerCase()}`
    )
    .join(',');

  const activeJobs = documents.filter((d) =>
    ['queued', 'parsing', 'extracting', 'validating'].includes(d.status)
  );
  const failedJobs = documents.filter((d) => d.status === 'failed');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Upload & Batch Queue
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ingest multi-page PDFs (chunked up to 1,000+ pages), scanned images (JPG, PNG, TIFF), and
            multi-sheet Excel/CSV ledgers.
            {userProfile && (
              <span className="ml-2 font-semibold text-blue-600 dark:text-sky-400">
                {userProfile.creditsBalance.toLocaleString()} credits available
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onRunSampleBatch}
          className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300 whitespace-nowrap"
        >
          <Sparkles className="h-4 w-4" />
          <span>Enqueue Sample Batch (PDF + XLSX + PNG + Corrupt Test)</span>
        </button>
      </div>

      {/* Dropzone Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={acceptExt || '.pdf,.jpg,.jpeg,.png,.tif,.tiff,.xlsx,.xls,.csv'}
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onUploadFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              onUploadFiles(e.dataTransfer.files);
            }
          }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
            dragActive
              ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
              : 'border-slate-200 bg-slate-50/70 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-800/40'
          }`}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
            {uploading ? (
              <Loader2 className="h-7 w-7 animate-spin" />
            ) : (
              <UploadCloud className="h-7 w-7" />
            )}
          </div>
          <div className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
            {uploading
              ? 'Uploading files to background queue...'
              : `Drop up to ${uploadLimits.maxFilesPerUpload || 25} documents per batch`}
          </div>
          <p className="mt-1 max-w-lg text-xs text-slate-500 dark:text-slate-400">
            Accepted formats: {uploadLimits.allowedFormats.join(', ')} · Max {uploadLimits.maxFileSizeMb} MB
            per file
            {uploadLimits.enforceCredits
              ? ` · ${uploadLimits.creditsPerDocument} credit per document`
              : ''}
            .
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <FolderOpen className="h-4 w-4" />
            <span>Select Files from Computer</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 dark:border-slate-800 sm:grid-cols-3">
          <div className="flex items-start gap-3">
            <Layers className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Chunked Multi-Page PDF Engine
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Processes large 1,000-page PDF packets in bounded page batches with automatic scanned
                page detection.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                TIFF & Low-Quality Scan Guard
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Decodes TIFFs into PNG and runs contrast/sharpness heuristics prior to Gemini Vision
                OCR.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Corrupt File Isolation
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Validates magic bytes and structure upfront; failed jobs remain inspectable and
                reprocessable.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Live Queue & Failed Jobs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Active Background Workers ({activeJobs.length})
          </h2>
          <div className="mt-4 space-y-3">
            {activeJobs.length === 0 ? (
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                Worker queue is idle. Upload files or run the sample batch to observe live stages.
              </div>
            ) : (
              activeJobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-xl border border-slate-200/80 p-3.5 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                      {job.filename}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-blue-600 dark:text-blue-400">
                      {job.progressPercent}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-300"
                      style={{ width: `${job.progressPercent}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{job.currentStage}</span>
                    <span>{job.fileType}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Failed Jobs & Reprocessing ({failedJobs.length})
          </h2>
          <div className="mt-4 space-y-3">
            {failedJobs.length === 0 ? (
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                No failed ingestion jobs recorded.
              </div>
            ) : (
              failedJobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/20"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {job.filename}
                      </div>
                      <div className="mt-0.5 text-[11px] text-rose-700 dark:text-rose-300">
                        {job.errorMessage || 'Document parsing failed'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onInspectDocument(job)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReprocess(job.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Reprocess</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Batch Log */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Ingestion History
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="pb-2.5 pr-4">File</th>
                <th className="pb-2.5 pr-4">Format</th>
                <th className="pb-2.5 pr-4">Pages / Sheets</th>
                <th className="pb-2.5 pr-4">Status</th>
                <th className="pb-2.5 pr-4">Stage</th>
                <th className="pb-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {documents.slice(0, 12).map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                    {doc.filename}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-slate-600 dark:text-slate-300">
                    {doc.fileType}
                  </td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {doc.pageCount}p {doc.sheetCount > 0 ? `/ ${doc.sheetCount}s` : ''}
                  </td>
                  <td className="py-2.5 pr-4">
                    <StatusLabel status={doc.status} />
                  </td>
                  <td className="py-2.5 pr-4 text-slate-500 dark:text-slate-400">
                    {doc.currentStage}
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => onInspectDocument(doc)}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
