import type { ExtractedInvoice, SpreadsheetRowRecord } from '../types.ts';
import type { ParsedDocumentOutput } from './parsers.ts';
import {
  extractInvoiceWithFailover,
  generateEmbeddingWithProviders,
} from './aiProviders.ts';

/**
 * Deterministic fallback extraction for structured spreadsheets when rows already map cleanly,
 * combined with AI enrichment when needed.
 */
export function buildDeterministicSpreadsheetExtraction(
  rows: SpreadsheetRowRecord[],
  filename: string
): ExtractedInvoice | null {
  if (rows.length === 0) return null;

  const firstWithInvoice = rows.find((r) => r.invoiceNumber || r.total !== null) ?? rows[0];
  const lineItems = rows.slice(0, 50).map((r) => {
    const descParts = [
      r.invoiceNumber ? `Inv ${r.invoiceNumber}` : null,
      r.supplierName || null,
      typeof r.rawRow['Description'] === 'string'
        ? r.rawRow['Description']
        : typeof r.rawRow['Item'] === 'string'
          ? r.rawRow['Item']
          : typeof r.rawRow['Product'] === 'string'
            ? r.rawRow['Product']
            : null,
    ].filter(Boolean);

    const qtyRaw = r.rawRow['Qty'] ?? r.rawRow['Quantity'] ?? r.rawRow['qty'] ?? null;
    const unitRaw =
      r.rawRow['UnitPrice'] ?? r.rawRow['Unit Price'] ?? r.rawRow['Price'] ?? r.rawRow['Rate'] ?? null;
    const qty = qtyRaw !== null && qtyRaw !== '' && Number.isFinite(Number(qtyRaw)) ? Number(qtyRaw) : null;
    const unitPrice =
      unitRaw !== null && unitRaw !== '' && Number.isFinite(Number(String(unitRaw).replace(/[$,]/g, '')))
        ? Number(String(unitRaw).replace(/[$,]/g, ''))
        : null;

    return {
      description: descParts.join(' — ') || `Row ${r.rowIndex} (${r.sheetName})`,
      quantity: qty,
      unitPrice,
      total: r.subtotal ?? r.total ?? null,
      uncertaintyReason: null,
    };
  });

  const uniqueInvoices = new Set(rows.map((r) => r.invoiceNumber).filter(Boolean));
  const isSingleInvoice = uniqueInvoices.size <= 1;

  const subtotal = isSingleInvoice
    ? firstWithInvoice.subtotal ??
      Number(rows.reduce((acc, r) => acc + (r.subtotal ?? r.total ?? 0), 0).toFixed(2))
    : firstWithInvoice.subtotal ?? null;

  const tax = isSingleInvoice
    ? firstWithInvoice.tax ??
      (rows.some((r) => r.tax !== null)
        ? Number(rows.reduce((acc, r) => acc + (r.tax ?? 0), 0).toFixed(2))
        : null)
    : firstWithInvoice.tax ?? null;

  const total = isSingleInvoice
    ? firstWithInvoice.total ??
      Number(rows.reduce((acc, r) => acc + (r.total ?? 0), 0).toFixed(2))
    : firstWithInvoice.total ?? null;

  const uncertainFields: string[] = [];
  if (!firstWithInvoice.invoiceNumber) uncertainFields.push('invoiceNumber');
  if (!firstWithInvoice.invoiceDate) uncertainFields.push('invoiceDate');
  if (!firstWithInvoice.supplierName) uncertainFields.push('supplierName');
  if (total === null) uncertainFields.push('total');

  return {
    invoiceNumber: firstWithInvoice.invoiceNumber ?? null,
    invoiceDate: firstWithInvoice.invoiceDate ?? null,
    supplierName: firstWithInvoice.supplierName ?? null,
    customerName: firstWithInvoice.customerName ?? null,
    subtotal,
    tax,
    total,
    currency: firstWithInvoice.currency ?? 'USD',
    lineItems,
    uncertainFields,
    extractionConfidence: uncertainFields.length === 0 ? 0.96 : 0.82,
    rawNotes:
      uniqueInvoices.size > 1
        ? `Ledger spreadsheet "${filename}" containing ${rows.length} rows across ${uniqueInvoices.size} invoice numbers.`
        : `Structured spreadsheet "${filename}" (${rows.length} rows).`,
  };
}

export async function extractStructuredDataWithAI(
  parsed: ParsedDocumentOutput,
  filename: string,
  context?: {
    userUid?: string | null;
    documentId?: string | null;
    modelOverride?: string | null;
  }
): Promise<{
  extracted: ExtractedInvoice;
  ocrTranscript: string;
  providerUsed?: string;
  modelUsed?: string;
  failoverTriggered?: boolean;
}> {
  return extractInvoiceWithFailover(parsed, filename, {
    userUid: context?.userUid ?? null,
    documentId: context?.documentId ?? null,
    taskType: parsed.needsOcr ? 'ocr' : 'invoice_extraction',
    modelOverride: context?.modelOverride ?? null,
  });
}

/**
 * Computes a local deterministic 128-dim trigram vector for instant indexing,
 * and upgrades to configured embedding provider when available.
 */
export function computeLocalTrigramVector(text: string, dims = 128): number[] {
  const vec = new Array<number>(dims).fill(0);
  const cleaned = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return vec;

  const padded = ` ${cleaned} `;
  for (let i = 0; i <= padded.length - 3; i++) {
    const tri = padded.slice(i, i + 3);
    let hash = 2166136261;
    for (let j = 0; j < 3; j++) {
      hash ^= tri.charCodeAt(j);
      hash = Math.imul(hash, 16777619);
    }
    const idx = Math.abs(hash) % dims;
    vec[idx] += 1;
  }

  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  if (norm > 0) {
    for (let i = 0; i < dims; i++) vec[i] /= norm;
  }
  return vec;
}

export async function generateDocumentEmbedding(text: string): Promise<number[]> {
  const trimmed = text.trim().slice(0, 8000);
  if (!trimmed) return computeLocalTrigramVector('');

  try {
    const values = await generateEmbeddingWithProviders(trimmed);
    if (Array.isArray(values) && values.length > 0) {
      return values;
    }
  } catch {
    // Graceful fallback to deterministic trigram embedding if embedding quota/key isn't active
  }
  return computeLocalTrigramVector(trimmed);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}
