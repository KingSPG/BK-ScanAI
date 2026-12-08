import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Response } from 'express';
import * as XLSX from 'xlsx';
import { PNG } from 'pngjs';
import type { DocumentRecord, DocumentType, ProcessingHistoryEvent } from '../types.ts';
import {
  buildDeterministicSpreadsheetExtraction,
  extractStructuredDataWithAI,
  generateDocumentEmbedding,
} from './aiExtractor.ts';
import {
  createNotification,
  getDocumentById,
  getDocumentByIdAdmin,
  getExistingInvoiceSignatures,
  getPlatformConfig,
  getSettings,
  insertDocument,
  listQueueDocumentsAdmin,
  updateDocument,
  UPLOAD_ROOT_DIR,
} from './db.ts';
import { parseDocumentBuffer } from './parsers.ts';
import { validateExtractedInvoice } from './validator.ts';

const sseClientsByUser = new Map<string, Set<Response>>();

export function registerSseClient(userUid: string, res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  let clients = sseClientsByUser.get(userUid);
  if (!clients) {
    clients = new Set();
    sseClientsByUser.set(userUid, clients);
  }
  clients.add(res);
  res.on('close', () => {
    clients?.delete(res);
    if (clients && clients.size === 0) {
      sseClientsByUser.delete(userUid);
    }
  });
}

export function broadcastEvent(userUid: string, event: string, payload: unknown): void {
  const clients = sseClientsByUser.get(userUid);
  if (!clients) return;
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    try {
      client.write(data);
    } catch {
      clients.delete(client);
    }
  }
}

interface JobQueueItem {
  documentId: string;
  userUid: string;
  buffer: Buffer;
  filename: string;
  fileType: DocumentType;
}

const pendingQueue: JobQueueItem[] = [];
const cancelledDocIds = new Set<string>();
let activeWorkers = 0;

function appendHistory(
  history: ProcessingHistoryEvent[],
  stage: string,
  status: ProcessingHistoryEvent['status'],
  message: string,
  durationMs?: number
): ProcessingHistoryEvent[] {
  return [
    ...history,
    {
      timestamp: new Date().toISOString(),
      stage,
      status,
      message,
      durationMs,
    },
  ];
}

async function processSingleJob(job: JobQueueItem): Promise<void> {
  const startTime = Date.now();
  const [settings, platformConfig, doc] = await Promise.all([
    getSettings(job.userUid),
    getPlatformConfig(),
    getDocumentById(job.documentId, job.userUid),
  ]);
  if (!doc) return;

  let history: ProcessingHistoryEvent[] = [...doc.processingHistory];

  const isCancelled = () => cancelledDocIds.has(job.documentId);

  const emitProgress = async (
    status: DocumentRecord['status'],
    progressPercent: number,
    currentStage: string,
    patch?: Partial<DocumentRecord>
  ) => {
    if (isCancelled() && status !== 'cancelled') return;
    const updated = await updateDocument(job.documentId, job.userUid, {
      status,
      progressPercent,
      currentStage,
      processingHistory: history,
      ...patch,
    });
    if (updated) {
      broadcastEvent(job.userUid, 'document:progress', updated);
    }
  };

  if (isCancelled()) {
    cancelledDocIds.delete(job.documentId);
    return;
  }

  try {
    const parseStart = Date.now();
    history = appendHistory(
      history,
      'Document Parsing',
      'info',
      `Starting ${job.fileType} parser for ${job.filename}`
    );
    await emitProgress('parsing', 20, 'Document Parsing');

    const parsed = await parseDocumentBuffer(job.buffer, job.filename, job.fileType, {
      maxPagesPerChunk:
        platformConfig.documentProcessing.maxPagesPerChunk || settings.maxPagesPerChunk,
      processingPolicy: platformConfig.documentProcessing,
      ocrConfig: platformConfig.ocr,
      spreadsheetConfig: platformConfig.spreadsheet,
      onProgress: (pct, msg) => {
        void emitProgress('parsing', pct, msg);
      },
    });

    if (isCancelled()) {
      cancelledDocIds.delete(job.documentId);
      return;
    }

    const parseDuration = Date.now() - parseStart;
    history = appendHistory(
      history,
      'Document Parsing',
      'success',
      `Parsed ${parsed.pageCount} page(s)${parsed.sheetCount ? `, ${parsed.sheetCount} sheet(s)` : ''}`,
      parseDuration
    );

    const previewUrl = parsed.previewImageBase64 ?? null;

    const extractStart = Date.now();
    history = appendHistory(
      history,
      'OCR & Data Extraction',
      'info',
      parsed.needsOcr
        ? `Invoking AI multimodal OCR (${platformConfig.ocr.defaultEngine}) & structured extraction`
        : 'Extracting structured financial fields with configured AI engine'
    );
    await emitProgress('extracting', 55, 'OCR & Data Extraction', {
      pageCount: parsed.pageCount,
      sheetCount: parsed.sheetCount,
      needsOcr: parsed.needsOcr,
      imageQualityScore: parsed.imageQualityScore,
      fileHash: parsed.fileHash,
      previewImageUrl: previewUrl,
      extractedText: parsed.extractedText,
      spreadsheetRows: parsed.spreadsheetRows,
    });

    const uploadModelOverride = platformConfig.dashboard.modules.upload.aiModelOverride ?? null;
    const aiRes = await extractStructuredDataWithAI(parsed, job.filename, {
      userUid: job.userUid,
      documentId: job.documentId,
      modelOverride: uploadModelOverride,
    });

    if (isCancelled()) {
      cancelledDocIds.delete(job.documentId);
      return;
    }

    const extracted = aiRes.extracted;
    const finalTranscript = aiRes.ocrTranscript || parsed.extractedText;

    if (parsed.spreadsheetRows.length > 0 && extracted.lineItems.length === 0) {
      const det = buildDeterministicSpreadsheetExtraction(parsed.spreadsheetRows, job.filename);
      if (det) extracted.lineItems = det.lineItems;
    }

    const extractDuration = Date.now() - extractStart;
    const providerTag = aiRes.providerUsed
      ? ` via ${aiRes.providerUsed}${aiRes.failoverTriggered ? ' (failover)' : ''}`
      : '';
    history = appendHistory(
      history,
      'OCR & Data Extraction',
      'success',
      `Extracted ${extracted.lineItems.length} line item(s) (confidence ${Math.round(extracted.extractionConfidence * 100)}%)${providerTag}`,
      extractDuration
    );

    const valStart = Date.now();
    await emitProgress('validating', 82, 'Validation & Verification', {
      extractedText: finalTranscript,
      extractedData: extracted,
      ocrConfidence: extracted.extractionConfidence,
    });

    const existingSigs = await getExistingInvoiceSignatures(job.userUid);
    const effectiveSettings = {
      ...settings,
      ocrConfidenceThreshold:
        platformConfig.documentProcessing.ocrConfidenceThreshold || settings.ocrConfidenceThreshold,
      mathTolerance: platformConfig.documentProcessing.mathTolerance ?? settings.mathTolerance,
      autoFlagDuplicates: platformConfig.documentProcessing.autoFlagDuplicates,
    };

    const validation = validateExtractedInvoice(extracted, {
      documentId: job.documentId,
      fileHash: parsed.fileHash,
      ocrConfidence: extracted.extractionConfidence,
      imageQualityScore: parsed.imageQualityScore,
      qualityWarnings: parsed.qualityWarnings,
      existingDocuments: existingSigs,
      settings: effectiveSettings,
      validationConfig: platformConfig.validationConfig,
    });

    const valDuration = Date.now() - valStart;
    history = appendHistory(
      history,
      'Validation & Verification',
      validation.requiresReview ? 'warning' : 'success',
      validation.requiresReview
        ? `Flagged ${validation.issues.length} issue(s) for manual review`
        : 'All validation rules passed',
      valDuration
    );

    if (isCancelled()) {
      cancelledDocIds.delete(job.documentId);
      return;
    }

    await emitProgress('validating', 92, 'Saving Record');
    const embedInput = [
      job.filename,
      extracted.invoiceNumber ?? '',
      extracted.supplierName ?? '',
      extracted.customerName ?? '',
      extracted.currency ?? '',
      extracted.total !== null ? String(extracted.total) : '',
      finalTranscript,
    ]
      .filter(Boolean)
      .join(' ');
    const embedding = await generateDocumentEmbedding(embedInput);

    const totalMs = Date.now() - startTime;
    const autoApprove = platformConfig.documentProcessing.autoApproveCleanDocs;
    const finalStatus: DocumentRecord['status'] = validation.requiresReview
      ? 'needs_review'
      : 'completed';
    history = appendHistory(
      history,
      'Saved',
      'success',
      `Indexed and persisted in ${(totalMs / 1000).toFixed(2)}s${autoApprove && !validation.requiresReview ? ' (auto-approved)' : ''}`,
      totalMs
    );

    const finalDoc = await updateDocument(job.documentId, job.userUid, {
      status: finalStatus,
      progressPercent: 100,
      currentStage: validation.requiresReview ? 'Requires Manual Review' : 'Completed',
      extractedText: finalTranscript,
      extractedData: extracted,
      spreadsheetRows: parsed.spreadsheetRows,
      validationErrors: validation.issues,
      processingHistory: history,
      processingTimeMs: totalMs,
      ocrConfidence: extracted.extractionConfidence,
      imageQualityScore: parsed.imageQualityScore,
      isDuplicateOf: validation.isDuplicateOf,
      needsOcr: parsed.needsOcr,
      errorMessage: null,
      fileHash: parsed.fileHash,
      previewImageUrl: previewUrl,
      embedding,
    });

    if (finalDoc) {
      broadcastEvent(job.userUid, 'document:completed', finalDoc);
    }
  } catch (err) {
    if (isCancelled()) {
      cancelledDocIds.delete(job.documentId);
      return;
    }
    const errMsg = err instanceof Error ? err.message : 'Unexpected document processing error';
    const totalMs = Date.now() - startTime;
    history = appendHistory(history, 'Processing Failed', 'error', errMsg, totalMs);
    const failedDoc = await updateDocument(job.documentId, job.userUid, {
      status: 'failed',
      progressPercent: 100,
      currentStage: 'Failed',
      processingHistory: history,
      processingTimeMs: totalMs,
      errorMessage: errMsg,
    }).catch(() => null);

    if (platformConfig.notificationTemplates.failedDocAlertEnabled) {
      await createNotification({
        targetUid: job.userUid,
        title: `Document Processing Failed: ${job.filename}`,
        message: errMsg,
        type: 'alert',
      }).catch(() => undefined);
    }

    if (failedDoc) {
      broadcastEvent(job.userUid, 'document:failed', failedDoc);
    }
  } finally {
    cancelledDocIds.delete(job.documentId);
  }
}

async function drainQueue(): Promise<void> {
  let maxConcurrency = 2;
  try {
    const cfg = await getPlatformConfig();
    maxConcurrency = Math.max(
      1,
      Math.min(8, cfg.queueConfig.workerConcurrency || cfg.documentProcessing.batchConcurrency || 2)
    );
  } catch {
    maxConcurrency = 2;
  }

  while (activeWorkers < maxConcurrency && pendingQueue.length > 0) {
    const job = pendingQueue.shift();
    if (!job) break;
    activeWorkers++;
    processSingleJob(job)
      .catch(() => {
        // Handled inside processSingleJob
      })
      .finally(() => {
        activeWorkers--;
        void drainQueue();
      });
  }
}

export async function enqueueUploadedFile(
  buffer: Buffer,
  filename: string,
  fileType: DocumentType,
  userUid: string
): Promise<DocumentRecord> {
  const id = `doc-${crypto.randomUUID().slice(0, 8)}`;
  const safeName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = path.resolve(UPLOAD_ROOT_DIR, `${id}-${safeName}`);
  if (!storagePath.startsWith(UPLOAD_ROOT_DIR + path.sep)) {
    throw new Error('Invalid upload storage path.');
  }
  fs.writeFileSync(storagePath, buffer);

  const now = new Date().toISOString();
  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

  const record: DocumentRecord = {
    id,
    filename: path.basename(filename),
    fileType,
    fileSizeBytes: buffer.length,
    pageCount: 1,
    sheetCount: 0,
    status: 'queued',
    progressPercent: 5,
    currentStage: 'Queued',
    extractedText: '',
    extractedData: null,
    spreadsheetRows: [],
    validationErrors: [],
    processingHistory: [
      {
        timestamp: now,
        stage: 'Queued',
        status: 'info',
        message: `Uploaded ${path.basename(filename)} (${(buffer.length / 1024).toFixed(1)} KB)`,
      },
    ],
    processingTimeMs: null,
    ocrConfidence: null,
    imageQualityScore: null,
    isDuplicateOf: null,
    needsOcr: ['JPG', 'PNG', 'TIFF'].includes(fileType),
    errorMessage: null,
    fileHash,
    previewImageUrl: null,
    createdAt: now,
    updatedAt: now,
  };

  await insertDocument({ ...record, storagePath }, userUid);
  broadcastEvent(userUid, 'document:queued', record);

  pendingQueue.push({
    documentId: id,
    userUid,
    buffer,
    filename: record.filename,
    fileType,
  });
  setImmediate(() => {
    void drainQueue();
  });

  return record;
}

export async function reprocessExistingDocument(
  id: string,
  userUid: string
): Promise<DocumentRecord> {
  const existing = await getDocumentById(id, userUid);
  if (!existing) {
    throw new Error(`Document "${id}" not found.`);
  }
  if (!existing.storagePath || !fs.existsSync(existing.storagePath)) {
    throw new Error(
      `Original file binary for "${existing.filename}" is unavailable for reprocessing (seeded sample or deleted).`
    );
  }

  cancelledDocIds.delete(id);
  const buffer = fs.readFileSync(existing.storagePath);
  const history = appendHistory(
    existing.processingHistory,
    'Reprocess Queued',
    'info',
    'Re-queued for full parsing, AI extraction, and validation'
  );

  const updated = await updateDocument(id, userUid, {
    status: 'queued',
    progressPercent: 5,
    currentStage: 'Queued for Reprocess',
    errorMessage: null,
    processingHistory: history,
  });
  if (!updated) throw new Error('Failed to update document status');

  broadcastEvent(userUid, 'document:queued', updated);
  pendingQueue.push({
    documentId: id,
    userUid,
    buffer,
    filename: existing.filename,
    fileType: existing.fileType,
  });
  setImmediate(() => {
    void drainQueue();
  });

  return updated;
}

export async function getLiveQueueStatusAdmin() {
  const [docs, cfg] = await Promise.all([listQueueDocumentsAdmin(120), getPlatformConfig()]);
  return {
    activeWorkers,
    pendingInMemory: pendingQueue.length,
    workerConcurrency: cfg.queueConfig.workerConcurrency,
    maxRetries: cfg.queueConfig.maxRetries,
    jobTimeoutMs: cfg.queueConfig.jobTimeoutMs,
    counts: {
      queued: docs.filter((d) => d.status === 'queued').length,
      processing: docs.filter((d) => ['parsing', 'extracting', 'validating'].includes(d.status)).length,
      completed: docs.filter((d) => d.status === 'completed').length,
      needsReview: docs.filter((d) => d.status === 'needs_review').length,
      failed: docs.filter((d) => d.status === 'failed').length,
      cancelled: docs.filter((d) => d.status === 'cancelled').length,
    },
    jobs: docs.map((d) => ({
      id: d.id,
      userUid: d.userUid,
      filename: d.filename,
      fileType: d.fileType,
      status: d.status,
      progressPercent: d.progressPercent,
      currentStage: d.currentStage,
      errorMessage: d.errorMessage,
      priority: d.priority,
      retryCount: d.retryCount,
      updatedAt: d.updatedAt,
      createdAt: d.createdAt,
    })),
  };
}

export async function cancelQueueJobAdmin(docId: string): Promise<DocumentRecord | null> {
  const existing = await getDocumentByIdAdmin(docId);
  if (!existing) return null;
  cancelledDocIds.add(docId);
  const idx = pendingQueue.findIndex((j) => j.documentId === docId);
  if (idx >= 0) pendingQueue.splice(idx, 1);

  const history = appendHistory(
    existing.processingHistory,
    'Cancelled by Admin',
    'warning',
    'Processing job cancelled from Workshop Queue Monitor'
  );
  const updated = await updateDocument(docId, existing.userUid, {
    status: 'cancelled',
    currentStage: 'Cancelled',
    processingHistory: history,
    errorMessage: 'Cancelled by administrator',
  });
  if (updated) broadcastEvent(existing.userUid, 'document:failed', updated);
  return updated;
}

export async function retryQueueJobAdmin(docId: string): Promise<DocumentRecord> {
  const existing = await getDocumentByIdAdmin(docId);
  if (!existing) throw new Error(`Document "${docId}" not found.`);
  return reprocessExistingDocument(existing.id, existing.userUid);
}

export async function retryAllFailedJobsAdmin(): Promise<{ retried: number; skipped: number }> {
  const docs = await listQueueDocumentsAdmin(200);
  const targets = docs.filter((d) => d.status === 'failed' || d.status === 'cancelled');
  let retried = 0;
  let skipped = 0;
  for (const d of targets) {
    try {
      await retryQueueJobAdmin(d.id);
      retried++;
    } catch {
      skipped++;
    }
  }
  return { retried, skipped };
}

export function buildRealSampleFilesForLiveIngestion(): Array<{
  filename: string;
  fileType: DocumentType;
  buffer: Buffer;
}> {
  const invText =
    'BT /F1 12 Tf 50 750 Td (INVOICE: SLX-7721) Tj 0 -20 Td (Date: 2025-12-07) Tj 0 -20 Td (Supplier: Solarix Cloud Systems) Tj 0 -20 Td (Customer: XYZ Limited) Tj 0 -20 Td (Item: GPU Cluster Node x2 @ 600.00 = 1200.00) Tj 0 -20 Td (Subtotal: 1200.00) Tj 0 -20 Td (Tax: 120.00) Tj 0 -20 Td (Total: 1320.00 USD) Tj ET';
  const pdfObjects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(invText)} >> stream\n${invText}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of pdfObjects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${pdfObjects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= pdfObjects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${pdfObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet([
    {
      InvoiceNo: 'SLX-7721',
      Date: '2025-12-07',
      Supplier: 'Solarix Cloud Systems',
      Customer: 'XYZ Limited',
      Subtotal: 1200,
      Tax: 96,
      Total: 1296,
      Currency: 'USD',
    },
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Reconciliation');
  const xlsxBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

  const png = new PNG({ width: 320, height: 120 });
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const idx = (png.width * y + x) << 2;
      png.data[idx] = 245;
      png.data[idx + 1] = 247;
      png.data[idx + 2] = 250;
      png.data[idx + 3] = 255;
    }
  }
  const pngBuffer = PNG.sync.write(png);

  const corruptBuffer = Buffer.from('NOT_A_VALID_PDF_STREAM_CORRUPTED_BYTES', 'utf8');

  return [
    { filename: 'Solarix_Invoice_SLX7721.pdf', fileType: 'PDF', buffer: Buffer.from(pdf, 'utf8') },
    { filename: 'Solarix_Ledger_Check.xlsx', fileType: 'XLSX', buffer: xlsxBuffer },
    { filename: 'Low_Quality_Scan_Test.png', fileType: 'PNG', buffer: pngBuffer },
    { filename: 'Corrupted_Archive_Sample.pdf', fileType: 'PDF', buffer: corruptBuffer },
  ];
}
