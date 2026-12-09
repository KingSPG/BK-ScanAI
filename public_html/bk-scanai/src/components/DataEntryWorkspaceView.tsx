import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Keyboard,
  Upload,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Download,
  Sparkles,
  RefreshCw,
  Layers,
  Check,
  FileSpreadsheet,
  FileCode,
  FileArchive,
  Sliders,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Undo2,
  Redo2,
  Plus,
  HelpCircle,
  GitCompareArrows,
  Wrench,
  Table2,
  Hand,
  Image as ImageIcon,
  FileCheck2,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Edit3,
} from 'lucide-react';
import {
  DEFAULT_DATA_ENTRY_SETTINGS,
  type DataEntryBlock,
  type DataEntryBlockType,
  type DataEntryDocument,
  type DataEntryJob,
  type DataEntrySettings,
  type DataEntryTable,
  type DataEntryToolMode,
  type UserProfileRecord,
} from '../types.ts';
import { apiFetch } from '../lib/apiClient.ts';

interface DataEntryWorkspaceViewProps {
  userProfile?: UserProfileRecord | null;
}

interface UndoEntry {
  blockId: string;
  previousText: string;
  nextText: string;
}

const TOOL_CARDS: Array<{
  id: DataEntryToolMode;
  title: string;
  desc: string;
  icon: typeof ImageIcon;
  accent: string;
}> = [
  {
    id: 'image_to_text',
    title: 'Image to Text',
    desc: 'JPG, PNG, TIFF, BMP & WEBP high-precision OCR',
    icon: ImageIcon,
    accent: 'text-blue-600 bg-blue-50 dark:bg-blue-950/50',
  },
  {
    id: 'pdf_to_text',
    title: 'PDF to Text',
    desc: 'Multi-page digital & scanned PDF transcription',
    icon: FileText,
    accent: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50',
  },
  {
    id: 'handwriting',
    title: 'Handwriting Recognition',
    desc: 'Stroke-grounded handwritten & cursive capture',
    icon: Hand,
    accent: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50',
  },
  {
    id: 'blurry_recovery',
    title: 'Blurry Document Recovery',
    desc: 'Extreme contrast, unsharp mask & upscale pass',
    icon: Sparkles,
    accent: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50',
  },
  {
    id: 'table_reconstruction',
    title: 'Table Reconstruction',
    desc: 'Extract multi-column rows, headers & cell grids',
    icon: Table2,
    accent: 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950/50',
  },
  {
    id: 'exact_format_copy',
    title: 'Exact Format Copy',
    desc: 'Preserve headings, numbering, styles & layout',
    icon: FileCheck2,
    accent: 'text-violet-600 bg-violet-50 dark:bg-violet-950/50',
  },
  {
    id: 'batch',
    title: 'Batch Mixed Upload',
    desc: 'Queue mixed images, PDFs, DOCX & Excel files',
    icon: Layers,
    accent: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50',
  },
];

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'manually_corrected':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'successfully_recognized':
    case 'high_confidence':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300';
    case 'medium_confidence':
      return 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300';
    case 'low_confidence':
    case 'uncertain':
    case 'requires_review':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
    case 'unreadable':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

export function DataEntryWorkspaceView({ userProfile }: DataEntryWorkspaceViewProps) {
  const [jobs, setJobs] = useState<DataEntryJob[]>([]);
  const [selectedJob, setSelectedJob] = useState<DataEntryJob | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<DataEntryDocument | null>(null);
  const [selectedPageNum, setSelectedPageNum] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<boolean>(false);
  const [downloadingFmt, setDownloadingFmt] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [subView, setSubView] = useState<'home' | 'workspace' | 'batch' | 'settings' | 'help'>('workspace');
  const [toolMode, setToolMode] = useState<DataEntryToolMode>('auto');

  // Left Panel viewer states
  const [viewerMode, setViewerMode] = useState<'original' | 'enhanced' | 'compare'>('enhanced');
  const [zoom, setZoom] = useState<number>(1);
  const [showBoundingBoxes, setShowBoundingBoxes] = useState<boolean>(true);
  const [origMediaUrl, setOrigMediaUrl] = useState<string | null>(null);
  const [enhMediaUrl, setEnhMediaUrl] = useState<string | null>(null);

  // Center Panel Editor states
  const [centerMode, setCenterMode] = useState<'editor' | 'compare'>('editor');
  const [blockFilter, setBlockFilter] = useState<'all' | 'review' | 'corrected'>('all');
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editTextValue, setEditTextValue] = useState<string>('');
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [redoStack, setRedoStack] = useState<UndoEntry[]>([]);

  // Add missing block modal state
  const [addingBlock, setAddingBlock] = useState<boolean>(false);
  const [newBlockType, setNewBlockType] = useState<DataEntryBlockType>('paragraph');
  const [newBlockText, setNewBlockText] = useState<string>('');

  // Table editing state
  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [editTableHeaders, setEditTableHeaders] = useState<string[]>([]);
  const [editTableRows, setEditTableRows] = useState<string[][]>([]);

  // Settings state synced with server
  const [settings, setSettings] = useState<DataEntrySettings>(DEFAULT_DATA_ENTRY_SETTINGS);
  const [savingSettings, setSavingSettings] = useState<boolean>(false);

  const blockRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const loadSettings = useCallback(async () => {
    try {
      const res = await apiFetch('/api/data-entry/settings');
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSettings(data.settings);
      }
    } catch {
      // keep defaults
    }
  }, []);

  const loadJobs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch('/api/data-entry/jobs');
      const data = await res.json();
      if (res.ok && Array.isArray(data.jobs)) {
        setJobs(data.jobs);
        setSelectedJob((prevJob) => {
          if (!prevJob && data.jobs.length > 0) {
            const first = data.jobs[0];
            if (first.documents.length > 0) setSelectedDoc(first.documents[0]);
            return first;
          }
          if (prevJob) {
            const refreshed = data.jobs.find((j: DataEntryJob) => j.id === prevJob.id);
            if (refreshed) return refreshed;
          }
          return prevJob;
        });
      }
    } catch (err) {
      console.error('Failed to load data entry jobs:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
    void loadJobs();
  }, [loadSettings, loadJobs]);

  // Secure authenticated media loader for Left Panel Original/Enhanced previews
  useEffect(() => {
    let revokedOrig: string | null = null;
    let revokedEnh: string | null = null;
    let cancelled = false;

    async function fetchMedia() {
      if (!selectedJob || !selectedDoc) {
        setOrigMediaUrl(null);
        setEnhMediaUrl(null);
        return;
      }

      const isImageDoc = ['PNG', 'JPG', 'JPEG', 'TIF', 'TIFF', 'BMP', 'WEBP'].includes(
        (selectedDoc.detectedFormat || '').toUpperCase()
      );
      if (!isImageDoc) {
        setOrigMediaUrl(selectedDoc.previewUrl?.startsWith('data:') ? selectedDoc.previewUrl : null);
        setEnhMediaUrl(selectedDoc.enhancedPreviewUrl?.startsWith('data:') ? selectedDoc.enhancedPreviewUrl : null);
        return;
      }

      if (selectedDoc.previewUrl?.startsWith('data:')) {
        setOrigMediaUrl(selectedDoc.previewUrl);
      } else {
        try {
          const r = await apiFetch(
            `/api/data-entry/jobs/${selectedJob.id}/media/original?docId=${encodeURIComponent(selectedDoc.id)}`
          );
          if (r.ok && !cancelled) {
            const blob = await r.blob();
            revokedOrig = URL.createObjectURL(blob);
            setOrigMediaUrl(revokedOrig);
          }
        } catch {
          if (!cancelled) setOrigMediaUrl(null);
        }
      }

      if (selectedDoc.enhancedPreviewUrl?.startsWith('data:')) {
        setEnhMediaUrl(selectedDoc.enhancedPreviewUrl);
      } else {
        try {
          const r = await apiFetch(
            `/api/data-entry/jobs/${selectedJob.id}/media/enhanced?docId=${encodeURIComponent(selectedDoc.id)}`
          );
          if (r.ok && !cancelled) {
            const blob = await r.blob();
            revokedEnh = URL.createObjectURL(blob);
            setEnhMediaUrl(revokedEnh);
          }
        } catch {
          if (!cancelled) setEnhMediaUrl(null);
        }
      }
    }

    void fetchMedia();

    return () => {
      cancelled = true;
      if (revokedOrig) URL.revokeObjectURL(revokedOrig);
      if (revokedEnh) URL.revokeObjectURL(revokedEnh);
    };
  }, [selectedJob?.id, selectedDoc?.id, selectedDoc?.updatedAt]);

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
      fd.append('qualityMode', toolMode === 'blurry_recovery' ? 'extreme_recovery' : settings.defaultQualityMode);
      fd.append('processingMode', toolMode);

      const endpoint = files.length === 1 ? '/api/data-entry/upload' : '/api/data-entry/batch-upload';
      const res = await apiFetch(endpoint, { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload processing failed');

      setSuccessMsg(`Processed ${files.length} document(s) via DataEntry Operator (${toolMode}).`);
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
      e.target.value = '';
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

  const handleSaveCorrection = async (blockId: string, overrideText?: string, recordUndo = true) => {
    if (!selectedJob || !selectedDoc) return;
    const textToSave = overrideText !== undefined ? overrideText : editTextValue;
    const targetBlock = activePage?.blocks.find((b) => b.id === blockId);
    const prevText = targetBlock ? targetBlock.manualCorrection ?? targetBlock.text : '';

    try {
      const res = await apiFetch(`/api/data-entry/jobs/${selectedJob.id}/corrections`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: selectedDoc.id,
          blockId,
          correctedText: textToSave,
          isResolved: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Correction failed');

      if (recordUndo && prevText !== textToSave) {
        setUndoStack((s) => [...s, { blockId, previousText: prevText, nextText: textToSave }]);
        setRedoStack([]);
      }

      setSelectedJob(data.job);
      const updatedDoc = data.job.documents.find((d: DataEntryDocument) => d.id === selectedDoc.id);
      if (updatedDoc) setSelectedDoc(updatedDoc);
      setEditingBlockId(null);
      setSuccessMsg('Manual correction saved & synced.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save correction');
    }
  };

  const handleUndo = async () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, last]);
    await handleSaveCorrection(last.blockId, last.previousText, false);
  };

  const handleRedo = async () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, next]);
    await handleSaveCorrection(next.blockId, next.nextText, false);
  };

  const handleAddBlock = async () => {
    if (!selectedJob || !selectedDoc || !newBlockText.trim()) return;
    try {
      const res = await apiFetch(`/api/data-entry/jobs/${selectedJob.id}/corrections`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_block',
          documentId: selectedDoc.id,
          pageNumber: selectedPageNum,
          blockType: newBlockType,
          text: newBlockText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add block');

      setSelectedJob(data.job);
      const updatedDoc = data.job.documents.find((d: DataEntryDocument) => d.id === selectedDoc.id);
      if (updatedDoc) setSelectedDoc(updatedDoc);
      setNewBlockText('');
      setAddingBlock(false);
      setSuccessMsg('Missing block added to reconstructed document.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add block');
    }
  };

  const handleSaveTableEdit = async () => {
    if (!selectedJob || !selectedDoc || !editingTableId) return;
    try {
      const res = await apiFetch(`/api/data-entry/jobs/${selectedJob.id}/corrections`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'edit_table',
          documentId: selectedDoc.id,
          tableId: editingTableId,
          headers: editTableHeaders,
          rows: editTableRows,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Table update failed');

      setSelectedJob(data.job);
      const updatedDoc = data.job.documents.find((d: DataEntryDocument) => d.id === selectedDoc.id);
      if (updatedDoc) setSelectedDoc(updatedDoc);
      setEditingTableId(null);
      setSuccessMsg('Table grid updated & saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save table edits');
    }
  };

  const handleReprocessDocument = async (qualityMode: DataEntrySettings['defaultQualityMode']) => {
    if (!selectedJob || !selectedDoc) return;
    try {
      setProcessing(true);
      setErrorMsg(null);
      const res = await apiFetch(`/api/data-entry/jobs/${selectedJob.id}/reprocess`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: selectedDoc.id,
          qualityMode,
          defaultLanguage: settings.defaultLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reprocess failed');

      setSelectedJob(data.job);
      const updatedDoc = data.job.documents.find((d: DataEntryDocument) => d.id === selectedDoc.id);
      if (updatedDoc) setSelectedDoc(updatedDoc);
      setSuccessMsg(`Reprocessed ${selectedDoc.filename} from original file (${qualityMode}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reprocess failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleAuthenticatedDownload = async (format: 'txt' | 'json' | 'docx' | 'xlsx' | 'pdf' | 'zip') => {
    if (!selectedJob || !selectedDoc) return;
    try {
      setDownloadingFmt(format);
      setErrorMsg(null);
      const res = await apiFetch(
        `/api/data-entry/jobs/${selectedJob.id}/download/${format}?docId=${encodeURIComponent(selectedDoc.id)}`
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const base = selectedDoc.filename.replace(/\.[^/.]+$/, '');
      const extMap: Record<string, string> = {
        txt: `${base}_transcription.txt`,
        json: `${base}_reconstructed.json`,
        docx: `${base}_document.docx`,
        xlsx: `${base}_tables.xlsx`,
        pdf: `${base}_searchable.pdf`,
        zip: `${base}_all_formats.zip`,
      };
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = extMap[format];
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSuccessMsg(`Downloaded ${extMap[format]}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export download failed');
    } finally {
      setDownloadingFmt(null);
    }
  };

  const handleSaveUserSettings = async () => {
    try {
      setSavingSettings(true);
      setErrorMsg(null);
      const res = await apiFetch('/api/data-entry/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultLanguage: settings.defaultLanguage,
          defaultQualityMode: settings.defaultQualityMode,
          enhancementToggles: settings.enhancementToggles,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save settings');
      if (data.settings) setSettings(data.settings);
      setSuccessMsg('DataEntry Operator preferences saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save preferences');
    } finally {
      setSavingSettings(false);
    }
  };

  const selectBlockFromOverlay = (blockId: string) => {
    setActiveBlockId(blockId);
    const el = blockRefs.current[blockId];
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const activePage = selectedDoc?.pages.find((p) => p.pageNumber === selectedPageNum) || selectedDoc?.pages[0];
  const filteredBlocks = (activePage?.blocks || []).filter((b) => {
    if (blockFilter === 'review') {
      return b.status === 'requires_review' || b.status === 'uncertain' || b.status === 'unreadable' || b.status === 'low_confidence';
    }
    if (blockFilter === 'corrected') return Boolean(b.isCorrected);
    return true;
  });

  const batchSummary = {
    totalJobs: jobs.length,
    totalFiles: jobs.reduce((a, j) => a + j.totalFiles, 0),
    completedFiles: jobs.reduce((a, j) => a + j.completedFiles, 0),
    failedFiles: jobs.reduce((a, j) => a + j.failedFiles, 0),
    reviewFiles: jobs.reduce((a, j) => a + j.reviewRequiredFiles, 0),
    totalPages: jobs.reduce((a, j) => a + j.totalPages, 0),
    avgTimeMs:
      jobs.length > 0
        ? Math.round(jobs.reduce((a, j) => a + (j.batchStats?.avgProcessingTimeMs || 0), 0) / jobs.length)
        : 0,
  };

  const enabledExports = settings.enabledExportFormats;
  const userPlan = userProfile?.plan || 'starter';

  return (
    <div className="space-y-5">
      {/* Top Banner & Navigation */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 p-5 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/30 ring-1 ring-blue-400/40">
              <Keyboard className="h-6 w-6 text-blue-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight">{settings.serviceName || 'DataEntry Operator'}</h1>
                <span className="rounded-full bg-blue-500/20 px-2.5 py-0.5 text-[11px] font-bold text-blue-200 ring-1 ring-blue-400/30">
                  {userPlan.toUpperCase()} · {settings.defaultQualityMode.replace('_', ' ').toUpperCase()}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                AI transcription, blur recovery, layout & table reconstruction, human verification, and multi-format export.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'home', label: 'Tools Home', icon: Wrench },
                { id: 'workspace', label: '3-Panel Workspace', icon: Keyboard },
                { id: 'batch', label: `History (${jobs.length})`, icon: Layers },
                { id: 'settings', label: 'Settings', icon: Sliders },
                { id: 'help', label: 'Help', icon: HelpCircle },
              ] as const
            ).map((nav) => {
              const Icon = nav.icon;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setSubView(nav.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                    subView === nav.id ? 'bg-blue-600 text-white shadow' : 'bg-white/10 text-slate-200 hover:bg-white/15'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{nav.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleIngestSampleBatch}
              disabled={processing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow transition disabled:opacity-50"
            >
              {processing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>Sample Batch</span>
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 p-3.5 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-xs font-medium flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-bold underline">Dismiss</button>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 p-3.5 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center justify-between">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="font-bold underline">Dismiss</button>
        </div>
      )}

      {/* SubView: Operator Home & Tools */}
      {subView === 'home' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TOOL_CARDS.map((card) => {
              const Icon = card.icon;
              const selected = toolMode === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    setToolMode(card.id);
                    setSubView('workspace');
                  }}
                  className={`text-left rounded-2xl border p-5 transition hover:shadow-md ${
                    selected
                      ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${card.accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">{card.title}</h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SubView: Batch History & Stats */}
      {subView === 'batch' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {[
              { label: 'Total Files', value: batchSummary.totalFiles },
              { label: 'Completed', value: batchSummary.completedFiles },
              { label: 'Needs Review', value: batchSummary.reviewFiles },
              { label: 'Failed', value: batchSummary.failedFiles },
              { label: 'Total Pages', value: batchSummary.totalPages },
              { label: 'Avg Time', value: `${batchSummary.avgTimeMs} ms` },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
              >
                <div className="text-[11px] font-semibold text-slate-500">{stat.label}</div>
                <div className="mt-1 text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Processing History & Batch Queue</h2>
                <p className="text-xs text-slate-500">Select any historical session to inspect, edit, reprocess, or export.</p>
              </div>
              <button
                type="button"
                onClick={() => void loadJobs()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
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
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadgeClass(j.status)}`}>
                          {j.status.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="p-3">{j.totalFiles}</td>
                      <td className="p-3">{j.totalPages}</td>
                      <td className="p-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                        {(j.overallConfidence * 100).toFixed(1)}%
                      </td>
                      <td className="p-3 text-slate-500">{new Date(j.createdAt).toLocaleString()}</td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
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
                        No data entry jobs yet. Upload files or click Sample Batch above.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SubView: User Processing Settings */}
      {subView === 'settings' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5 max-w-3xl">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Operator Processing Preferences</h2>
            <p className="text-xs text-slate-500">Configure default OCR language, recovery intensity, and non-destructive image enhancement filters.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Default Language</label>
              <select
                value={settings.defaultLanguage}
                onChange={(e) => setSettings((s) => ({ ...s, defaultLanguage: e.target.value as DataEntrySettings['defaultLanguage'] }))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold"
              >
                <option value="auto">Auto-Detect (Bengali, English, Arabic, Hindi)</option>
                <option value="bn">Bengali (বাংলা)</option>
                <option value="en">English</option>
                <option value="ar">Arabic (العربية)</option>
                <option value="hi">Hindi (हिन्दी)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">Quality & Recovery Mode</label>
              <select
                value={settings.defaultQualityMode}
                disabled={settings.userDashboardConfig?.allowUserQualitySelection === false}
                onChange={(e) => setSettings((s) => ({ ...s, defaultQualityMode: e.target.value as DataEntrySettings['defaultQualityMode'] }))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold disabled:opacity-50"
              >
                <option value="standard">Standard Speed</option>
                <option value="high_accuracy">High Accuracy (Recommended)</option>
                <option value="extreme_recovery">Extreme Blur & Faded Recovery</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">Image Enhancement Pipeline (Preserves Original)</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(
                [
                  { key: 'sharpening', label: 'Unsharp Sharpening' },
                  { key: 'denoise', label: 'Noise Reduction' },
                  { key: 'contrast', label: 'Contrast Stretch' },
                  { key: 'deskew', label: 'Deskew & Rotation' },
                  { key: 'upscale', label: '2x Low-Res Upscale' },
                  { key: 'adaptiveThreshold', label: 'Faded Ink Boost' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs font-medium cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(settings.enhancementToggles[item.key])}
                    disabled={settings.userDashboardConfig?.allowUserEnhancementToggle === false}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        enhancementToggles: { ...s.enhancementToggles, [item.key]: e.target.checked },
                      }))
                    }
                    className="rounded text-blue-600"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={savingSettings}
              onClick={handleSaveUserSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {savingSettings ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>Save Preferences</span>
            </button>
          </div>
        </div>
      )}

      {/* SubView: Help & Documentation */}
      {subView === 'help' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4 text-xs text-slate-600 dark:text-slate-300">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">DataEntry Operator — Quick Guide</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <div className="font-bold text-slate-900 dark:text-white">Supported Input Formats</div>
              <p>Images: JPG, JPEG, PNG, TIFF, BMP, WEBP. Documents: Multi-page PDF, DOCX, DOC, RTF, TXT. Spreadsheets: XLSX, XLS, CSV. Supports single and mixed-format batches.</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <div className="font-bold text-slate-900 dark:text-white">Original Integrity & Enhancement</div>
              <p>Your source file is never overwritten. Enhanced copies apply contrast normalization, shadow cleanup, 3x3 unsharp masking, denoising, and upscaling so you can compare Original vs Enhanced side-by-side.</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <div className="font-bold text-slate-900 dark:text-white">Zero-Hallucination Policy</div>
              <p>Unclear or damaged tokens are highlighted in amber with candidate readings and low confidence badges so human operators verify rather than guessing.</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <div className="font-bold text-slate-900 dark:text-white">Export Formats</div>
              <p>Download clean TXT, structured JSON with bounding boxes, editable Word (.DOCX), multi-sheet Excel (.XLSX), Unicode Searchable PDF (English/Bengali/Arabic/Hindi), or a full .ZIP bundle.</p>
            </div>
          </div>
        </div>
      )}

      {/* SubView: Main Three-Panel Human-Like Data Entry Workspace */}
      {subView === 'workspace' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT PANEL: Upload, Document Switcher & Original/Enhanced Viewer with Bounding Boxes */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Upload className="h-4 w-4 text-blue-600" /> Upload & Mode
                </h3>
                <select
                  value={toolMode}
                  onChange={(e) => setToolMode(e.target.value as DataEntryToolMode)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold"
                >
                  <option value="auto">Auto Detect</option>
                  <option value="image_to_text">Image to Text</option>
                  <option value="pdf_to_text">PDF to Text</option>
                  <option value="handwriting">Handwriting</option>
                  <option value="blurry_recovery">Blurry Recovery</option>
                  <option value="table_reconstruction">Table Grid</option>
                  <option value="exact_format_copy">Exact Format Copy</option>
                  <option value="batch">Batch Mixed</option>
                </select>
              </div>

              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-4 cursor-pointer hover:border-blue-500 bg-slate-50 dark:bg-slate-800/40 transition text-center">
                {processing ? (
                  <Loader2 className="h-6 w-6 text-blue-600 animate-spin mb-1" />
                ) : (
                  <Upload className="h-6 w-6 text-blue-500 mb-1" />
                )}
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {processing ? 'Processing document...' : 'Upload single or multiple files'}
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5">
                  PDF, JPG, PNG, TIFF, BMP, WEBP, DOCX, RTF, TXT, XLSX, CSV
                </span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,.tiff,.tif,.bmp,.webp,.xlsx,.xls,.csv,.txt,.doc,.docx,.rtf"
                  onChange={handleFileUpload}
                  className="hidden"
                  disabled={processing}
                />
              </label>

              {selectedJob && selectedJob.documents.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="text-[11px] font-bold text-slate-500">Active Document:</label>
                  <select
                    className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2 font-semibold text-slate-900 dark:text-white"
                    value={selectedDoc?.id || ''}
                    onChange={(e) => {
                      const d = selectedJob.documents.find((x) => x.id === e.target.value);
                      if (d) {
                        setSelectedDoc(d);
                        setSelectedPageNum(1);
                        setActiveBlockId(null);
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

            {/* Source & Enhanced Document Viewer with Bounding Box Overlays */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Source Viewer</span>
                <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 text-[10px] font-bold">
                  {(['original', 'enhanced', 'compare'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setViewerMode(m)}
                      className={`px-2 py-1 rounded-md capitalize ${
                        viewerMode === m ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                    className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Zoom Out"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono w-11 text-center">{Math.round(zoom * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                    className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Zoom In"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Reset Zoom"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={showBoundingBoxes}
                    onChange={(e) => setShowBoundingBoxes(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>Regions</span>
                </label>
              </div>

              {/* Scrollable Zoomable Viewport */}
              <div className="relative h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 overflow-auto p-2">
                {viewerMode === 'compare' && (origMediaUrl || enhMediaUrl) ? (
                  <div className="grid grid-cols-2 gap-2 min-h-full">
                    <div className="relative border border-slate-800 rounded bg-black/40 p-1">
                      <span className="block text-[9px] font-bold text-slate-400 mb-1">ORIGINAL</span>
                      {origMediaUrl && <img src={origMediaUrl} alt="Original" className="w-full object-contain" />}
                    </div>
                    <div className="relative border border-emerald-900/50 rounded bg-black/40 p-1">
                      <span className="block text-[9px] font-bold text-emerald-400 mb-1">ENHANCED</span>
                      {(enhMediaUrl || origMediaUrl) && (
                        <img src={enhMediaUrl || origMediaUrl || ''} alt="Enhanced" className="w-full object-contain" />
                      )}
                    </div>
                  </div>
                ) : (viewerMode === 'enhanced' ? enhMediaUrl || origMediaUrl : origMediaUrl || enhMediaUrl) ? (
                  <div
                    className="relative mx-auto origin-top-left"
                    style={{ width: `${zoom * 100}%` }}
                  >
                    <img
                      src={(viewerMode === 'enhanced' ? enhMediaUrl || origMediaUrl : origMediaUrl || enhMediaUrl) || ''}
                      alt={viewerMode === 'enhanced' ? 'Enhanced scan' : 'Original scan'}
                      className="w-full h-auto block rounded"
                    />
                    {showBoundingBoxes &&
                      activePage?.blocks.map((b) => {
                        const isActive = activeBlockId === b.id;
                        const isReview = b.status === 'requires_review' || b.status === 'uncertain' || b.status === 'unreadable';
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => selectBlockFromOverlay(b.id)}
                            title={`${b.type} (${(b.confidence * 100).toFixed(0)}%)`}
                            style={{
                              left: `${b.boundingBox.x * 100}%`,
                              top: `${b.boundingBox.y * 100}%`,
                              width: `${b.boundingBox.width * 100}%`,
                              height: `${b.boundingBox.height * 100}%`,
                            }}
                            className={`absolute border transition ${
                              isActive
                                ? 'border-blue-400 bg-blue-500/25 ring-2 ring-blue-400'
                                : isReview
                                  ? 'border-amber-400/80 bg-amber-400/15 hover:bg-amber-400/30'
                                  : 'border-emerald-400/50 bg-emerald-400/10 hover:bg-emerald-400/25'
                            }`}
                          />
                        );
                      })}
                  </div>
                ) : (
                  /* Digital / Non-image document layout map preview with clickable block regions */
                  <div className="relative h-full w-full rounded bg-slate-900 p-3 text-slate-300 overflow-y-auto">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                      {selectedDoc ? `${selectedDoc.detectedFormat} Layout Map (Page ${activePage?.pageNumber ?? 1})` : 'No Document Selected'}
                    </div>
                    <div className="space-y-1.5">
                      {activePage?.blocks.map((b) => {
                        const isActive = activeBlockId === b.id;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => selectBlockFromOverlay(b.id)}
                            className={`w-full text-left rounded px-2 py-1 text-[10px] font-mono truncate border transition ${
                              isActive
                                ? 'border-blue-400 bg-blue-600/25 text-white'
                                : b.status === 'requires_review' || b.status === 'uncertain'
                                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                                  : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            [{b.type}] {b.manualCorrection ?? b.text}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {selectedDoc && (
                <div className="space-y-1 pt-1 text-[11px] text-slate-500">
                  <div className="flex justify-between">
                    <span>Engine:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">{selectedDoc.ocrEngineUsed}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Quality / Lang:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {(selectedDoc.qualityScore * 100).toFixed(0)}% · {selectedDoc.detectedLanguage.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Enhancements:</span>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400 text-right truncate">
                      {selectedDoc.enhancementsApplied.join(', ')}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* CENTER PANEL: AI Data Entry Editor & Exact Format Reconstruction */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              {/* Editor Header & Page Navigation */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Keyboard className="h-4 w-4 text-emerald-600" /> AI Data Entry Editor
                  </h3>
                  <p className="text-[11px] text-slate-500">Bidirectional inspection, block editing & uncertainty resolution.</p>
                </div>

                {selectedDoc && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={selectedPageNum <= 1}
                      onClick={() => setSelectedPageNum((p) => Math.max(1, p - 1))}
                      className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-2 text-xs font-mono font-bold">
                      Pg {selectedPageNum}/{selectedDoc.pageCount}
                    </span>
                    <button
                      type="button"
                      disabled={selectedPageNum >= selectedDoc.pageCount}
                      onClick={() => setSelectedPageNum((p) => Math.min(selectedDoc.pageCount, p + 1))}
                      className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Editor Toolbar: Mode, Filter, Undo/Redo, Add Block */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-100 dark:border-slate-800 py-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCenterMode('editor')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                      centerMode === 'editor' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                    }`}
                  >
                    Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => setCenterMode('compare')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                      centerMode === 'compare' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                    }`}
                  >
                    <GitCompareArrows className="h-3 w-3" /> Compare
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <select
                    value={blockFilter}
                    onChange={(e) => setBlockFilter(e.target.value as 'all' | 'review' | 'corrected')}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold"
                  >
                    <option value="all">All Blocks ({activePage?.blocks.length ?? 0})</option>
                    <option value="review">Needs Review</option>
                    <option value="corrected">Manually Corrected</option>
                  </select>
                  <button
                    type="button"
                    disabled={undoStack.length === 0}
                    onClick={() => void handleUndo()}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-35"
                    title="Undo last edit"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={redoStack.length === 0}
                    onClick={() => void handleRedo()}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-35"
                    title="Redo edit"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>
                  {selectedDoc && settings.userDashboardConfig?.allowManualBlockAdd !== false && (
                    <button
                      type="button"
                      onClick={() => setAddingBlock((v) => !v)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
                    >
                      <Plus className="h-3 w-3" /> Add Block
                    </button>
                  )}
                </div>
              </div>

              {addingBlock && (
                <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={newBlockType}
                      onChange={(e) => setNewBlockType(e.target.value as DataEntryBlockType)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold"
                    >
                      <option value="paragraph">Paragraph</option>
                      <option value="title">Title</option>
                      <option value="heading">Heading</option>
                      <option value="subheading">Subheading</option>
                      <option value="list_item">List Item</option>
                      <option value="form_field">Form Field</option>
                      <option value="footer">Footer</option>
                      <option value="signature_stamp">Signature / Stamp</option>
                    </select>
                    <span className="text-[11px] text-slate-500">Insert missing text into Page {selectedPageNum}</span>
                  </div>
                  <textarea
                    rows={2}
                    value={newBlockText}
                    onChange={(e) => setNewBlockText(e.target.value)}
                    placeholder="Type missing content..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-xs font-mono"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingBlock(false)}
                      className="px-2.5 py-1 rounded-lg text-[11px] bg-slate-200 dark:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAddBlock()}
                      className="px-3 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 text-white"
                    >
                      Insert Block
                    </button>
                  </div>
                </div>
              )}

              {/* Center Mode: Compare Original OCR vs Reconstructed */}
              {centerMode === 'compare' && activePage && (
                <div className="space-y-3 max-h-[520px] overflow-y-auto">
                  {selectedDoc?.layoutDifferences && selectedDoc.layoutDifferences.length > 0 && (
                    <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-3 text-[11px] text-amber-800 dark:text-amber-300">
                      <span className="font-bold">Layout Reconstruction Notes:</span>{' '}
                      {selectedDoc.layoutDifferences.join(' | ')}
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2">
                      <div className="font-sans text-[11px] font-bold uppercase text-slate-500">Original OCR Output</div>
                      {activePage.blocks.map((b) => (
                        <div key={b.id} className="border-b border-slate-200/60 dark:border-slate-700/60 pb-1.5 whitespace-pre-wrap">
                          {b.originalOcrText || '(Manually Added)'}
                        </div>
                      ))}
                    </div>
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-emerald-950/15 p-3 space-y-2">
                      <div className="font-sans text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">Reconstructed & Corrected</div>
                      {activePage.blocks.map((b) => (
                        <div key={b.id} className="border-b border-emerald-200/60 dark:border-emerald-800/40 pb-1.5 whitespace-pre-wrap">
                          {b.manualCorrection ?? b.text}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Center Mode: Interactive Blocks Editor */}
              {centerMode === 'editor' && (
                <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                  {filteredBlocks.map((block: DataEntryBlock) => {
                    const isActive = activeBlockId === block.id;
                    const needsReview =
                      block.status === 'requires_review' || block.status === 'uncertain' || block.status === 'unreadable';
                    return (
                      <div
                        key={block.id}
                        ref={(el) => {
                          blockRefs.current[block.id] = el;
                        }}
                        onClick={() => setActiveBlockId(block.id)}
                        className={`p-3 rounded-xl border transition cursor-pointer ${
                          isActive
                            ? 'ring-2 ring-blue-500 border-blue-400 bg-blue-50/30 dark:bg-blue-950/20'
                            : needsReview
                              ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50'
                              : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                              {block.type}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusBadgeClass(block.status)}`}>
                              {block.status.replace('_', ' ')}
                            </span>
                            <span className="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                              {(block.confidence * 100).toFixed(0)}%
                            </span>
                          </div>
                          {editingBlockId !== block.id ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingBlockId(block.id);
                                setEditTextValue(block.manualCorrection ?? block.text);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => void handleSaveCorrection(block.id)}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold flex items-center gap-1"
                              >
                                <Check className="h-3 w-3" /> Save
                              </button>
                              <button
                                type="button"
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
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setEditTextValue(e.target.value)}
                            className="w-full text-xs font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded-lg p-2 text-slate-900 dark:text-white"
                            rows={3}
                          />
                        ) : (
                          <p
                            className={`text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap ${
                              block.fontStyle?.bold ? 'font-bold' : ''
                            } ${block.fontStyle?.italic ? 'italic' : ''}`}
                          >
                            {block.manualCorrection ?? block.text}
                          </p>
                        )}

                        {block.uncertainWords && block.uncertainWords.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-amber-200 dark:border-amber-900/50 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3" /> Uncertain:
                            </span>
                            {block.uncertainWords.map((uw, idx) => (
                              <span key={idx} className="inline-flex items-center gap-1">
                                <span className="px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 rounded text-[10px] font-mono">
                                  {uw.word}
                                </span>
                                {(uw.suggestions || []).slice(0, 2).map((sugg, sIdx) => (
                                  <button
                                    key={sIdx}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const base = block.manualCorrection ?? block.text;
                                      const nextText = base.replace(uw.word, sugg);
                                      void handleSaveCorrection(block.id, nextText);
                                    }}
                                    className="px-1.5 py-0.5 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 rounded text-[10px] font-semibold"
                                    title="Apply suggested reading"
                                  >
                                    Use "{sugg}"
                                  </button>
                                ))}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {filteredBlocks.length === 0 && (
                    <div className="p-8 text-center text-xs text-slate-400">
                      {selectedDoc ? 'No blocks match the current filter.' : 'Upload a document or click Sample Batch to begin.'}
                    </div>
                  )}
                </div>
              )}

              {/* Detected Tables Preview & Inline Cell Editor */}
              {activePage?.tables && activePage.tables.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Reconstructed Tables ({activePage.tables.length})
                    </h4>
                  </div>

                  {activePage.tables.map((tbl: DataEntryTable) => {
                    const isEditingTbl = editingTableId === tbl.id;
                    return (
                      <div key={tbl.id} className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                        <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 border-b border-slate-200 dark:border-slate-700">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            {tbl.title || 'Extracted Table'} ({tbl.rows.length} rows)
                          </span>
                          {!isEditingTbl ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTableId(tbl.id);
                                setEditTableHeaders([...tbl.headers]);
                                setEditTableRows(tbl.rows.map((r) => [...r]));
                              }}
                              className="text-[11px] font-bold text-blue-600 hover:underline"
                            >
                              Edit Cells
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleSaveTableEdit()}
                                className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold"
                              >
                                Save Table
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTableId(null)}
                                className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px]"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              <tr>
                                {(isEditingTbl ? editTableHeaders : tbl.headers).map((h, i) => (
                                  <th key={i} className="p-2 font-bold border-b border-slate-200 dark:border-slate-700">
                                    {isEditingTbl ? (
                                      <input
                                        value={h}
                                        onChange={(e) => {
                                          const copy = [...editTableHeaders];
                                          copy[i] = e.target.value;
                                          setEditTableHeaders(copy);
                                        }}
                                        className="w-full min-w-[70px] rounded border border-blue-400 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px]"
                                      />
                                    ) : (
                                      h
                                    )}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {(isEditingTbl ? editTableRows : tbl.rows).map((row, rIdx) => (
                                <tr key={rIdx}>
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="p-1.5 text-slate-800 dark:text-slate-200">
                                      {isEditingTbl ? (
                                        <input
                                          value={cell}
                                          onChange={(e) => {
                                            const copy = editTableRows.map((r) => [...r]);
                                            copy[rIdx][cIdx] = e.target.value;
                                            setEditTableRows(copy);
                                          }}
                                          className="w-full min-w-[70px] rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[11px]"
                                        />
                                      ) : (
                                        cell
                                      )}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: Verification Status, Reprocess Controls & Authenticated Export Center */}
          <div className="lg:col-span-3 space-y-4">
            {/* Verification & Telemetry Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Verification & Telemetry</h3>
              {selectedDoc ? (
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status:</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadgeClass(selectedDoc.status)}`}>
                      {selectedDoc.status.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Doc Confidence:</span>
                    <span className="font-mono font-bold text-blue-600">{(selectedDoc.confidenceScore * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Quality Score:</span>
                    <span className="font-mono font-bold text-emerald-600">{(selectedDoc.qualityScore * 100).toFixed(0)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Uncertain Blocks:</span>
                    <span className="font-mono font-bold text-amber-600">{selectedDoc.uncertainBlocksCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tables Detected:</span>
                    <span className="font-mono font-bold">{selectedDoc.pages.reduce((a, p) => a + p.tables.length, 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Corrections Made:</span>
                    <span className="font-mono font-bold">{selectedDoc.correctionHistory?.length ?? 0}</span>
                  </div>

                  {settings.userDashboardConfig?.allowReprocess !== false && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-500">Reprocess from Source:</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => void handleReprocessDocument('high_accuracy')}
                          className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-bold disabled:opacity-50"
                        >
                          High Accuracy
                        </button>
                        <button
                          type="button"
                          disabled={processing}
                          onClick={() => void handleReprocessDocument('extreme_recovery')}
                          className="px-2 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold disabled:opacity-50"
                        >
                          Extreme Recovery
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No active document selected.</p>
              )}
            </div>

            {/* Export Center (Authenticated API Fetch Downloads) */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Download className="h-4 w-4 text-blue-600" /> Export Center
              </h3>
              <p className="text-[11px] text-slate-500">Download reconstructed content with verified edits.</p>

              {selectedDoc ? (
                <div className="space-y-2">
                  {(
                    [
                      { key: 'txt', label: 'Clean TXT Transcript', icon: FileText, color: 'text-blue-500' },
                      { key: 'json', label: 'Structured JSON', icon: FileCode, color: 'text-amber-500' },
                      { key: 'docx', label: 'Editable Word (.docx)', icon: FileText, color: 'text-indigo-500' },
                      { key: 'xlsx', label: 'Excel Workbook (.xlsx)', icon: FileSpreadsheet, color: 'text-emerald-500' },
                      { key: 'pdf', label: 'Searchable PDF', icon: FileText, color: 'text-red-500' },
                    ] as const
                  ).map((fmt) => {
                    const Icon = fmt.icon;
                    const isAllowed = enabledExports[fmt.key] !== false;
                    return (
                      <button
                        key={fmt.key}
                        type="button"
                        disabled={!isAllowed || downloadingFmt !== null}
                        onClick={() => void handleAuthenticatedDownload(fmt.key)}
                        className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition text-xs font-bold text-slate-800 dark:text-slate-200 disabled:opacity-40"
                      >
                        <span className="flex items-center gap-2">
                          <Icon className={`h-4 w-4 ${fmt.color}`} />
                          <span>{fmt.label}</span>
                        </span>
                        {downloadingFmt === fmt.key ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                        ) : (
                          <Download className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </button>
                    );
                  })}

                  {enabledExports.zip !== false && (
                    <button
                      type="button"
                      disabled={downloadingFmt !== null}
                      onClick={() => void handleAuthenticatedDownload('zip')}
                      className="w-full flex items-center justify-center gap-2 p-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-md transition text-xs font-bold mt-1 disabled:opacity-50"
                    >
                      {downloadingFmt === 'zip' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <FileArchive className="h-4 w-4" />
                      )}
                      <span>Download All Formats (.ZIP)</span>
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center py-4">Select a document to enable exports.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
