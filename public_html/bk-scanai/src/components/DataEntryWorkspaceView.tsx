import { useState, useEffect, useCallback } from 'react';
import {
  Keyboard,
  Upload,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Download,
  Eye,
  Sparkles,
  RefreshCw,
  Layers,
  Search,
  Check,
  FileSpreadsheet,
  FileCode,
  FileArchive,
  ArrowRight,
  Sliders,
  Maximize2,
  RotateCcw,
} from 'lucide-react';
import type {
  DataEntryJob,
  DataEntryDocument,
  DataEntryBlock,
  DataEntryTable,
  UserProfileRecord,
} from '../types.ts';
import { apiFetch } from '../lib/apiClient.ts';

interface DataEntryWorkspaceViewProps {
  userProfile?: UserProfileRecord | null;
}

export function DataEntryWorkspaceView({ userProfile }: DataEntryWorkspaceViewProps) {
  const [jobs, setJobs] = useState<DataEntryJob[]>([]);
  const [selectedJob, setSelectedJob] = useState<DataEntryJob | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<DataEntryDocument | null>(null);
  const [selectedPageNum, setSelectedPageNum] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Active view tab inside workspace: 'workspace' | 'batch' | 'settings'
  const [subView, setSubView] = useState<'workspace' | 'batch' | 'settings'>('workspace');

  // Interactive Inspector & Editor states
  const [activeTabPanel, setActiveTabPanel] = useState<'original' | 'enhanced' | 'transcript'>('transcript');
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editTextValue, setEditTextValue] = useState<string>('');

  // Settings state
  const [settings, setSettings] = useState({
    defaultLanguage: 'auto',
    qualityMode: 'high_accuracy',
    sharpening: true,
    denoise: true,
    contrast: true,
    deskew: true,
  });

  const loadJobs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch('/api/data-entry/jobs');
      const data = await res.json();
      if (res.ok && Array.isArray(data.jobs)) {
        setJobs(data.jobs);
        if (data.jobs.length > 0 && !selectedJob) {
          setSelectedJob(data.jobs[0]);
          if (data.jobs[0].documents.length > 0) {
            setSelectedDoc(data.jobs[0].documents[0]);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load data entry jobs:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedJob]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    try {
      setProcessing(true);
      setErrorMsg(null);
      const fd = new FormData();
      if (files.length === 1) {
        fd.append('file', files[0]);
        fd.append('jobName', `Data Entry — ${files[0].name}`);
      } else {
        Array.from(files).forEach((f) => fd.append('files', f));
        fd.append('jobName', `Batch Data Entry (${files.length} documents)`);
      }
      fd.append('defaultLanguage', settings.defaultLanguage);
      fd.append('qualityMode', settings.qualityMode);

      const endpoint = files.length === 1 ? '/api/data-entry/upload' : '/api/data-entry/batch-upload';
      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload processing failed');

      setSuccessMsg(`Successfully processed ${files.length} document(s) with BK Data Entry Operator!`);
      await loadJobs();
      if (data.job) {
        setSelectedJob(data.job);
        if (data.job.documents.length > 0) {
          setSelectedDoc(data.job.documents[0]);
          setSelectedPageNum(1);
        }
      }
      setSubView('workspace');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Processing failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleIngestSampleBatch = async () => {
    try {
      setProcessing(true);
      setErrorMsg(null);
      const res = await apiFetch('/api/data-entry/sample-batch', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sample ingestion failed');

      setSuccessMsg('Sample multi-format batch (Invoice, Bangla Challan & CSV Ledger) ingested successfully!');
      await loadJobs();
      if (data.job) {
        setSelectedJob(data.job);
        if (data.job.documents.length > 0) {
          setSelectedDoc(data.job.documents[0]);
          setSelectedPageNum(1);
        }
      }
      setSubView('workspace');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sample batch ingestion failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveCorrection = async (blockId: string) => {
    if (!selectedJob || !selectedDoc) return;
    try {
      const res = await apiFetch(`/api/data-entry/jobs/${selectedJob.id}/corrections`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: selectedDoc.id,
          blockId,
          correctedText: editTextValue,
          isResolved: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Correction failed');

      setSelectedJob(data.job);
      const updatedDoc = data.job.documents.find((d: DataEntryDocument) => d.id === selectedDoc.id);
      if (updatedDoc) setSelectedDoc(updatedDoc);
      setEditingBlockId(null);
      setSuccessMsg('Manual correction saved & synchronized with database.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save correction');
    }
  };

  const activePage = selectedDoc?.pages.find((p) => p.pageNumber === selectedPageNum) || selectedDoc?.pages[0];

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600/30 ring-1 ring-blue-400/40">
              <Keyboard className="h-6 w-6 text-blue-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight">BK Data Entry Operator</h1>
                <span className="rounded-full bg-blue-500/20 px-2.5 py-0.5 text-xs font-bold text-blue-300 ring-1 ring-blue-400/30">
                  AI Transcription & Exact Format Reconstruction
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Professional AI operator for blur recovery, image enhancement, multi-engine OCR, layout reconstruction, and multi-format exports.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setSubView('workspace')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                subView === 'workspace' ? 'bg-blue-600 text-white shadow' : 'bg-white/10 text-slate-200 hover:bg-white/15'
              }`}
            >
              Workspace
            </button>
            <button
              onClick={() => setSubView('batch')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                subView === 'batch' ? 'bg-blue-600 text-white shadow' : 'bg-white/10 text-slate-200 hover:bg-white/15'
              }`}
            >
              Batch Jobs ({jobs.length})
            </button>
            <button
              onClick={handleIngestSampleBatch}
              disabled={processing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow transition"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ingest Sample Batch
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 p-4 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-sm flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-xs font-bold underline">Dismiss</button>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 p-4 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-sm flex items-center justify-between">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-xs font-bold underline">Dismiss</button>
        </div>
      )}

      {/* SubView: Batch History */}
      {subView === 'batch' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Batch Processing History</h2>
              <p className="text-xs text-slate-500">All data entry transcription sessions and multi-file queues.</p>
            </div>
            <button
              onClick={loadJobs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-3">Session Name</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Files</th>
                  <th className="p-3">Pages</th>
                  <th className="p-3">Confidence</th>
                  <th className="p-3">Created</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {jobs.map((j) => (
                  <tr key={j.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="p-3 font-semibold text-slate-900 dark:text-white">{j.name}</td>
                    <td className="p-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          j.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : j.status === 'requires_review'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                        }`}
                      >
                        {j.status.replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td className="p-3">{j.totalFiles} file(s)</td>
                    <td className="p-3">{j.totalPages} pg</td>
                    <td className="p-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                      {(j.overallConfidence * 100).toFixed(1)}%
                    </td>
                    <td className="p-3 text-slate-500">{new Date(j.createdAt).toLocaleString()}</td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => {
                          setSelectedJob(j);
                          if (j.documents.length > 0) {
                            setSelectedDoc(j.documents[0]);
                            setSelectedPageNum(1);
                          }
                          setSubView('workspace');
                        }}
                        className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold"
                      >
                        Open Workspace
                      </button>
                    </td>
                  </tr>
                ))}
                {jobs.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      No data entry jobs found. Upload documents or click "Ingest Sample Batch" above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SubView: Main Three-Panel Workspace */}
      {subView === 'workspace' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Panel: Document Selector & Original/Enhanced Viewer (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Upload className="h-4 w-4 text-blue-600" /> Upload & Select Document
                </h3>
              </div>

              {/* Upload Drop Zone */}
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 cursor-pointer hover:border-blue-500 bg-slate-50 dark:bg-slate-800/40 transition text-center">
                <Upload className="h-8 w-8 text-blue-500 mb-2" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Click to upload files</span>
                <span className="text-[10px] text-slate-500 mt-1">PDF, JPG, PNG, TIFF, XLSX, CSV, DOC</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,.tiff,.tif,.bmp,.webp,.xlsx,.xls,.csv,.txt,.doc,.docx"
                  onChange={handleFileUpload}
                  className="hidden"
                  disabled={processing}
                />
              </label>

              {/* Document Switcher */}
              {selectedJob && selectedJob.documents.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400">Documents in Current Session:</label>
                  <select
                    className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 font-semibold text-slate-900 dark:text-white"
                    value={selectedDoc?.id || ''}
                    onChange={(e) => {
                      const d = selectedJob.documents.find((x) => x.id === e.target.value);
                      if (d) {
                        setSelectedDoc(d);
                        setSelectedPageNum(1);
                      }
                    }}
                  >
                    {selectedJob.documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.filename} ({d.detectedFormat} · {(d.confidenceScore * 100).toFixed(0)}%)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Document Viewer & Image Enhancement Comparison Box */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Document Image & Enhancement</h3>
                <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
                  <button
                    onClick={() => setActiveTabPanel('original')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                      activeTabPanel === 'original' ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Original
                  </button>
                  <button
                    onClick={() => setActiveTabPanel('enhanced')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                      activeTabPanel === 'enhanced' ? 'bg-white dark:bg-slate-700 text-emerald-600 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Enhanced
                  </button>
                </div>
              </div>

              {/* Viewport Frame */}
              <div className="relative h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 flex items-center justify-center overflow-hidden">
                {activeTabPanel === 'enhanced' && selectedDoc?.enhancedPreviewUrl ? (
                  <img src={selectedDoc.enhancedPreviewUrl} alt="Enhanced preview" className="max-h-full max-w-full object-contain" />
                ) : selectedDoc?.previewUrl ? (
                  <img src={selectedDoc.previewUrl} alt="Original preview" className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="text-center p-6 text-slate-400">
                    <FileText className="h-10 w-10 mx-auto opacity-30 mb-2" />
                    <p className="text-xs">Spreadsheet or Text Document</p>
                    <p className="text-[10px] text-slate-500">Structured layout parsed cleanly.</p>
                  </div>
                )}
                <span className="absolute bottom-2 left-2 px-2 py-0.5 bg-black/70 text-white rounded text-[10px] font-mono">
                  Quality Score: {selectedDoc ? `${(selectedDoc.qualityScore * 100).toFixed(0)}%` : 'N/A'}
                </span>
              </div>

              {selectedDoc && (
                <div className="space-y-1.5 pt-1 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>Engine:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">{selectedDoc.ocrEngineUsed}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Enhancements:</span>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      {selectedDoc.enhancementsApplied.join(', ')}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center Panel: AI Data Entry Editor & Exact Format Reconstruction (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Keyboard className="h-4 w-4 text-emerald-600" /> AI Data Entry Editor
                  </h3>
                  <p className="text-xs text-slate-500">Click any block to edit text and resolve OCR uncertainties.</p>
                </div>
                {selectedDoc && (
                  <div className="flex items-center gap-1.5">
                    {selectedDoc.pages.map((p) => (
                      <button
                        key={p.pageNumber}
                        onClick={() => setSelectedPageNum(p.pageNumber)}
                        className={`h-7 w-7 rounded-lg text-xs font-bold ${
                          selectedPageNum === p.pageNumber
                            ? 'bg-blue-600 text-white shadow'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {p.pageNumber}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Editable Blocks Canvas */}
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {activePage?.blocks.map((block: DataEntryBlock) => (
                  <div
                    key={block.id}
                    className={`p-3.5 rounded-xl border transition ${
                      block.status === 'requires_review' || block.status === 'uncertain'
                        ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                          {block.type}
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            block.confidence >= 0.9 ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                        >
                          {(block.confidence * 100).toFixed(0)}% Conf
                        </span>
                      </div>
                      {editingBlockId !== block.id ? (
                        <button
                          onClick={() => {
                            setEditingBlockId(block.id);
                            setEditTextValue(block.manualCorrection || block.text);
                          }}
                          className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Edit
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleSaveCorrection(block.id)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold flex items-center gap-1"
                          >
                            <Check className="h-3 w-3" /> Save
                          </button>
                          <button
                            onClick={() => setEditingBlockId(null)}
                            className="px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded text-[10px]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    {editingBlockId === block.id ? (
                      <textarea
                        value={editTextValue}
                        onChange={(e) => setEditTextValue(e.target.value)}
                        className="w-full text-xs font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded-lg p-2.5 text-slate-900 dark:text-white"
                        rows={3}
                      />
                    ) : (
                      <p className="text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                        {block.manualCorrection || block.text}
                      </p>
                    )}

                    {block.uncertainWords && block.uncertainWords.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-amber-200 dark:border-amber-900/50 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> Uncertain tokens:
                        </span>
                        {block.uncertainWords.map((uw, idx) => (
                          <span
                            key={idx}
                            className="px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 rounded text-[10px] font-mono"
                            title={`Suggestions: ${(uw.suggestions || []).join(', ')}`}
                          >
                            {uw.word}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Detected Tables Preview */}
              {activePage?.tables && activePage.tables.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Reconstructed Table Grid
                  </h4>
                  {activePage.tables.map((tbl: DataEntryTable) => (
                    <div key={tbl.id} className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          <tr>
                            {tbl.headers.map((h, i) => (
                              <th key={i} className="p-2 font-bold border-b border-slate-200 dark:border-slate-700">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {tbl.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="p-2 text-slate-800 dark:text-slate-200">{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Processing Statistics & Multi-Format Export Center (3 cols) */}
          <div className="lg:col-span-3 space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Download className="h-4 w-4 text-blue-600" /> Multi-Format Export Center
              </h3>
              <p className="text-xs text-slate-500">Download reconstructed document in your preferred format.</p>

              {selectedDoc ? (
                <div className="space-y-2">
                  <a
                    href={`/api/data-entry/jobs/${selectedJob?.id}/download/txt?docId=${selectedDoc.id}`}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-blue-500" /> Clean TXT Transcript
                    </span>
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                  </a>

                  <a
                    href={`/api/data-entry/jobs/${selectedJob?.id}/download/json?docId=${selectedDoc.id}`}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    <span className="flex items-center gap-2">
                      <FileCode className="h-4 w-4 text-amber-500" /> Structured JSON (Boxes & Conf)
                    </span>
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                  </a>

                  <a
                    href={`/api/data-entry/jobs/${selectedJob?.id}/download/docx?docId=${selectedDoc.id}`}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-indigo-500" /> Editable MS Word (.docx)
                    </span>
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                  </a>

                  <a
                    href={`/api/data-entry/jobs/${selectedJob?.id}/download/xlsx?docId=${selectedDoc.id}`}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    <span className="flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 text-emerald-500" /> Excel Spreadsheet (.xlsx)
                    </span>
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                  </a>

                  <a
                    href={`/api/data-entry/jobs/${selectedJob?.id}/download/pdf?docId=${selectedDoc.id}`}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-red-500" /> Searchable PDF
                    </span>
                    <Download className="h-3.5 w-3.5 text-slate-400" />
                  </a>

                  <a
                    href={`/api/data-entry/jobs/${selectedJob?.id}/download/zip?docId=${selectedDoc.id}`}
                    className="w-full flex items-center justify-center gap-2 p-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-md transition text-xs font-bold mt-2"
                  >
                    <FileArchive className="h-4 w-4" /> Download All Formats (.ZIP)
                  </a>
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center py-6">Select a document to enable exports.</p>
              )}
            </div>

            {/* Processing Telemetry Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Processing Statistics</h3>
              {selectedJob ? (
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Job Status:</span>
                    <span className="font-bold uppercase text-emerald-600">{selectedJob.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Overall Confidence:</span>
                    <span className="font-mono font-bold text-blue-600">{(selectedJob.overallConfidence * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Pages:</span>
                    <span className="font-mono font-bold">{selectedJob.totalPages}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Review Required:</span>
                    <span className="font-mono font-bold text-amber-600">{selectedJob.reviewRequiredFiles} file(s)</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">No active job selected.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
