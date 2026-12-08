export type DocumentType = 'PDF' | 'JPG' | 'PNG' | 'TIFF' | 'XLSX' | 'XLS' | 'CSV';

export type ProcessingStatus =
  | 'queued'
  | 'parsing'
  | 'extracting'
  | 'validating'
  | 'completed'
  | 'needs_review'
  | 'failed'
  | 'cancelled';

export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'ai_service_manager'
  | 'doc_processing_manager'
  | 'user_support_manager'
  | 'billing_manager'
  | 'auditor'
  | 'analyst'
  | 'user';

export type UserStatus = 'active' | 'suspended';
export type SubscriptionPlanId = 'starter' | 'professional' | 'enterprise' | (string & {});

export type AiProviderType = 'gemini' | 'openai' | 'anthropic' | 'custom' | 'self_hosted';
export type AiAuthType = 'google-genai' | 'bearer' | 'x-api-key' | 'custom-header';
export type AiTaskType =
  | 'ocr'
  | 'extraction'
  | 'invoice_extraction'
  | 'financial_analysis'
  | 'document_classification'
  | 'table_extraction'
  | 'line_item_extraction'
  | 'document_comparison'
  | 'cross_verification'
  | 'pdf_pdf_verification'
  | 'pdf_excel_verification'
  | 'inconsistency_detection'
  | 'embeddings'
  | 'search_rerank'
  | 'nl_queries';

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

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  status: UserStatus;
  plan: SubscriptionPlanId;
  creditsBalance: number;
  creditsUsed: number;
  monthlyDocLimit: number;
  permissions: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AiProviderParameters {
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  thinkingLevel: 'low' | 'medium' | 'high';
}

export interface AiProviderRecord {
  id: string;
  name: string;
  providerType: AiProviderType;
  baseUrl: string;
  authType: AiAuthType;
  customAuthHeader: string | null;
  hasApiKey: boolean;
  keyHint: string | null;
  useEnvFallback: boolean;
  models: string[];
  defaultModel: string;
  taskAssignments: AiTaskType[];
  parameters: AiProviderParameters;
  priority: number;
  isPrimary: boolean;
  isFallback: boolean;
  enabled: boolean;
  costPer1kInputUsd: number;
  costPer1kOutputUsd: number;
  lastTestedAt: string | null;
  lastStatus: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiUsageLogRecord {
  id: string;
  userUid: string | null;
  documentId: string | null;
  providerId: string;
  providerName: string;
  model: string;
  taskType: AiTaskType;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
  status: 'success' | 'fallback_used' | 'failed';
  errorMessage: string | null;
  createdAt: string;
}

export interface AiPromptRecord {
  id: string;
  name: string;
  taskType: AiTaskType;
  documentType: string;
  version: number;
  systemPrompt: string;
  userTemplate: string;
  jsonSchemaJson: Record<string, unknown>;
  providerId: string | null;
  model: string | null;
  isActive: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  rateLimitPerMin: number;
  enabled: boolean;
  lastUsedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  revokedAt: string | null;
}

export interface ApiRequestLogRecord {
  id: string;
  endpoint: string;
  method: string;
  statusCode: number;
  latencyMs: number;
  actorUid: string | null;
  apiKeyId: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  category: 'auth' | 'admin' | 'ai_provider' | 'user_mgmt' | 'billing' | 'config' | 'document' | 'api_admin' | 'queue';
  targetId: string | null;
  details: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  targetUid: string | null;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'alert';
  isRead: boolean;
  createdAt: string;
}

export interface BillingTransactionRecord {
  id: string;
  userUid: string;
  planId: SubscriptionPlanId;
  billingCycle: 'monthly' | 'annual';
  amountUsd: number;
  currency: string;
  creditsGranted: number;
  status: 'paid' | 'pending' | 'refunded';
  description: string;
  createdAt: string;
}

export interface DashboardModuleConfig {
  enabled: boolean;
  label: string;
  description?: string;
  icon?: string;
  order?: number;
  minPlan?: SubscriptionPlanId;
  allowedRoles?: UserRole[];
  aiModelOverride?: string | null;
  maintenanceMode?: boolean;
  helpText?: string;
}

export interface HomepageFaqItem {
  question: string;
  answer: string;
}

export interface HomepageCustomization {
  siteName: string;
  tagline: string;
  badgeText: string;
  heroHeadline: string;
  heroAccentWord: string;
  heroSubheadline: string;
  heroAccentSubheadline: string;
  heroDescription: string;
  primaryCtaText: string;
  secondaryCtaText: string;
  supportEmail?: string;
  footerCopyright?: string;
  seoTitle?: string;
  metaDescription?: string;
  ogImageUrl?: string;
  faqs: HomepageFaqItem[];
  navLinks: {
    features: boolean;
    solutions: boolean;
    pricing: boolean;
    faq: boolean;
    resources: boolean;
    about: boolean;
    signInButton: boolean;
    getStartedButton: boolean;
  };
  sections: {
    showHeroStats: boolean;
    showPartnerLogos: boolean;
    showWorkflowSteps: boolean;
    showFeatureShowcase: boolean;
    showDashboardPreview: boolean;
    showRoiCalculator: boolean;
    showUseCases: boolean;
    showPricingSection: boolean;
    showFaqSection: boolean;
    showGlobalCtaBanner: boolean;
    showFooterNewsletter: boolean;
  };
}

export type UserDashboardTab =
  | 'dashboard'
  | 'upload'
  | 'data_entry'
  | 'data_entry_admin'
  | 'validation'
  | 'cross_verify'
  | 'search'
  | 'documents'
  | 'analytics'
  | 'subscription'
  | 'settings';

export interface DashboardCustomization {
  welcomeBadge: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  promoTitle: string;
  promoButtonText: string;
  helpGuideText?: string;
  defaultTab: UserDashboardTab;
  defaultLanguage: 'en' | 'bn';
  defaultTheme: 'light' | 'dark';
  recentDocsLimit: number;
  uploadLimits: {
    maxFileSizeMb: number;
    maxFilesPerUpload: number;
    allowedFormats: DocumentType[];
    enforceCredits: boolean;
    creditsPerDocument: number;
  };
  modules: {
    dashboard: DashboardModuleConfig;
    upload: DashboardModuleConfig;
    data_entry: DashboardModuleConfig;
    data_entry_admin?: DashboardModuleConfig;
    validation: DashboardModuleConfig;
    cross_verify: DashboardModuleConfig;
    search: DashboardModuleConfig;
    documents: DashboardModuleConfig;
    analytics: DashboardModuleConfig;
    subscription: DashboardModuleConfig;
    settings: DashboardModuleConfig;
    apiDocs: DashboardModuleConfig;
    landingLink: DashboardModuleConfig;
  };
  widgets: {
    showHeroBanner: boolean;
    showQuickUploadButton: boolean;
    showSampleBatchButton: boolean;
    showCapabilityChecklist: boolean;
    showKpiCards: boolean;
    showProcessingAnalyticsChart: boolean;
    showDocumentTypesDonut: boolean;
    showQuickActionsGrid: boolean;
    showRecentDocumentsTable: boolean;
    showValidationSummaryGauge: boolean;
    showSecurityCard: boolean;
    showCreditUsageWidget: boolean;
  };
  topbar: {
    showGlobalSearch: boolean;
    showAlertBell: boolean;
    showLanguageToggle: boolean;
    showThemeToggle: boolean;
    showUserProfile: boolean;
    showSidebarPromoCard: boolean;
    showNotificationsInbox: boolean;
  };
}

export interface PricingCustomization {
  starterMonthly: number;
  starterDocs: number;
  starterCredits: number;
  proMonthly: number;
  proAnnual: number;
  proDocs: number;
  proCredits: number;
  enterpriseMonthly: number;
  enterpriseAnnual: number;
  enterpriseDocs: number;
  enterpriseCredits: number;
}

export interface SubscriptionPlanConfig {
  id: string;
  name: string;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  monthlyDocLimit: number;
  monthlyCredits: number;
  maxFileSizeMb: number;
  aiTokensLimit: number;
  allowedModules: string[];
  active: boolean;
  highlight?: string;
}

export interface AiServicesCustomization {
  autoFailover: boolean;
  maxRetries: number;
  defaultTemperature: number;
  defaultMaxTokens: number;
  monthlyBudgetAlertUsd: number;
  taskRouting: Record<AiTaskType, string | null>;
}

export interface DocumentProcessingPolicy {
  maxFileSizeMb: number;
  maxFilesPerUpload: number;
  maxPdfPages: number;
  allowedFormats: DocumentType[];
  ocrConfidenceThreshold: number;
  mathTolerance: number;
  batchConcurrency: number;
  maxPagesPerChunk: number;
  splitMergeMode: 'auto_chunk' | 'split_by_page_count' | 'single_pass';
  corruptedFileDetection: boolean;
  passwordProtectedPdfPolicy: 'reject' | 'skip_encrypted';
  processingTimeoutMs: number;
  maxRetries: number;
  autoFlagDuplicates: boolean;
  autoApproveCleanDocs: boolean;
}

export interface OcrConfigPolicy {
  defaultEngine: 'gemini_vision' | 'tesseract' | 'paddleocr' | 'google_docai' | 'aws_textract';
  fallbackEngine: 'gemini_vision' | 'tesseract' | 'paddleocr' | 'none';
  languages: string[];
  confidenceThreshold: number;
  preprocessing: {
    dpi: number;
    contrastBoost: boolean;
    deskewRotation: boolean;
    noiseReduction: boolean;
    lowQualityMode: 'flag_review' | 'enhance_and_retry' | 'strict_reject';
  };
}

export interface SpreadsheetConfigPolicy {
  multiSheetEnabled: boolean;
  sheetSelection: 'all' | 'first' | 'named';
  targetSheetNames: string[];
  headerRowIndex: number;
  columnMapping: {
    invoiceNumber: string;
    invoiceDate: string;
    supplierName: string;
    customerName: string;
    subtotal: string;
    tax: string;
    total: string;
    currency: string;
  };
  autoDetectTypes: boolean;
  dateFormat: string;
  currencyDefault: string;
  emptyRowPolicy: 'skip' | 'flag';
  formulaMode: 'evaluated' | 'raw';
  maxRowsLimit: number;
}

export interface ExtractionConfigPolicy {
  enabledFields: Record<string, boolean>;
  requiredFields: string[];
  currencyDefault: string;
  allowedCurrencies: string[];
  dateFormat: string;
  confidenceThreshold: number;
  antiHallucinationStrict: boolean;
  customSchemaNotes: string;
  customInstructions: string;
}

export interface CustomValidationRule {
  id: string;
  name: string;
  description: string;
  field: 'invoiceNumber' | 'invoiceDate' | 'supplierName' | 'customerName' | 'subtotal' | 'tax' | 'total' | 'currency';
  operator: 'required' | 'gt' | 'gte' | 'lt' | 'lte' | 'equals' | 'regex';
  value: string;
  severity: 'error' | 'warning';
  message: string;
  enabled: boolean;
  requireManualReview: boolean;
}

export interface ValidationConfigPolicy {
  requireInvoiceNumber: boolean;
  requireInvoiceDate: boolean;
  requireSupplier: boolean;
  requireCustomer: boolean;
  requireCurrency: boolean;
  blockNegativeAmounts: boolean;
  checkLineItemMath: boolean;
  checkSubtotalSum: boolean;
  checkTotalMath: boolean;
  detectDuplicates: boolean;
  ocrConfidenceCheck: boolean;
  customRules: CustomValidationRule[];
}

export interface CrossVerificationConfigPolicy {
  pdfToPdfEnabled: boolean;
  pdfToExcelEnabled: boolean;
  tolerance: number;
  matchFields: {
    invoiceNumber: boolean;
    supplierName: boolean;
    invoiceDate: boolean;
    subtotal: boolean;
    tax: boolean;
    total: boolean;
    lineItems: boolean;
  };
  discrepancySeverity: 'error' | 'warning';
  detectMissingRecords: boolean;
  detectDuplicateRecords: boolean;
}

export interface ApiAdminConfigPolicy {
  endpoints: {
    upload: boolean;
    documents: boolean;
    status: boolean;
    search: boolean;
    semantic_search: boolean;
    correct: boolean;
    reprocess: boolean;
    cross_verify: boolean;
    usage: boolean;
  };
  rateLimitPerMin: number;
  maxRequestMb: number;
  requireApiKeyOrJwt: boolean;
}

export interface SearchConfigPolicy {
  keywordEnabled: boolean;
  fullTextEnabled: boolean;
  semanticEnabled: boolean;
  defaultMode: 'hybrid' | 'semantic' | 'keyword';
  keywordWeight: number;
  semanticWeight: number;
  resultLimit: number;
  embeddingProvider: string;
  vectorStrategy: 'trigram_hybrid' | 'provider_cosine';
  filters: {
    date: boolean;
    supplier: boolean;
    invoiceNumber: boolean;
    currency: boolean;
    status: boolean;
    amountRange: boolean;
  };
}

export interface QueueConfigPolicy {
  workerConcurrency: number;
  maxRetries: number;
  retryBackoffMs: number;
  jobTimeoutMs: number;
  defaultPriority: number;
  scheduledBatchEnabled: boolean;
}

export interface NotificationTemplatesConfig {
  globalBannerEnabled: boolean;
  globalBannerText: string;
  welcomeSubject: string;
  lowCreditThresholdPct: number;
  failedDocAlertEnabled: boolean;
}

export interface SystemConfigPolicy {
  maintenanceMode: boolean;
  registrationEnabled: boolean;
  requireEmailVerification: boolean;
  auditRetentionDays: number;
  defaultMonthlyCredits: number;
  supportEmail: string;
  webhookUrl: string;
}

export interface RoleDefinition {
  label: string;
  description: string;
  permissions: string[];
}

export interface PlatformConfig {
  homepage: HomepageCustomization;
  dashboard: DashboardCustomization;
  pricing: PricingCustomization;
  subscriptionPlans: SubscriptionPlanConfig[];
  aiServices: AiServicesCustomization;
  documentProcessing: DocumentProcessingPolicy;
  ocr: OcrConfigPolicy;
  spreadsheet: SpreadsheetConfigPolicy;
  extractionConfig: ExtractionConfigPolicy;
  validationConfig: ValidationConfigPolicy;
  crossVerificationConfig: CrossVerificationConfigPolicy;
  apiAdminConfig: ApiAdminConfigPolicy;
  searchConfig: SearchConfigPolicy;
  queueConfig: QueueConfigPolicy;
  notificationTemplates: NotificationTemplatesConfig;
  system: SystemConfigPolicy;
  roles: Record<UserRole, RoleDefinition>;
  updatedAt?: string;
}

export const DEFAULT_FAQS: HomepageFaqItem[] = [
  {
    question: 'Which document formats does BK ScanAI support?',
    answer:
      'BK ScanAI processes born-digital and scanned PDFs (up to 1,000+ pages via chunked streaming), JPG, PNG, multi-frame TIFF scans, multi-sheet Excel workbooks (.XLSX and .XLS), and delimited .CSV ledgers.',
  },
  {
    question: 'How does PDF-to-PDF and PDF-to-Excel cross-verification work?',
    answer:
      'Select any two processed documents—such as a vendor PDF invoice and a purchase order PDF or Excel AP workbook—and BK ScanAI automatically reconciles invoice numbers, supplier names, subtotals, tax amounts, totals, and line-item quantities with configurable math tolerance.',
  },
  {
    question: 'What happens if an uploaded document has smudged or illegible numbers?',
    answer:
      'Our anti-hallucination schema returns null for uncertain fields instead of guessing. Documents failing math invariants, OCR confidence thresholds, or duplicate hash checks are routed to the Validation Center for one-click human review.',
  },
  {
    question: 'How does multi-provider AI failover guarantee uptime?',
    answer:
      'Administrators can configure primary and fallback AI providers (Google Gemini, OpenAI, Anthropic Claude, or custom endpoints) in Workshop Administration. If a primary provider times out or hits a quota limit, requests automatically fail over to the backup provider.',
  },
  {
    question: 'Is my financial data isolated and secure?',
    answer:
      'Yes. All API keys are encrypted at rest with AES-256-GCM on the server and never sent to browsers. Every document and audit record is scoped by tenant UID in Cloud SQL PostgreSQL with strict Role-Based Access Control.',
  },
];

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanConfig[] = [
  {
    id: 'starter',
    name: 'Starter',
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    monthlyDocLimit: 500,
    monthlyCredits: 500,
    maxFileSizeMb: 25,
    aiTokensLimit: 500000,
    allowedModules: ['dashboard', 'upload', 'documents', 'validation', 'cross_verify', 'search', 'subscription', 'settings'],
    active: true,
    highlight: 'Free Tier',
  },
  {
    id: 'professional',
    name: 'Professional',
    monthlyPriceUsd: 29,
    annualPriceUsd: 19,
    monthlyDocLimit: 10000,
    monthlyCredits: 10000,
    maxFileSizeMb: 50,
    aiTokensLimit: 10000000,
    allowedModules: ['dashboard', 'upload', 'documents', 'validation', 'cross_verify', 'search', 'analytics', 'subscription', 'settings', 'apiDocs'],
    active: true,
    highlight: 'Most Popular',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPriceUsd: 99,
    annualPriceUsd: 79,
    monthlyDocLimit: 100000,
    monthlyCredits: 100000,
    maxFileSizeMb: 200,
    aiTokensLimit: 100000000,
    allowedModules: ['dashboard', 'upload', 'documents', 'validation', 'cross_verify', 'search', 'analytics', 'subscription', 'settings', 'apiDocs'],
    active: true,
    highlight: 'High Volume',
  },
];

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  homepage: {
    siteName: 'BK ScanAI',
    tagline: 'Extract. Validate. Compare. Search.',
    badgeText: 'AI-Powered Document Intelligence',
    heroHeadline: 'BK',
    heroAccentWord: 'ScanAI',
    heroSubheadline: 'Extract. Validate.',
    heroAccentSubheadline: 'Compare. Search.',
    heroDescription:
      'Automate invoices, receipts, 1,000+ page PDFs, images, Excel ledgers, and CSV files with structured extraction, arithmetic auditing, and instant hybrid search.',
    primaryCtaText: 'Start Free Workspace',
    secondaryCtaText: 'Interactive Walkthrough',
    supportEmail: 'support@bkscanai.com',
    footerCopyright: '© 2026 BK ScanAI. All rights reserved.',
    seoTitle: 'BK ScanAI — AI-Powered Document Intelligence System',
    metaDescription:
      'Extract, validate, cross-verify, and search financial invoices, scanned PDFs, images, Excel spreadsheets, and CSV ledgers with AI.',
    ogImageUrl: '',
    faqs: DEFAULT_FAQS,
    navLinks: {
      features: true,
      solutions: true,
      pricing: true,
      faq: true,
      resources: true,
      about: true,
      signInButton: true,
      getStartedButton: true,
    },
    sections: {
      showHeroStats: true,
      showPartnerLogos: true,
      showWorkflowSteps: true,
      showFeatureShowcase: true,
      showDashboardPreview: true,
      showRoiCalculator: true,
      showUseCases: true,
      showPricingSection: true,
      showFaqSection: true,
      showGlobalCtaBanner: true,
      showFooterNewsletter: true,
    },
  },
  dashboard: {
    welcomeBadge: 'AI Document Intelligence Workspace',
    welcomeTitle: 'BK ScanAI Workspace',
    welcomeSubtitle:
      'Upload, extract, validate, compare, and search your financial documents in one place.',
    promoTitle: 'Need higher monthly volume?',
    promoButtonText: 'View Plans & Quotas',
    helpGuideText: 'Upload PDFs, images, or Excel/CSV ledgers to run automated extraction, validation, and cross-document reconciliation.',
    defaultTab: 'dashboard',
    defaultLanguage: 'en',
    defaultTheme: 'light',
    recentDocsLimit: 6,
    uploadLimits: {
      maxFileSizeMb: 50,
      maxFilesPerUpload: 25,
      allowedFormats: ['PDF', 'JPG', 'PNG', 'TIFF', 'XLSX', 'XLS', 'CSV'],
      enforceCredits: true,
      creditsPerDocument: 1,
    },
    modules: {
      dashboard: {
        enabled: true,
        label: 'Overview',
        description: 'Workspace KPIs, credit usage, and recent activity',
        icon: 'LayoutDashboard',
        order: 1,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      upload: {
        enabled: true,
        label: 'Upload Documents',
        description: 'Ingest PDF, scans, images, Excel, and CSV',
        icon: 'UploadCloud',
        order: 2,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      data_entry: {
        enabled: true,
        label: 'DataEntry Operator',
        description: 'AI document transcription, data entry & exact format reconstruction',
        icon: 'Keyboard',
        order: 3,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'ai_service_manager', 'doc_processing_manager', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      data_entry_admin: {
        enabled: true,
        label: 'Data Entry Admin',
        description: 'Workshop administration for OCR engines, enhancement, prompts, limits & logs',
        icon: 'Sliders',
        order: 10,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'ai_service_manager', 'doc_processing_manager'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      documents: {
        enabled: true,
        label: 'Processed Docs',
        description: 'View structured JSON, CSV exports, and transcripts',
        icon: 'FileCheck2',
        order: 3,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      validation: {
        enabled: true,
        label: 'Validation Center',
        description: 'Audit math errors, missing fields, and duplicates',
        icon: 'CheckSquare',
        order: 4,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      cross_verify: {
        enabled: true,
        label: 'Document Comparison',
        description: 'PDF-to-PDF and PDF-to-Excel cross verification',
        icon: 'GitCompareArrows',
        order: 5,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      search: {
        enabled: true,
        label: 'AI Search',
        description: 'Hybrid keyword and semantic vector retrieval',
        icon: 'Search',
        order: 6,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      analytics: {
        enabled: true,
        label: 'Accuracy & Reports',
        description: 'Extraction accuracy benchmarks and latency metrics',
        icon: 'BarChart3',
        order: 7,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      subscription: {
        enabled: true,
        label: 'Usage & Billing',
        description: 'Active plan, AI credits, and tax receipts',
        icon: 'CreditCard',
        order: 8,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      settings: {
        enabled: true,
        label: 'Account & Preferences',
        description: 'Profile, appearance, language, and alerts',
        icon: 'Settings',
        order: 9,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      apiDocs: {
        enabled: true,
        label: 'API Reference',
        description: 'User endpoint quickstart guide',
        icon: 'Code2',
        order: 10,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
      landingLink: {
        enabled: true,
        label: 'Back to Website',
        description: 'Return to public homepage',
        icon: 'ArrowLeft',
        order: 11,
        minPlan: 'starter',
        allowedRoles: ['super_admin', 'admin', 'analyst', 'user'],
        aiModelOverride: null,
        maintenanceMode: false,
      },
    },
    widgets: {
      showHeroBanner: true,
      showQuickUploadButton: true,
      showSampleBatchButton: true,
      showCapabilityChecklist: true,
      showKpiCards: true,
      showProcessingAnalyticsChart: true,
      showDocumentTypesDonut: true,
      showQuickActionsGrid: true,
      showRecentDocumentsTable: true,
      showValidationSummaryGauge: true,
      showSecurityCard: true,
      showCreditUsageWidget: true,
    },
    topbar: {
      showGlobalSearch: true,
      showAlertBell: true,
      showLanguageToggle: true,
      showThemeToggle: true,
      showUserProfile: true,
      showSidebarPromoCard: true,
      showNotificationsInbox: true,
    },
  },
  pricing: {
    starterMonthly: 0,
    starterDocs: 500,
    starterCredits: 500,
    proMonthly: 29,
    proAnnual: 19,
    proDocs: 10000,
    proCredits: 10000,
    enterpriseMonthly: 99,
    enterpriseAnnual: 79,
    enterpriseDocs: 100000,
    enterpriseCredits: 100000,
  },
  subscriptionPlans: DEFAULT_SUBSCRIPTION_PLANS,
  aiServices: {
    autoFailover: true,
    maxRetries: 2,
    defaultTemperature: 0.1,
    defaultMaxTokens: 4096,
    monthlyBudgetAlertUsd: 250,
    taskRouting: {
      ocr: null,
      extraction: null,
      invoice_extraction: null,
      financial_analysis: null,
      document_classification: null,
      table_extraction: null,
      line_item_extraction: null,
      document_comparison: null,
      cross_verification: null,
      pdf_pdf_verification: null,
      pdf_excel_verification: null,
      inconsistency_detection: null,
      embeddings: null,
      search_rerank: null,
      nl_queries: null,
    },
  },
  documentProcessing: {
    maxFileSizeMb: 50,
    maxFilesPerUpload: 25,
    maxPdfPages: 1200,
    allowedFormats: ['PDF', 'JPG', 'PNG', 'TIFF', 'XLSX', 'XLS', 'CSV'],
    ocrConfidenceThreshold: 0.78,
    mathTolerance: 0.02,
    batchConcurrency: 2,
    maxPagesPerChunk: 25,
    splitMergeMode: 'auto_chunk',
    corruptedFileDetection: true,
    passwordProtectedPdfPolicy: 'reject',
    processingTimeoutMs: 120000,
    maxRetries: 2,
    autoFlagDuplicates: true,
    autoApproveCleanDocs: false,
  },
  ocr: {
    defaultEngine: 'gemini_vision',
    fallbackEngine: 'tesseract',
    languages: ['en', 'bn', 'es', 'fr', 'de'],
    confidenceThreshold: 0.78,
    preprocessing: {
      dpi: 300,
      contrastBoost: true,
      deskewRotation: true,
      noiseReduction: true,
      lowQualityMode: 'flag_review',
    },
  },
  spreadsheet: {
    multiSheetEnabled: true,
    sheetSelection: 'all',
    targetSheetNames: [],
    headerRowIndex: 1,
    columnMapping: {
      invoiceNumber: 'invoicenumber,invoiceno,invno,inv,invoiceid,docno,reference',
      invoiceDate: 'invoicedate,date,issuedate,billingdate,txdate',
      supplierName: 'suppliername,supplier,vendorname,vendor,merchant,seller,from',
      customerName: 'customername,customer,client,billto,buyer,recipient',
      subtotal: 'subtotal,netamount,sub_total,amountbeforetax,pretax',
      tax: 'tax,vat,gst,taxamount,salestax',
      total: 'total,totalamount,grandtotal,amount,grossamount,invoicetotal',
      currency: 'currency,curr,ccy',
    },
    autoDetectTypes: true,
    dateFormat: 'YYYY-MM-DD',
    currencyDefault: 'USD',
    emptyRowPolicy: 'skip',
    formulaMode: 'evaluated',
    maxRowsLimit: 10000,
  },
  extractionConfig: {
    enabledFields: {
      invoiceNumber: true,
      invoiceDate: true,
      supplierName: true,
      customerName: true,
      subtotal: true,
      tax: true,
      total: true,
      currency: true,
      lineItems: true,
    },
    requiredFields: ['invoiceNumber', 'invoiceDate', 'supplierName', 'total', 'currency'],
    currencyDefault: 'USD',
    allowedCurrencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'BDT', 'INR'],
    dateFormat: 'YYYY-MM-DD',
    confidenceThreshold: 0.78,
    antiHallucinationStrict: true,
    customSchemaNotes: '',
    customInstructions: '',
  },
  validationConfig: {
    requireInvoiceNumber: true,
    requireInvoiceDate: true,
    requireSupplier: true,
    requireCustomer: false,
    requireCurrency: true,
    blockNegativeAmounts: true,
    checkLineItemMath: true,
    checkSubtotalSum: true,
    checkTotalMath: true,
    detectDuplicates: true,
    ocrConfidenceCheck: true,
    customRules: [],
  },
  crossVerificationConfig: {
    pdfToPdfEnabled: true,
    pdfToExcelEnabled: true,
    tolerance: 0.02,
    matchFields: {
      invoiceNumber: true,
      supplierName: true,
      invoiceDate: true,
      subtotal: true,
      tax: true,
      total: true,
      lineItems: true,
    },
    discrepancySeverity: 'error',
    detectMissingRecords: true,
    detectDuplicateRecords: true,
  },
  apiAdminConfig: {
    endpoints: {
      upload: true,
      documents: true,
      status: true,
      search: true,
      semantic_search: true,
      correct: true,
      reprocess: true,
      cross_verify: true,
      usage: true,
    },
    rateLimitPerMin: 120,
    maxRequestMb: 50,
    requireApiKeyOrJwt: true,
  },
  searchConfig: {
    keywordEnabled: true,
    fullTextEnabled: true,
    semanticEnabled: true,
    defaultMode: 'hybrid',
    keywordWeight: 0.55,
    semanticWeight: 0.45,
    resultLimit: 50,
    embeddingProvider: 'gemini-embedding-2',
    vectorStrategy: 'provider_cosine',
    filters: {
      date: true,
      supplier: true,
      invoiceNumber: true,
      currency: true,
      status: true,
      amountRange: true,
    },
  },
  queueConfig: {
    workerConcurrency: 2,
    maxRetries: 2,
    retryBackoffMs: 1500,
    jobTimeoutMs: 120000,
    defaultPriority: 5,
    scheduledBatchEnabled: true,
  },
  notificationTemplates: {
    globalBannerEnabled: false,
    globalBannerText: '',
    welcomeSubject: 'Welcome to BK ScanAI Workspace',
    lowCreditThresholdPct: 15,
    failedDocAlertEnabled: true,
  },
  system: {
    maintenanceMode: false,
    registrationEnabled: true,
    requireEmailVerification: false,
    auditRetentionDays: 90,
    defaultMonthlyCredits: 500,
    supportEmail: 'support@bkscanai.com',
    webhookUrl: '',
  },
  roles: {
    super_admin: {
      label: 'Super Admin',
      description: 'Unrestricted platform control over configuration, AI secrets, RBAC, and billing.',
      permissions: ['*'],
    },
    admin: {
      label: 'Administrator',
      description: 'Manage users, homepage/dashboard config, AI services, queue, and reports.',
      permissions: [
        'admin:overview',
        'admin:users',
        'admin:config',
        'admin:ai_providers',
        'admin:billing',
        'admin:reports',
        'admin:audit',
        'admin:api_keys',
        'admin:queue',
      ],
    },
    ai_service_manager: {
      label: 'AI Service Manager',
      description: 'Manage AI providers, prompt templates, OCR engines, and extraction routing.',
      permissions: ['admin:overview', 'admin:ai_providers', 'admin:config', 'admin:reports'],
    },
    doc_processing_manager: {
      label: 'Document Processing Manager',
      description: 'Configure parsing limits, spreadsheets, validation rules, cross-verification, and queue.',
      permissions: ['admin:overview', 'admin:config', 'admin:queue', 'admin:reports'],
    },
    user_support_manager: {
      label: 'User Support Manager',
      description: 'Manage user accounts, status, credits, and user notifications.',
      permissions: ['admin:overview', 'admin:users', 'admin:audit'],
    },
    billing_manager: {
      label: 'Billing Manager',
      description: 'Manage subscription plans, credit allocations, and billing transactions.',
      permissions: ['admin:overview', 'admin:billing', 'admin:reports'],
    },
    auditor: {
      label: 'Compliance Auditor',
      description: 'Read-only access to audit trails, cross-verifications, and usage analytics.',
      permissions: ['admin:overview', 'admin:audit', 'admin:reports'],
    },
    analyst: {
      label: 'Finance Analyst',
      description: 'Process, validate, cross-verify, and export workspace financial documents.',
      permissions: ['docs:read', 'docs:write', 'docs:verify', 'docs:export'],
    },
    user: {
      label: 'Standard User',
      description: 'Access user dashboard document processing, validation, search, and billing.',
      permissions: ['docs:read', 'docs:write', 'docs:verify'],
    },
  },
};

// ==========================================
// BK Data Entry Operator Interfaces & Models
// ==========================================

export type DataEntryBlockType =
  | 'title'
  | 'heading'
  | 'subheading'
  | 'paragraph'
  | 'list_item'
  | 'form_field'
  | 'table'
  | 'footer'
  | 'signature_stamp';

export type DataEntryConfidenceStatus =
  | 'successfully_recognized'
  | 'high_confidence'
  | 'medium_confidence'
  | 'low_confidence'
  | 'uncertain'
  | 'unreadable'
  | 'requires_review'
  | 'manually_corrected';

export interface DataEntryBoundingBox {
  x: number; // 0..1 normalized coordinate
  y: number; // 0..1 normalized coordinate
  width: number; // 0..1 normalized coordinate
  height: number; // 0..1 normalized coordinate
}

export interface DataEntryUncertainWord {
  word: string;
  confidence: number;
  index: number;
  suggestions?: string[];
  isResolved?: boolean;
}

export interface DataEntryBlock {
  id: string;
  type: DataEntryBlockType;
  text: string;
  confidence: number;
  status: DataEntryConfidenceStatus;
  boundingBox: DataEntryBoundingBox;
  originalOcrText: string;
  manualCorrection?: string;
  isCorrected?: boolean;
  language?: string;
  uncertainWords?: DataEntryUncertainWord[];
  fontStyle?: {
    bold?: boolean;
    italic?: boolean;
    alignment?: 'left' | 'center' | 'right' | 'justify';
    fontSize?: 'title' | 'heading' | 'body' | 'caption';
  };
}

export type DataEntryToolMode =
  | 'auto'
  | 'image_to_text'
  | 'pdf_to_text'
  | 'handwriting'
  | 'blurry_recovery'
  | 'table_reconstruction'
  | 'exact_format_copy'
  | 'batch';

export interface DataEntryMergedCell {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
}

export interface DataEntryTable {
  id: string;
  title?: string;
  headers: string[];
  rows: string[][];
  confidence: number;
  boundingBox?: DataEntryBoundingBox;
  mergedCells?: DataEntryMergedCell[];
  columnAlignments?: Array<'left' | 'center' | 'right'>;
  hasBorders?: boolean;
}

export interface DataEntryPage {
  pageNumber: number;
  width: number;
  height: number;
  imageUrl?: string;
  enhancedImageUrl?: string;
  blocks: DataEntryBlock[];
  tables: DataEntryTable[];
  headerText?: string;
  footerText?: string;
  detectedOrientation?: number;
  reconstructionNotes?: string[];
}

export interface DataEntryCorrectionRecord {
  id: string;
  timestamp: string;
  targetType: 'block' | 'table' | 'new_block';
  targetId: string;
  previousText: string;
  correctedText: string;
  actorUid?: string;
}

export interface DataEntryDocument {
  id: string;
  jobId: string;
  filename: string;
  fileSizeBytes: number;
  mimeType: string;
  detectedFormat: string;
  processingMode?: DataEntryToolMode;
  originalPath: string;
  enhancedPath?: string;
  previewUrl?: string;
  enhancedPreviewUrl?: string;
  pageCount: number;
  detectedLanguage: string;
  orientation: number;
  qualityScore: number;
  qualityIssues: string[];
  enhancementsApplied: string[];
  ocrEngineUsed: string;
  status: 'queued' | 'processing' | 'requires_review' | 'completed' | 'failed';
  confidenceScore: number;
  uncertainBlocksCount: number;
  pages: DataEntryPage[];
  layoutDifferences?: string[];
  correctionHistory?: DataEntryCorrectionRecord[];
  headerText?: string;
  footerText?: string;
  processingTimeMs?: number;
  estimatedCostUsd?: number;
  tokenUsage?: {
    inputTokens: number;
    outputTokens: number;
  };
  exportUrls?: {
    txt?: string;
    json?: string;
    docx?: string;
    xlsx?: string;
    pdf?: string;
    zip?: string;
  };
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DataEntryBatchStats {
  totalFiles: number;
  completedFiles: number;
  failedFiles: number;
  reviewRequiredFiles: number;
  totalPages: number;
  avgProcessingTimeMs: number;
}

export interface DataEntryJob {
  id: string;
  userUid: string;
  name: string;
  status: 'queued' | 'processing' | 'requires_review' | 'completed' | 'failed';
  totalFiles: number;
  completedFiles: number;
  failedFiles: number;
  reviewRequiredFiles: number;
  totalPages: number;
  overallConfidence: number;
  documents: DataEntryDocument[];
  batchStats?: DataEntryBatchStats;
  createdAt: string;
  updatedAt: string;
}

export interface DataEntryLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warning' | 'error';
  category: 'upload' | 'enhancement' | 'ocr' | 'reconstruction' | 'export' | 'admin' | 'reprocess';
  jobId?: string;
  documentId?: string;
  userUid?: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface DataEntryPromptVersion {
  id: string;
  key: 'transcription' | 'handwriting' | 'tableReconstruction' | 'uncertaintyReview';
  version: number;
  prompt: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface DataEntryPlanLimit {
  maxFilesPerBatch: number;
  maxUploadMb: number;
  extremeRecoveryAllowed: boolean;
  allowedExports: string[];
}

export interface DataEntrySettings {
  enabled: boolean;
  maintenanceMode?: boolean;
  serviceName: string;
  description: string;
  defaultLanguage: 'auto' | 'bn' | 'en' | 'ar' | 'hi';
  defaultQualityMode: 'standard' | 'high_accuracy' | 'extreme_recovery';
  confidenceThresholds: {
    high: number;
    medium: number;
    reviewRequired: number;
  };
  enabledExportFormats: {
    txt: boolean;
    json: boolean;
    docx: boolean;
    xlsx: boolean;
    pdf: boolean;
    zip: boolean;
  };
  enhancementToggles: {
    sharpening: boolean;
    denoise: boolean;
    contrast: boolean;
    deskew: boolean;
    upscale: boolean;
    adaptiveThreshold: boolean;
  };
  enhancementSettings?: {
    brightness: boolean;
    backgroundCleanup: boolean;
    shadowRemoval: boolean;
    blurReduction: boolean;
    perspectiveCorrection: boolean;
    autoThresholdStrength: 'gentle' | 'balanced' | 'aggressive';
  };
  processingLimits: {
    maxUploadMb: number;
    maxFilesPerBatch: number;
    maxPdfPages: number;
    processingTimeoutSec: number;
    workerConcurrency: number;
  };
  ocrSettings: {
    primaryEngine: string;
    fallbackEngine: string;
    supportedLanguages: string[];
  };
  ocrEngineConfig?: {
    geminiVisionEnabled: boolean;
    heuristicFallbackEnabled: boolean;
    customOcrEndpoint: string;
    handwritingMode: boolean;
    multiEngineCompare: boolean;
  };
  reconstructionSettings?: {
    preserveFormatting: boolean;
    preserveTables: boolean;
    preserveLineBreaks: boolean;
    preserveHeadersFooters: boolean;
    preserveNumberingAndLists: boolean;
    multiColumnOrder: 'auto' | 'single' | 'multi';
    flagUncertainTokens: boolean;
    antiHallucinationStrict: boolean;
  };
  promptTemplates: {
    transcription: string;
    handwriting: string;
    tableReconstruction: string;
    uncertaintyReview: string;
  };
  promptVersions?: DataEntryPromptVersion[];
  userDashboardConfig?: {
    showToolsHome: boolean;
    allowUserQualitySelection: boolean;
    allowUserEnhancementToggle: boolean;
    allowReprocess: boolean;
    allowManualBlockAdd: boolean;
    enabledTools: DataEntryToolMode[];
    planGating: Record<string, DataEntryPlanLimit>;
  };
}

export const DEFAULT_DATA_ENTRY_SETTINGS: DataEntrySettings = {
  enabled: true,
  maintenanceMode: false,
  serviceName: 'DataEntry Operator',
  description: 'AI-Powered Intelligent Document Transcription, Data Entry & Exact Format Reconstruction System',
  defaultLanguage: 'auto',
  defaultQualityMode: 'high_accuracy',
  confidenceThresholds: {
    high: 0.90,
    medium: 0.70,
    reviewRequired: 0.65,
  },
  enabledExportFormats: {
    txt: true,
    json: true,
    docx: true,
    xlsx: true,
    pdf: true,
    zip: true,
  },
  enhancementToggles: {
    sharpening: true,
    denoise: true,
    contrast: true,
    deskew: true,
    upscale: true,
    adaptiveThreshold: true,
  },
  enhancementSettings: {
    brightness: true,
    backgroundCleanup: true,
    shadowRemoval: true,
    blurReduction: true,
    perspectiveCorrection: true,
    autoThresholdStrength: 'balanced',
  },
  processingLimits: {
    maxUploadMb: 100,
    maxFilesPerBatch: 50,
    maxPdfPages: 250,
    processingTimeoutSec: 120,
    workerConcurrency: 4,
  },
  ocrSettings: {
    primaryEngine: 'gemini-4-hydrogen',
    fallbackEngine: 'heuristic-ocr',
    supportedLanguages: ['bn', 'en', 'ar', 'hi'],
  },
  ocrEngineConfig: {
    geminiVisionEnabled: true,
    heuristicFallbackEnabled: true,
    customOcrEndpoint: '',
    handwritingMode: true,
    multiEngineCompare: true,
  },
  reconstructionSettings: {
    preserveFormatting: true,
    preserveTables: true,
    preserveLineBreaks: true,
    preserveHeadersFooters: true,
    preserveNumberingAndLists: true,
    multiColumnOrder: 'auto',
    flagUncertainTokens: true,
    antiHallucinationStrict: true,
  },
  promptTemplates: {
    transcription:
      'Examine the uploaded document or page with extreme fidelity. Extract all printed or handwritten text preserving paragraphs, headings, numbering, line breaks, and exact language.',
    handwriting:
      'Transcribe handwritten text with strict grounding in visible strokes. Mark any ambiguous character or illegible word with confidence < 0.5 without hallucinating.',
    tableReconstruction:
      'Detect all table grids, headers, rows, columns, merged cells, numerical alignment, and currency symbols. Return structured rows and columns.',
    uncertaintyReview:
      'Identify unclear, low-contrast, or faded words. Return alternative readings as candidate suggestions along with localized bounding box coordinates.',
  },
  promptVersions: [],
  userDashboardConfig: {
    showToolsHome: true,
    allowUserQualitySelection: true,
    allowUserEnhancementToggle: true,
    allowReprocess: true,
    allowManualBlockAdd: true,
    enabledTools: [
      'auto',
      'image_to_text',
      'pdf_to_text',
      'handwriting',
      'blurry_recovery',
      'table_reconstruction',
      'exact_format_copy',
      'batch',
    ],
    planGating: {
      starter: {
        maxFilesPerBatch: 10,
        maxUploadMb: 25,
        extremeRecoveryAllowed: true,
        allowedExports: ['txt', 'json', 'docx', 'xlsx', 'pdf', 'zip'],
      },
      professional: {
        maxFilesPerBatch: 50,
        maxUploadMb: 100,
        extremeRecoveryAllowed: true,
        allowedExports: ['txt', 'json', 'docx', 'xlsx', 'pdf', 'zip'],
      },
      enterprise: {
        maxFilesPerBatch: 200,
        maxUploadMb: 250,
        extremeRecoveryAllowed: true,
        allowedExports: ['txt', 'json', 'docx', 'xlsx', 'pdf', 'zip'],
      },
    },
  },
};


