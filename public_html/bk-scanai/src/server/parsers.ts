import crypto from 'node:crypto';
import * as XLSX from 'xlsx';
import { extractText, getDocumentProxy, inspectPages } from 'unpdf';
import UTIF from 'utif';
import { PNG } from 'pngjs';
import type { DocumentType, SpreadsheetRowRecord } from '../types.ts';

export interface ParsedDocumentOutput {
  fileType: DocumentType;
  pageCount: number;
  sheetCount: number;
  extractedText: string;
  spreadsheetRows: SpreadsheetRowRecord[];
  needsOcr: boolean;
  ocrMimeType?: string;
  ocrImageBase64?: string;
  previewImageBase64?: string;
  imageQualityScore: number | null;
  qualityWarnings: string[];
  fileHash: string;
}

const EXTENSION_MAP: Record<string, DocumentType> = {
  '.pdf': 'PDF',
  '.jpg': 'JPG',
  '.jpeg': 'JPG',
  '.png': 'PNG',
  '.tif': 'TIFF',
  '.tiff': 'TIFF',
  '.xlsx': 'XLSX',
  '.xls': 'XLS',
  '.csv': 'CSV',
};

export function detectDocumentType(filename: string, mimeType?: string): DocumentType | null {
  const lower = filename.toLowerCase();
  for (const [ext, type] of Object.entries(EXTENSION_MAP)) {
    if (lower.endsWith(ext)) return type;
  }
  if (mimeType) {
    if (mimeType.includes('pdf')) return 'PDF';
    if (mimeType.includes('jpeg')) return 'JPG';
    if (mimeType.includes('png')) return 'PNG';
    if (mimeType.includes('tiff')) return 'TIFF';
    if (mimeType.includes('spreadsheetml') || mimeType.includes('excel')) return 'XLSX';
    if (mimeType.includes('csv')) return 'CSV';
  }
  return null;
}

function normalizeHeaderKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseNumericCell(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[$,\s€£]/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function mapSpreadsheetRow(
  sheetName: string,
  rowIndex: number,
  rawRow: Record<string, unknown>
): SpreadsheetRowRecord {
  const normalized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawRow)) {
    normalized[normalizeHeaderKey(k)] = v;
  }

  const pickString = (...keys: string[]): string | null => {
    for (const k of keys) {
      const val = normalized[k];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
    return null;
  };

  const pickNumber = (...keys: string[]): number | null => {
    for (const k of keys) {
      const val = parseNumericCell(normalized[k]);
      if (val !== null) return val;
    }
    return null;
  };

  return {
    sheetName,
    rowIndex,
    invoiceNumber: pickString('invoicenumber', 'invoiceno', 'invno', 'inv', 'invoiceid', 'docno', 'reference'),
    invoiceDate: pickString('invoicedate', 'date', 'issuedate', 'billingdate', 'txdate'),
    supplierName: pickString('suppliername', 'supplier', 'vendorname', 'vendor', 'merchant', 'seller', 'from'),
    customerName: pickString('customername', 'customer', 'client', 'billto', 'buyer', 'recipient'),
    subtotal: pickNumber('subtotal', 'netamount', 'sub_total', 'amountbeforetax', 'pretax'),
    tax: pickNumber('tax', 'vat', 'gst', 'taxamount', 'salestax'),
    total: pickNumber('total', 'totalamount', 'grandtotal', 'amount', 'grossamount', 'invoicetotal'),
    currency: pickString('currency', 'curr', 'ccy'),
    rawRow,
  };
}

/**
 * Computes basic contrast/sharpness heuristic on raw PNG or RGBA image pixels
 * to detect blurry, washed-out, or overly dark low-quality scans.
 */
function estimateImageQualityFromRGBA(rgba: Uint8Array, width: number, height: number): {
  score: number;
  warnings: string[];
} {
  const warnings: string[] = [];
  if (width < 250 || height < 250) {
    warnings.push(`Low resolution (${width}x${height}px) may reduce OCR accuracy.`);
  }

  const totalPixels = Math.min(width * height, 150000);
  const step = Math.max(1, Math.floor((width * height) / totalPixels));
  let sum = 0;
  let sumSq = 0;
  let edgeSum = 0;
  let count = 0;
  let prevLum = 0;

  for (let i = 0; i < width * height; i += step) {
    const idx = i * 4;
    const lum = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
    sum += lum;
    sumSq += lum * lum;
    if (count > 0) {
      edgeSum += Math.abs(lum - prevLum);
    }
    prevLum = lum;
    count++;
  }

  const mean = sum / Math.max(1, count);
  const variance = Math.max(0, sumSq / Math.max(1, count) - mean * mean);
  const stdDev = Math.sqrt(variance);
  const avgEdge = edgeSum / Math.max(1, count - 1);

  if (stdDev < 22) {
    warnings.push('Low contrast / faded scan detected (standard deviation below 22).');
  }
  if (avgEdge < 6) {
    warnings.push('Blurry or low-detail scan detected (low edge gradient).');
  }
  if (mean < 45) {
    warnings.push('Image is excessively dark; illumination may obscure text.');
  }

  const resScore = Math.min(1, (width * height) / (800 * 600));
  const contrastScore = Math.min(1, stdDev / 55);
  const edgeScore = Math.min(1, avgEdge / 22);
  const score = Number((0.35 * resScore + 0.35 * contrastScore + 0.3 * edgeScore).toFixed(2));

  return { score: Math.max(0.15, Math.min(0.99, score)), warnings };
}

export async function parseDocumentBuffer(
  buffer: Buffer,
  filename: string,
  fileType: DocumentType,
  options?: {
    maxPagesPerChunk?: number;
    onProgress?: (percent: number, message: string) => void;
  }
): Promise<ParsedDocumentOutput> {
  if (!buffer || buffer.length === 0) {
    throw new Error(`File "${filename}" is empty (0 bytes) and cannot be processed.`);
  }

  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
  const maxPagesPerChunk = options?.maxPagesPerChunk ?? 25;
  const qualityWarnings: string[] = [];

  if (fileType === 'PDF') {
    const header = buffer.subarray(0, 8).toString('latin1');
    if (!header.includes('%PDF-')) {
      throw new Error(`Corrupted PDF "${filename}": missing %PDF- file signature.`);
    }

    let pdfProxy;
    try {
      pdfProxy = await getDocumentProxy(new Uint8Array(buffer));
    } catch (err) {
      throw new Error(
        `Corrupted or unreadable PDF "${filename}": ${err instanceof Error ? err.message : 'invalid PDF structure'}`
      );
    }

    const totalPages = pdfProxy.numPages || 1;
    const chunkTexts: string[] = [];
    let scannedPages = 0;

    // Process large multi-page PDFs (including ~1000-page packets) in bounded page chunks
    for (let startPage = 1; startPage <= totalPages; startPage += maxPagesPerChunk) {
      const endPage = Math.min(totalPages, startPage + maxPagesPerChunk - 1);
      const pageList: number[] = [];
      for (let p = startPage; p <= endPage; p++) {
        pageList.push(p);
      }

      const [textRes, inspectRes] = await Promise.all([
        extractText(pdfProxy, { pages: pageList, mergePages: false }),
        inspectPages(pdfProxy, { pages: pageList }).catch(() => null),
      ]);

      const pagesArr = Array.isArray(textRes.text) ? textRes.text : [String(textRes.text ?? '')];
      pagesArr.forEach((pText, idx) => {
        const pageNum = startPage + idx;
        const cleaned = pText.trim();
        if (cleaned) {
          chunkTexts.push(`--- Page ${pageNum} ---\n${cleaned}`);
        }
      });

      if (inspectRes?.pages) {
        for (const insp of inspectRes.pages) {
          if (insp.textLength < 30 && insp.imageCoverage > 0.25) {
            scannedPages++;
          }
        }
      }

      if (options?.onProgress) {
        const pct = Math.round(10 + (endPage / totalPages) * 20);
        options.onProgress(pct, `Parsed PDF pages ${startPage}-${endPage} of ${totalPages}`);
      }
    }

    const mergedText = chunkTexts.join('\n\n').trim();
    const avgCharsPerPage = mergedText.length / Math.max(1, totalPages);
    const needsOcr = mergedText.length < 40 || avgCharsPerPage < 30 || scannedPages > totalPages / 2;

    if (needsOcr) {
      qualityWarnings.push(
        `Low selectable text density (${Math.round(avgCharsPerPage)} chars/page); routing to Gemini multimodal OCR.`
      );
    }

    return {
      fileType,
      pageCount: totalPages,
      sheetCount: 0,
      extractedText: mergedText,
      spreadsheetRows: [],
      needsOcr,
      ocrMimeType: needsOcr ? 'application/pdf' : undefined,
      ocrImageBase64: needsOcr ? buffer.toString('base64') : undefined,
      imageQualityScore: needsOcr ? 0.78 : 0.98,
      qualityWarnings,
      fileHash,
    };
  }

  if (fileType === 'PNG') {
    const sig = buffer.subarray(0, 8);
    const isPng =
      sig.length >= 8 &&
      sig[0] === 0x89 &&
      sig[1] === 0x50 &&
      sig[2] === 0x4e &&
      sig[3] === 0x47;
    if (!isPng) {
      throw new Error(`Corrupted PNG "${filename}": invalid PNG magic header.`);
    }

    let qualityScore = 0.85;
    try {
      const decoded = PNG.sync.read(buffer);
      const q = estimateImageQualityFromRGBA(decoded.data, decoded.width, decoded.height);
      qualityScore = q.score;
      qualityWarnings.push(...q.warnings);
    } catch (err) {
      throw new Error(
        `Corrupted PNG "${filename}": ${err instanceof Error ? err.message : 'failed to decode PNG stream'}`
      );
    }

    const b64 = buffer.toString('base64');
    return {
      fileType,
      pageCount: 1,
      sheetCount: 0,
      extractedText: '',
      spreadsheetRows: [],
      needsOcr: true,
      ocrMimeType: 'image/png',
      ocrImageBase64: b64,
      previewImageBase64: `data:image/png;base64,${b64}`,
      imageQualityScore: qualityScore,
      qualityWarnings,
      fileHash,
    };
  }

  if (fileType === 'JPG') {
    if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      throw new Error(`Corrupted JPEG "${filename}": missing JPEG SOI marker.`);
    }
    const b64 = buffer.toString('base64');
    const qualityScore = buffer.length < 15000 ? 0.58 : 0.88;
    if (buffer.length < 15000) {
      qualityWarnings.push('Small JPEG file size (<15KB) indicates heavy compression; OCR confidence may vary.');
    }

    return {
      fileType,
      pageCount: 1,
      sheetCount: 0,
      extractedText: '',
      spreadsheetRows: [],
      needsOcr: true,
      ocrMimeType: 'image/jpeg',
      ocrImageBase64: b64,
      previewImageBase64: `data:image/jpeg;base64,${b64}`,
      imageQualityScore: qualityScore,
      qualityWarnings,
      fileHash,
    };
  }

  if (fileType === 'TIFF') {
    const isLE = buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2a && buffer[3] === 0x00;
    const isBE = buffer[0] === 0x4d && buffer[1] === 0x4d && buffer[2] === 0x00 && buffer[3] === 0x2a;
    if (!isLE && !isBE) {
      throw new Error(`Corrupted TIFF "${filename}": invalid TIFF byte-order header.`);
    }

    let ifds;
    try {
      const tiffBytes = new Uint8Array(buffer);
      ifds = UTIF.decode(tiffBytes);
      if (!ifds || ifds.length === 0) {
        throw new Error('No image frames found inside TIFF.');
      }
      UTIF.decodeImage(tiffBytes, ifds[0]);
      const rgba = UTIF.toRGBA8(ifds[0]);
      const width = ifds[0].width;
      const height = ifds[0].height;
      if (!width || !height) {
        throw new Error('Invalid TIFF dimensions.');
      }

      const q = estimateImageQualityFromRGBA(rgba, width, height);
      qualityWarnings.push(...q.warnings);

      const png = new PNG({ width, height });
      png.data = Buffer.from(rgba);
      const pngBuffer = PNG.sync.write(png);
      const b64 = pngBuffer.toString('base64');

      return {
        fileType,
        pageCount: ifds.length,
        sheetCount: 0,
        extractedText: '',
        spreadsheetRows: [],
        needsOcr: true,
        ocrMimeType: 'image/png',
        ocrImageBase64: b64,
        previewImageBase64: `data:image/png;base64,${b64}`,
        imageQualityScore: q.score,
        qualityWarnings,
        fileHash,
      };
    } catch (err) {
      throw new Error(
        `Corrupted TIFF "${filename}": ${err instanceof Error ? err.message : 'failed to decode TIFF frame'}`
      );
    }
  }

  if (fileType === 'XLSX' || fileType === 'XLS' || fileType === 'CSV') {
    if (fileType === 'XLSX') {
      // XLSX is a ZIP container starting with PK\x03\x04
      if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
        throw new Error(`Corrupted XLSX "${filename}": invalid OpenXML ZIP signature.`);
      }
    }

    let workbook: XLSX.WorkBook;
    try {
      workbook =
        fileType === 'CSV'
          ? XLSX.read(buffer.toString('utf8'), { type: 'string', raw: true })
          : XLSX.read(buffer, { type: 'buffer', raw: false });
    } catch (err) {
      throw new Error(
        `Corrupted ${fileType} "${filename}": ${err instanceof Error ? err.message : 'failed to parse spreadsheet'}`
      );
    }

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new Error(`Empty spreadsheet "${filename}": contains 0 worksheets.`);
    }

    const spreadsheetRows: SpreadsheetRowRecord[] = [];
    const textSections: string[] = [];

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;

      const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      const csvSnippet = XLSX.utils.sheet_to_csv(sheet);

      if (csvSnippet.trim()) {
        textSections.push(`=== Sheet: ${sheetName} ===\n${csvSnippet.trim()}`);
      }

      jsonRows.forEach((rawRow, idx) => {
        const hasValues = Object.values(rawRow).some((v) => String(v ?? '').trim() !== '');
        if (hasValues) {
          spreadsheetRows.push(mapSpreadsheetRow(sheetName, idx + 2, rawRow));
        }
      });
    }

    if (textSections.length === 0 && spreadsheetRows.length === 0) {
      throw new Error(`Spreadsheet "${filename}" contains no readable rows or cells.`);
    }

    return {
      fileType,
      pageCount: workbook.SheetNames.length,
      sheetCount: workbook.SheetNames.length,
      extractedText: textSections.join('\n\n'),
      spreadsheetRows,
      needsOcr: false,
      imageQualityScore: null,
      qualityWarnings,
      fileHash,
    };
  }

  throw new Error(`Unsupported document format: ${fileType}`);
}
