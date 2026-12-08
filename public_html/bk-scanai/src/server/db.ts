import fs from 'node:fs';
import path from 'node:path';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import {
  appSettings,
  crossVerifications,
  documents,
  evaluationRuns,
} from '../../../../src/db/schema.ts';
import type {
  CrossVerificationResult,
  DashboardMetrics,
  DocumentRecord,
  EvaluationReport,
  ExtractedInvoice,
  ProcessingHistoryEvent,
  SpreadsheetRowRecord,
  SystemSettings,
  ValidationIssue,
} from '../types.ts';
import { computeLocalTrigramVector } from './aiExtractor.ts';
import { validateExtractedInvoice } from './validator.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const UPLOAD_ROOT_DIR = UPLOADS_DIR;

export const DEFAULT_SETTINGS: SystemSettings = {
  ocrConfidenceThreshold: 0.78,
  mathTolerance: 0.02,
  autoFlagDuplicates: true,
  batchConcurrency: 2,
  maxPagesPerChunk: 25,
  semanticWeight: 0.45,
};

type DocumentRow = typeof documents.$inferSelect;

function rowToDocumentRecord(row: DocumentRow): DocumentRecord {
  return {
    id: row.id,
    filename: row.filename,
    fileType: row.fileType as DocumentRecord['fileType'],
    fileSizeBytes: row.fileSizeBytes,
    pageCount: row.pageCount,
    sheetCount: row.sheetCount,
    status: row.status as DocumentRecord['status'],
    progressPercent: row.progressPercent,
    currentStage: row.currentStage,
    extractedText: row.extractedText,
    extractedData: row.extractedJson ?? null,
    spreadsheetRows: Array.isArray(row.spreadsheetRowsJson) ? row.spreadsheetRowsJson : [],
    validationErrors: Array.isArray(row.validationErrorsJson) ? row.validationErrorsJson : [],
    processingHistory: Array.isArray(row.processingHistoryJson) ? row.processingHistoryJson : [],
    processingTimeMs: row.processingTimeMs ?? null,
    ocrConfidence: row.ocrConfidence ?? null,
    imageQualityScore: row.imageQualityScore ?? null,
    isDuplicateOf: row.isDuplicateOf ?? null,
    needsOcr: Boolean(row.needsOcr),
    errorMessage: row.errorMessage ?? null,
    fileHash: row.fileHash,
    previewImageUrl: row.previewImageUrl ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function settingsKey(userUid?: string): string {
  return userUid ? `system_settings:${userUid}` : 'system_settings';
}

export async function getSettings(userUid?: string): Promise<SystemSettings> {
  const key = settingsKey(userUid);
  try {
    const rows = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .limit(1);
    if (!rows[0]) {
      return DEFAULT_SETTINGS;
    }
    return { ...DEFAULT_SETTINGS, ...rows[0].valueJson };
  } catch (error) {
    console.error('Database query failed (getSettings):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveSettings(
  settings: SystemSettings,
  userUid?: string
): Promise<SystemSettings> {
  const key = settingsKey(userUid);
  try {
    await db
      .insert(appSettings)
      .values({ key, valueJson: settings })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { valueJson: settings },
      });
    return settings;
  } catch (error) {
    console.error('Database query failed (saveSettings):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function insertDocument(
  doc: DocumentRecord & { storagePath?: string | null; embedding?: number[] | null },
  userUid: string
): Promise<void> {
  try {
    await db.insert(documents).values({
      id: doc.id,
      userUid,
      filename: doc.filename,
      fileType: doc.fileType,
      fileSizeBytes: doc.fileSizeBytes,
      pageCount: doc.pageCount,
      sheetCount: doc.sheetCount,
      status: doc.status,
      progressPercent: doc.progressPercent,
      currentStage: doc.currentStage,
      extractedText: doc.extractedText,
      extractedJson: doc.extractedData,
      spreadsheetRowsJson: doc.spreadsheetRows ?? [],
      validationErrorsJson: doc.validationErrors ?? [],
      processingHistoryJson: doc.processingHistory ?? [],
      processingTimeMs: doc.processingTimeMs,
      ocrConfidence: doc.ocrConfidence,
      imageQualityScore: doc.imageQualityScore,
      isDuplicateOf: doc.isDuplicateOf,
      needsOcr: Boolean(doc.needsOcr),
      errorMessage: doc.errorMessage,
      fileHash: doc.fileHash,
      storagePath: doc.storagePath ?? null,
      previewImageUrl: doc.previewImageUrl ?? null,
      embeddingJson: doc.embedding ?? null,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    });
  } catch (error) {
    console.error('Database query failed (insertDocument):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateDocument(
  id: string,
  userUid: string,
  patch: Partial<DocumentRecord> & { storagePath?: string | null; embedding?: number[] | null }
): Promise<DocumentRecord | null> {
  try {
    const rows = await db
      .select()
      .from(documents)
      .where(and(eq(documents.id, id), eq(documents.userUid, userUid)))
      .limit(1);

    const existingRow = rows[0];
    if (!existingRow) return null;

    const existing = rowToDocumentRecord(existingRow);
    const updatedAt = new Date().toISOString();
    const merged: DocumentRecord = {
      ...existing,
      ...patch,
      updatedAt,
    };

    const nextEmbedding =
      patch.embedding !== undefined ? patch.embedding : existingRow.embeddingJson;
    const nextStoragePath =
      patch.storagePath !== undefined ? patch.storagePath : existingRow.storagePath;

    await db
      .update(documents)
      .set({
        filename: merged.filename,
        fileType: merged.fileType,
        fileSizeBytes: merged.fileSizeBytes,
        pageCount: merged.pageCount,
        sheetCount: merged.sheetCount,
        status: merged.status,
        progressPercent: merged.progressPercent,
        currentStage: merged.currentStage,
        extractedText: merged.extractedText,
        extractedJson: merged.extractedData,
        spreadsheetRowsJson: merged.spreadsheetRows ?? [],
        validationErrorsJson: merged.validationErrors ?? [],
        processingHistoryJson: merged.processingHistory ?? [],
        processingTimeMs: merged.processingTimeMs,
        ocrConfidence: merged.ocrConfidence,
        imageQualityScore: merged.imageQualityScore,
        isDuplicateOf: merged.isDuplicateOf,
        needsOcr: Boolean(merged.needsOcr),
        errorMessage: merged.errorMessage,
        fileHash: merged.fileHash,
        storagePath: nextStoragePath,
        previewImageUrl: merged.previewImageUrl ?? null,
        embeddingJson: nextEmbedding,
        updatedAt: merged.updatedAt,
      })
      .where(and(eq(documents.id, id), eq(documents.userUid, userUid)));

    return merged;
  } catch (error) {
    console.error('Database query failed (updateDocument):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getDocumentById(
  id: string,
  userUid: string
): Promise<(DocumentRecord & { storagePath: string | null; embedding: number[] | null }) | null> {
  try {
    const rows = await db
      .select()
      .from(documents)
      .where(and(eq(documents.id, id), eq(documents.userUid, userUid)))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      ...rowToDocumentRecord(row),
      storagePath: row.storagePath ?? null,
      embedding: row.embeddingJson ?? null,
    };
  } catch (error) {
    console.error('Database query failed (getDocumentById):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listDocuments(
  userUid: string,
  filters?: {
    status?: string;
    fileType?: string;
    limit?: number;
  }
): Promise<DocumentRecord[]> {
  try {
    const conditions = [eq(documents.userUid, userUid)];
    if (filters?.status && filters.status !== 'all') {
      conditions.push(eq(documents.status, filters.status));
    }
    if (filters?.fileType && filters.fileType !== 'all') {
      conditions.push(eq(documents.fileType, filters.fileType));
    }

    const baseQuery = db
      .select()
      .from(documents)
      .where(and(...conditions))
      .orderBy(desc(documents.createdAt));

    const rows = filters?.limit
      ? await baseQuery.limit(Math.max(1, Math.min(500, Math.floor(filters.limit))))
      : await baseQuery;

    return rows.map(rowToDocumentRecord);
  } catch (error) {
    console.error('Database query failed (listDocuments):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listDocumentsWithEmbeddings(
  userUid: string
): Promise<Array<{ doc: DocumentRecord; embedding: number[] | null }>> {
  try {
    const rows = await db
      .select()
      .from(documents)
      .where(eq(documents.userUid, userUid))
      .orderBy(desc(documents.createdAt));
    return rows.map((r) => ({
      doc: rowToDocumentRecord(r),
      embedding: r.embeddingJson ?? null,
    }));
  } catch (error) {
    console.error('Database query failed (listDocumentsWithEmbeddings):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getExistingInvoiceSignatures(userUid: string): Promise<
  Array<{
    id: string;
    filename: string;
    fileHash: string;
    invoiceNumber: string | null;
    supplierName: string | null;
  }>
> {
  try {
    const rows = await db
      .select({
        id: documents.id,
        filename: documents.filename,
        fileHash: documents.fileHash,
        extractedJson: documents.extractedJson,
      })
      .from(documents)
      .where(eq(documents.userUid, userUid));

    return rows.map((r) => ({
      id: r.id,
      filename: r.filename,
      fileHash: r.fileHash,
      invoiceNumber: r.extractedJson?.invoiceNumber ?? null,
      supplierName: r.extractedJson?.supplierName ?? null,
    }));
  } catch (error) {
    console.error('Database query failed (getExistingInvoiceSignatures):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteDocument(id: string, userUid: string): Promise<boolean> {
  try {
    const doc = await getDocumentById(id, userUid);
    if (!doc) return false;
    if (doc.storagePath) {
      const resolved = path.resolve(doc.storagePath);
      if (resolved.startsWith(UPLOAD_ROOT_DIR + path.sep) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    }
    const deleted = await db
      .delete(documents)
      .where(and(eq(documents.id, id), eq(documents.userUid, userUid)))
      .returning({ id: documents.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database query failed (deleteDocument):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveCrossVerification(
  result: CrossVerificationResult,
  userUid: string
): Promise<void> {
  try {
    await db.insert(crossVerifications).values({
      id: result.id,
      userUid,
      mode: result.mode,
      docAId: result.docAId,
      docBId: result.docBId,
      resultJson: result,
      createdAt: result.createdAt,
    });
  } catch (error) {
    console.error('Database query failed (saveCrossVerification):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listCrossVerifications(
  userUid: string,
  limit = 20
): Promise<CrossVerificationResult[]> {
  try {
    const rows = await db
      .select({ resultJson: crossVerifications.resultJson })
      .from(crossVerifications)
      .where(eq(crossVerifications.userUid, userUid))
      .orderBy(desc(crossVerifications.createdAt))
      .limit(limit);
    return rows.map((r) => r.resultJson);
  } catch (error) {
    console.error('Database query failed (listCrossVerifications):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveEvaluationReport(
  report: EvaluationReport,
  userUid: string
): Promise<void> {
  try {
    await db.insert(evaluationRuns).values({
      id: report.id,
      userUid,
      reportJson: report,
      createdAt: report.runAt,
    });
  } catch (error) {
    console.error('Database query failed (saveEvaluationReport):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getLatestEvaluationReport(
  userUid: string
): Promise<EvaluationReport | null> {
  try {
    const rows = await db
      .select({ reportJson: evaluationRuns.reportJson })
      .from(evaluationRuns)
      .where(eq(evaluationRuns.userUid, userUid))
      .orderBy(desc(evaluationRuns.createdAt))
      .limit(1);
    return rows[0]?.reportJson ?? null;
  } catch (error) {
    console.error('Database query failed (getLatestEvaluationReport):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getDashboardMetrics(userUid: string): Promise<DashboardMetrics> {
  const docs = await listDocuments(userUid);
  const totalDocuments = docs.length;
  const totalPagesProcessed = docs.reduce((s, d) => s + (d.pageCount || 1), 0);
  const completedCount = docs.filter((d) => d.status === 'completed').length;
  const needsReviewCount = docs.filter((d) => d.status === 'needs_review').length;
  const failedCount = docs.filter((d) => d.status === 'failed').length;
  const processingCount = docs.filter((d) =>
    ['queued', 'parsing', 'extracting', 'validating'].includes(d.status)
  ).length;

  const finishedCount = completedCount + needsReviewCount + failedCount;
  const successRate =
    finishedCount > 0
      ? Number((((completedCount + needsReviewCount) / finishedCount) * 100).toFixed(1))
      : 100;
  const requiresReviewRate =
    totalDocuments > 0 ? Number(((needsReviewCount / totalDocuments) * 100).toFixed(1)) : 0;

  const timedDocs = docs.filter(
    (d) => typeof d.processingTimeMs === 'number' && d.processingTimeMs > 0
  );
  const avgProcessingTimeMs =
    timedDocs.length > 0
      ? Math.round(
          timedDocs.reduce((s, d) => s + (d.processingTimeMs ?? 0), 0) / timedDocs.length
        )
      : 0;

  const bucketCounts: Record<string, number> = {
    PDF: 0,
    Images: 0,
    Excel: 0,
    CSV: 0,
  };
  for (const d of docs) {
    if (d.fileType === 'PDF') bucketCounts.PDF++;
    else if (['JPG', 'PNG', 'TIFF'].includes(d.fileType)) bucketCounts.Images++;
    else if (['XLSX', 'XLS'].includes(d.fileType)) bucketCounts.Excel++;
    else if (d.fileType === 'CSV') bucketCounts.CSV++;
  }

  const typeBreakdown = Object.entries(bucketCounts).map(([type, count]) => ({
    type,
    count,
    percentage: totalDocuments > 0 ? Math.round((count / totalDocuments) * 100) : 0,
  }));

  const byDay = new Map<
    string,
    { count: number; reviewCount: number; totalMs: number; timed: number }
  >();
  const sortedAsc = [...docs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const d of sortedAsc) {
    const label = d.createdAt.slice(5, 10);
    const curr = byDay.get(label) ?? { count: 0, reviewCount: 0, totalMs: 0, timed: 0 };
    curr.count++;
    if (d.status === 'needs_review' || d.status === 'failed') curr.reviewCount++;
    if (d.processingTimeMs) {
      curr.totalMs += d.processingTimeMs;
      curr.timed++;
    }
    byDay.set(label, curr);
  }

  const trendSeries = Array.from(byDay.entries()).map(([label, v]) => ({
    label,
    count: v.count,
    reviewCount: v.reviewCount,
    avgMs: v.timed > 0 ? Math.round(v.totalMs / v.timed) : 0,
  }));

  return {
    totalDocuments,
    totalPagesProcessed,
    completedCount,
    needsReviewCount,
    failedCount,
    processingCount,
    successRate,
    requiresReviewRate,
    avgProcessingTimeMs,
    typeBreakdown,
    trendSeries,
  };
}

const seededUsersInMemory = new Set<string>();

/**
 * Lazily seeds starter documents for a newly signed-in user when their PostgreSQL workspace is empty.
 * Never called at module load time so startup never runs eager DB probes.
 */
export async function ensureUserDocumentsSeeded(userUid: string): Promise<void> {
  if (seededUsersInMemory.has(userUid)) return;
  try {
    const existing = await db
      .select({ id: documents.id })
      .from(documents)
      .where(eq(documents.userUid, userUid))
      .limit(1);

    if (existing.length > 0) {
      seededUsersInMemory.add(userUid);
      return;
    }

    const settings = await getSettings(userUid);
    const now = Date.now();
    const uidPrefix = userUid.slice(0, 8);

    const samples: Array<{
      id: string;
      daysAgo: number;
      filename: string;
      fileType: DocumentRecord['fileType'];
      fileSizeBytes: number;
      pageCount: number;
      sheetCount: number;
      processingTimeMs: number;
      ocrConfidence: number;
      imageQualityScore: number | null;
      needsOcr: boolean;
      extractedText: string;
      extractedData: ExtractedInvoice;
      spreadsheetRows: SpreadsheetRowRecord[];
    }> = [
      {
        id: `${uidPrefix}-inv-2025-001`,
        daysAgo: 5,
        filename: 'Invoice_2025_001.pdf',
        fileType: 'PDF',
        fileSizeBytes: 248320,
        pageCount: 2,
        sheetCount: 0,
        processingTimeMs: 1840,
        ocrConfidence: 0.98,
        imageQualityScore: 0.98,
        needsOcr: false,
        extractedText:
          'INVOICE\nInvoice No: INV-2025-001\nDate: 2025-12-01\nSupplier: ABC Corporation\nCustomer: XYZ Limited\nLine Items:\n1. Enterprise Cloud Compute (Qty 2 x $500.00) = $1,000.00\n2. Annual API Support Tier (Qty 1 x $1,000.00) = $1,000.00\nSubtotal: $2,000.00\nTax (15%): $300.00\nTotal: $2,300.00 USD',
        extractedData: {
          invoiceNumber: 'INV-2025-001',
          invoiceDate: '2025-12-01',
          supplierName: 'ABC Corporation',
          customerName: 'XYZ Limited',
          subtotal: 2000,
          tax: 300,
          total: 2300,
          currency: 'USD',
          lineItems: [
            { description: 'Enterprise Cloud Compute', quantity: 2, unitPrice: 500, total: 1000 },
            { description: 'Annual API Support Tier', quantity: 1, unitPrice: 1000, total: 1000 },
          ],
          uncertainFields: [],
          extractionConfidence: 0.98,
          rawNotes: 'Digital 2-page PDF invoice extracted cleanly.',
        },
        spreadsheetRows: [],
      },
      {
        id: `${uidPrefix}-po-2025-001`,
        daysAgo: 4,
        filename: 'PO_Match_2025_001.pdf',
        fileType: 'PDF',
        fileSizeBytes: 182400,
        pageCount: 1,
        sheetCount: 0,
        processingTimeMs: 1420,
        ocrConfidence: 0.97,
        imageQualityScore: 0.97,
        needsOcr: false,
        extractedText:
          'PURCHASE ORDER\nReference: INV-2025-001\nDate: 2025-12-01\nSupplier: ABC Corporation\nBuyer: XYZ Limited\nItems:\n- Enterprise Cloud Compute x2 = $1,000.00\n- Annual API Support Tier x1 = $1,000.00\nSubtotal: $2,000.00\nTax: $300.00\nTotal: $2,300.00 USD',
        extractedData: {
          invoiceNumber: 'INV-2025-001',
          invoiceDate: '2025-12-01',
          supplierName: 'ABC Corporation',
          customerName: 'XYZ Limited',
          subtotal: 2000,
          tax: 300,
          total: 2300,
          currency: 'USD',
          lineItems: [
            { description: 'Enterprise Cloud Compute', quantity: 2, unitPrice: 500, total: 1000 },
            { description: 'Annual API Support Tier', quantity: 1, unitPrice: 1000, total: 1000 },
          ],
          uncertainFields: [],
          extractionConfidence: 0.97,
          rawNotes: 'Purchase order companion PDF for cross-verification.',
        },
        spreadsheetRows: [],
      },
      {
        id: `${uidPrefix}-rcpt-scan-884`,
        daysAgo: 3,
        filename: 'Receipt_Scan_884.jpg',
        fileType: 'JPG',
        fileSizeBytes: 612480,
        pageCount: 1,
        sheetCount: 0,
        processingTimeMs: 2680,
        ocrConfidence: 0.74,
        imageQualityScore: 0.52,
        needsOcr: true,
        extractedText:
          'NORTHSTAR LOGISTICS RECEIPT\nInv #: NSL-8841\nDate: 2025-12-02\nVendor: Northstar Freight & Logistics\nBill To: XYZ Limited\nFreight Pallet Handling x4 @ $145.00 = $580.00\nCustoms Brokerage Fee x1 @ $95.00 = $95.00\nSubtotal: $675.00\nTax: $54.00\nTotal: $789.00 USD (printed total smudged)',
        extractedData: {
          invoiceNumber: 'NSL-8841',
          invoiceDate: '2025-12-02',
          supplierName: 'Northstar Freight & Logistics',
          customerName: 'XYZ Limited',
          subtotal: 675,
          tax: 54,
          total: 789,
          currency: 'USD',
          lineItems: [
            { description: 'Freight Pallet Handling', quantity: 4, unitPrice: 145, total: 580 },
            { description: 'Customs Brokerage Fee', quantity: 1, unitPrice: 95, total: 95 },
          ],
          uncertainFields: ['total'],
          extractionConfidence: 0.74,
          rawNotes: 'Thermal receipt scan showed $789.00 vs arithmetic $729.00; flagged for review.',
        },
        spreadsheetRows: [],
      },
      {
        id: `${uidPrefix}-ledger-q4-xlsx`,
        daysAgo: 2,
        filename: 'AP_Ledger_Q4_2025.xlsx',
        fileType: 'XLSX',
        fileSizeBytes: 94210,
        pageCount: 2,
        sheetCount: 2,
        processingTimeMs: 620,
        ocrConfidence: 0.99,
        imageQualityScore: null,
        needsOcr: false,
        extractedText:
          '=== Sheet: Invoices ===\nInvoiceNo,Date,Supplier,Customer,Subtotal,Tax,Total,Currency\nINV-2025-001,2025-12-01,ABC Corporation,XYZ Limited,2000,300,2300,USD\nNSL-8841,2025-12-02,Northstar Freight & Logistics,XYZ Limited,675,54,729,USD\nVTX-4092,2025-12-04,Vertex Cloud Security,XYZ Limited,1450,116,1566,USD',
        extractedData: {
          invoiceNumber: 'INV-2025-001',
          invoiceDate: '2025-12-01',
          supplierName: 'ABC Corporation',
          customerName: 'XYZ Limited',
          subtotal: 2000,
          tax: 300,
          total: 2300,
          currency: 'USD',
          lineItems: [
            { description: 'Inv INV-2025-001 — ABC Corporation', quantity: 1, unitPrice: 2300, total: 2300 },
          ],
          uncertainFields: [],
          extractionConfidence: 0.99,
          rawNotes: 'Multi-sheet AP ledger containing 3 reconciled invoice entries.',
        },
        spreadsheetRows: [
          {
            sheetName: 'Invoices',
            rowIndex: 2,
            invoiceNumber: 'INV-2025-001',
            invoiceDate: '2025-12-01',
            supplierName: 'ABC Corporation',
            customerName: 'XYZ Limited',
            subtotal: 2000,
            tax: 300,
            total: 2300,
            currency: 'USD',
            rawRow: {
              InvoiceNo: 'INV-2025-001',
              Date: '2025-12-01',
              Supplier: 'ABC Corporation',
              Customer: 'XYZ Limited',
              Subtotal: 2000,
              Tax: 300,
              Total: 2300,
              Currency: 'USD',
            },
          },
          {
            sheetName: 'Invoices',
            rowIndex: 3,
            invoiceNumber: 'NSL-8841',
            invoiceDate: '2025-12-02',
            supplierName: 'Northstar Freight & Logistics',
            customerName: 'XYZ Limited',
            subtotal: 675,
            tax: 54,
            total: 729,
            currency: 'USD',
            rawRow: {
              InvoiceNo: 'NSL-8841',
              Date: '2025-12-02',
              Supplier: 'Northstar Freight & Logistics',
              Customer: 'XYZ Limited',
              Subtotal: 675,
              Tax: 54,
              Total: 729,
              Currency: 'USD',
            },
          },
          {
            sheetName: 'Invoices',
            rowIndex: 4,
            invoiceNumber: 'VTX-4092',
            invoiceDate: '2025-12-04',
            supplierName: 'Vertex Cloud Security',
            customerName: 'XYZ Limited',
            subtotal: 1450,
            tax: 116,
            total: 1566,
            currency: 'USD',
            rawRow: {
              InvoiceNo: 'VTX-4092',
              Date: '2025-12-04',
              Supplier: 'Vertex Cloud Security',
              Customer: 'XYZ Limited',
              Subtotal: 1450,
              Tax: 116,
              Total: 1566,
              Currency: 'USD',
            },
          },
        ],
      },
      {
        id: `${uidPrefix}-vtx-4092-pdf`,
        daysAgo: 1,
        filename: 'Vertex_Security_VTX4092.pdf',
        fileType: 'PDF',
        fileSizeBytes: 312040,
        pageCount: 4,
        sheetCount: 0,
        processingTimeMs: 2150,
        ocrConfidence: 0.96,
        imageQualityScore: 0.96,
        needsOcr: false,
        extractedText:
          'VERTEX CLOUD SECURITY INC.\nInvoice Number: VTX-4092\nIssue Date: 2025-12-04\nBill To: XYZ Limited\nSOC2 Compliance Audit Module (Qty 1 x $950.00) = $950.00\nZero-Trust Gateway Seats (Qty 10 x $50.00) = $500.00\nSubtotal: $1,450.00\nTax (8%): $116.00\nTotal Due: $1,566.00 USD',
        extractedData: {
          invoiceNumber: 'VTX-4092',
          invoiceDate: '2025-12-04',
          supplierName: 'Vertex Cloud Security',
          customerName: 'XYZ Limited',
          subtotal: 1450,
          tax: 116,
          total: 1566,
          currency: 'USD',
          lineItems: [
            { description: 'SOC2 Compliance Audit Module', quantity: 1, unitPrice: 950, total: 950 },
            { description: 'Zero-Trust Gateway Seats', quantity: 10, unitPrice: 50, total: 500 },
          ],
          uncertainFields: [],
          extractionConfidence: 0.96,
          rawNotes: '4-page security subscription invoice.',
        },
        spreadsheetRows: [],
      },
      {
        id: `${uidPrefix}-batch-csv-11`,
        daysAgo: 0,
        filename: 'Vendor_Payouts_Dec.csv',
        fileType: 'CSV',
        fileSizeBytes: 18420,
        pageCount: 1,
        sheetCount: 1,
        processingTimeMs: 410,
        ocrConfidence: 0.99,
        imageQualityScore: null,
        needsOcr: false,
        extractedText:
          'InvoiceNo,Date,Supplier,Customer,Subtotal,Tax,Total,Currency\nMTR-9102,2025-12-06,Metro Office Supplies,XYZ Limited,420.00,33.60,453.60,USD',
        extractedData: {
          invoiceNumber: 'MTR-9102',
          invoiceDate: '2025-12-06',
          supplierName: 'Metro Office Supplies',
          customerName: 'XYZ Limited',
          subtotal: 420,
          tax: 33.6,
          total: 453.6,
          currency: 'USD',
          lineItems: [
            { description: 'Office Paper & Toner Refill', quantity: 12, unitPrice: 35, total: 420 },
          ],
          uncertainFields: [],
          extractionConfidence: 0.99,
          rawNotes: 'CSV payout export parsed cleanly.',
        },
        spreadsheetRows: [
          {
            sheetName: 'Sheet1',
            rowIndex: 2,
            invoiceNumber: 'MTR-9102',
            invoiceDate: '2025-12-06',
            supplierName: 'Metro Office Supplies',
            customerName: 'XYZ Limited',
            subtotal: 420,
            tax: 33.6,
            total: 453.6,
            currency: 'USD',
            rawRow: {
              InvoiceNo: 'MTR-9102',
              Date: '2025-12-06',
              Supplier: 'Metro Office Supplies',
              Customer: 'XYZ Limited',
              Subtotal: 420,
              Tax: 33.6,
              Total: 453.6,
              Currency: 'USD',
            },
          },
        ],
      },
    ];

    for (const s of samples) {
      const ts = new Date(now - s.daysAgo * 86400 * 1000).toISOString();
      const fileHash = `seed-${uidPrefix}-${s.id}`;
      const validation = validateExtractedInvoice(s.extractedData, {
        documentId: s.id,
        fileHash,
        ocrConfidence: s.ocrConfidence,
        imageQualityScore: s.imageQualityScore,
        existingDocuments: [],
        settings,
      });

      const embedding = computeLocalTrigramVector(
        `${s.filename} ${s.extractedData.supplierName ?? ''} ${s.extractedData.invoiceNumber ?? ''} ${s.extractedText}`
      );

      await insertDocument(
        {
          id: s.id,
          filename: s.filename,
          fileType: s.fileType,
          fileSizeBytes: s.fileSizeBytes,
          pageCount: s.pageCount,
          sheetCount: s.sheetCount,
          status: validation.requiresReview ? 'needs_review' : 'completed',
          progressPercent: 100,
          currentStage: validation.requiresReview ? 'Requires Manual Review' : 'Completed',
          extractedText: s.extractedText,
          extractedData: s.extractedData,
          spreadsheetRows: s.spreadsheetRows,
          validationErrors: validation.issues,
          processingHistory: [
            {
              timestamp: ts,
              stage: 'Parsing',
              status: 'success',
              message: `Parsed ${s.fileType} (${s.pageCount} page/sheet)`,
              durationMs: Math.round(s.processingTimeMs * 0.25),
            },
            {
              timestamp: ts,
              stage: 'AI Extraction',
              status: 'success',
              message: 'Structured JSON fields extracted',
              durationMs: Math.round(s.processingTimeMs * 0.55),
            },
            {
              timestamp: ts,
              stage: 'Validation',
              status: validation.requiresReview ? 'warning' : 'success',
              message: validation.requiresReview
                ? `Flagged ${validation.issues.length} validation issue(s)`
                : 'All financial math and required field checks passed',
              durationMs: Math.round(s.processingTimeMs * 0.2),
            },
          ],
          processingTimeMs: s.processingTimeMs,
          ocrConfidence: s.ocrConfidence,
          imageQualityScore: s.imageQualityScore,
          isDuplicateOf: validation.isDuplicateOf,
          needsOcr: s.needsOcr,
          errorMessage: null,
          fileHash,
          previewImageUrl: null,
          embedding,
          createdAt: ts,
          updatedAt: ts,
        },
        userUid
      );
    }

    seededUsersInMemory.add(userUid);
  } catch (error) {
    console.error('Database query failed (ensureUserDocumentsSeeded):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
