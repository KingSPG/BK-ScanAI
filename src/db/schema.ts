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
  CrossVerificationResult,
  EvaluationReport,
  ExtractedInvoice,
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
  createdAt: timestamp('created_at', { mode: 'string' }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { mode: 'string' }).defaultNow().notNull(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  valueJson: jsonb('value_json').$type<SystemSettings>().notNull(),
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

export const usersRelations = relations(users, ({ many }) => ({
  documents: many(documents),
  crossVerifications: many(crossVerifications),
  evaluationRuns: many(evaluationRuns),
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
