import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  AiProviderParameters,
  AiTaskType,
  CrossVerificationResult,
  DataEntryDocument,
  DataEntrySettings,
  EvaluationReport,
  ExtractedInvoice,
  PlatformConfig,
  ProcessingHistoryEvent,
  SpreadsheetRowRecord,
  SystemSettings,
  ValidationIssue,
} from '../../public_html/bk-scanai/src/types.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('user'),
  status: text('status').notNull().default('active'),
  plan: text('plan').notNull().default('starter'),
  creditsBalance: integer('credits_balance').notNull().default(500),
  creditsUsed: integer('credits_used').notNull().default(0),
  monthlyDocLimit: integer('monthly_doc_limit').notNull().default(500),
  permissionsJson: jsonb('permissions_json').$type<string[]>().notNull().default([]),
  lastLoginAt: timestamp('last_login_at', { mode: 'string' }).defaultNow(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const documents = pgTable('documents', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid)
    .notNull(),
  filename: text('filename').notNull(),
  fileType: text('file_type').notNull(),
  fileSizeBytes: integer('file_size_bytes').notNull(),
  pageCount: integer('page_count').notNull().default(1),
  sheetCount: integer('sheet_count').notNull().default(0),
  status: text('status').notNull(),
  progressPercent: integer('progress_percent').notNull().default(0),
  currentStage: text('current_stage').notNull().default('Queued'),
  extractedText: text('extracted_text').notNull().default(''),
  extractedJson: jsonb('extracted_json').$type<ExtractedInvoice | null>(),
  spreadsheetRowsJson: jsonb('spreadsheet_rows_json')
    .$type<SpreadsheetRowRecord[]>()
    .notNull()
    .default([]),
  validationErrorsJson: jsonb('validation_errors_json')
    .$type<ValidationIssue[]>()
    .notNull()
    .default([]),
  processingHistoryJson: jsonb('processing_history_json')
    .$type<ProcessingHistoryEvent[]>()
    .notNull()
    .default([]),
  processingTimeMs: integer('processing_time_ms'),
  ocrConfidence: doublePrecision('ocr_confidence'),
  imageQualityScore: doublePrecision('image_quality_score'),
  isDuplicateOf: text('is_duplicate_of'),
  needsOcr: boolean('needs_ocr').notNull().default(false),
  errorMessage: text('error_message'),
  fileHash: text('file_hash').notNull(),
  storagePath: text('storage_path'),
  previewImageUrl: text('preview_image_url'),
  embeddingJson: jsonb('embedding_json').$type<number[] | null>(),
  priority: integer('priority').notNull().default(5),
  retryCount: integer('retry_count').notNull().default(0),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().notNull(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  valueJson: jsonb('value_json').$type<SystemSettings | PlatformConfig | Record<string, unknown>>().notNull(),
});

export const crossVerifications = pgTable('cross_verifications', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid)
    .notNull(),
  mode: text('mode').notNull(),
  docAId: text('doc_a_id').notNull(),
  docBId: text('doc_b_id').notNull(),
  resultJson: jsonb('result_json').$type<CrossVerificationResult>().notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
});

export const evaluationRuns = pgTable('evaluation_runs', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid)
    .notNull(),
  reportJson: jsonb('report_json').$type<EvaluationReport>().notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
});

export const aiProviders = pgTable('ai_providers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  providerType: text('provider_type').notNull(),
  baseUrl: text('base_url').notNull().default(''),
  authType: text('auth_type').notNull().default('bearer'),
  customAuthHeader: text('custom_auth_header'),
  encryptedApiKey: text('encrypted_api_key'),
  keyHint: text('key_hint'),
  useEnvFallback: boolean('use_env_fallback').notNull().default(false),
  modelsJson: jsonb('models_json').$type<string[]>().notNull().default([]),
  defaultModel: text('default_model').notNull(),
  taskAssignmentsJson: jsonb('task_assignments_json').$type<AiTaskType[]>().notNull().default([]),
  parametersJson: jsonb('parameters_json').$type<AiProviderParameters>().notNull(),
  priority: integer('priority').notNull().default(10),
  isPrimary: boolean('is_primary').notNull().default(false),
  isFallback: boolean('is_fallback').notNull().default(true),
  enabled: boolean('enabled').notNull().default(true),
  costPer1kInputUsd: doublePrecision('cost_per_1k_input_usd').notNull().default(0.0002),
  costPer1kOutputUsd: doublePrecision('cost_per_1k_output_usd').notNull().default(0.0006),
  lastTestedAt: timestamp('last_tested_at', { mode: 'string' }),
  lastStatus: text('last_status'),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().notNull(),
});

export const aiUsageLogs = pgTable('ai_usage_logs', {
  id: text('id').primaryKey(),
  userUid: text('user_uid'),
  documentId: text('document_id'),
  providerId: text('provider_id').notNull(),
  providerName: text('provider_name').notNull(),
  model: text('model').notNull(),
  taskType: text('task_type').notNull(),
  inputTokens: integer('input_tokens').notNull().default(0),
  outputTokens: integer('output_tokens').notNull().default(0),
  latencyMs: integer('latency_ms').notNull().default(0),
  estimatedCostUsd: doublePrecision('estimated_cost_usd').notNull().default(0),
  status: text('status').notNull().default('success'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: text('id').primaryKey(),
  actorUid: text('actor_uid'),
  actorEmail: text('actor_email'),
  actorRole: text('actor_role'),
  action: text('action').notNull(),
  category: text('category').notNull(),
  targetId: text('target_id'),
  detailsJson: jsonb('details_json').$type<Record<string, unknown>>().notNull().default({}),
  ipAddress: text('ip_address'),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  targetUid: text('target_uid'),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('info'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
});

export const billingTransactions = pgTable('billing_transactions', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid)
    .notNull(),
  planId: text('plan_id').notNull(),
  billingCycle: text('billing_cycle').notNull().default('monthly'),
  amountUsd: doublePrecision('amount_usd').notNull().default(0),
  currency: text('currency').notNull().default('USD'),
  creditsGranted: integer('credits_granted').notNull().default(0),
  status: text('status').notNull().default('paid'),
  description: text('description').notNull(),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
});

export const aiPrompts = pgTable('ai_prompts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  taskType: text('task_type').notNull().default('extraction'),
  documentType: text('document_type').notNull().default('invoice'),
  version: integer('version').notNull().default(1),
  systemPrompt: text('system_prompt').notNull(),
  userTemplate: text('user_template').notNull().default(''),
  jsonSchemaJson: jsonb('json_schema_json').$type<Record<string, unknown>>().notNull().default({}),
  providerId: text('provider_id'),
  model: text('model'),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().notNull(),
});

export const apiKeys = pgTable('api_keys', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  keyPrefix: text('key_prefix').notNull(),
  keyHash: text('key_hash').notNull(),
  scopesJson: jsonb('scopes_json').$type<string[]>().notNull().default([]),
  rateLimitPerMin: integer('rate_limit_per_min').notNull().default(120),
  enabled: boolean('enabled').notNull().default(true),
  lastUsedAt: timestamp('last_used_at', { mode: 'string' }),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
  revokedAt: timestamp('revoked_at', { mode: 'string' }),
});

export const apiRequestLogs = pgTable('api_request_logs', {
  id: text('id').primaryKey(),
  endpoint: text('endpoint').notNull(),
  method: text('method').notNull(),
  statusCode: integer('status_code').notNull(),
  latencyMs: integer('latency_ms').notNull().default(0),
  actorUid: text('actor_uid'),
  apiKeyId: text('api_key_id'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
});

export const dataEntryJobs = pgTable('data_entry_jobs', {
  id: text('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid)
    .notNull(),
  name: text('name').notNull(),
  status: text('status').notNull().default('queued'),
  totalFiles: integer('total_files').notNull().default(1),
  completedFiles: integer('completed_files').notNull().default(0),
  failedFiles: integer('failed_files').notNull().default(0),
  reviewRequiredFiles: integer('review_required_files').notNull().default(0),
  totalPages: integer('total_pages').notNull().default(1),
  overallConfidence: doublePrecision('overall_confidence').notNull().default(0),
  documentsJson: jsonb('documents_json').$type<DataEntryDocument[]>().notNull().default([]),
  batchStatsJson: jsonb('batch_stats_json').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  documents: many(documents),
  crossVerifications: many(crossVerifications),
  evaluationRuns: many(evaluationRuns),
  billingTransactions: many(billingTransactions),
}));

export const documentsRelations = relations(documents, ({ one }) => ({
  owner: one(users, {
    fields: [documents.userUid],
    references: [users.uid],
  }),
}));

export const crossVerificationsRelations = relations(crossVerifications, ({ one }) => ({
  owner: one(users, {
    fields: [crossVerifications.userUid],
    references: [users.uid],
  }),
}));

export const evaluationRunsRelations = relations(evaluationRuns, ({ one }) => ({
  owner: one(users, {
    fields: [evaluationRuns.userUid],
    references: [users.uid],
  }),
}));

export const billingTransactionsRelations = relations(billingTransactions, ({ one }) => ({
  owner: one(users, {
    fields: [billingTransactions.userUid],
    references: [users.uid],
  }),
}));
