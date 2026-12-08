import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { PNG } from 'pngjs';
import { parseDocumentBuffer, detectDocumentType } from '../src/server/parsers.ts';
import { validateExtractedInvoice, crossVerifyDocuments } from '../src/server/validator.ts';
import { DEFAULT_SETTINGS } from '../src/server/db.ts';
import { runLabeledEvaluationSuite } from '../src/server/evaluator.ts';
import { createAppServer } from '../server.ts';
import type { DocumentRecord } from '../src/types.ts';

function buildValidPdfBuffer(textLines: string[]): Buffer {
  const ops = textLines.map((l, i) => (i === 0 ? `(${l}) Tj` : `0 -18 Td (${l}) Tj`)).join(' ');
  const stream = `BT /F1 12 Tf 50 750 Td ${ops} ET`;
  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const o of objs) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += o;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

test('Task 1: detectDocumentType identifies all supported formats', () => {
  assert.equal(detectDocumentType('invoice.pdf'), 'PDF');
  assert.equal(detectDocumentType('scan.JPG'), 'JPG');
  assert.equal(detectDocumentType('receipt.png'), 'PNG');
  assert.equal(detectDocumentType('fax.tiff'), 'TIFF');
  assert.equal(detectDocumentType('ledger.xlsx'), 'XLSX');
  assert.equal(detectDocumentType('legacy.xls'), 'XLS');
  assert.equal(detectDocumentType('export.csv'), 'CSV');
  assert.equal(detectDocumentType('malware.exe'), null);
});

test('Task 1: PDF parser extracts digital text and rejects corrupted PDF', async () => {
  const buf = buildValidPdfBuffer(['Invoice No: TST-101', 'Supplier: Acme Corp', 'Total: 250.00']);
  const parsed = await parseDocumentBuffer(buf, 'test.pdf', 'PDF');
  assert.equal(parsed.pageCount, 1);
  assert.match(parsed.extractedText, /TST-101/);

  await assert.rejects(
    () => parseDocumentBuffer(Buffer.from('BAD_PDF_BYTES'), 'bad.pdf', 'PDF'),
    /Corrupted PDF/
  );
});

test('Task 1: Multi-sheet XLSX and CSV parsers extract structured rows', async () => {
  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet([
    { InvoiceNo: 'X-1', Supplier: 'Vendor A', Subtotal: 100, Tax: 10, Total: 110, Currency: 'USD' },
  ]);
  const ws2 = XLSX.utils.json_to_sheet([{ Note: 'Summary Sheet' }]);
  XLSX.utils.book_append_sheet(wb, ws1, 'Invoices');
  XLSX.utils.book_append_sheet(wb, ws2, 'Notes');
  const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

  const parsedXlsx = await parseDocumentBuffer(xlsxBuf, 'multi.xlsx', 'XLSX');
  assert.equal(parsedXlsx.sheetCount, 2);
  assert.equal(parsedXlsx.spreadsheetRows[0].invoiceNumber, 'X-1');
  assert.equal(parsedXlsx.spreadsheetRows[0].total, 110);

  const csvBuf = Buffer.from('InvoiceNo,Supplier,Total\nC-9,CSV Supply,450.50\n', 'utf8');
  const parsedCsv = await parseDocumentBuffer(csvBuf, 'batch.csv', 'CSV');
  assert.equal(parsedCsv.spreadsheetRows[0].invoiceNumber, 'C-9');
  assert.equal(parsedCsv.spreadsheetRows[0].total, 450.5);
});

test('Task 1: PNG image quality heuristic and corruption guard', async () => {
  const png = new PNG({ width: 300, height: 300 });
  const validBuf = PNG.sync.write(png);
  const parsed = await parseDocumentBuffer(validBuf, 'scan.png', 'PNG');
  assert.equal(parsed.needsOcr, true);
  assert.ok(parsed.imageQualityScore !== null);

  await assert.rejects(
    () => parseDocumentBuffer(Buffer.from('NOT_A_PNG'), 'corrupt.png', 'PNG'),
    /Corrupted PNG/
  );
});

test('Task 3: Validation catches missing fields, math mismatches, and duplicates', () => {
  const res = validateExtractedInvoice(
    {
      invoiceNumber: 'INV-DUP-1',
      invoiceDate: null,
      supplierName: 'Acme Corp',
      customerName: 'Buyer Ltd',
      subtotal: 100,
      tax: 15,
      total: 125, // 100 + 15 != 125
      currency: 'USD',
      lineItems: [{ description: 'Item', quantity: 2, unitPrice: 40, total: 90 }], // 2*40 != 90 & 90 != 100
      uncertainFields: [],
      extractionConfidence: 0.9,
    },
    {
      documentId: 'new-doc',
      fileHash: 'hash-new',
      ocrConfidence: 0.9,
      imageQualityScore: null,
      existingDocuments: [
        {
          id: 'old-doc',
          filename: 'old.pdf',
          fileHash: 'hash-old',
          invoiceNumber: 'INV-DUP-1',
          supplierName: 'Acme Corp',
        },
      ],
      settings: DEFAULT_SETTINGS,
    }
  );

  const codes = res.issues.map((i) => i.code);
  assert.ok(codes.includes('MISSING_REQUIRED_FIELD'));
  assert.ok(codes.includes('LINE_ITEM_MATH_MISMATCH'));
  assert.ok(codes.includes('LINE_ITEMS_SUBTOTAL_MISMATCH'));
  assert.ok(codes.includes('TOTAL_CALCULATION_MISMATCH'));
  assert.ok(codes.includes('DUPLICATE_INVOICE'));
  assert.equal(res.requiresReview, true);
});

test('Task 3: Cross-verification supports PDF-to-PDF and PDF-to-Excel reconciliation', () => {
  const now = new Date().toISOString();
  const pdfDoc: DocumentRecord = {
    id: 'pdf-1',
    filename: 'inv.pdf',
    fileType: 'PDF',
    fileSizeBytes: 1000,
    pageCount: 1,
    sheetCount: 0,
    status: 'completed',
    progressPercent: 100,
    currentStage: 'Done',
    extractedText: '',
    extractedData: {
      invoiceNumber: 'INV-500',
      invoiceDate: '2025-12-01',
      supplierName: 'Alpha LLC',
      customerName: 'Omega Inc',
      subtotal: 1000,
      tax: 100,
      total: 1100,
      currency: 'USD',
      lineItems: [{ description: 'Cloud Hosting', quantity: 1, unitPrice: 1000, total: 1000 }],
      uncertainFields: [],
      extractionConfidence: 0.98,
    },
    spreadsheetRows: [],
    validationErrors: [],
    processingHistory: [],
    processingTimeMs: 120,
    ocrConfidence: 0.98,
    imageQualityScore: null,
    isDuplicateOf: null,
    needsOcr: false,
    errorMessage: null,
    fileHash: 'h1',
    previewImageUrl: null,
    createdAt: now,
    updatedAt: now,
  };

  const poDoc: DocumentRecord = { ...pdfDoc, id: 'pdf-2', filename: 'po.pdf' };
  const matchRes = crossVerifyDocuments(pdfDoc, poDoc);
  assert.equal(matchRes.overallStatus, 'verified');
  assert.equal(matchRes.matchScore, 100);

  const excelDoc: DocumentRecord = {
    ...pdfDoc,
    id: 'xlsx-1',
    filename: 'ledger.xlsx',
    fileType: 'XLSX',
    spreadsheetRows: [
      {
        sheetName: 'Invoices',
        rowIndex: 2,
        invoiceNumber: 'INV-500',
        invoiceDate: '2025-12-01',
        supplierName: 'Alpha LLC',
        customerName: 'Omega Inc',
        subtotal: 1000,
        tax: 80,
        total: 1080,
        currency: 'USD',
        rawRow: {},
      },
    ],
  };

  const mismatchRes = crossVerifyDocuments(pdfDoc, excelDoc);
  assert.equal(mismatchRes.overallStatus, 'discrepancy');
  assert.equal(mismatchRes.matchedSpreadsheetRow, 2);
});

test('Task 7: Labeled dataset evaluation suite executes cleanly with measured metrics', async () => {
  const report = await runLabeledEvaluationSuite();
  assert.equal(report.datasetSize, 6);
  assert.equal(report.overallFieldAccuracy, 100);
  assert.equal(report.validationRecall, 100);
  assert.equal(report.unitTestsPassed, report.unitTestsTotal);
});

test('Task 4: REST API endpoints respond correctly and enforce authentication', async () => {
  const app = await createAppServer({ skipVite: true });
  const server = app.listen(0);
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 3000;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    const healthJson = await health.json();
    assert.equal(healthJson.ok, true);

    const cmsRes = await fetch(`${baseUrl}/api/cms/info`);
    assert.equal(cmsRes.status, 200);
    const cmsJson = await cmsRes.json();
    assert.equal(cmsJson.projectRoot, 'public_html/bk-scanai');
    assert.equal(cmsJson.adminUrl, '/ws-admin/');
    assert.equal(cmsJson.settingsUrl, '/ws-admin/plugin-page?slug=bk-scanai-settings');

    const docsUnauth = await fetch(`${baseUrl}/api/documents`);
    assert.equal(docsUnauth.status, 401);

    const metricsUnauth = await fetch(`${baseUrl}/api/metrics`);
    assert.equal(metricsUnauth.status, 401);
  } finally {
    server.close();
  }
});
