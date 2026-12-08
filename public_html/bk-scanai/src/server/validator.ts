import crypto from 'node:crypto';
import type {
  CrossVerificationConfigPolicy,
  CrossVerificationResult,
  DocumentRecord,
  ExtractedInvoice,
  FieldComparison,
  LineItemComparison,
  SystemSettings,
  ValidationConfigPolicy,
  ValidationIssue,
} from '../types.ts';

function issue(
  code: string,
  severity: 'error' | 'warning',
  field: string,
  message: string,
  expectedValue?: string | number | null,
  actualValue?: string | number | null
): ValidationIssue {
  return {
    id: crypto.randomUUID().slice(0, 8),
    code,
    severity,
    field,
    message,
    expectedValue: expectedValue ?? null,
    actualValue: actualValue ?? null,
  };
}

export function validateExtractedInvoice(
  extracted: ExtractedInvoice | null,
  options: {
    documentId: string;
    fileHash: string;
    ocrConfidence: number | null;
    imageQualityScore: number | null;
    qualityWarnings?: string[];
    existingDocuments: Array<{
      id: string;
      filename: string;
      fileHash: string;
      invoiceNumber: string | null;
      supplierName: string | null;
    }>;
    settings: SystemSettings;
    validationConfig?: ValidationConfigPolicy;
  }
): {
  issues: ValidationIssue[];
  isDuplicateOf: string | null;
  requiresReview: boolean;
} {
  const issues: ValidationIssue[] = [];
  let isDuplicateOf: string | null = null;
  const tol = options.settings.mathTolerance ?? 0.02;
  const vc = options.validationConfig;

  if (!extracted) {
    issues.push(
      issue(
        'NO_EXTRACTED_DATA',
        'error',
        'document',
        'No structured invoice fields could be extracted from this document.'
      )
    );
    return { issues, isDuplicateOf, requiresReview: true };
  }

  // 1. Configurable required fields
  const requiredFields: Array<{ key: keyof ExtractedInvoice; label: string; enabled: boolean }> = [
    { key: 'invoiceNumber', label: 'Invoice Number', enabled: vc ? vc.requireInvoiceNumber : true },
    { key: 'invoiceDate', label: 'Invoice Date', enabled: vc ? vc.requireInvoiceDate : true },
    { key: 'supplierName', label: 'Supplier Name', enabled: vc ? vc.requireSupplier : true },
    { key: 'customerName', label: 'Customer Name', enabled: vc ? vc.requireCustomer : false },
    { key: 'total', label: 'Total Amount', enabled: true },
    { key: 'currency', label: 'Currency', enabled: vc ? vc.requireCurrency : true },
  ];

  for (const req of requiredFields) {
    if (!req.enabled) continue;
    const val = extracted[req.key];
    if (val === null || val === undefined || val === '') {
      issues.push(
        issue(
          'MISSING_REQUIRED_FIELD',
          'error',
          req.key,
          `Missing required field: ${req.label}.`
        )
      );
    }
  }

  // 2. Uncertain AI fields
  if (extracted.uncertainFields && extracted.uncertainFields.length > 0) {
    for (const uField of extracted.uncertainFields) {
      if (!issues.some((i) => i.field === uField && i.code === 'MISSING_REQUIRED_FIELD')) {
        issues.push(
          issue(
            'UNCERTAIN_FIELD',
            'warning',
            uField,
            `AI flagged "${uField}" as uncertain or partially illegible.`
          )
        );
      }
    }
  }

  // 3. Numeric sanity checks
  if (!vc || vc.blockNegativeAmounts) {
    if (extracted.total !== null && extracted.total < 0) {
      issues.push(
        issue('NEGATIVE_AMOUNT', 'error', 'total', 'Invoice total cannot be negative.', '>= 0', extracted.total)
      );
    }
    if (extracted.subtotal !== null && extracted.subtotal < 0) {
      issues.push(
        issue('NEGATIVE_AMOUNT', 'error', 'subtotal', 'Subtotal cannot be negative.', '>= 0', extracted.subtotal)
      );
    }
    if (extracted.tax !== null && extracted.tax < 0) {
      issues.push(
        issue('NEGATIVE_AMOUNT', 'error', 'tax', 'Tax amount cannot be negative.', '>= 0', extracted.tax)
      );
    }
  }

  // 4. Line-item individual arithmetic check (qty * unitPrice === total)
  if (!vc || vc.checkLineItemMath) {
    extracted.lineItems.forEach((item, index) => {
      if (item.quantity !== null && item.quantity < 0 && (!vc || vc.blockNegativeAmounts)) {
        issues.push(
          issue(
            'INVALID_LINE_ITEM_QTY',
            'error',
            `lineItems[${index}].quantity`,
            `Line item "${item.description}" has negative quantity (${item.quantity}).`,
            '>= 0',
            item.quantity
          )
        );
      }
      if (item.quantity !== null && item.unitPrice !== null && item.total !== null) {
        const expectedLineTotal = Number((item.quantity * item.unitPrice).toFixed(2));
        const diff = Math.abs(expectedLineTotal - item.total);
        if (diff > tol) {
          issues.push(
            issue(
              'LINE_ITEM_MATH_MISMATCH',
              'error',
              `lineItems[${index}].total`,
              `Line item "${item.description}" arithmetic mismatch: ${item.quantity} × ${item.unitPrice} = ${expectedLineTotal}, but document shows ${item.total}.`,
              expectedLineTotal,
              item.total
            )
          );
        }
      }
    });
  }

  // 5. Line items sum vs Subtotal
  if (!vc || vc.checkSubtotalSum) {
    const itemsWithTotal = extracted.lineItems.filter((li) => typeof li.total === 'number');
    if (itemsWithTotal.length > 0 && extracted.subtotal !== null) {
      const lineSum = Number(itemsWithTotal.reduce((s, li) => s + (li.total ?? 0), 0).toFixed(2));
      const diff = Math.abs(lineSum - extracted.subtotal);
      if (diff > tol) {
        issues.push(
          issue(
            'LINE_ITEMS_SUBTOTAL_MISMATCH',
            'error',
            'subtotal',
            `Sum of line items (${lineSum.toFixed(2)}) does not match stated subtotal (${extracted.subtotal.toFixed(2)}).`,
            lineSum,
            extracted.subtotal
          )
        );
      }
    }
  }

  // 6. Subtotal + Tax vs Total
  if (!vc || vc.checkTotalMath) {
    if (extracted.subtotal !== null && extracted.total !== null) {
      const taxVal = extracted.tax ?? 0;
      const expectedTotal = Number((extracted.subtotal + taxVal).toFixed(2));
      const diff = Math.abs(expectedTotal - extracted.total);
      if (diff > tol) {
        issues.push(
          issue(
            'TOTAL_CALCULATION_MISMATCH',
            'error',
            'total',
            `Subtotal (${extracted.subtotal.toFixed(2)}) + Tax (${taxVal.toFixed(2)}) = ${expectedTotal.toFixed(2)}, which disagrees with stated total (${extracted.total.toFixed(2)}).`,
            expectedTotal,
            extracted.total
          )
        );
      }
    }
  }

  // 7. Duplicate invoice detection
  const runDuplicateCheck =
    (vc ? vc.detectDuplicates : true) && options.settings.autoFlagDuplicates;
  if (runDuplicateCheck) {
    const normInv = extracted.invoiceNumber?.trim().toLowerCase();
    const normSupplier = extracted.supplierName?.trim().toLowerCase();

    for (const existing of options.existingDocuments) {
      if (existing.id === options.documentId) continue;

      if (existing.fileHash && existing.fileHash === options.fileHash) {
        isDuplicateOf = existing.id;
        issues.push(
          issue(
            'DUPLICATE_FILE_HASH',
            'error',
            'fileHash',
            `Exact file duplicate of "${existing.filename}" (${existing.id}).`,
            existing.filename,
            options.documentId
          )
        );
        break;
      }

      if (normInv && existing.invoiceNumber?.trim().toLowerCase() === normInv) {
        const sameSupplier =
          !normSupplier ||
          !existing.supplierName ||
          existing.supplierName.trim().toLowerCase() === normSupplier;
        if (sameSupplier) {
          isDuplicateOf = existing.id;
          issues.push(
            issue(
              'DUPLICATE_INVOICE',
              'error',
              'invoiceNumber',
              `Duplicate invoice number "${extracted.invoiceNumber}" already recorded in "${existing.filename}".`,
              'Unique Invoice #',
              extracted.invoiceNumber
            )
          );
          break;
        }
      }
    }
  }

  // 8. OCR confidence & image quality warnings
  if (
    (!vc || vc.ocrConfidenceCheck) &&
    options.ocrConfidence !== null &&
    options.ocrConfidence < options.settings.ocrConfidenceThreshold
  ) {
    issues.push(
      issue(
        'LOW_OCR_CONFIDENCE',
        'warning',
        'ocrConfidence',
        `Extraction confidence (${Math.round(options.ocrConfidence * 100)}%) is below threshold (${Math.round(options.settings.ocrConfidenceThreshold * 100)}%).`,
        `>= ${Math.round(options.settings.ocrConfidenceThreshold * 100)}%`,
        `${Math.round(options.ocrConfidence * 100)}%`
      )
    );
  }

  if (options.imageQualityScore !== null && options.imageQualityScore < 0.55) {
    issues.push(
      issue(
        'POOR_IMAGE_QUALITY',
        'warning',
        'imageQuality',
        `Low scan image quality score (${Math.round(options.imageQualityScore * 100)}%). Manual verification advised.`
      )
    );
  }

  if (options.qualityWarnings && options.qualityWarnings.length > 0) {
    for (const qw of options.qualityWarnings) {
      if (!qw.includes('routing to Gemini')) {
        issues.push(issue('SCAN_QUALITY_NOTE', 'warning', 'imageQuality', qw));
      }
    }
  }

  // 9. Admin-configured Custom Validation Rules
  let forceManualReview = false;
  if (vc && Array.isArray(vc.customRules)) {
    for (const rule of vc.customRules) {
      if (!rule.enabled) continue;
      const rawVal = extracted[rule.field];
      let violated = false;

      if (rule.operator === 'required') {
        violated = rawVal === null || rawVal === undefined || String(rawVal).trim() === '';
      } else if (rule.operator === 'equals') {
        violated = String(rawVal ?? '').trim().toLowerCase() !== rule.value.trim().toLowerCase();
      } else if (rule.operator === 'regex') {
        try {
          const re = new RegExp(rule.value);
          violated = !re.test(String(rawVal ?? ''));
        } catch {
          violated = false;
        }
      } else {
        const numVal = typeof rawVal === 'number' ? rawVal : Number(rawVal);
        const target = Number(rule.value);
        if (Number.isFinite(numVal) && Number.isFinite(target)) {
          if (rule.operator === 'gt') violated = !(numVal > target);
          else if (rule.operator === 'gte') violated = !(numVal >= target);
          else if (rule.operator === 'lt') violated = !(numVal < target);
          else if (rule.operator === 'lte') violated = !(numVal <= target);
        } else if (rawVal !== null && rawVal !== undefined) {
          violated = true;
        }
      }

      if (violated) {
        if (rule.requireManualReview) forceManualReview = true;
        issues.push(
          issue(
            `CUSTOM_RULE_${rule.id.toUpperCase()}`,
            rule.severity,
            rule.field,
            rule.message || `Custom rule "${rule.name}" violated on ${rule.field}.`,
            `${rule.operator} ${rule.value}`.trim(),
            rawVal === null || rawVal === undefined ? null : String(rawVal)
          )
        );
      }
    }
  }

  const requiresReview =
    forceManualReview || issues.some((i) => i.severity === 'error') || issues.length >= 2;
  return { issues, isDuplicateOf, requiresReview };
}

function normalizeStr(v: string | null | undefined): string {
  return (v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function compareTextField(
  field: string,
  label: string,
  valA: string | null | undefined,
  valB: string | null | undefined
): FieldComparison {
  const a = valA?.trim() || null;
  const b = valB?.trim() || null;
  if (!a && !b) {
    return { field, label, valueA: null, valueB: null, status: 'both_missing', delta: null, note: 'Absent in both documents' };
  }
  if (!a || !b) {
    return {
      field,
      label,
      valueA: a,
      valueB: b,
      status: 'missing_one',
      delta: null,
      note: !a ? 'Missing in Source A' : 'Missing in Source B',
    };
  }
  const nA = normalizeStr(a);
  const nB = normalizeStr(b);
  const match = nA === nB || nA.includes(nB) || nB.includes(nA);
  return {
    field,
    label,
    valueA: a,
    valueB: b,
    status: match ? 'match' : 'mismatch',
    delta: null,
    note: match ? 'Exact or normalized match' : `Value discrepancy ("${a}" vs "${b}")`,
  };
}

function compareNumericField(
  field: string,
  label: string,
  valA: number | null | undefined,
  valB: number | null | undefined,
  tolerance = 0.02
): FieldComparison {
  const a = typeof valA === 'number' && Number.isFinite(valA) ? valA : null;
  const b = typeof valB === 'number' && Number.isFinite(valB) ? valB : null;
  if (a === null && b === null) {
    return { field, label, valueA: null, valueB: null, status: 'both_missing', delta: null, note: 'Absent in both documents' };
  }
  if (a === null || b === null) {
    return {
      field,
      label,
      valueA: a,
      valueB: b,
      status: 'missing_one',
      delta: null,
      note: a === null ? 'Missing in Source A' : 'Missing in Source B',
    };
  }
  const delta = Number((a - b).toFixed(2));
  const match = Math.abs(delta) <= tolerance;
  return {
    field,
    label,
    valueA: a,
    valueB: b,
    status: match ? 'match' : 'mismatch',
    delta,
    note: match ? 'Reconciled within tolerance' : `Numeric variance of ${delta > 0 ? '+' : ''}${delta.toFixed(2)}`,
  };
}

/**
 * Cross-verifies two documents:
 * - PDF <-> PDF (e.g. Vendor Invoice vs Purchase Order / Receipt)
 * - PDF <-> Spreadsheet (XLSX / XLS / CSV), automatically matching by Invoice Number if the sheet contains multiple invoices!
 */
export function crossVerifyDocuments(
  docA: DocumentRecord,
  docB: DocumentRecord,
  tolerance = 0.02,
  crossConfig?: CrossVerificationConfigPolicy
): CrossVerificationResult {
  const effectiveTol = crossConfig?.tolerance ?? tolerance;
  const matchFields = crossConfig?.matchFields ?? {
    invoiceNumber: true,
    supplierName: true,
    invoiceDate: true,
    subtotal: true,
    tax: true,
    total: true,
    lineItems: true,
  };

  const isSpreadsheetB = ['XLSX', 'XLS', 'CSV'].includes(docB.fileType);
  const isSpreadsheetA = ['XLSX', 'XLS', 'CSV'].includes(docA.fileType);
  const mode: 'pdf_vs_pdf' | 'pdf_vs_spreadsheet' =
    isSpreadsheetA || isSpreadsheetB ? 'pdf_vs_spreadsheet' : 'pdf_vs_pdf';

  let dataA = docA.extractedData;
  let dataB = docB.extractedData;
  let matchedSpreadsheetRow: number | null = null;

  if (isSpreadsheetB && docB.spreadsheetRows.length > 0 && dataA?.invoiceNumber) {
    const targetInv = normalizeStr(dataA.invoiceNumber);
    const matchingRows = docB.spreadsheetRows.filter(
      (r) => r.invoiceNumber && normalizeStr(r.invoiceNumber) === targetInv
    );
    if (matchingRows.length === 1) {
      const r = matchingRows[0];
      matchedSpreadsheetRow = r.rowIndex;
      dataB = {
        invoiceNumber: r.invoiceNumber ?? dataB?.invoiceNumber ?? null,
        invoiceDate: r.invoiceDate ?? dataB?.invoiceDate ?? null,
        supplierName: r.supplierName ?? dataB?.supplierName ?? null,
        customerName: r.customerName ?? dataB?.customerName ?? null,
        subtotal: r.subtotal ?? null,
        tax: r.tax ?? null,
        total: r.total ?? null,
        currency: r.currency ?? dataB?.currency ?? 'USD',
        lineItems: matchingRows.map((mr) => ({
          description: String(mr.rawRow['Description'] ?? mr.rawRow['Item'] ?? `Row ${mr.rowIndex}`),
          quantity: null,
          unitPrice: null,
          total: mr.total ?? null,
        })),
        uncertainFields: [],
        extractionConfidence: 0.98,
      };
    } else if (matchingRows.length > 1) {
      matchedSpreadsheetRow = matchingRows[0].rowIndex;
      const sumSub = matchingRows.reduce((s, r) => s + (r.subtotal ?? 0), 0);
      const sumTax = matchingRows.reduce((s, r) => s + (r.tax ?? 0), 0);
      const sumTot = matchingRows.reduce((s, r) => s + (r.total ?? 0), 0);
      dataB = {
        invoiceNumber: matchingRows[0].invoiceNumber ?? null,
        invoiceDate: matchingRows[0].invoiceDate ?? null,
        supplierName: matchingRows[0].supplierName ?? null,
        customerName: matchingRows[0].customerName ?? null,
        subtotal: sumSub > 0 ? Number(sumSub.toFixed(2)) : null,
        tax: sumTax > 0 ? Number(sumTax.toFixed(2)) : null,
        total: sumTot > 0 ? Number(sumTot.toFixed(2)) : null,
        currency: matchingRows[0].currency ?? 'USD',
        lineItems: matchingRows.map((mr) => ({
          description: String(mr.rawRow['Description'] ?? mr.rawRow['Item'] ?? `Row ${mr.rowIndex}`),
          quantity: null,
          unitPrice: null,
          total: mr.total ?? null,
        })),
        uncertainFields: [],
        extractionConfidence: 0.98,
      };
    }
  }

  const fieldComparisons: FieldComparison[] = [];
  if (matchFields.invoiceNumber) {
    fieldComparisons.push(compareTextField('invoiceNumber', 'Invoice Number', dataA?.invoiceNumber, dataB?.invoiceNumber));
  }
  if (matchFields.invoiceDate) {
    fieldComparisons.push(compareTextField('invoiceDate', 'Invoice Date', dataA?.invoiceDate, dataB?.invoiceDate));
  }
  if (matchFields.supplierName) {
    fieldComparisons.push(compareTextField('supplierName', 'Supplier Name', dataA?.supplierName, dataB?.supplierName));
  }
  fieldComparisons.push(compareTextField('customerName', 'Customer Name', dataA?.customerName, dataB?.customerName));
  fieldComparisons.push(compareTextField('currency', 'Currency', dataA?.currency, dataB?.currency));
  if (matchFields.subtotal) {
    fieldComparisons.push(compareNumericField('subtotal', 'Subtotal', dataA?.subtotal, dataB?.subtotal, effectiveTol));
  }
  if (matchFields.tax) {
    fieldComparisons.push(compareNumericField('tax', 'Tax', dataA?.tax, dataB?.tax, effectiveTol));
  }
  if (matchFields.total) {
    fieldComparisons.push(compareNumericField('total', 'Total Amount', dataA?.total, dataB?.total, effectiveTol));
  }

  const lineItemComparisons: LineItemComparison[] = [];
  if (matchFields.lineItems) {
    const itemsA = dataA?.lineItems ?? [];
    const itemsB = dataB?.lineItems ?? [];
    const usedB = new Set<number>();

    itemsA.forEach((itemA) => {
      const normDescA = normalizeStr(itemA.description);
      let bestIdx = -1;
      for (let j = 0; j < itemsB.length; j++) {
        if (usedB.has(j)) continue;
        const normDescB = normalizeStr(itemsB[j].description);
        if (normDescA && normDescB && (normDescA === normDescB || normDescA.includes(normDescB) || normDescB.includes(normDescA))) {
          bestIdx = j;
          break;
        }
      }

      if (bestIdx >= 0) {
        usedB.add(bestIdx);
        const itemB = itemsB[bestIdx];
        const delta =
          itemA.total !== null && itemB.total !== null
            ? Number((itemA.total - itemB.total).toFixed(2))
            : null;
        const isMatch = delta === null ? true : Math.abs(delta) <= effectiveTol;
        lineItemComparisons.push({
          descriptionA: itemA.description,
          descriptionB: itemB.description,
          totalA: itemA.total,
          totalB: itemB.total,
          qtyA: itemA.quantity,
          qtyB: itemB.quantity,
          status: isMatch ? 'match' : 'mismatch',
          delta,
        });
      } else {
        lineItemComparisons.push({
          descriptionA: itemA.description,
          descriptionB: null,
          totalA: itemA.total,
          totalB: null,
          qtyA: itemA.quantity,
          qtyB: null,
          status: 'only_in_a',
          delta: null,
        });
      }
    });

    itemsB.forEach((itemB, j) => {
      if (!usedB.has(j)) {
        lineItemComparisons.push({
          descriptionA: null,
          descriptionB: itemB.description,
          totalA: null,
          totalB: itemB.total,
          qtyA: null,
          qtyB: itemB.quantity,
          status: 'only_in_b',
          delta: null,
        });
      }
    });
  }

  const comparableFields = fieldComparisons.filter((f) => f.status !== 'both_missing');
  const matchedCount = comparableFields.filter((f) => f.status === 'match').length;
  const mismatchCount = comparableFields.filter((f) => f.status === 'mismatch').length;
  const matchScore =
    comparableFields.length > 0 ? Math.round((matchedCount / comparableFields.length) * 100) : 0;

  let overallStatus: 'verified' | 'partial_match' | 'discrepancy' = 'verified';
  if (mismatchCount > 0 || lineItemComparisons.some((li) => li.status === 'mismatch')) {
    overallStatus = crossConfig?.discrepancySeverity === 'warning' ? 'partial_match' : 'discrepancy';
  } else if (matchedCount < comparableFields.length) {
    overallStatus = 'partial_match';
  }

  const summary =
    overallStatus === 'verified'
      ? `All ${matchedCount} comparable financial fields reconciled within ±${effectiveTol.toFixed(2)} tolerance.`
      : overallStatus === 'discrepancy'
        ? `Detected ${mismatchCount} field discrepancy(ies) between "${docA.filename}" and "${docB.filename}". Manual reconciliation required.`
        : `Matched ${matchedCount}/${comparableFields.length} fields; review differences within policy.`;

  return {
    id: `cv-${crypto.randomUUID().slice(0, 8)}`,
    mode,
    docAId: docA.id,
    docAName: docA.filename,
    docBId: docB.id,
    docBName: docB.filename,
    matchedSpreadsheetRow,
    overallStatus,
    matchScore,
    fieldComparisons,
    lineItemComparisons,
    summary,
    createdAt: new Date().toISOString(),
  };
}
