import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type { ExtractedInvoice, SpreadsheetRowRecord } from '../types.ts';
import type { ParsedDocumentOutput } from './parsers.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const EXTRACTION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    invoiceNumber: { type: Type.STRING, nullable: true, description: 'Exact invoice, receipt, or PO number observed.' },
    invoiceDate: { type: Type.STRING, nullable: true, description: 'Invoice date in YYYY-MM-DD if possible, or exact observed date.' },
    supplierName: { type: Type.STRING, nullable: true, description: 'Vendor / supplier company name.' },
    customerName: { type: Type.STRING, nullable: true, description: 'Bill-to / customer company or individual name.' },
    subtotal: { type: Type.NUMBER, nullable: true, description: 'Pre-tax subtotal amount.' },
    tax: { type: Type.NUMBER, nullable: true, description: 'Tax / VAT / GST amount.' },
    total: { type: Type.NUMBER, nullable: true, description: 'Grand total amount.' },
    currency: { type: Type.STRING, nullable: true, description: '3-letter ISO currency code e.g. USD, EUR, GBP.' },
    ocrTextTranscript: {
      type: Type.STRING,
      nullable: true,
      description: 'Full transcribed text from scanned document or image if OCR was performed.',
    },
    lineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          quantity: { type: Type.NUMBER, nullable: true },
          unitPrice: { type: Type.NUMBER, nullable: true },
          total: { type: Type.NUMBER, nullable: true },
          uncertaintyReason: { type: Type.STRING, nullable: true },
        },
        required: ['description'],
      },
    },
    uncertainFields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of field names that were missing, illegible, blurred, or ambiguous.',
    },
    extractionConfidence: {
      type: Type.NUMBER,
      description: 'Confidence score between 0.0 and 1.0 reflecting document clarity and completeness.',
    },
    rawNotes: {
      type: Type.STRING,
      nullable: true,
      description: 'Notes about ambiguities, multi-sheet summaries, or scan quality issues.',
    },
  },
  required: ['lineItems', 'uncertainFields', 'extractionConfidence'],
};

const SYSTEM_INSTRUCTION = `You are an enterprise financial document extraction and OCR specialist.
Extract structured invoice/receipt/ledger fields accurately from the supplied document or image.
CRITICAL ANTI-HALLUCINATION RULES:
1. Extract ONLY values directly observable in the document.
2. NEVER invent, estimate, or calculate missing values to fill blank fields. If a field is missing, obscured, or illegible, return null and add that field name to "uncertainFields".
3. Preserve exact numeric amounts as printed. Do not silently "fix" arithmetic errors on the document — extract the printed subtotal, tax, and total verbatim so the validation engine can audit them.
4. For multi-page documents or multi-sheet spreadsheets representing a single invoice with line items, consolidate the line items and header metadata. For ledger spreadsheets containing multiple invoices, extract the primary/first invoice summary and note total row count in rawNotes.
5. Normalize currency to ISO-4217 3-letter codes (e.g., USD, EUR, GBP, CAD, AUD) when symbol is unambiguous ($ with US context -> USD, € -> EUR, £ -> GBP).`;

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Do not retry auth/key errors or invalid model errors
      if (msg.includes('API_KEY') || msg.includes('PERMISSION_DENIED') || msg.includes('NOT_FOUND')) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((res) => setTimeout(res, 600 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

/**
 * Deterministic fallback extraction for structured spreadsheets when rows already map cleanly,
 * combined with Gemini enrichment when needed.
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
    const unitRaw = r.rawRow['UnitPrice'] ?? r.rawRow['Unit Price'] ?? r.rawRow['Price'] ?? r.rawRow['Rate'] ?? null;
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

  // If this looks like a single-invoice line-item sheet vs multi-invoice ledger:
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
  filename: string
): Promise<{
  extracted: ExtractedInvoice;
  ocrTranscript: string;
}> {
  const ai = getGeminiClient();

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (parsed.needsOcr && parsed.ocrImageBase64 && parsed.ocrMimeType) {
    // Check buffer size for inlineData (keep under ~18MB)
    parts.push({
      inlineData: {
        mimeType: parsed.ocrMimeType,
        data: parsed.ocrImageBase64,
      },
    });
    parts.push({
      text: `Perform high-accuracy OCR and structured financial field extraction on this file ("${filename}", ${parsed.pageCount} page(s)). Also return the full plain-text transcript in ocrTextTranscript.`,
    });
  } else {
    const truncatedText =
      parsed.extractedText.length > 48000
        ? `${parsed.extractedText.slice(0, 48000)}\n\n[Truncated after 48,000 characters of ${parsed.extractedText.length} total]`
        : parsed.extractedText;

    parts.push({
      text: `Extract structured financial information from "${filename}" (${parsed.fileType}, ${parsed.pageCount} page(s), ${parsed.sheetCount} sheet(s)).\n\nDocument Content:\n${truncatedText}`,
    });
  }

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: EXTRACTION_RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  const rawJson = (response.text ?? '{}').trim();
  const parsedJson = JSON.parse(rawJson) as ExtractedInvoice & { ocrTextTranscript?: string | null };

  const ocrTranscript =
    parsed.extractedText && parsed.extractedText.length > 0
      ? parsed.extractedText
      : (parsedJson.ocrTextTranscript ?? '').trim();

  const extracted: ExtractedInvoice = {
    invoiceNumber: parsedJson.invoiceNumber ?? null,
    invoiceDate: parsedJson.invoiceDate ?? null,
    supplierName: parsedJson.supplierName ?? null,
    customerName: parsedJson.customerName ?? null,
    subtotal: typeof parsedJson.subtotal === 'number' ? parsedJson.subtotal : null,
    tax: typeof parsedJson.tax === 'number' ? parsedJson.tax : null,
    total: typeof parsedJson.total === 'number' ? parsedJson.total : null,
    currency: parsedJson.currency ?? null,
    lineItems: Array.isArray(parsedJson.lineItems) ? parsedJson.lineItems : [],
    uncertainFields: Array.isArray(parsedJson.uncertainFields) ? parsedJson.uncertainFields : [],
    extractionConfidence:
      typeof parsedJson.extractionConfidence === 'number'
        ? Math.max(0, Math.min(1, parsedJson.extractionConfidence))
        : 0.75,
    rawNotes: parsedJson.rawNotes ?? null,
  };

  return { extracted, ocrTranscript };
}

/**
 * Computes a local deterministic 128-dim trigram vector for instant indexing,
 * and upgrades to Gemini `gemini-embedding-2` when API key is configured.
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
    const ai = getGeminiClient();
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: trimmed,
    });
    const values = res.embeddings?.[0]?.values;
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
