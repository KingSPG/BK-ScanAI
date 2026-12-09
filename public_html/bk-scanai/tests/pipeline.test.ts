import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import * as XLSX from 'xlsx';
import { PNG } from 'pngjs';
import UTIF from 'utif';
import { parseDocumentBuffer, detectDocumentType } from '../src/server/parsers.ts';
import { validateExtractedInvoice, crossVerifyDocuments } from '../src/server/validator.ts';
import {
  DEFAULT_SETTINGS,
  deleteAiProviderAdmin,
  getPlatformConfig,
  savePlatformConfig,
  upsertAiProviderAdmin,
} from '../src/server/db.ts';
import { encryptSecret, decryptSecret, maskSecretKey } from '../src/server/crypto.ts';
import { createWorkshopBridgeSignature, hasAdminPermission } from '../src/server/auth.ts';
import { extractInvoiceWithFailover } from '../src/server/aiProviders.ts';
import { createPool } from '../../../src/db/index.ts';
import { runLabeledEvaluationSuite } from '../src/server/evaluator.ts';
import { createAppServer } from '../server.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import JSZip from 'jszip';
import {
  addDataEntryBlock,
  applyDataEntryCorrection,
  applyDataEntryTableCorrection,
  createAndProcessDataEntryJob,
  getDataEntryAnalyticsAdmin,
  listDataEntryLogs,
  parseDocumentPipeline,
  preprocessAndEnhanceImage,
  reconstructDocumentFromText,
  reprocessDataEntryJob,
} from '../src/server/dataEntryService.ts';
import {
  generateDocxExport,
  generateJsonExport,
  generatePdfExport,
  generateTxtExport,
  generateXlsxExport,
  generateZipExport,
} from '../src/server/dataEntryExporter.ts';
import {
  DEFAULT_DATA_ENTRY_SETTINGS,
  DEFAULT_PLATFORM_CONFIG,
  type DataEntryDocument,
  type DocumentRecord,
  type UserProfileRecord,
} from '../src/types.ts';

test.after(async () => {
  await createPool()
    .end()
    .catch(() => {});
});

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

function buildMultiPagePdfBuffer(pageCount: number): Buffer {
  const pageIds: number[] = [];
  const objs: string[] = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    'PLACEHOLDER_PAGES',
    '3 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];
  let nextId = 4;
  for (let p = 1; p <= pageCount; p++) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageIds.push(pageId);
    const stream = `BT /F1 12 Tf 50 750 Td (Invoice Packet Page ${p}) Tj ET`;
    objs.push(
      `${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R >> >> >> endobj\n`
    );
    objs.push(
      `${contentId} 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n`
    );
  }
  objs[1] = `2 0 obj << /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >> endobj\n`;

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

test('Task 1: TIFF decoder parses valid RGBA TIFF and rejects invalid TIFF', async () => {
  const rgba = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 240;
    rgba[i + 1] = 240;
    rgba[i + 2] = 240;
    rgba[i + 3] = 255;
  }
  const encoded = (
    UTIF as unknown as { encodeImage: (data: Uint8Array, w: number, h: number) => ArrayBuffer }
  ).encodeImage(rgba, 64, 64);
  const parsed = await parseDocumentBuffer(Buffer.from(encoded), 'scan.tiff', 'TIFF');
  assert.equal(parsed.needsOcr, true);
  assert.equal(parsed.pageCount, 1);
  assert.ok(parsed.previewImageBase64 && parsed.previewImageBase64.startsWith('data:image/png;base64,'));

  await assert.rejects(
    () => parseDocumentBuffer(Buffer.from('BAD_TIFF_BYTES'), 'bad.tiff', 'TIFF'),
    /Corrupted|TIFF/
  );
});

test('Task 1: Large multi-page PDF processes in bounded 25-page chunks cleanly', async () => {
  const buf = buildMultiPagePdfBuffer(30);
  const progressMessages: string[] = [];
  const parsed = await parseDocumentBuffer(buf, 'packet_30p.pdf', 'PDF', {
    maxPagesPerChunk: 25,
    onProgress: (_pct, msg) => progressMessages.push(msg),
  });
  assert.equal(parsed.pageCount, 30);
  assert.ok(progressMessages.some((m) => m.includes('1-25 of 30')));
  assert.ok(progressMessages.some((m) => m.includes('26-30 of 30')));
  assert.match(parsed.extractedText, /--- Page 1 ---/);
  assert.match(parsed.extractedText, /--- Page 30 ---/);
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
    assert.equal(cmsJson.adminUrl, undefined);
    assert.equal(cmsJson.settingsUrl, undefined);

    const docsUnauth = await fetch(`${baseUrl}/api/documents`);
    assert.equal(docsUnauth.status, 401);

    const metricsUnauth = await fetch(`${baseUrl}/api/metrics`);
    assert.equal(metricsUnauth.status, 401);

    const cfgRes = await fetch(`${baseUrl}/api/platform-config`);
    assert.equal(cfgRes.status, 200);
    const cfgJson = await cfgRes.json();
    assert.ok(cfgJson.config?.homepage?.siteName);
    assert.ok(cfgJson.config?.dashboard?.modules?.dashboard);
    assert.ok(typeof cfgJson.config?.pricing?.proMonthly === 'number');

    const cfgPutUnauth = await fetch(`${baseUrl}/api/platform-config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: cfgJson.config }),
    });
    assert.equal(cfgPutUnauth.status, 401);

    // RBAC separation: user-only endpoints & admin endpoints require credentials
    const adminOverviewUnauth = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(adminOverviewUnauth.status, 401);

    const adminProvidersUnauth = await fetch(`${baseUrl}/api/admin/ai-providers`);
    assert.equal(adminProvidersUnauth.status, 401);

    // Tampered Workshop Admin HMAC signature must be rejected
    const badSigRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: {
        'x-workshop-admin-signature': '0000bad',
        'x-workshop-admin-ts': String(Date.now()),
        'x-workshop-admin-user': 'attacker@example.com',
      },
    });
    assert.equal(badSigRes.status, 401);

    // Valid Workshop Admin HMAC bridge credentials succeed and never expose raw API keys
    const ts = Date.now();
    const actor = 'md.delowarhossen.pathan@gmail.com';
    const sig = createWorkshopBridgeSignature(actor, ts);
    const bridgeHeaders = {
      'Content-Type': 'application/json',
      'x-workshop-admin-signature': sig,
      'x-workshop-admin-ts': String(ts),
      'x-workshop-admin-user': actor,
    };

    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, { headers: bridgeHeaders });
    assert.equal(overviewRes.status, 200);

    const testSecret = 'sk-test-vault-secret-9999';
    const createProvRes = await fetch(`${baseUrl}/api/admin/ai-providers`, {
      method: 'POST',
      headers: bridgeHeaders,
      body: JSON.stringify({
        name: 'RBAC Test Provider',
        providerType: 'openai',
        baseUrl: 'https://api.openai.com/v1',
        authType: 'bearer',
        apiKey: testSecret,
        defaultModel: 'gpt-4o-mini',
        priority: 99,
        enabled: false,
      }),
    });
    assert.equal(createProvRes.status, 201);
    const createdJson = await createProvRes.json();
    const createdId = createdJson.provider?.id as string;
    assert.ok(createdId);
    assert.equal(createdJson.provider.hasApiKey, true);
    assert.equal(createdJson.provider.keyHint, '••••9999');

    try {
      const listProvRes = await fetch(`${baseUrl}/api/admin/ai-providers`, {
        headers: bridgeHeaders,
      });
      assert.equal(listProvRes.status, 200);
      const listText = await listProvRes.text();
      assert.equal(listText.includes(testSecret), false);
    } finally {
      await fetch(`${baseUrl}/api/admin/ai-providers/${encodeURIComponent(createdId)}`, {
        method: 'DELETE',
        headers: bridgeHeaders,
      });
    }
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});

test('Security: AES-256-GCM key vault encrypts, decrypts, and masks secrets cleanly', () => {
  const raw = 'sk-live-enterprise-key-4321';
  const encrypted = encryptSecret(raw);
  assert.ok(encrypted.startsWith('v1:'));
  assert.equal(encrypted.includes(raw), false);
  assert.equal(decryptSecret(encrypted), raw);
  assert.equal(decryptSecret('invalid-payload'), null);
  assert.equal(maskSecretKey(raw), '••••4321');
  assert.equal(maskSecretKey('ab'), '••••');
});

test('AI Services: Multi-provider automatic failover switches to backup provider on HTTP 500', async () => {
  let primaryHits = 0;
  let fallbackHits = 0;

  const mockAiServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      void body;
      if (req.url?.includes('/primary/')) {
        primaryHits += 1;
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: { message: 'Simulated primary outage' } }));
        return;
      }
      if (req.url?.includes('/fallback/')) {
        fallbackHits += 1;
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            model: 'mock-fallback-v1',
            usage: { prompt_tokens: 120, completion_tokens: 45 },
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    invoiceNumber: 'INV-FAILOVER-77',
                    invoiceDate: '2026-01-15',
                    supplierName: 'Failover Supply Ltd',
                    customerName: 'BK ScanAI QA',
                    subtotal: 200,
                    tax: 20,
                    total: 220,
                    currency: 'USD',
                    lineItems: [
                      { description: 'OCR Cluster', quantity: 2, unitPrice: 100, total: 200 },
                    ],
                    uncertainFields: [],
                    extractionConfidence: 0.99,
                    rawNotes: 'Mock fallback extraction',
                  }),
                },
              },
            ],
          })
        );
        return;
      }
      res.statusCode = 404;
      res.end();
    });
  });

  await new Promise<void>((resolve) => mockAiServer.listen(0, '127.0.0.1', () => resolve()));
  const addr = mockAiServer.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const mockBase = `http://127.0.0.1:${port}`;

  const origConfig = await getPlatformConfig();
  const failProv = await upsertAiProviderAdmin({
    name: 'Test Failing Primary',
    providerType: 'custom',
    baseUrl: `${mockBase}/primary/v1`,
    authType: 'bearer',
    apiKey: 'mock-key-fail-1111',
    defaultModel: 'mock-primary-v1',
    taskAssignments: ['extraction'],
    priority: 0,
    isPrimary: false,
    isFallback: true,
    enabled: true,
  });
  const okProv = await upsertAiProviderAdmin({
    name: 'Test Healthy Fallback',
    providerType: 'custom',
    baseUrl: `${mockBase}/fallback/v1`,
    authType: 'bearer',
    apiKey: 'mock-key-ok-2222',
    defaultModel: 'mock-fallback-v1',
    taskAssignments: ['extraction'],
    priority: 0,
    isPrimary: false,
    isFallback: true,
    enabled: true,
  });

  try {
    await savePlatformConfig({
      ...origConfig,
      aiServices: {
        ...origConfig.aiServices,
        autoFailover: true,
        taskRouting: {
          ...origConfig.aiServices.taskRouting,
          extraction: failProv.id,
        },
      },
    });

    const res = await extractInvoiceWithFailover(
      {
        fileType: 'PDF',
        extractedText: 'Invoice INV-FAILOVER-77 Total 220.00 USD',
        pageCount: 1,
        sheetCount: 0,
        needsOcr: false,
        imageQualityScore: null,
        qualityWarnings: [],
        fileHash: 'test-hash-failover',
        spreadsheetRows: [],
        previewImageBase64: undefined,
      },
      'failover-test.pdf',
      { taskType: 'extraction' }
    );

    assert.equal(primaryHits, 1);
    assert.equal(fallbackHits, 1);
    assert.equal(res.failoverTriggered, true);
    assert.equal(res.providerUsed, 'Test Healthy Fallback');
    assert.equal(res.extracted.invoiceNumber, 'INV-FAILOVER-77');
    assert.equal(res.extracted.total, 220);
  } finally {
    await savePlatformConfig(origConfig);
    await deleteAiProviderAdmin(failProv.id);
    await deleteAiProviderAdmin(okProv.id);
    mockAiServer.closeAllConnections?.();
    mockAiServer.close();
  }
});

test('Workshop Policy: Custom validation rules and cross-verification tolerance are enforced', () => {
  const customRuleRes = validateExtractedInvoice(
    {
      invoiceNumber: 'INV-900',
      invoiceDate: '2026-01-10',
      supplierName: 'Global Freight',
      customerName: 'BK Corp',
      subtotal: 12000,
      tax: 0,
      total: 12000,
      currency: 'EUR',
      lineItems: [{ description: 'Air Cargo', quantity: 1, unitPrice: 12000, total: 12000 }],
      uncertainFields: [],
      extractionConfidence: 0.99,
    },
    {
      documentId: 'doc-custom-1',
      fileHash: 'hash-custom-1',
      ocrConfidence: 0.99,
      imageQualityScore: null,
      existingDocuments: [],
      settings: DEFAULT_SETTINGS,
      validationConfig: {
        ...DEFAULT_PLATFORM_CONFIG.validationConfig,
        customRules: [
          {
            id: 'cap10k',
            name: 'High-Value Threshold',
            description: 'Flag invoices exceeding 10000 for audit',
            field: 'total',
            operator: 'lte',
            value: '10000',
            severity: 'warning',
            message: 'Total exceeds $10,000 approval limit.',
            enabled: true,
            requireManualReview: true,
          },
          {
            id: 'usdonly',
            name: 'Invoice Prefix Check',
            description: 'Must match INV-###',
            field: 'invoiceNumber',
            operator: 'regex',
            value: '^INV-\\d+$',
            severity: 'error',
            message: 'Invoice number format invalid.',
            enabled: true,
            requireManualReview: false,
          },
        ],
      },
    }
  );

  assert.equal(customRuleRes.requiresReview, true);
  assert.ok(customRuleRes.issues.some((i) => i.code === 'CUSTOM_RULE_CAP10K'));
  assert.equal(
    customRuleRes.issues.some((i) => i.code === 'CUSTOM_RULE_USDONLY'),
    false
  );

  const now = new Date().toISOString();
  const baseDoc: DocumentRecord = {
    id: 'tol-1',
    filename: 'tol-a.pdf',
    fileType: 'PDF',
    fileSizeBytes: 500,
    pageCount: 1,
    sheetCount: 0,
    status: 'completed',
    progressPercent: 100,
    currentStage: 'Done',
    extractedText: '',
    extractedData: {
      invoiceNumber: 'INV-700',
      invoiceDate: '2026-02-01',
      supplierName: 'Beta Ltd',
      customerName: 'Gamma Inc',
      subtotal: 500,
      tax: 50,
      total: 550,
      currency: 'USD',
      lineItems: [],
      uncertainFields: [],
      extractionConfidence: 0.99,
    },
    spreadsheetRows: [],
    validationErrors: [],
    processingHistory: [],
    processingTimeMs: 50,
    ocrConfidence: 0.99,
    imageQualityScore: null,
    isDuplicateOf: null,
    needsOcr: false,
    errorMessage: null,
    fileHash: 'h-tol-1',
    previewImageUrl: null,
    createdAt: now,
    updatedAt: now,
  };
  const docWithSmallDelta: DocumentRecord = {
    ...baseDoc,
    id: 'tol-2',
    filename: 'tol-b.pdf',
    extractedData: {
      ...baseDoc.extractedData!,
      total: 550.4,
    },
  };

  const lenient = crossVerifyDocuments(baseDoc, docWithSmallDelta, 0.5, {
    ...DEFAULT_PLATFORM_CONFIG.crossVerificationConfig,
    tolerance: 0.5,
  });
  assert.equal(lenient.overallStatus, 'verified');
});

test('Workshop RBAC: hasAdminPermission enforces granular admin roles and denies standard users', () => {
  const makeProfile = (role: UserProfileRecord['role']): UserProfileRecord => ({
    uid: `u-${role}`,
    email: `${role}@bkscanai.com`,
    displayName: role,
    role,
    status: 'active',
    plan: 'enterprise',
    creditsBalance: 1000,
    creditsUsed: 0,
    monthlyDocLimit: 10000,
    permissions: [],
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  });

  assert.equal(hasAdminPermission(makeProfile('super_admin'), 'admin:billing'), true);
  assert.equal(hasAdminPermission(makeProfile('ai_service_manager'), 'admin:ai_providers'), true);
  assert.equal(hasAdminPermission(makeProfile('ai_service_manager'), 'admin:billing'), false);
  assert.equal(hasAdminPermission(makeProfile('doc_processing_manager'), 'admin:queue'), true);
  assert.equal(hasAdminPermission(makeProfile('auditor'), 'admin:audit'), true);
  assert.equal(hasAdminPermission(makeProfile('auditor'), 'admin:users'), false);
  assert.equal(hasAdminPermission(makeProfile('user'), 'admin:overview'), false);
});

function computeCerWer(reference: string, hypothesis: string): { cer: number; wer: number } {
  const levenshtein = (a: string[], b: string[]): number => {
    const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
      Array(b.length + 1).fill(0)
    );
    for (let i = 0; i <= a.length; i++) dp[i][0] = i;
    for (let j = 0; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return dp[a.length][b.length];
  };

  const refChars = reference.replace(/\s+/g, '').split('');
  const hypChars = hypothesis.replace(/\s+/g, '').split('');
  const refWords = reference.trim().split(/\s+/).filter(Boolean);
  const hypWords = hypothesis.trim().split(/\s+/).filter(Boolean);

  const cer = refChars.length ? levenshtein(refChars, hypChars) / refChars.length : 0;
  const wer = refWords.length ? levenshtein(refWords, hypWords) / refWords.length : 0;
  return { cer, wer };
}

test('BK Data Entry: Non-destructive image enhancement upscales low-res PNG and boosts contrast without mutating source', async () => {
  const w = 160;
  const h = 120;
  const png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isTextPixel = x > 30 && x < 120 && y % 12 < 4;
      const v = isTextPixel ? 115 : 145;
      png.data[idx] = v;
      png.data[idx + 1] = v;
      png.data[idx + 2] = v;
      png.data[idx + 3] = 255;
    }
  }
  const origBuf = PNG.sync.write(png);
  const origHash = crypto.createHash('sha256').update(origBuf).digest('hex');

  const enhanced = await preprocessAndEnhanceImage(
    origBuf,
    'lowres_faded.png',
    DEFAULT_DATA_ENTRY_SETTINGS.enhancementToggles,
    DEFAULT_DATA_ENTRY_SETTINGS.enhancementSettings,
    'extreme_recovery'
  );

  // Source buffer remains byte-for-byte identical
  assert.equal(crypto.createHash('sha256').update(origBuf).digest('hex'), origHash);
  assert.ok(enhanced.enhancementsApplied.includes('bilinear_2x_upscaling'));
  assert.ok(enhanced.enhancementsApplied.includes('adaptive_contrast_stretch'));
  assert.ok(enhanced.width >= w * 2);
  assert.ok(enhanced.height >= h * 2);
  assert.ok(enhanced.enhancedBuffer);
  const decodedEnhanced = PNG.sync.read(enhanced.enhancedBuffer!);
  assert.equal(decodedEnhanced.width, enhanced.width);
  assert.equal(decodedEnhanced.height, enhanced.height);
});

test('BK Data Entry: Multilingual reconstruction preserves Bengali/English and flags uncertain tokens without hallucination', () => {
  const sampleText = [
    'INVOICE STATEMENT 2026',
    'বিল নম্বর: BK-৯০১',
    'Item | Qty | Total',
    'Server Audit | 2 | 4500',
    'Note: Signature [UNCERTAIN: 0.42] verified on 12/??/2026',
  ].join('\n');

  const reconstructed = reconstructDocumentFromText(
    sampleText,
    1,
    DEFAULT_DATA_ENTRY_SETTINGS.confidenceThresholds
  );

  assert.ok(reconstructed.blocks.length >= 3);
  assert.equal(reconstructed.tables.length, 1);
  assert.deepEqual(reconstructed.tables[0].headers, ['Item', 'Qty', 'Total']);
  assert.deepEqual(reconstructed.tables[0].rows[0], ['Server Audit', '2', '4500']);

  const flaggedBlock = reconstructed.blocks.find((b) => (b.uncertainWords?.length || 0) > 0);
  assert.ok(flaggedBlock, 'Expected uncertain tokens to be flagged for human review');
  assert.equal(flaggedBlock?.status, 'requires_review');
  assert.ok(flaggedBlock?.uncertainWords?.some((u) => (u.suggestions?.length || 0) > 0));
});

test('BK Data Entry: OpenXML DOCX parser extracts structured headings, paragraphs, and tables cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-de-docx-'));
  try {
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
    );
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
    );
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>ANNUAL LEDGER SUMMARY</w:t></w:r></w:p>
    <w:p><w:r><w:t>Prepared by BK ScanAI Operator in Dhaka.</w:t></w:r></w:p>
    <w:tbl>
      <w:tr><w:tc><w:p><w:r><w:t>Account</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Amount</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:p><w:r><w:t>Operations</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>12500</w:t></w:r></w:p></w:tc></w:tr>
    </w:tbl>
  </w:body>
</w:document>`
    );

    const docxPath = path.join(tmpDir, 'ledger.docx');
    fs.writeFileSync(docxPath, await zip.generateAsync({ type: 'nodebuffer' }));

    const parsedDoc = await parseDocumentPipeline(
      docxPath,
      'ledger.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      DEFAULT_DATA_ENTRY_SETTINGS
    );

    assert.equal(parsedDoc.detectedFormat, 'DOCX');
    assert.ok(parsedDoc.pages[0].blocks.some((b) => b.text.includes('ANNUAL LEDGER SUMMARY')));
    assert.ok(parsedDoc.pages[0].blocks.some((b) => b.text.includes('Prepared by BK ScanAI Operator')));
    assert.equal(parsedDoc.pages[0].tables.length, 1);
    assert.deepEqual(parsedDoc.pages[0].tables[0].headers, ['Account', 'Amount']);
    assert.deepEqual(parsedDoc.pages[0].tables[0].rows[0], ['Operations', '12500']);

    const { cer, wer } = computeCerWer(
      'ANNUAL LEDGER SUMMARY Prepared by BK ScanAI Operator in Dhaka.',
      parsedDoc.pages[0].blocks.map((b) => b.text).join(' ')
    );
    assert.equal(cer, 0);
    assert.equal(wer, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('BK Data Entry: Multi-format exports (TXT, JSON, DOCX, XLSX, Unicode PDF, ZIP) handle English, Bengali, Arabic, and Hindi cleanly', async () => {
  const now = new Date().toISOString();
  const sampleDoc: DataEntryDocument = {
    id: 'dedoc_export_test',
    jobId: 'dejob_export_test',
    filename: 'multilingual_statement.pdf',
    fileSizeBytes: 2048,
    mimeType: 'application/pdf',
    detectedFormat: 'PDF',
    originalPath: '/tmp/nonexistent',
    pageCount: 1,
    detectedLanguage: 'multilingual',
    orientation: 0,
    qualityScore: 0.94,
    qualityIssues: [],
    enhancementsApplied: ['contrast_enhancement'],
    ocrEngineUsed: 'gemini-4-hydrogen',
    status: 'completed',
    confidenceScore: 0.97,
    uncertainBlocksCount: 0,
    headerText: 'BK ScanAI Header',
    footerText: 'Page 1 Confidential',
    pages: [
      {
        pageNumber: 1,
        width: 800,
        height: 1100,
        headerText: 'BK ScanAI Header',
        footerText: 'Page 1 Confidential',
        blocks: [
          {
            id: 'b1',
            type: 'title',
            text: 'Multilingual Audit Report — বাংলা প্রতিবেদন',
            confidence: 0.99,
            status: 'successfully_recognized',
            boundingBox: { x: 0.08, y: 0.05, width: 0.84, height: 0.06 },
            originalOcrText: 'Multilingual Audit Report — বাংলা প্রতিবেদন',
            fontStyle: { bold: true, alignment: 'center', fontSize: 'title' },
          },
          {
            id: 'b2',
            type: 'paragraph',
            text: 'English verified • বাংলা হিসাব • العربية التقرير • हिन्दी विवरण',
            confidence: 0.96,
            status: 'successfully_recognized',
            boundingBox: { x: 0.08, y: 0.14, width: 0.84, height: 0.06 },
            originalOcrText: 'English verified • বাংলা হিসাব • العربية التقرير • हिन्दी विवरण',
          },
        ],
        tables: [
          {
            id: 't1',
            title: 'Financial Summary',
            headers: ['Code', 'Description', 'Amount'],
            rows: [
              ['A-101', 'Cloud OCR Services', '1500.50'],
              ['A-102', 'বাংলা ডেটা এন্ট্রি', '2400'],
            ],
            mergedCells: [{ row: 1, col: 0, rowSpan: 1, colSpan: 1 }],
            confidence: 0.98,
            hasBorders: true,
          },
        ],
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  const txt = generateTxtExport(sampleDoc);
  assert.match(txt, /বাংলা প্রতিবেদন/);
  assert.match(txt, /Financial Summary/);

  const jsonParsed = JSON.parse(generateJsonExport(sampleDoc));
  assert.equal(jsonParsed.document_name, 'multilingual_statement.pdf');
  assert.equal(jsonParsed.pages[0].tables[0].rows.length, 2);

  const docxBuf = await generateDocxExport(sampleDoc);
  const docxZip = await JSZip.loadAsync(docxBuf);
  const docXml = await docxZip.file('word/document.xml')?.async('string');
  assert.ok(docXml && docXml.includes('বাংলা প্রতিবেদন'));

  const xlsxBuf = generateXlsxExport(sampleDoc);
  const wb = XLSX.read(xlsxBuf, { type: 'buffer' });
  assert.ok(wb.SheetNames.includes('Table_1_P1'));
  const sheetRows = XLSX.utils.sheet_to_json(wb.Sheets['Table_1_P1'], { range: 1 }) as Array<Record<string, unknown>>;
  assert.equal(sheetRows[0].Amount, 1500.5);

  const pdfBuf = await generatePdfExport(sampleDoc);
  assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-');
  assert.ok(pdfBuf.length > 2000);

  const zipBuf = await generateZipExport(sampleDoc, {
    txt: true,
    json: true,
    docx: true,
    xlsx: false,
    pdf: true,
    zip: true,
  });
  const bundleZip = await JSZip.loadAsync(zipBuf);
  const entryNames = Object.keys(bundleZip.files);
  assert.ok(entryNames.some((n) => n.endsWith('.txt')));
  assert.ok(entryNames.some((n) => n.endsWith('.json')));
  assert.ok(entryNames.some((n) => n.endsWith('.docx')));
  assert.ok(entryNames.some((n) => n.endsWith('.pdf')));
  assert.equal(
    entryNames.some((n) => n.endsWith('.xlsx')),
    false,
    'Disabled export format should be excluded from ZIP bundle'
  );
});

test('BK Data Entry: Job lifecycle supports HITL corrections, adding blocks, table edits, reprocessing, and admin telemetry', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-de-job-'));
  const txtPath = path.join(tmpDir, 'notes.txt');
  fs.writeFileSync(txtPath, 'MEMO TITLE\nAmount due: [UNCERTAIN: 0.45] USD\nCol1 | Col2\nVal1 | 100\n', 'utf8');

  const testUid = 'test-de-operator-uid';
  let createdJobId = '';

  try {
    const job = await createAndProcessDataEntryJob(
      testUid,
      'Test Session',
      [
        {
          filename: 'notes.txt',
          originalPath: txtPath,
          fileSizeBytes: fs.statSync(txtPath).size,
          mimeType: 'text/plain',
        },
      ],
      { processingMode: 'auto' }
    );
    createdJobId = job.id;

    assert.equal(job.totalFiles, 1);
    const doc = job.documents[0];
    assert.ok(doc.pages[0].blocks.length >= 2);
    const uncertainBlock = doc.pages[0].blocks.find((b) => b.status === 'requires_review');
    assert.ok(uncertainBlock);

    const corrected = await applyDataEntryCorrection(
      job.id,
      doc.id,
      uncertainBlock!.id,
      'Amount due: 500.00 USD',
      true,
      testUid
    );
    assert.equal(corrected.updatedBlock.status, 'manually_corrected');
    assert.equal(corrected.job.documents[0].correctionHistory?.length, 1);

    const added = await addDataEntryBlock(
      job.id,
      doc.id,
      1,
      { type: 'heading', text: 'Verified Footer Section' },
      testUid
    );
    assert.equal(added.createdBlock.type, 'heading');

    const tableId = doc.pages[0].tables[0].id;
    const editedTbl = await applyDataEntryTableCorrection(
      job.id,
      doc.id,
      tableId,
      ['Code', 'Amount'],
      [['Val1', '250']],
      testUid
    );
    assert.deepEqual(editedTbl.updatedTable.rows[0], ['Val1', '250']);

    const reprocessed = await reprocessDataEntryJob(job.id, testUid, {
      documentId: doc.id,
      qualityMode: 'high_accuracy',
    });
    assert.equal(reprocessed.documents[0].id, doc.id);

    const logs = listDataEntryLogs({ level: 'info', limit: 10 });
    assert.ok(logs.some((l) => l.jobId === job.id && l.category === 'reprocess'));

    const analytics = await getDataEntryAnalyticsAdmin();
    assert.ok(analytics.totalJobs >= 1);
    assert.ok(analytics.totalDocs >= 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    // Remove temporary test job from fallback JSON file if present
    const fallbackJobsPath = path.resolve(process.cwd(), 'data', 'data_entry_jobs.json');
    if (createdJobId && fs.existsSync(fallbackJobsPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(fallbackJobsPath, 'utf8')) as Array<{ id: string }>;
        fs.writeFileSync(
          fallbackJobsPath,
          JSON.stringify(parsed.filter((j) => j.id !== createdJobId), null, 2),
          'utf8'
        );
      } catch {
        // Ignore cleanup failure
      }
    }
  }
});


