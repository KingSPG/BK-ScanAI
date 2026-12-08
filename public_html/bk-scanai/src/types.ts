export type DocumentType = 'PDF' | 'JPG' | 'PNG' | 'TIFF' | 'XLSX' | 'XLS' | 'CSV';

export type ProcessingStatus =
  | 'queued'
  | 'parsing'
  | 'extracting'
  | 'validating'
  | 'completed'
  | 'needs_review'
  | 'failed';

export interface LineItem {
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  total: number | null;
  uncertaintyReason?: string | null;
}

export interface ExtractedInvoice {
  invoiceNumber: string | null;
  invoiceDate: string | null;
  supplierName: string | null;
  customerName: string | null;
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  currency: string | null;
  lineItems: LineItem[];
  uncertainFields: string[];
  extractionConfidence: number;
  rawNotes?: string | null;
}

export interface ValidationIssue {
  id: string;
  code: string;
  severity: 'error' | 'warning';
  field: string;
  message: string;
  expectedValue?: string | number | null;
  actualValue?: string | number | null;
}

export interface ProcessingHistoryEvent {
  timestamp: string;
  stage: string;
  status: 'info' | 'success' | 'warning' | 'error';
  message: string;
  durationMs?: number;
}

export interface SpreadsheetRowRecord {
  sheetName: string;
  rowIndex: number;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  supplierName?: string | null;
  customerName?: string | null;
  subtotal?: number | null;
  tax?: number | null;
  total?: number | null;
  currency?: string | null;
  rawRow: Record<string, unknown>;
}

export interface DocumentRecord {
  id: string;
  filename: string;
  fileType: DocumentType;
  fileSizeBytes: number;
  pageCount: number;
  sheetCount: number;
  status: ProcessingStatus;
  progressPercent: number;
  currentStage: string;
  extractedText: string;
  extractedData: ExtractedInvoice | null;
  spreadsheetRows: SpreadsheetRowRecord[];
  validationErrors: ValidationIssue[];
  processingHistory: ProcessingHistoryEvent[];
  processingTimeMs: number | null;
  ocrConfidence: number | null;
  imageQualityScore: number | null;
  isDuplicateOf: string | null;
  needsOcr: boolean;
  errorMessage: string | null;
  fileHash: string;
  previewImageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SearchResultItem {
  document: DocumentRecord;
  score: number;
  keywordScore: number;
  semanticScore: number;
  matchedFields: string[];
  snippet: string;
}

export interface FieldComparison {
  field: string;
  label: string;
  valueA: string | number | null;
  valueB: string | number | null;
  status: 'match' | 'mismatch' | 'missing_one' | 'both_missing';
  delta: number | null;
  note: string;
}

export interface LineItemComparison {
  descriptionA: string | null;
  descriptionB: string | null;
  totalA: number | null;
  totalB: number | null;
  qtyA: number | null;
  qtyB: number | null;
  status: 'match' | 'mismatch' | 'only_in_a' | 'only_in_b';
  delta: number | null;
}

export interface CrossVerificationResult {
  id: string;
  mode: 'pdf_vs_pdf' | 'pdf_vs_spreadsheet';
  docAId: string;
  docAName: string;
  docBId: string;
  docBName: string;
  matchedSpreadsheetRow?: number | null;
  overallStatus: 'verified' | 'partial_match' | 'discrepancy';
  matchScore: number;
  fieldComparisons: FieldComparison[];
  lineItemComparisons: LineItemComparison[];
  summary: string;
  createdAt: string;
}

export interface SystemSettings {
  ocrConfidenceThreshold: number;
  mathTolerance: number;
  autoFlagDuplicates: boolean;
  batchConcurrency: number;
  maxPagesPerChunk: number;
  semanticWeight: number;
}

export interface DashboardMetrics {
  totalDocuments: number;
  totalPagesProcessed: number;
  completedCount: number;
  needsReviewCount: number;
  failedCount: number;
  processingCount: number;
  successRate: number;
  requiresReviewRate: number;
  avgProcessingTimeMs: number;
  typeBreakdown: Array<{ type: string; count: number; percentage: number }>;
  trendSeries: Array<{ label: string; count: number; reviewCount: number; avgMs: number }>;
}

export interface EvaluationCaseResult {
  caseId: string;
  label: string;
  fileType: DocumentType;
  expectedStatus: ProcessingStatus;
  actualStatus: ProcessingStatus;
  fieldAccuracy: number;
  matchedFields: number;
  totalFields: number;
  validationMatch: boolean;
  latencyMs: number;
  passed: boolean;
  notes: string;
}

export interface EvaluationReport {
  id: string;
  runAt: string;
  datasetSize: number;
  overallFieldAccuracy: number;
  documentSuccessRate: number;
  failureRate: number;
  validationRecall: number;
  avgProcessingTimeMs: number;
  unitTestsPassed: number;
  unitTestsTotal: number;
  cases: EvaluationCaseResult[];
}
