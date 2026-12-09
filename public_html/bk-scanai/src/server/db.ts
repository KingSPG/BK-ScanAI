import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { db } from '../../../../src/db/index.ts';
import {
  aiPrompts,
  aiProviders,
  aiUsageLogs,
  apiKeys,
  apiRequestLogs,
  appSettings,
  auditLogs,
  billingTransactions,
  crossVerifications,
  documents,
  evaluationRuns,
  notifications,
  users,
} from '../../../../src/db/schema.ts';
import { createPool, isDatabaseConfigured } from '../../../../src/db/index.ts';
import {
  ensureDbExtensions,
  getInMemoryUser,
  listInMemoryUsers,
  updateInMemoryUser,
} from '../../../../src/db/users.ts';
import {
  DEFAULT_PLATFORM_CONFIG,
  DEFAULT_SUBSCRIPTION_PLANS,
  type AiAuthType,
  type AiPromptRecord,
  type AiProviderParameters,
  type AiProviderRecord,
  type AiProviderType,
  type AiTaskType,
  type AiUsageLogRecord,
  type ApiKeyRecord,
  type ApiRequestLogRecord,
  type AuditLogRecord,
  type BillingTransactionRecord,
  type CrossVerificationResult,
  type DashboardMetrics,
  type DocumentRecord,
  type EvaluationReport,
  type ExtractedInvoice,
  type NotificationRecord,
  type PlatformConfig,
  type SpreadsheetRowRecord,
  type SubscriptionPlanId,
  type SystemSettings,
  type UserProfileRecord,
  type UserRole,
  type UserStatus,
} from '../types.ts';
import { computeLocalTrigramVector } from './aiExtractor.ts';
import { decryptSecret, encryptSecret, maskSecretKey } from './crypto.ts';
import { validateExtractedInvoice } from './validator.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const UPLOAD_ROOT_DIR = UPLOADS_DIR;

export const DEFAULT_SETTINGS: SystemSettings = {
  ocrConfidenceThreshold: 0.78,
  mathTolerance: 0.02,
  autoFlagDuplicates: true,
  batchConcurrency: 2,
  maxPagesPerChunk: 25,
  semanticWeight: 0.45,
};

type InMemoryDocEntry = DocumentRecord & {
  userUid: string;
  storagePath: string | null;
  embedding: number[] | null;
};
const inMemoryDocuments = new Map<string, InMemoryDocEntry>();
const inMemoryCrossVerifications = new Map<string, { userUid: string; result: CrossVerificationResult }>();
const inMemoryEvaluations = new Map<string, { userUid: string; report: EvaluationReport }>();
const inMemorySettings = new Map<string, SystemSettings>();
let inMemoryPlatformConfig: PlatformConfig | null = null;

type DocumentRow = typeof documents.$inferSelect;
type UserRow = typeof users.$inferSelect;
type AiProviderRow = typeof aiProviders.$inferSelect;

function rowToDocumentRecord(row: DocumentRow): DocumentRecord {
  return {
    id: row.id,
    filename: row.filename,
    fileType: row.fileType as DocumentRecord['fileType'],
    fileSizeBytes: row.fileSizeBytes,
    pageCount: row.pageCount,
    sheetCount: row.sheetCount,
    status: row.status as DocumentRecord['status'],
    progressPercent: row.progressPercent,
    currentStage: row.currentStage,
    extractedText: row.extractedText,
    extractedData: row.extractedJson ?? null,
    spreadsheetRows: Array.isArray(row.spreadsheetRowsJson) ? row.spreadsheetRowsJson : [],
    validationErrors: Array.isArray(row.validationErrorsJson) ? row.validationErrorsJson : [],
    processingHistory: Array.isArray(row.processingHistoryJson) ? row.processingHistoryJson : [],
    processingTimeMs: row.processingTimeMs ?? null,
    ocrConfidence: row.ocrConfidence ?? null,
    imageQualityScore: row.imageQualityScore ?? null,
    isDuplicateOf: row.isDuplicateOf ?? null,
    needsOcr: Boolean(row.needsOcr),
    errorMessage: row.errorMessage ?? null,
    fileHash: row.fileHash,
    previewImageUrl: row.previewImageUrl ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToUserProfile(row: UserRow): UserProfileRecord {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.displayName ?? null,
    role: (row.role || 'user') as UserRole,
    status: (row.status || 'active') as UserStatus,
    plan: (row.plan || 'starter') as SubscriptionPlanId,
    creditsBalance: row.creditsBalance ?? 500,
    creditsUsed: row.creditsUsed ?? 0,
    monthlyDocLimit: row.monthlyDocLimit ?? 500,
    permissions: Array.isArray(row.permissionsJson) ? row.permissionsJson : [],
    lastLoginAt: row.lastLoginAt ?? null,
    createdAt:
      row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt ?? ''),
  };
}

function rowToAiProvider(row: AiProviderRow): AiProviderRecord {
  const defaultParams: AiProviderParameters = {
    temperature: 0.1,
    maxTokens: 4096,
    timeoutMs: 45000,
    thinkingLevel: 'low',
  };
  return {
    id: row.id,
    name: row.name,
    providerType: row.providerType as AiProviderType,
    baseUrl: row.baseUrl || '',
    authType: (row.authType || 'bearer') as AiAuthType,
    customAuthHeader: row.customAuthHeader ?? null,
    hasApiKey: Boolean(row.encryptedApiKey),
    keyHint: row.keyHint ?? null,
    useEnvFallback: Boolean(row.useEnvFallback),
    models: Array.isArray(row.modelsJson) ? row.modelsJson : [],
    defaultModel: row.defaultModel,
    taskAssignments: Array.isArray(row.taskAssignmentsJson) ? row.taskAssignmentsJson : [],
    parameters: { ...defaultParams, ...(row.parametersJson ?? {}) },
    priority: row.priority ?? 10,
    isPrimary: Boolean(row.isPrimary),
    isFallback: Boolean(row.isFallback),
    enabled: Boolean(row.enabled),
    costPer1kInputUsd: row.costPer1kInputUsd ?? 0.0002,
    costPer1kOutputUsd: row.costPer1kOutputUsd ?? 0.0006,
    lastTestedAt: row.lastTestedAt ?? null,
    lastStatus: row.lastStatus ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function settingsKey(userUid?: string): string {
  return userUid ? `system_settings:${userUid}` : 'system_settings';
}

export async function getSettings(userUid?: string): Promise<SystemSettings> {
  if (!isDatabaseConfigured()) {
    const platform = await getPlatformConfig();
    const policyDefaults: SystemSettings = {
      ocrConfidenceThreshold: platform.documentProcessing.ocrConfidenceThreshold,
      mathTolerance: platform.documentProcessing.mathTolerance,
      autoFlagDuplicates: platform.documentProcessing.autoFlagDuplicates,
      batchConcurrency: platform.documentProcessing.batchConcurrency,
      maxPagesPerChunk: platform.documentProcessing.maxPagesPerChunk,
      semanticWeight: DEFAULT_SETTINGS.semanticWeight,
    };
    const saved = inMemorySettings.get(settingsKey(userUid));
    return saved ? { ...policyDefaults, semanticWeight: saved.semanticWeight } : policyDefaults;
  }
  await ensureDbExtensions();
  const key = settingsKey(userUid);
  try {
    const rows = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .limit(1);
    const platform = await getPlatformConfig();
    const policyDefaults: SystemSettings = {
      ocrConfidenceThreshold: platform.documentProcessing.ocrConfidenceThreshold,
      mathTolerance: platform.documentProcessing.mathTolerance,
      autoFlagDuplicates: platform.documentProcessing.autoFlagDuplicates,
      batchConcurrency: platform.documentProcessing.batchConcurrency,
      maxPagesPerChunk: platform.documentProcessing.maxPagesPerChunk,
      semanticWeight: DEFAULT_SETTINGS.semanticWeight,
    };
    if (!rows[0]) {
      return policyDefaults;
    }
    const userVal = rows[0].valueJson as Partial<SystemSettings>;
    return {
      ...policyDefaults,
      semanticWeight:
        typeof userVal.semanticWeight === 'number'
          ? userVal.semanticWeight
          : policyDefaults.semanticWeight,
    };
  } catch (error) {
    console.error('Database query failed (getSettings):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveSettings(
  settings: SystemSettings,
  userUid?: string
): Promise<SystemSettings> {
  if (!isDatabaseConfigured()) {
    inMemorySettings.set(settingsKey(userUid), settings);
    return settings;
  }
  await ensureDbExtensions();
  const key = settingsKey(userUid);
  try {
    await db
      .insert(appSettings)
      .values({ key, valueJson: settings })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { valueJson: settings },
      });
    return settings;
  } catch (error) {
    console.error('Database query failed (saveSettings):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export function mergePlatformConfig(raw: Partial<PlatformConfig> | null | undefined): PlatformConfig {
  const base = DEFAULT_PLATFORM_CONFIG;
  if (!raw || typeof raw !== 'object') return base;

  const rawDash = raw.dashboard ?? ({} as Partial<PlatformConfig['dashboard']>);
  const rawHp = raw.homepage ?? ({} as Partial<PlatformConfig['homepage']>);
  const rawProc = {
    ...base.documentProcessing,
    ...(raw.documentProcessing ?? {}),
  };
  const rawUploadLimits = {
    ...base.dashboard.uploadLimits,
    ...(rawDash.uploadLimits ?? {}),
    maxFileSizeMb:
      rawDash.uploadLimits?.maxFileSizeMb ?? rawProc.maxFileSizeMb ?? base.dashboard.uploadLimits.maxFileSizeMb,
    maxFilesPerUpload:
      rawDash.uploadLimits?.maxFilesPerUpload ?? rawProc.maxFilesPerUpload ?? base.dashboard.uploadLimits.maxFilesPerUpload,
    allowedFormats:
      Array.isArray(rawDash.uploadLimits?.allowedFormats) && rawDash.uploadLimits.allowedFormats.length > 0
        ? rawDash.uploadLimits.allowedFormats
        : rawProc.allowedFormats,
  };

  const mergedRoles = { ...base.roles } as PlatformConfig['roles'];
  if (raw.roles && typeof raw.roles === 'object') {
    for (const key of Object.keys(base.roles) as UserRole[]) {
      if (raw.roles[key]) {
        mergedRoles[key] = { ...base.roles[key], ...raw.roles[key] };
      }
    }
  }

  return {
    homepage: {
      ...base.homepage,
      ...rawHp,
      faqs: Array.isArray(rawHp.faqs) && rawHp.faqs.length > 0 ? rawHp.faqs : base.homepage.faqs,
      navLinks: { ...base.homepage.navLinks, ...(rawHp.navLinks ?? {}) },
      sections: { ...base.homepage.sections, ...(rawHp.sections ?? {}) },
    },
    dashboard: {
      ...base.dashboard,
      ...rawDash,
      uploadLimits: rawUploadLimits,
      modules: {
        dashboard: { ...base.dashboard.modules.dashboard, ...(rawDash.modules?.dashboard ?? {}) },
        upload: { ...base.dashboard.modules.upload, ...(rawDash.modules?.upload ?? {}) },
        data_entry: { ...base.dashboard.modules.data_entry, ...(rawDash.modules?.data_entry ?? {}) },
        documents: { ...base.dashboard.modules.documents, ...(rawDash.modules?.documents ?? {}) },
        validation: { ...base.dashboard.modules.validation, ...(rawDash.modules?.validation ?? {}) },
        cross_verify: {
          ...base.dashboard.modules.cross_verify,
          ...(rawDash.modules?.cross_verify ?? {}),
        },
        search: { ...base.dashboard.modules.search, ...(rawDash.modules?.search ?? {}) },
        analytics: { ...base.dashboard.modules.analytics, ...(rawDash.modules?.analytics ?? {}) },
        subscription: {
          ...base.dashboard.modules.subscription,
          ...(rawDash.modules?.subscription ?? {}),
        },
        settings: { ...base.dashboard.modules.settings, ...(rawDash.modules?.settings ?? {}) },
        apiDocs: { ...base.dashboard.modules.apiDocs, ...(rawDash.modules?.apiDocs ?? {}) },
        landingLink: {
          ...base.dashboard.modules.landingLink,
          ...(rawDash.modules?.landingLink ?? {}),
        },
      },
      widgets: { ...base.dashboard.widgets, ...(rawDash.widgets ?? {}) },
      topbar: { ...base.dashboard.topbar, ...(rawDash.topbar ?? {}) },
    },
    pricing: {
      ...base.pricing,
      ...(raw.pricing ?? {}),
    },
    subscriptionPlans:
      Array.isArray(raw.subscriptionPlans) && raw.subscriptionPlans.length > 0
        ? raw.subscriptionPlans
        : base.subscriptionPlans ?? DEFAULT_SUBSCRIPTION_PLANS,
    aiServices: {
      ...base.aiServices,
      ...(raw.aiServices ?? {}),
      taskRouting: {
        ...base.aiServices.taskRouting,
        ...(raw.aiServices?.taskRouting ?? {}),
      },
    },
    documentProcessing: rawProc,
    ocr: {
      ...base.ocr,
      ...(raw.ocr ?? {}),
      preprocessing: {
        ...base.ocr.preprocessing,
        ...(raw.ocr?.preprocessing ?? {}),
      },
    },
    spreadsheet: {
      ...base.spreadsheet,
      ...(raw.spreadsheet ?? {}),
      columnMapping: {
        ...base.spreadsheet.columnMapping,
        ...(raw.spreadsheet?.columnMapping ?? {}),
      },
    },
    extractionConfig: {
      ...base.extractionConfig,
      ...(raw.extractionConfig ?? {}),
      enabledFields: {
        ...base.extractionConfig.enabledFields,
        ...(raw.extractionConfig?.enabledFields ?? {}),
      },
    },
    validationConfig: {
      ...base.validationConfig,
      ...(raw.validationConfig ?? {}),
      customRules: Array.isArray(raw.validationConfig?.customRules)
        ? raw.validationConfig.customRules
        : base.validationConfig.customRules,
    },
    crossVerificationConfig: {
      ...base.crossVerificationConfig,
      ...(raw.crossVerificationConfig ?? {}),
      matchFields: {
        ...base.crossVerificationConfig.matchFields,
        ...(raw.crossVerificationConfig?.matchFields ?? {}),
      },
    },
    apiAdminConfig: {
      ...base.apiAdminConfig,
      ...(raw.apiAdminConfig ?? {}),
      endpoints: {
        ...base.apiAdminConfig.endpoints,
        ...(raw.apiAdminConfig?.endpoints ?? {}),
      },
    },
    searchConfig: {
      ...base.searchConfig,
      ...(raw.searchConfig ?? {}),
      filters: {
        ...base.searchConfig.filters,
        ...(raw.searchConfig?.filters ?? {}),
      },
    },
    queueConfig: {
      ...base.queueConfig,
      ...(raw.queueConfig ?? {}),
    },
    notificationTemplates: {
      ...base.notificationTemplates,
      ...(raw.notificationTemplates ?? {}),
    },
    system: {
      ...base.system,
      ...(raw.system ?? {}),
    },
    roles: mergedRoles,
    updatedAt: raw.updatedAt,
  };
}

export async function getPlatformConfig(): Promise<PlatformConfig> {
  if (!isDatabaseConfigured()) {
    return inMemoryPlatformConfig ?? DEFAULT_PLATFORM_CONFIG;
  }
  await ensureDbExtensions();
  try {
    const rows = await db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, 'platform_config'))
      .limit(1);
    if (!rows[0]) return DEFAULT_PLATFORM_CONFIG;
    return mergePlatformConfig(rows[0].valueJson as Partial<PlatformConfig>);
  } catch (error) {
    console.error('Database query failed (getPlatformConfig):', error);
    return DEFAULT_PLATFORM_CONFIG;
  }
}

export async function getPublicPlatformConfig() {
  const full = await getPlatformConfig();
  return {
    homepage: full.homepage,
    dashboard: full.dashboard,
    pricing: full.pricing,
    subscriptionPlans: full.subscriptionPlans.filter((p) => p.active !== false),
    searchConfig: full.searchConfig,
    crossVerificationConfig: {
      pdfToPdfEnabled: full.crossVerificationConfig.pdfToPdfEnabled,
      pdfToExcelEnabled: full.crossVerificationConfig.pdfToExcelEnabled,
      tolerance: full.crossVerificationConfig.tolerance,
    },
    notificationBanner: {
      enabled: full.notificationTemplates.globalBannerEnabled,
      text: full.notificationTemplates.globalBannerText,
    },
    systemPublic: {
      maintenanceMode: full.system.maintenanceMode,
      registrationEnabled: full.system.registrationEnabled,
      requireEmailVerification: full.system.requireEmailVerification,
    },
    updatedAt: full.updatedAt,
  };
}

export async function savePlatformConfig(incoming: Partial<PlatformConfig>): Promise<PlatformConfig> {
  await ensureDbExtensions();
  const current = await getPlatformConfig();
  const nextRoles = { ...current.roles } as PlatformConfig['roles'];
  if (incoming.roles && typeof incoming.roles === 'object') {
    for (const key of Object.keys(current.roles) as UserRole[]) {
      if (incoming.roles[key]) {
        nextRoles[key] = { ...current.roles[key], ...incoming.roles[key] };
      }
    }
  }

  const next = mergePlatformConfig({
    ...current,
    ...incoming,
    homepage: {
      ...current.homepage,
      ...(incoming.homepage ?? {}),
      faqs:
        Array.isArray(incoming.homepage?.faqs) && incoming.homepage.faqs.length > 0
          ? incoming.homepage.faqs
          : current.homepage.faqs,
      navLinks: { ...current.homepage.navLinks, ...(incoming.homepage?.navLinks ?? {}) },
      sections: { ...current.homepage.sections, ...(incoming.homepage?.sections ?? {}) },
    },
    dashboard: {
      ...current.dashboard,
      ...(incoming.dashboard ?? {}),
      uploadLimits: {
        ...current.dashboard.uploadLimits,
        ...(incoming.dashboard?.uploadLimits ?? {}),
        ...(incoming.documentProcessing?.maxFileSizeMb !== undefined
          ? { maxFileSizeMb: incoming.documentProcessing.maxFileSizeMb }
          : {}),
        ...(incoming.documentProcessing?.maxFilesPerUpload !== undefined
          ? { maxFilesPerUpload: incoming.documentProcessing.maxFilesPerUpload }
          : {}),
        ...(incoming.documentProcessing?.allowedFormats !== undefined
          ? { allowedFormats: incoming.documentProcessing.allowedFormats }
          : {}),
      },
      modules: {
        ...current.dashboard.modules,
        ...(incoming.dashboard?.modules ?? {}),
      },
      widgets: { ...current.dashboard.widgets, ...(incoming.dashboard?.widgets ?? {}) },
      topbar: { ...current.dashboard.topbar, ...(incoming.dashboard?.topbar ?? {}) },
    },
    pricing: { ...current.pricing, ...(incoming.pricing ?? {}) },
    subscriptionPlans:
      Array.isArray(incoming.subscriptionPlans) && incoming.subscriptionPlans.length > 0
        ? incoming.subscriptionPlans
        : current.subscriptionPlans,
    aiServices: {
      ...current.aiServices,
      ...(incoming.aiServices ?? {}),
      taskRouting: {
        ...current.aiServices.taskRouting,
        ...(incoming.aiServices?.taskRouting ?? {}),
      },
    },
    documentProcessing: {
      ...current.documentProcessing,
      ...(incoming.documentProcessing ?? {}),
      ...(incoming.dashboard?.uploadLimits?.maxFileSizeMb !== undefined
        ? { maxFileSizeMb: incoming.dashboard.uploadLimits.maxFileSizeMb }
        : {}),
      ...(incoming.dashboard?.uploadLimits?.maxFilesPerUpload !== undefined
        ? { maxFilesPerUpload: incoming.dashboard.uploadLimits.maxFilesPerUpload }
        : {}),
      ...(incoming.dashboard?.uploadLimits?.allowedFormats !== undefined
        ? { allowedFormats: incoming.dashboard.uploadLimits.allowedFormats }
        : {}),
      ...(incoming.queueConfig?.workerConcurrency !== undefined
        ? { batchConcurrency: incoming.queueConfig.workerConcurrency }
        : {}),
      ...(incoming.validationConfig?.detectDuplicates !== undefined
        ? { autoFlagDuplicates: incoming.validationConfig.detectDuplicates }
        : {}),
    },
    ocr: {
      ...current.ocr,
      ...(incoming.ocr ?? {}),
      preprocessing: {
        ...current.ocr.preprocessing,
        ...(incoming.ocr?.preprocessing ?? {}),
      },
    },
    spreadsheet: {
      ...current.spreadsheet,
      ...(incoming.spreadsheet ?? {}),
      columnMapping: {
        ...current.spreadsheet.columnMapping,
        ...(incoming.spreadsheet?.columnMapping ?? {}),
      },
    },
    extractionConfig: {
      ...current.extractionConfig,
      ...(incoming.extractionConfig ?? {}),
      enabledFields: {
        ...current.extractionConfig.enabledFields,
        ...(incoming.extractionConfig?.enabledFields ?? {}),
      },
    },
    validationConfig: {
      ...current.validationConfig,
      ...(incoming.validationConfig ?? {}),
      customRules: Array.isArray(incoming.validationConfig?.customRules)
        ? incoming.validationConfig.customRules
        : current.validationConfig.customRules,
    },
    crossVerificationConfig: {
      ...current.crossVerificationConfig,
      ...(incoming.crossVerificationConfig ?? {}),
      matchFields: {
        ...current.crossVerificationConfig.matchFields,
        ...(incoming.crossVerificationConfig?.matchFields ?? {}),
      },
    },
    apiAdminConfig: {
      ...current.apiAdminConfig,
      ...(incoming.apiAdminConfig ?? {}),
      endpoints: {
        ...current.apiAdminConfig.endpoints,
        ...(incoming.apiAdminConfig?.endpoints ?? {}),
      },
    },
    searchConfig: {
      ...current.searchConfig,
      ...(incoming.searchConfig ?? {}),
      filters: {
        ...current.searchConfig.filters,
        ...(incoming.searchConfig?.filters ?? {}),
      },
    },
    queueConfig: {
      ...current.queueConfig,
      ...(incoming.queueConfig ?? {}),
      ...(incoming.documentProcessing?.batchConcurrency !== undefined
        ? { workerConcurrency: incoming.documentProcessing.batchConcurrency }
        : {}),
    },
    notificationTemplates: {
      ...current.notificationTemplates,
      ...(incoming.notificationTemplates ?? {}),
    },
    system: { ...current.system, ...(incoming.system ?? {}) },
    roles: nextRoles,
    updatedAt: new Date().toISOString(),
  });

  if (!isDatabaseConfigured()) {
    inMemoryPlatformConfig = next;
    return next;
  }

  try {
    const serialized = next as unknown as typeof appSettings.$inferInsert.valueJson;
    await db
      .insert(appSettings)
      .values({ key: 'platform_config', valueJson: serialized })
      .onConflictDoUpdate({
        target: appSettings.key,
        set: { valueJson: serialized },
      });
    return next;
  } catch (error) {
    console.error('Database query failed (savePlatformConfig):', error);
    throw new Error('Failed to save platform customization.', { cause: error });
  }
}

// ---------- User & Credit Management ----------

export async function getUserProfile(uid: string): Promise<UserProfileRecord | null> {
  if (!isDatabaseConfigured()) {
    const u = getInMemoryUser(uid);
    return u ? rowToUserProfile(u as UserRow) : null;
  }
  await ensureDbExtensions();
  const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  return rows[0] ? rowToUserProfile(rows[0]) : null;
}

export async function updateUserSelfProfile(
  uid: string,
  patch: { displayName?: string }
): Promise<UserProfileRecord | null> {
  const cleanName = typeof patch.displayName === 'string' ? patch.displayName.trim().slice(0, 80) : undefined;
  if (!isDatabaseConfigured()) {
    const u = updateInMemoryUser(uid, cleanName !== undefined ? { displayName: cleanName || null } : {});
    return u ? rowToUserProfile(u as UserRow) : null;
  }
  await ensureDbExtensions();
  const rows = await db
    .update(users)
    .set({ ...(cleanName !== undefined ? { displayName: cleanName || null } : {}) })
    .where(eq(users.uid, uid))
    .returning();
  return rows[0] ? rowToUserProfile(rows[0]) : null;
}

export async function listAllUsersAdmin(filters?: {
  search?: string;
  role?: string;
  status?: string;
  plan?: string;
}): Promise<UserProfileRecord[]> {
  if (!isDatabaseConfigured()) {
    let list = listInMemoryUsers().map((u) => rowToUserProfile(u as UserRow));
    if (filters?.role && filters.role !== 'all') list = list.filter((u) => u.role === filters.role);
    if (filters?.status && filters.status !== 'all') list = list.filter((u) => u.status === filters.status);
    if (filters?.plan && filters.plan !== 'all') list = list.filter((u) => u.plan === filters.plan);
    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (u) => u.email.toLowerCase().includes(q) || (u.displayName ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }
  await ensureDbExtensions();
  const conditions = [];
  if (filters?.role && filters.role !== 'all') conditions.push(eq(users.role, filters.role));
  if (filters?.status && filters.status !== 'all') conditions.push(eq(users.status, filters.status));
  if (filters?.plan && filters.plan !== 'all') conditions.push(eq(users.plan, filters.plan));
  if (filters?.search && filters.search.trim()) {
    const term = `%${filters.search.trim()}%`;
    conditions.push(or(ilike(users.email, term), ilike(users.displayName, term)));
  }

  const base = db.select().from(users);
  const rows =
    conditions.length > 0
      ? await base.where(and(...conditions)).orderBy(desc(users.createdAt))
      : await base.orderBy(desc(users.createdAt));

  return rows.map(rowToUserProfile);
}

export async function createOrInviteUserByAdmin(input: {
  email: string;
  displayName?: string;
  role?: UserRole;
  plan?: SubscriptionPlanId;
  creditsBalance?: number;
  monthlyDocLimit?: number;
}): Promise<UserProfileRecord> {
  await ensureDbExtensions();
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('A valid email address is required.');
  }

  const existing = await db.select().from(users).where(ilike(users.email, cleanEmail)).limit(1);
  if (existing[0]) {
    throw new Error(`User with email "${cleanEmail}" already exists.`);
  }

  const plan = input.plan ?? 'starter';
  const defaultLimit = plan === 'enterprise' ? 100000 : plan === 'professional' ? 10000 : 500;
  const uid = `invited-${crypto.randomUUID().slice(0, 12)}`;
  const rows = await db
    .insert(users)
    .values({
      uid,
      email: cleanEmail,
      displayName: input.displayName?.trim() || null,
      role: input.role ?? 'user',
      status: 'active',
      plan,
      creditsBalance: input.creditsBalance ?? defaultLimit,
      creditsUsed: 0,
      monthlyDocLimit: input.monthlyDocLimit ?? defaultLimit,
      permissionsJson: [],
      lastLoginAt: null,
    })
    .returning();

  return rowToUserProfile(rows[0]);
}

export async function updateUserByAdmin(
  uid: string,
  patch: Partial<{
    displayName: string | null;
    role: UserRole;
    status: UserStatus;
    plan: SubscriptionPlanId;
    creditsBalance: number;
    monthlyDocLimit: number;
    permissions: string[];
  }>
): Promise<UserProfileRecord | null> {
  await ensureDbExtensions();
  const updateSet: Record<string, unknown> = {};
  if (patch.displayName !== undefined) updateSet.displayName = patch.displayName;
  if (patch.role !== undefined) updateSet.role = patch.role;
  if (patch.status !== undefined) updateSet.status = patch.status;
  if (patch.plan !== undefined) updateSet.plan = patch.plan;
  if (typeof patch.creditsBalance === 'number') {
    updateSet.creditsBalance = Math.max(0, Math.round(patch.creditsBalance));
  }
  if (typeof patch.monthlyDocLimit === 'number') {
    updateSet.monthlyDocLimit = Math.max(1, Math.round(patch.monthlyDocLimit));
  }
  if (Array.isArray(patch.permissions)) updateSet.permissionsJson = patch.permissions;

  if (Object.keys(updateSet).length === 0) {
    return getUserProfile(uid);
  }

  const rows = await db.update(users).set(updateSet).where(eq(users.uid, uid)).returning();
  return rows[0] ? rowToUserProfile(rows[0]) : null;
}

export async function deleteUserAdmin(uid: string): Promise<boolean> {
  await ensureDbExtensions();
  const target = await getUserProfile(uid);
  if (!target) return false;
  if (target.role === 'super_admin') {
    throw new Error('Cannot delete a Super Admin account directly.');
  }
  await db.delete(billingTransactions).where(eq(billingTransactions.userUid, uid));
  await db.delete(crossVerifications).where(eq(crossVerifications.userUid, uid));
  await db.delete(evaluationRuns).where(eq(evaluationRuns.userUid, uid));
  await db.delete(documents).where(eq(documents.userUid, uid));
  const deleted = await db.delete(users).where(eq(users.uid, uid)).returning({ uid: users.uid });
  return deleted.length > 0;
}

export async function consumeUserCredit(
  uid: string,
  amount: number
): Promise<{ ok: boolean; remaining: number; limit: number; lowCreditAlert: boolean }> {
  await ensureDbExtensions();
  const cfg = await getPlatformConfig();
  const profile = await getUserProfile(uid);
  if (!profile) {
    return { ok: true, remaining: 500, limit: 500, lowCreditAlert: false };
  }
  if (!cfg.dashboard.uploadLimits.enforceCredits) {
    return {
      ok: true,
      remaining: profile.creditsBalance,
      limit: profile.monthlyDocLimit,
      lowCreditAlert: false,
    };
  }
  if (profile.role === 'super_admin') {
    return {
      ok: true,
      remaining: profile.creditsBalance,
      limit: profile.monthlyDocLimit,
      lowCreditAlert: false,
    };
  }
  if (profile.creditsBalance < amount) {
    return {
      ok: false,
      remaining: profile.creditsBalance,
      limit: profile.monthlyDocLimit,
      lowCreditAlert: true,
    };
  }

  const nextBalance = Math.max(0, profile.creditsBalance - amount);
  const nextUsed = profile.creditsUsed + amount;
  await db
    .update(users)
    .set({ creditsBalance: nextBalance, creditsUsed: nextUsed })
    .where(eq(users.uid, uid));

  const pctLeft = profile.monthlyDocLimit > 0 ? (nextBalance / profile.monthlyDocLimit) * 100 : 100;
  const threshold = cfg.notificationTemplates.lowCreditThresholdPct ?? 15;
  const lowCreditAlert = pctLeft <= threshold;
  if (lowCreditAlert) {
    await createNotification({
      targetUid: uid,
      title: 'Low Processing Credits Remaining',
      message: `You have ${nextBalance} document credits remaining out of ${profile.monthlyDocLimit}. Consider upgrading your plan in Usage & Billing.`,
      type: 'warning',
    }).catch(() => undefined);
  }

  return { ok: true, remaining: nextBalance, limit: profile.monthlyDocLimit, lowCreditAlert };
}

// ---------- AI Provider Vault ----------

let aiProvidersSeeded = false;

export async function seedDefaultAiProviderIfEmpty(): Promise<void> {
  if (aiProvidersSeeded) return;
  await ensureDbExtensions();
  const existing = await db.select({ id: aiProviders.id }).from(aiProviders).limit(1);
  if (existing.length > 0) {
    aiProvidersSeeded = true;
    return;
  }

  const now = new Date().toISOString();
  await db
    .insert(aiProviders)
    .values({
      id: 'prov-gemini-primary',
      name: 'Google Gemini (Primary)',
      providerType: 'gemini',
      baseUrl: '',
      authType: 'google-genai',
      customAuthHeader: null,
      encryptedApiKey: null,
      keyHint: process.env.GEMINI_API_KEY ? 'Env GEMINI_API_KEY' : null,
      useEnvFallback: true,
      modelsJson: [
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'gemini-4-carbon',
        'gemini-3.1-flash-lite',
        'gemini-embedding-2',
      ],
      defaultModel: 'gemini-4-hydrogen',
      taskAssignmentsJson: [
        'ocr',
        'extraction',
        'embeddings',
        'cross_verification',
        'search_rerank',
      ],
      parametersJson: {
        temperature: 0.1,
        maxTokens: 4096,
        timeoutMs: 45000,
        thinkingLevel: 'low',
      },
      priority: 1,
      isPrimary: true,
      isFallback: true,
      enabled: true,
      costPer1kInputUsd: 0.00015,
      costPer1kOutputUsd: 0.0006,
      lastTestedAt: null,
      lastStatus: process.env.GEMINI_API_KEY ? 'Configured (Env)' : 'Awaiting Key',
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

  aiProvidersSeeded = true;
}

export async function listAiProvidersAdmin(): Promise<AiProviderRecord[]> {
  await seedDefaultAiProviderIfEmpty();
  const rows = await db
    .select()
    .from(aiProviders)
    .orderBy(aiProviders.priority, desc(aiProviders.isPrimary));
  return rows.map(rowToAiProvider);
}

export async function listAiProvidersRuntime(): Promise<
  Array<AiProviderRecord & { decryptedApiKey: string | null }>
> {
  await seedDefaultAiProviderIfEmpty();
  const rows = await db
    .select()
    .from(aiProviders)
    .where(eq(aiProviders.enabled, true))
    .orderBy(aiProviders.priority);

  return rows.map((r) => {
    const rec = rowToAiProvider(r);
    let decrypted = decryptSecret(r.encryptedApiKey);
    if (!decrypted && rec.useEnvFallback && rec.providerType === 'gemini') {
      const envKey = process.env.GEMINI_API_KEY?.trim();
      if (envKey && envKey !== 'MY_GEMINI_API_KEY') {
        decrypted = envKey;
      }
    }
    return { ...rec, decryptedApiKey: decrypted };
  });
}

export async function getAiProviderRuntimeById(
  id: string
): Promise<(AiProviderRecord & { decryptedApiKey: string | null }) | null> {
  await seedDefaultAiProviderIfEmpty();
  const rows = await db.select().from(aiProviders).where(eq(aiProviders.id, id)).limit(1);
  const r = rows[0];
  if (!r) return null;
  const rec = rowToAiProvider(r);
  let decrypted = decryptSecret(r.encryptedApiKey);
  if (!decrypted && rec.useEnvFallback && rec.providerType === 'gemini') {
    const envKey = process.env.GEMINI_API_KEY?.trim();
    if (envKey && envKey !== 'MY_GEMINI_API_KEY') {
      decrypted = envKey;
    }
  }
  return { ...rec, decryptedApiKey: decrypted };
}

export async function upsertAiProviderAdmin(input: {
  id?: string;
  name: string;
  providerType: AiProviderType;
  baseUrl?: string;
  authType?: AiAuthType;
  customAuthHeader?: string | null;
  apiKey?: string | null;
  clearApiKey?: boolean;
  useEnvFallback?: boolean;
  models?: string[];
  defaultModel: string;
  taskAssignments?: AiTaskType[];
  parameters?: Partial<AiProviderParameters>;
  priority?: number;
  isPrimary?: boolean;
  isFallback?: boolean;
  enabled?: boolean;
  costPer1kInputUsd?: number;
  costPer1kOutputUsd?: number;
}): Promise<AiProviderRecord> {
  await seedDefaultAiProviderIfEmpty();
  const now = new Date().toISOString();
  const id = input.id?.trim() || `prov-${crypto.randomUUID().slice(0, 8)}`;

  const existingRows = await db.select().from(aiProviders).where(eq(aiProviders.id, id)).limit(1);
  const existing = existingRows[0];

  let encryptedApiKey = existing?.encryptedApiKey ?? null;
  let keyHint = existing?.keyHint ?? null;
  if (input.clearApiKey) {
    encryptedApiKey = null;
    keyHint = null;
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim().length > 0) {
    const cleanKey = input.apiKey.trim();
    encryptedApiKey = encryptSecret(cleanKey);
    keyHint = maskSecretKey(cleanKey);
  }

  if (input.isPrimary) {
    await db.update(aiProviders).set({ isPrimary: false });
  }

  const defaultModelsForType =
    input.providerType === 'gemini'
      ? ['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-3.1-flash-lite']
      : input.providerType === 'openai'
        ? ['gpt-4o-mini', 'gpt-4o']
        : input.providerType === 'anthropic'
          ? ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest']
          : [input.defaultModel || 'custom-model'];

  const models =
    Array.isArray(input.models) && input.models.length > 0
      ? input.models
      : existing?.modelsJson?.length
        ? existing.modelsJson
        : defaultModelsForType;

  const parameters: AiProviderParameters = {
    temperature:
      typeof input.parameters?.temperature === 'number'
        ? input.parameters.temperature
        : existing?.parametersJson?.temperature ?? 0.1,
    maxTokens:
      typeof input.parameters?.maxTokens === 'number'
        ? input.parameters.maxTokens
        : existing?.parametersJson?.maxTokens ?? 4096,
    timeoutMs:
      typeof input.parameters?.timeoutMs === 'number'
        ? input.parameters.timeoutMs
        : existing?.parametersJson?.timeoutMs ?? 45000,
    thinkingLevel:
      input.parameters?.thinkingLevel ?? existing?.parametersJson?.thinkingLevel ?? 'low',
  };

  const payload = {
    id,
    name: input.name.trim() || 'AI Provider',
    providerType: input.providerType,
    baseUrl: (input.baseUrl ?? existing?.baseUrl ?? '').trim(),
    authType:
      input.authType ??
      (input.providerType === 'gemini'
        ? 'google-genai'
        : input.providerType === 'anthropic'
          ? 'x-api-key'
          : 'bearer'),
    customAuthHeader:
      input.customAuthHeader !== undefined
        ? input.customAuthHeader
        : existing?.customAuthHeader ?? null,
    encryptedApiKey,
    keyHint,
    useEnvFallback:
      input.useEnvFallback !== undefined
        ? input.useEnvFallback
        : existing?.useEnvFallback ?? input.providerType === 'gemini',
    modelsJson: models,
    defaultModel: input.defaultModel?.trim() || models[0] || 'gemini-4-hydrogen',
    taskAssignmentsJson:
      Array.isArray(input.taskAssignments) && input.taskAssignments.length > 0
        ? input.taskAssignments
        : existing?.taskAssignmentsJson ?? ['extraction', 'ocr'],
    parametersJson: parameters,
    priority: typeof input.priority === 'number' ? input.priority : existing?.priority ?? 10,
    isPrimary: input.isPrimary !== undefined ? input.isPrimary : existing?.isPrimary ?? false,
    isFallback: input.isFallback !== undefined ? input.isFallback : existing?.isFallback ?? true,
    enabled: input.enabled !== undefined ? input.enabled : existing?.enabled ?? true,
    costPer1kInputUsd:
      typeof input.costPer1kInputUsd === 'number'
        ? input.costPer1kInputUsd
        : existing?.costPer1kInputUsd ?? 0.0002,
    costPer1kOutputUsd:
      typeof input.costPer1kOutputUsd === 'number'
        ? input.costPer1kOutputUsd
        : existing?.costPer1kOutputUsd ?? 0.0006,
    lastTestedAt: existing?.lastTestedAt ?? null,
    lastStatus: existing?.lastStatus ?? (encryptedApiKey ? 'Key Configured' : 'Pending Key'),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const rows = await db
    .insert(aiProviders)
    .values(payload)
    .onConflictDoUpdate({
      target: aiProviders.id,
      set: payload,
    })
    .returning();

  return rowToAiProvider(rows[0]);
}

export async function deleteAiProviderAdmin(id: string): Promise<boolean> {
  await ensureDbExtensions();
  const deleted = await db
    .delete(aiProviders)
    .where(eq(aiProviders.id, id))
    .returning({ id: aiProviders.id });
  return deleted.length > 0;
}

export async function updateAiProviderStatus(id: string, statusText: string): Promise<void> {
  await ensureDbExtensions();
  const now = new Date().toISOString();
  await db
    .update(aiProviders)
    .set({ lastStatus: statusText, lastTestedAt: now, updatedAt: now })
    .where(eq(aiProviders.id, id));
}

// ---------- AI Telemetry, Audit, Notifications, Billing ----------

export async function logAiUsage(entry: Omit<AiUsageLogRecord, 'id' | 'createdAt'>): Promise<void> {
  await ensureDbExtensions();
  try {
    await db.insert(aiUsageLogs).values({
      id: `aiu-${crypto.randomUUID().slice(0, 10)}`,
      userUid: entry.userUid,
      documentId: entry.documentId,
      providerId: entry.providerId,
      providerName: entry.providerName,
      model: entry.model,
      taskType: entry.taskType,
      inputTokens: entry.inputTokens,
      outputTokens: entry.outputTokens,
      latencyMs: entry.latencyMs,
      estimatedCostUsd: entry.estimatedCostUsd,
      status: entry.status,
      errorMessage: entry.errorMessage,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('AI usage log insert failed:', err);
  }
}

export async function listAiUsageLogs(filters?: {
  limit?: number;
  providerId?: string;
  userUid?: string;
}): Promise<AiUsageLogRecord[]> {
  await ensureDbExtensions();
  const conditions = [];
  if (filters?.providerId && filters.providerId !== 'all') {
    conditions.push(eq(aiUsageLogs.providerId, filters.providerId));
  }
  if (filters?.userUid) {
    conditions.push(eq(aiUsageLogs.userUid, filters.userUid));
  }
  const lim = Math.max(1, Math.min(300, filters?.limit ?? 100));
  const base = db.select().from(aiUsageLogs);
  const rows =
    conditions.length > 0
      ? await base.where(and(...conditions)).orderBy(desc(aiUsageLogs.createdAt)).limit(lim)
      : await base.orderBy(desc(aiUsageLogs.createdAt)).limit(lim);

  return rows.map((r) => ({
    id: r.id,
    userUid: r.userUid ?? null,
    documentId: r.documentId ?? null,
    providerId: r.providerId,
    providerName: r.providerName,
    model: r.model,
    taskType: r.taskType as AiTaskType,
    inputTokens: r.inputTokens,
    outputTokens: r.outputTokens,
    latencyMs: r.latencyMs,
    estimatedCostUsd: r.estimatedCostUsd,
    status: r.status as AiUsageLogRecord['status'],
    errorMessage: r.errorMessage ?? null,
    createdAt: r.createdAt,
  }));
}

export async function getAiUsageSummary() {
  const logs = await listAiUsageLogs({ limit: 300 });
  const totalCalls = logs.length;
  const totalInputTokens = logs.reduce((s, l) => s + l.inputTokens, 0);
  const totalOutputTokens = logs.reduce((s, l) => s + l.outputTokens, 0);
  const totalCostUsd = Number(logs.reduce((s, l) => s + l.estimatedCostUsd, 0).toFixed(4));
  const avgLatencyMs =
    totalCalls > 0 ? Math.round(logs.reduce((s, l) => s + l.latencyMs, 0) / totalCalls) : 0;
  const fallbackCount = logs.filter((l) => l.status === 'fallback_used').length;
  const failureCount = logs.filter((l) => l.status === 'failed').length;

  const byProviderMap = new Map<
    string,
    { providerName: string; calls: number; tokens: number; costUsd: number; avgLatencyMs: number; _latSum: number }
  >();
  for (const l of logs) {
    const cur = byProviderMap.get(l.providerId) ?? {
      providerName: l.providerName,
      calls: 0,
      tokens: 0,
      costUsd: 0,
      avgLatencyMs: 0,
      _latSum: 0,
    };
    cur.calls += 1;
    cur.tokens += l.inputTokens + l.outputTokens;
    cur.costUsd = Number((cur.costUsd + l.estimatedCostUsd).toFixed(4));
    cur._latSum += l.latencyMs;
    cur.avgLatencyMs = Math.round(cur._latSum / cur.calls);
    byProviderMap.set(l.providerId, cur);
  }

  return {
    totalCalls,
    totalInputTokens,
    totalOutputTokens,
    totalCostUsd,
    avgLatencyMs,
    fallbackCount,
    failureCount,
    byProvider: Array.from(byProviderMap.entries()).map(([providerId, v]) => ({
      providerId,
      providerName: v.providerName,
      calls: v.calls,
      tokens: v.tokens,
      costUsd: v.costUsd,
      avgLatencyMs: v.avgLatencyMs,
    })),
  };
}

export async function recordAuditLog(
  entry: Omit<AuditLogRecord, 'id' | 'createdAt'>
): Promise<void> {
  await ensureDbExtensions();
  try {
    await db.insert(auditLogs).values({
      id: `aud-${crypto.randomUUID().slice(0, 10)}`,
      actorUid: entry.actorUid,
      actorEmail: entry.actorEmail,
      actorRole: entry.actorRole,
      action: entry.action,
      category: entry.category,
      targetId: entry.targetId,
      detailsJson: entry.details,
      ipAddress: entry.ipAddress,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Audit log insert failed:', err);
  }
}

export async function listAuditLogs(filters?: {
  limit?: number;
  category?: string;
  search?: string;
}): Promise<AuditLogRecord[]> {
  await ensureDbExtensions();
  const conditions = [];
  if (filters?.category && filters.category !== 'all') {
    conditions.push(eq(auditLogs.category, filters.category));
  }
  if (filters?.search && filters.search.trim()) {
    const term = `%${filters.search.trim()}%`;
    conditions.push(or(ilike(auditLogs.action, term), ilike(auditLogs.actorEmail, term)));
  }
  const lim = Math.max(1, Math.min(300, filters?.limit ?? 100));
  const base = db.select().from(auditLogs);
  const rows =
    conditions.length > 0
      ? await base.where(and(...conditions)).orderBy(desc(auditLogs.createdAt)).limit(lim)
      : await base.orderBy(desc(auditLogs.createdAt)).limit(lim);

  return rows.map((r) => ({
    id: r.id,
    actorUid: r.actorUid ?? null,
    actorEmail: r.actorEmail ?? null,
    actorRole: r.actorRole ?? null,
    action: r.action,
    category: r.category as AuditLogRecord['category'],
    targetId: r.targetId ?? null,
    details: r.detailsJson ?? {},
    ipAddress: r.ipAddress ?? null,
    createdAt: r.createdAt,
  }));
}

export async function createNotification(input: {
  targetUid: string | null;
  title: string;
  message: string;
  type?: NotificationRecord['type'];
}): Promise<NotificationRecord> {
  await ensureDbExtensions();
  const item: NotificationRecord = {
    id: `ntf-${crypto.randomUUID().slice(0, 10)}`,
    targetUid: input.targetUid,
    title: input.title,
    message: input.message,
    type: input.type ?? 'info',
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  await db.insert(notifications).values(item);
  return item;
}

export async function listUserNotifications(uid: string): Promise<NotificationRecord[]> {
  await ensureDbExtensions();
  const rows = await db
    .select()
    .from(notifications)
    .where(or(isNull(notifications.targetUid), eq(notifications.targetUid, uid)))
    .orderBy(desc(notifications.createdAt))
    .limit(40);
  return rows.map((r) => ({
    id: r.id,
    targetUid: r.targetUid ?? null,
    title: r.title,
    message: r.message,
    type: r.type as NotificationRecord['type'],
    isRead: Boolean(r.isRead),
    createdAt: r.createdAt,
  }));
}

export async function markNotificationRead(id: string, uid: string): Promise<void> {
  await ensureDbExtensions();
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, id), or(eq(notifications.targetUid, uid), isNull(notifications.targetUid))));
}

export async function listNotificationsAdmin(limit = 60): Promise<NotificationRecord[]> {
  await ensureDbExtensions();
  const rows = await db
    .select()
    .from(notifications)
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    targetUid: r.targetUid ?? null,
    title: r.title,
    message: r.message,
    type: r.type as NotificationRecord['type'],
    isRead: Boolean(r.isRead),
    createdAt: r.createdAt,
  }));
}

export async function recordBillingTransaction(
  entry: Omit<BillingTransactionRecord, 'id' | 'createdAt'>
): Promise<BillingTransactionRecord> {
  await ensureDbExtensions();
  const rec: BillingTransactionRecord = {
    id: `tx-${crypto.randomUUID().slice(0, 10)}`,
    ...entry,
    createdAt: new Date().toISOString(),
  };
  await db.insert(billingTransactions).values(rec);
  return rec;
}

export async function listUserBillingTransactions(uid: string): Promise<BillingTransactionRecord[]> {
  await ensureDbExtensions();
  const rows = await db
    .select()
    .from(billingTransactions)
    .where(eq(billingTransactions.userUid, uid))
    .orderBy(desc(billingTransactions.createdAt))
    .limit(50);
  return rows.map((r) => ({
    id: r.id,
    userUid: r.userUid,
    planId: r.planId as SubscriptionPlanId,
    billingCycle: r.billingCycle as 'monthly' | 'annual',
    amountUsd: r.amountUsd,
    currency: r.currency,
    creditsGranted: r.creditsGranted,
    status: r.status as BillingTransactionRecord['status'],
    description: r.description,
    createdAt: r.createdAt,
  }));
}

export async function listAllBillingTransactionsAdmin(
  limit = 100
): Promise<BillingTransactionRecord[]> {
  await ensureDbExtensions();
  const rows = await db
    .select()
    .from(billingTransactions)
    .orderBy(desc(billingTransactions.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    userUid: r.userUid,
    planId: r.planId as SubscriptionPlanId,
    billingCycle: r.billingCycle as 'monthly' | 'annual',
    amountUsd: r.amountUsd,
    currency: r.currency,
    creditsGranted: r.creditsGranted,
    status: r.status as BillingTransactionRecord['status'],
    description: r.description,
    createdAt: r.createdAt,
  }));
}

export async function selectUserPlanAndBill(
  uid: string,
  planId: SubscriptionPlanId,
  billingCycle: 'monthly' | 'annual'
): Promise<{ profile: UserProfileRecord; transaction: BillingTransactionRecord }> {
  const cfg = await getPlatformConfig();
  const p = cfg.pricing;
  const customPlan = cfg.subscriptionPlans.find((pl) => pl.id === planId && pl.active !== false);

  const fallbackDetails: Record<
    string,
    { amountUsd: number; docs: number; credits: number; label: string }
  > = {
    starter: {
      amountUsd: p.starterMonthly,
      docs: p.starterDocs,
      credits: p.starterCredits,
      label: 'Starter Plan',
    },
    professional: {
      amountUsd: billingCycle === 'annual' ? p.proAnnual * 12 : p.proMonthly,
      docs: p.proDocs,
      credits: p.proCredits,
      label: 'Professional Plan',
    },
    enterprise: {
      amountUsd: billingCycle === 'annual' ? p.enterpriseAnnual * 12 : p.enterpriseMonthly,
      docs: p.enterpriseDocs,
      credits: p.enterpriseCredits,
      label: 'Enterprise Plan',
    },
  };

  const chosen = customPlan
    ? {
        amountUsd:
          billingCycle === 'annual'
            ? customPlan.annualPriceUsd * 12
            : customPlan.monthlyPriceUsd,
        docs: customPlan.monthlyDocLimit,
        credits: customPlan.monthlyCredits,
        label: `${customPlan.name} Plan`,
      }
    : fallbackDetails[planId] ?? fallbackDetails.starter;

  const updated = await updateUserByAdmin(uid, {
    plan: planId,
    monthlyDocLimit: chosen.docs,
    creditsBalance: chosen.credits,
  });
  if (!updated) throw new Error('User profile not found.');

  const transaction = await recordBillingTransaction({
    userUid: uid,
    planId,
    billingCycle,
    amountUsd: chosen.amountUsd,
    currency: 'USD',
    creditsGranted: chosen.credits,
    status: 'paid',
    description: `${chosen.label} (${billingCycle}) — ${chosen.credits.toLocaleString()} credits provisioned`,
  });

  await createNotification({
    targetUid: uid,
    title: `${chosen.label} Activated`,
    message: `Your workspace has been updated to ${chosen.label} with ${chosen.credits.toLocaleString()} monthly processing credits.`,
    type: 'success',
  }).catch(() => undefined);

  return { profile: updated, transaction };
}

export async function getUserActivityAdmin(uid: string) {
  await ensureDbExtensions();
  const profile = await getUserProfile(uid);
  if (!profile) return null;
  const [docs, usageLogs, txs, notifs] = await Promise.all([
    listDocuments(uid, { limit: 30 }),
    listAiUsageLogs({ userUid: uid, limit: 40 }),
    listUserBillingTransactions(uid),
    listUserNotifications(uid),
  ]);
  return {
    profile,
    documents: docs,
    aiUsage: usageLogs,
    billingTransactions: txs,
    notifications: notifs,
  };
}

// ---------- AI Prompt Management ----------

let defaultPromptsSeeded = false;

export async function seedDefaultPromptsIfEmpty(): Promise<void> {
  if (defaultPromptsSeeded) return;
  await ensureDbExtensions();
  const existing = await db.select({ id: aiPrompts.id }).from(aiPrompts).limit(1);
  if (existing.length > 0) {
    defaultPromptsSeeded = true;
    return;
  }
  const now = new Date().toISOString();
  await db
    .insert(aiPrompts)
    .values([
      {
        id: 'prm-invoice-standard',
        name: 'Standard Financial Invoice Extraction v1',
        taskType: 'invoice_extraction',
        documentType: 'invoice',
        version: 1,
        systemPrompt:
          'You are an enterprise financial document extraction specialist. Extract ONLY directly observable values. Never guess or fabricate missing fields—return null and list uncertain fields in uncertainFields. Preserve printed arithmetic values verbatim.',
        userTemplate:
          'Extract invoiceNumber, invoiceDate, supplierName, customerName, subtotal, tax, total, currency, lineItems, uncertainFields, extractionConfidence, and rawNotes from {{filename}}.',
        jsonSchemaJson: {
          required: ['lineItems', 'uncertainFields', 'extractionConfidence'],
        },
        providerId: null,
        model: null,
        isActive: true,
        createdBy: 'system',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prm-receipt-ocr',
        name: 'Scanned Receipt & Thermal OCR v1',
        taskType: 'ocr',
        documentType: 'receipt',
        version: 1,
        systemPrompt:
          'Transcribe the receipt verbatim into ocrTextTranscript and extract structured merchant, date, subtotal, tax, total, currency, and items. Flag smudged digits in uncertainFields.',
        userTemplate: 'Perform OCR and extract structured receipt fields from {{filename}}.',
        jsonSchemaJson: {},
        providerId: null,
        model: null,
        isActive: true,
        createdBy: 'system',
        createdAt: now,
        updatedAt: now,
      },
    ])
    .onConflictDoNothing();
  defaultPromptsSeeded = true;
}

export async function listAiPromptsAdmin(): Promise<AiPromptRecord[]> {
  await seedDefaultPromptsIfEmpty();
  const rows = await db.select().from(aiPrompts).orderBy(desc(aiPrompts.updatedAt));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    taskType: r.taskType as AiTaskType,
    documentType: r.documentType,
    version: r.version,
    systemPrompt: r.systemPrompt,
    userTemplate: r.userTemplate,
    jsonSchemaJson: r.jsonSchemaJson ?? {},
    providerId: r.providerId ?? null,
    model: r.model ?? null,
    isActive: Boolean(r.isActive),
    createdBy: r.createdBy ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));
}

export async function getActivePromptForTask(
  taskType: string,
  documentType?: string
): Promise<AiPromptRecord | null> {
  const all = await listAiPromptsAdmin();
  const active = all.filter((p) => p.isActive);
  if (documentType) {
    const exact = active.find((p) => p.taskType === taskType && p.documentType === documentType);
    if (exact) return exact;
  }
  return active.find((p) => p.taskType === taskType) ?? null;
}

export async function upsertAiPromptAdmin(input: {
  id?: string;
  name: string;
  taskType?: AiTaskType;
  documentType?: string;
  systemPrompt: string;
  userTemplate?: string;
  jsonSchemaJson?: Record<string, unknown>;
  providerId?: string | null;
  model?: string | null;
  isActive?: boolean;
  createdBy?: string | null;
}): Promise<AiPromptRecord> {
  await seedDefaultPromptsIfEmpty();
  const id = input.id?.trim() || `prm-${crypto.randomUUID().slice(0, 8)}`;
  const existingRows = await db.select().from(aiPrompts).where(eq(aiPrompts.id, id)).limit(1);
  const existing = existingRows[0];
  const now = new Date().toISOString();
  const nextVersion = existing ? (existing.version || 1) + 1 : 1;

  const payload = {
    id,
    name: input.name.trim() || 'Custom Extraction Prompt',
    taskType: input.taskType ?? existing?.taskType ?? 'extraction',
    documentType: input.documentType?.trim() || existing?.documentType || 'invoice',
    version: nextVersion,
    systemPrompt: input.systemPrompt.trim(),
    userTemplate: (input.userTemplate ?? existing?.userTemplate ?? '').trim(),
    jsonSchemaJson: input.jsonSchemaJson ?? existing?.jsonSchemaJson ?? {},
    providerId: input.providerId !== undefined ? input.providerId : existing?.providerId ?? null,
    model: input.model !== undefined ? input.model : existing?.model ?? null,
    isActive: input.isActive !== undefined ? input.isActive : existing?.isActive ?? true,
    createdBy: input.createdBy ?? existing?.createdBy ?? null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const rows = await db
    .insert(aiPrompts)
    .values(payload)
    .onConflictDoUpdate({
      target: aiPrompts.id,
      set: payload,
    })
    .returning();
  const r = rows[0];
  return {
    id: r.id,
    name: r.name,
    taskType: r.taskType as AiTaskType,
    documentType: r.documentType,
    version: r.version,
    systemPrompt: r.systemPrompt,
    userTemplate: r.userTemplate,
    jsonSchemaJson: r.jsonSchemaJson ?? {},
    providerId: r.providerId ?? null,
    model: r.model ?? null,
    isActive: Boolean(r.isActive),
    createdBy: r.createdBy ?? null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export async function deleteAiPromptAdmin(id: string): Promise<boolean> {
  await ensureDbExtensions();
  const deleted = await db.delete(aiPrompts).where(eq(aiPrompts.id, id)).returning({ id: aiPrompts.id });
  return deleted.length > 0;
}

// ---------- External REST API Keys & Traffic Logs ----------

export async function createApiKeyAdmin(input: {
  name: string;
  scopes?: string[];
  rateLimitPerMin?: number;
  createdBy?: string | null;
}): Promise<{ apiKey: ApiKeyRecord; rawSecret: string }> {
  await ensureDbExtensions();
  const id = `key-${crypto.randomUUID().slice(0, 8)}`;
  const rawToken = `bk_live_${crypto.randomBytes(24).toString('hex')}`;
  const keyHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const keyPrefix = `${rawToken.slice(0, 14)}...${rawToken.slice(-4)}`;
  const now = new Date().toISOString();

  const scopes =
    Array.isArray(input.scopes) && input.scopes.length > 0
      ? input.scopes
      : ['docs:read', 'docs:write', 'docs:search', 'docs:verify'];

  const rows = await db
    .insert(apiKeys)
    .values({
      id,
      name: input.name.trim() || 'External REST Client',
      keyPrefix,
      keyHash,
      scopesJson: scopes,
      rateLimitPerMin: Math.max(5, Math.min(5000, Number(input.rateLimitPerMin || 120))),
      enabled: true,
      lastUsedAt: null,
      createdBy: input.createdBy ?? null,
      createdAt: now,
      revokedAt: null,
    })
    .returning();

  const r = rows[0];
  return {
    apiKey: {
      id: r.id,
      name: r.name,
      keyPrefix: r.keyPrefix,
      scopes: r.scopesJson ?? [],
      rateLimitPerMin: r.rateLimitPerMin,
      enabled: Boolean(r.enabled),
      lastUsedAt: r.lastUsedAt ?? null,
      createdBy: r.createdBy ?? null,
      createdAt: r.createdAt,
      revokedAt: r.revokedAt ?? null,
    },
    rawSecret: rawToken,
  };
}

export async function listApiKeysAdmin(): Promise<ApiKeyRecord[]> {
  await ensureDbExtensions();
  const rows = await db.select().from(apiKeys).orderBy(desc(apiKeys.createdAt));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    keyPrefix: r.keyPrefix,
    scopes: Array.isArray(r.scopesJson) ? r.scopesJson : [],
    rateLimitPerMin: r.rateLimitPerMin,
    enabled: Boolean(r.enabled),
    lastUsedAt: r.lastUsedAt ?? null,
    createdBy: r.createdBy ?? null,
    createdAt: r.createdAt,
    revokedAt: r.revokedAt ?? null,
  }));
}

export async function revokeApiKeyAdmin(id: string): Promise<boolean> {
  await ensureDbExtensions();
  const now = new Date().toISOString();
  const updated = await db
    .update(apiKeys)
    .set({ enabled: false, revokedAt: now })
    .where(eq(apiKeys.id, id))
    .returning({ id: apiKeys.id });
  return updated.length > 0;
}

export async function verifyExternalApiKey(rawToken: string): Promise<ApiKeyRecord | null> {
  await ensureDbExtensions();
  const keyHash = crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
  const rows = await db.select().from(apiKeys).where(eq(apiKeys.keyHash, keyHash)).limit(1);
  const r = rows[0];
  if (!r || !r.enabled || r.revokedAt) return null;
  const now = new Date().toISOString();
  await db.update(apiKeys).set({ lastUsedAt: now }).where(eq(apiKeys.id, r.id)).catch(() => undefined);
  return {
    id: r.id,
    name: r.name,
    keyPrefix: r.keyPrefix,
    scopes: Array.isArray(r.scopesJson) ? r.scopesJson : [],
    rateLimitPerMin: r.rateLimitPerMin,
    enabled: Boolean(r.enabled),
    lastUsedAt: now,
    createdBy: r.createdBy ?? null,
    createdAt: r.createdAt,
    revokedAt: r.revokedAt ?? null,
  };
}

export async function logApiRequest(entry: Omit<ApiRequestLogRecord, 'id' | 'createdAt'>): Promise<void> {
  try {
    await db.insert(apiRequestLogs).values({
      id: `req-${crypto.randomUUID().slice(0, 10)}`,
      endpoint: entry.endpoint,
      method: entry.method,
      statusCode: entry.statusCode,
      latencyMs: entry.latencyMs,
      actorUid: entry.actorUid,
      apiKeyId: entry.apiKeyId,
      errorMessage: entry.errorMessage,
      createdAt: new Date().toISOString(),
    });
  } catch {
    // Non-fatal telemetry failure
  }
}

export async function listApiRequestLogs(limit = 100): Promise<ApiRequestLogRecord[]> {
  await ensureDbExtensions();
  const rows = await db
    .select()
    .from(apiRequestLogs)
    .orderBy(desc(apiRequestLogs.createdAt))
    .limit(Math.max(1, Math.min(300, limit)));
  return rows.map((r) => ({
    id: r.id,
    endpoint: r.endpoint,
    method: r.method,
    statusCode: r.statusCode,
    latencyMs: r.latencyMs,
    actorUid: r.actorUid ?? null,
    apiKeyId: r.apiKeyId ?? null,
    errorMessage: r.errorMessage ?? null,
    createdAt: r.createdAt,
  }));
}

export async function getApiTrafficSummary() {
  const logs = await listApiRequestLogs(250);
  const totalRequests = logs.length;
  const errorCount = logs.filter((l) => l.statusCode >= 400).length;
  const avgLatencyMs =
    totalRequests > 0 ? Math.round(logs.reduce((s, l) => s + l.latencyMs, 0) / totalRequests) : 0;
  return {
    totalRequests,
    errorCount,
    errorRatePct: totalRequests > 0 ? Number(((errorCount / totalRequests) * 100).toFixed(1)) : 0,
    avgLatencyMs,
    recentLogs: logs.slice(0, 60),
  };
}

export async function listCrossVerificationsAdmin(limit = 80): Promise<
  Array<CrossVerificationResult & { userUid: string }>
> {
  await ensureDbExtensions();
  const rows = await db
    .select({ userUid: crossVerifications.userUid, resultJson: crossVerifications.resultJson })
    .from(crossVerifications)
    .orderBy(desc(crossVerifications.createdAt))
    .limit(limit);
  return rows.map((r) => ({ ...r.resultJson, userUid: r.userUid }));
}

export async function getDocumentByIdAdmin(
  id: string
): Promise<(DocumentRecord & { userUid: string; storagePath: string | null }) | null> {
  await ensureDbExtensions();
  const rows = await db.select().from(documents).where(eq(documents.id, id)).limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    ...rowToDocumentRecord(row),
    userUid: row.userUid,
    storagePath: row.storagePath ?? null,
  };
}

export async function listQueueDocumentsAdmin(limit = 100) {
  await ensureDbExtensions();
  const rows = await db
    .select()
    .from(documents)
    .orderBy(desc(documents.updatedAt))
    .limit(Math.max(1, Math.min(300, limit)));
  return rows.map((r) => ({
    ...rowToDocumentRecord(r),
    userUid: r.userUid,
    priority: r.priority ?? 5,
    retryCount: r.retryCount ?? 0,
  }));
}

export async function getDatabaseHealthAdmin() {
  if (!isDatabaseConfigured()) {
    return {
      connected: false,
      latencyMs: 0,
      databaseName: 'mock (unconfigured)',
      postgresVersion: 'Not configured',
      databaseSizeBytes: 0,
      exactCounts: {
        users: 0,
        documents: 0,
        aiProviders: 0,
        aiPrompts: 0,
        apiKeys: 0,
        auditLogs: 0,
        billingTransactions: 0,
      },
      tables: [],
    };
  }
  await ensureDbExtensions();
  const pool = createPool();
  const t0 = Date.now();
  const pingRes = await pool.query(`SELECT current_database() AS db_name, version() AS pg_ver, pg_database_size(current_database())::bigint AS size_bytes;`);
  const latencyMs = Date.now() - t0;
  const tableRows = await pool.query(`
    SELECT relname AS table_name, n_live_tup::bigint AS approx_rows, pg_total_relation_size(relid)::bigint AS total_bytes
    FROM pg_stat_user_tables
    ORDER BY total_bytes DESC;
  `);

  const exactCounts = await Promise.all([
    db.select({ c: sql<number>`count(*)::int` }).from(users),
    db.select({ c: sql<number>`count(*)::int` }).from(documents),
    db.select({ c: sql<number>`count(*)::int` }).from(aiProviders),
    db.select({ c: sql<number>`count(*)::int` }).from(aiPrompts),
    db.select({ c: sql<number>`count(*)::int` }).from(apiKeys),
    db.select({ c: sql<number>`count(*)::int` }).from(auditLogs),
    db.select({ c: sql<number>`count(*)::int` }).from(billingTransactions),
  ]);

  const dbRow = pingRes.rows[0] ?? {};
  return {
    connected: true,
    latencyMs,
    databaseName: String(dbRow.db_name || 'postgres'),
    postgresVersion: String(dbRow.pg_ver || '').split(' ').slice(0, 2).join(' '),
    databaseSizeBytes: Number(dbRow.size_bytes || 0),
    exactCounts: {
      users: Number(exactCounts[0][0]?.c ?? 0),
      documents: Number(exactCounts[1][0]?.c ?? 0),
      aiProviders: Number(exactCounts[2][0]?.c ?? 0),
      aiPrompts: Number(exactCounts[3][0]?.c ?? 0),
      apiKeys: Number(exactCounts[4][0]?.c ?? 0),
      auditLogs: Number(exactCounts[5][0]?.c ?? 0),
      billingTransactions: Number(exactCounts[6][0]?.c ?? 0),
    },
    tables: tableRows.rows.map((r) => ({
      tableName: String(r.table_name),
      approxRows: Number(r.approx_rows || 0),
      totalBytes: Number(r.total_bytes || 0),
    })),
  };
}

export async function getAdminDashboardOverview(days = 30) {
  await ensureDbExtensions();
  const [userRows, allDocs, txRows, aiSummary, providers, apiTraffic] = await Promise.all([
    db.select().from(users),
    db.select().from(documents),
    db.select().from(billingTransactions),
    getAiUsageSummary(),
    listAiProvidersAdmin(),
    getApiTrafficSummary(),
  ]);

  const cutoffIso =
    days > 0 ? new Date(Date.now() - days * 86400 * 1000).toISOString() : null;
  const filteredDocs = cutoffIso
    ? allDocs.filter((d) => String(d.createdAt) >= cutoffIso)
    : allDocs;

  let totalPages = 0;
  let totalStorageBytes = 0;
  let completedDocuments = 0;
  let processingDocuments = 0;
  let needsReviewDocuments = 0;
  let failedDocuments = 0;
  let ocrCount = 0;
  let ocrConfSum = 0;
  let procTimeSum = 0;
  let procTimeCount = 0;

  for (const row of filteredDocs) {
    totalPages += Number(row.pageCount || 1);
    totalStorageBytes += Number(row.fileSizeBytes || 0);
    if (row.status === 'completed') completedDocuments++;
    else if (row.status === 'needs_review') needsReviewDocuments++;
    else if (row.status === 'failed') failedDocuments++;
    else if (['queued', 'parsing', 'extracting', 'validating'].includes(row.status)) {
      processingDocuments++;
    }
    if (row.needsOcr && typeof row.ocrConfidence === 'number') {
      ocrCount++;
      ocrConfSum += row.ocrConfidence;
    }
    if (typeof row.processingTimeMs === 'number' && row.processingTimeMs > 0) {
      procTimeSum += row.processingTimeMs;
      procTimeCount++;
    }
  }

  const finishedCount = completedDocuments + needsReviewDocuments + failedDocuments;
  const successRate =
    finishedCount > 0
      ? Number((((completedDocuments + needsReviewDocuments) / finishedCount) * 100).toFixed(1))
      : 100;
  const avgProcessingTimeMs =
    procTimeCount > 0 ? Math.round(procTimeSum / procTimeCount) : 0;
  const avgOcrConfidencePct =
    ocrCount > 0 ? Number(((ocrConfSum / ocrCount) * 100).toFixed(1)) : 96.5;

  const totalRevenueUsd = Number(
    txRows.filter((t) => t.status === 'paid').reduce((s, t) => s + (t.amountUsd || 0), 0).toFixed(2)
  );

  const byDayMap = new Map<string, { total: number; failed: number; completed: number }>();
  for (const d of filteredDocs) {
    const day = String(d.createdAt).slice(0, 10);
    const cur = byDayMap.get(day) ?? { total: 0, failed: 0, completed: 0 };
    cur.total++;
    if (d.status === 'completed') cur.completed++;
    if (d.status === 'failed') cur.failed++;
    byDayMap.set(day, cur);
  }

  return {
    daysFilter: days,
    users: {
      total: userRows.length,
      active: userRows.filter((u) => u.status === 'active').length,
      suspended: userRows.filter((u) => u.status === 'suspended').length,
      admins: userRows.filter((u) => ['super_admin', 'admin', 'ai_service_manager', 'doc_processing_manager', 'user_support_manager', 'billing_manager'].includes(u.role)).length,
      byPlan: {
        starter: userRows.filter((u) => u.plan === 'starter').length,
        professional: userRows.filter((u) => u.plan === 'professional').length,
        enterprise: userRows.filter((u) => u.plan === 'enterprise').length,
      },
    },
    documents: {
      total: filteredDocs.length,
      totalAllTime: allDocs.length,
      totalPages,
      totalStorageBytes,
      processing: processingDocuments,
      completed: completedDocuments,
      needsReview: needsReviewDocuments,
      failed: failedDocuments,
      successRate,
      avgProcessingTimeMs,
      avgOcrConfidencePct,
      dailySeries: Array.from(byDayMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-14)
        .map(([date, v]) => ({ date, ...v })),
    },
    billing: {
      totalRevenueUsd,
      transactionCount: txRows.length,
    },
    ai: {
      activeProviders: providers.filter((p) => p.enabled).length,
      totalProviders: providers.length,
      ...aiSummary,
    },
    apiTraffic: {
      totalRequests: apiTraffic.totalRequests,
      errorRatePct: apiTraffic.errorRatePct,
      avgLatencyMs: apiTraffic.avgLatencyMs,
    },
  };
}

// ---------- Document Storage & Metrics ----------

export async function insertDocument(
  doc: DocumentRecord & { storagePath?: string | null; embedding?: number[] | null },
  userUid: string
): Promise<void> {
  await ensureDbExtensions();
  try {
    await db.insert(documents).values({
      id: doc.id,
      userUid,
      filename: doc.filename,
      fileType: doc.fileType,
      fileSizeBytes: doc.fileSizeBytes,
      pageCount: doc.pageCount,
      sheetCount: doc.sheetCount,
      status: doc.status,
      progressPercent: doc.progressPercent,
      currentStage: doc.currentStage,
      extractedText: doc.extractedText,
      extractedJson: doc.extractedData,
      spreadsheetRowsJson: doc.spreadsheetRows ?? [],
      validationErrorsJson: doc.validationErrors ?? [],
      processingHistoryJson: doc.processingHistory ?? [],
      processingTimeMs: doc.processingTimeMs,
      ocrConfidence: doc.ocrConfidence,
      imageQualityScore: doc.imageQualityScore,
      isDuplicateOf: doc.isDuplicateOf,
      needsOcr: Boolean(doc.needsOcr),
      errorMessage: doc.errorMessage,
      fileHash: doc.fileHash,
      storagePath: doc.storagePath ?? null,
      previewImageUrl: doc.previewImageUrl ?? null,
      embeddingJson: doc.embedding ?? null,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    });
  } catch (error) {
    console.error('Database query failed (insertDocument):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateDocument(
  id: string,
  userUid: string,
  patch: Partial<DocumentRecord> & { storagePath?: string | null; embedding?: number[] | null }
): Promise<DocumentRecord | null> {
  try {
    const rows = await db
      .select()
      .from(documents)
      .where(and(eq(documents.id, id), eq(documents.userUid, userUid)))
      .limit(1);

    const existingRow = rows[0];
    if (!existingRow) return null;

    const existing = rowToDocumentRecord(existingRow);
    const updatedAt = new Date().toISOString();
    const merged: DocumentRecord = {
      ...existing,
      ...patch,
      updatedAt,
    };

    const nextEmbedding =
      patch.embedding !== undefined ? patch.embedding : existingRow.embeddingJson;
    const nextStoragePath =
      patch.storagePath !== undefined ? patch.storagePath : existingRow.storagePath;

    await db
      .update(documents)
      .set({
        filename: merged.filename,
        fileType: merged.fileType,
        fileSizeBytes: merged.fileSizeBytes,
        pageCount: merged.pageCount,
        sheetCount: merged.sheetCount,
        status: merged.status,
        progressPercent: merged.progressPercent,
        currentStage: merged.currentStage,
        extractedText: merged.extractedText,
        extractedJson: merged.extractedData,
        spreadsheetRowsJson: merged.spreadsheetRows ?? [],
        validationErrorsJson: merged.validationErrors ?? [],
        processingHistoryJson: merged.processingHistory ?? [],
        processingTimeMs: merged.processingTimeMs,
        ocrConfidence: merged.ocrConfidence,
        imageQualityScore: merged.imageQualityScore,
        isDuplicateOf: merged.isDuplicateOf,
        needsOcr: Boolean(merged.needsOcr),
        errorMessage: merged.errorMessage,
        fileHash: merged.fileHash,
        storagePath: nextStoragePath,
        previewImageUrl: merged.previewImageUrl ?? null,
        embeddingJson: nextEmbedding,
        updatedAt: merged.updatedAt,
      })
      .where(and(eq(documents.id, id), eq(documents.userUid, userUid)));

    return merged;
  } catch (error) {
    console.error('Database query failed (updateDocument):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getDocumentById(
  id: string,
  userUid: string
): Promise<(DocumentRecord & { storagePath: string | null; embedding: number[] | null }) | null> {
  try {
    const rows = await db
      .select()
      .from(documents)
      .where(and(eq(documents.id, id), eq(documents.userUid, userUid)))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      ...rowToDocumentRecord(row),
      storagePath: row.storagePath ?? null,
      embedding: row.embeddingJson ?? null,
    };
  } catch (error) {
    console.error('Database query failed (getDocumentById):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listDocuments(
  userUid: string,
  filters?: {
    status?: string;
    fileType?: string;
    limit?: number;
  }
): Promise<DocumentRecord[]> {
  try {
    const conditions = [eq(documents.userUid, userUid)];
    if (filters?.status && filters.status !== 'all') {
      conditions.push(eq(documents.status, filters.status));
    }
    if (filters?.fileType && filters.fileType !== 'all') {
      conditions.push(eq(documents.fileType, filters.fileType));
    }

    const baseQuery = db
      .select()
      .from(documents)
      .where(and(...conditions))
      .orderBy(desc(documents.createdAt));

    const rows = filters?.limit
      ? await baseQuery.limit(Math.max(1, Math.min(500, Math.floor(filters.limit))))
      : await baseQuery;

    return rows.map(rowToDocumentRecord);
  } catch (error) {
    console.error('Database query failed (listDocuments):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listDocumentsWithEmbeddings(
  userUid: string
): Promise<Array<{ doc: DocumentRecord; embedding: number[] | null }>> {
  try {
    const rows = await db
      .select()
      .from(documents)
      .where(eq(documents.userUid, userUid))
      .orderBy(desc(documents.createdAt));
    return rows.map((r) => ({
      doc: rowToDocumentRecord(r),
      embedding: r.embeddingJson ?? null,
    }));
  } catch (error) {
    console.error('Database query failed (listDocumentsWithEmbeddings):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getExistingInvoiceSignatures(userUid: string): Promise<
  Array<{
    id: string;
    filename: string;
    fileHash: string;
    invoiceNumber: string | null;
    supplierName: string | null;
  }>
> {
  try {
    const rows = await db
      .select({
        id: documents.id,
        filename: documents.filename,
        fileHash: documents.fileHash,
        extractedJson: documents.extractedJson,
      })
      .from(documents)
      .where(eq(documents.userUid, userUid));

    return rows.map((r) => ({
      id: r.id,
      filename: r.filename,
      fileHash: r.fileHash,
      invoiceNumber: r.extractedJson?.invoiceNumber ?? null,
      supplierName: r.extractedJson?.supplierName ?? null,
    }));
  } catch (error) {
    console.error('Database query failed (getExistingInvoiceSignatures):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteDocument(id: string, userUid: string): Promise<boolean> {
  try {
    const doc = await getDocumentById(id, userUid);
    if (!doc) return false;
    if (doc.storagePath) {
      const resolved = path.resolve(doc.storagePath);
      if (resolved.startsWith(UPLOAD_ROOT_DIR + path.sep) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    }
    const deleted = await db
      .delete(documents)
      .where(and(eq(documents.id, id), eq(documents.userUid, userUid)))
      .returning({ id: documents.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database query failed (deleteDocument):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveCrossVerification(
  result: CrossVerificationResult,
  userUid: string
): Promise<void> {
  try {
    await db.insert(crossVerifications).values({
      id: result.id,
      userUid,
      mode: result.mode,
      docAId: result.docAId,
      docBId: result.docBId,
      resultJson: result,
      createdAt: result.createdAt,
    });
  } catch (error) {
    console.error('Database query failed (saveCrossVerification):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listCrossVerifications(
  userUid: string,
  limit = 20
): Promise<CrossVerificationResult[]> {
  try {
    const rows = await db
      .select({ resultJson: crossVerifications.resultJson })
      .from(crossVerifications)
      .where(eq(crossVerifications.userUid, userUid))
      .orderBy(desc(crossVerifications.createdAt))
      .limit(limit);
    return rows.map((r) => r.resultJson);
  } catch (error) {
    console.error('Database query failed (listCrossVerifications):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveEvaluationReport(
  report: EvaluationReport,
  userUid: string
): Promise<void> {
  try {
    await db.insert(evaluationRuns).values({
      id: report.id,
      userUid,
      reportJson: report,
      createdAt: report.runAt,
    });
  } catch (error) {
    console.error('Database query failed (saveEvaluationReport):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getLatestEvaluationReport(
  userUid: string
): Promise<EvaluationReport | null> {
  try {
    const rows = await db
      .select({ reportJson: evaluationRuns.reportJson })
      .from(evaluationRuns)
      .where(eq(evaluationRuns.userUid, userUid))
      .orderBy(desc(evaluationRuns.createdAt))
      .limit(1);
    return rows[0]?.reportJson ?? null;
  } catch (error) {
    console.error('Database query failed (getLatestEvaluationReport):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getDashboardMetrics(userUid: string): Promise<DashboardMetrics> {
  const docs = await listDocuments(userUid);
  const totalDocuments = docs.length;
  const totalPagesProcessed = docs.reduce((s, d) => s + (d.pageCount || 1), 0);
  const completedCount = docs.filter((d) => d.status === 'completed').length;
  const needsReviewCount = docs.filter((d) => d.status === 'needs_review').length;
  const failedCount = docs.filter((d) => d.status === 'failed').length;
  const processingCount = docs.filter((d) =>
    ['queued', 'parsing', 'extracting', 'validating'].includes(d.status)
  ).length;

  const finishedCount = completedCount + needsReviewCount + failedCount;
  const successRate =
    finishedCount > 0
      ? Number((((completedCount + needsReviewCount) / finishedCount) * 100).toFixed(1))
      : 100;
  const requiresReviewRate =
    totalDocuments > 0 ? Number(((needsReviewCount / totalDocuments) * 100).toFixed(1)) : 0;

  const timedDocs = docs.filter(
    (d) => typeof d.processingTimeMs === 'number' && d.processingTimeMs > 0
  );
  const avgProcessingTimeMs =
    timedDocs.length > 0
      ? Math.round(
          timedDocs.reduce((s, d) => s + (d.processingTimeMs ?? 0), 0) / timedDocs.length
        )
      : 0;

  const bucketCounts: Record<string, number> = {
    PDF: 0,
    Images: 0,
    Excel: 0,
    CSV: 0,
  };
  for (const d of docs) {
    if (d.fileType === 'PDF') bucketCounts.PDF++;
    else if (['JPG', 'PNG', 'TIFF'].includes(d.fileType)) bucketCounts.Images++;
    else if (['XLSX', 'XLS'].includes(d.fileType)) bucketCounts.Excel++;
    else if (d.fileType === 'CSV') bucketCounts.CSV++;
  }

  const typeBreakdown = Object.entries(bucketCounts).map(([type, count]) => ({
    type,
    count,
    percentage: totalDocuments > 0 ? Math.round((count / totalDocuments) * 100) : 0,
  }));

  const byDay = new Map<
    string,
    { count: number; reviewCount: number; totalMs: number; timed: number }
  >();
  const sortedAsc = [...docs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const d of sortedAsc) {
    const label = d.createdAt.slice(5, 10);
    const curr = byDay.get(label) ?? { count: 0, reviewCount: 0, totalMs: 0, timed: 0 };
    curr.count++;
    if (d.status === 'needs_review' || d.status === 'failed') curr.reviewCount++;
    if (d.processingTimeMs) {
      curr.totalMs += d.processingTimeMs;
      curr.timed++;
    }
    byDay.set(label, curr);
  }

  const trendSeries = Array.from(byDay.entries()).map(([label, v]) => ({
    label,
    count: v.count,
    reviewCount: v.reviewCount,
    avgMs: v.timed > 0 ? Math.round(v.totalMs / v.timed) : 0,
  }));

  return {
    totalDocuments,
    totalPagesProcessed,
    completedCount,
    needsReviewCount,
    failedCount,
    processingCount,
    successRate,
    requiresReviewRate,
    avgProcessingTimeMs,
    typeBreakdown,
    trendSeries,
  };
}

const seededUsersInMemory = new Set<string>();

export async function ensureUserDocumentsSeeded(userUid: string): Promise<void> {
  if (seededUsersInMemory.has(userUid)) return;
  try {
    const existing = await db
      .select({ id: documents.id })
      .from(documents)
      .where(eq(documents.userUid, userUid))
      .limit(1);

    if (existing.length > 0) {
      seededUsersInMemory.add(userUid);
      return;
    }

    const settings = await getSettings(userUid);
    const now = Date.now();
    const uidPrefix = userUid.slice(0, 8);

    const samples: Array<{
      id: string;
      daysAgo: number;
      filename: string;
      fileType: DocumentRecord['fileType'];
      fileSizeBytes: number;
      pageCount: number;
      sheetCount: number;
      processingTimeMs: number;
      ocrConfidence: number;
      imageQualityScore: number | null;
      needsOcr: boolean;
      extractedText: string;
      extractedData: ExtractedInvoice;
      spreadsheetRows: SpreadsheetRowRecord[];
    }> = [
      {
        id: `${uidPrefix}-inv-2025-001`,
        daysAgo: 5,
        filename: 'Invoice_2025_001.pdf',
        fileType: 'PDF',
        fileSizeBytes: 248320,
        pageCount: 2,
        sheetCount: 0,
        processingTimeMs: 1840,
        ocrConfidence: 0.98,
        imageQualityScore: 0.98,
        needsOcr: false,
        extractedText:
          'INVOICE\nInvoice No: INV-2025-001\nDate: 2025-12-01\nSupplier: ABC Corporation\nCustomer: XYZ Limited\nLine Items:\n1. Enterprise Cloud Compute (Qty 2 x $500.00) = $1,000.00\n2. Annual API Support Tier (Qty 1 x $1,000.00) = $1,000.00\nSubtotal: $2,000.00\nTax (15%): $300.00\nTotal: $2,300.00 USD',
        extractedData: {
          invoiceNumber: 'INV-2025-001',
          invoiceDate: '2025-12-01',
          supplierName: 'ABC Corporation',
          customerName: 'XYZ Limited',
          subtotal: 2000,
          tax: 300,
          total: 2300,
          currency: 'USD',
          lineItems: [
            { description: 'Enterprise Cloud Compute', quantity: 2, unitPrice: 500, total: 1000 },
            { description: 'Annual API Support Tier', quantity: 1, unitPrice: 1000, total: 1000 },
          ],
          uncertainFields: [],
          extractionConfidence: 0.98,
          rawNotes: 'Digital 2-page PDF invoice extracted cleanly.',
        },
        spreadsheetRows: [],
      },
      {
        id: `${uidPrefix}-po-2025-001`,
        daysAgo: 4,
        filename: 'PO_Match_2025_001.pdf',
        fileType: 'PDF',
        fileSizeBytes: 182400,
        pageCount: 1,
        sheetCount: 0,
        processingTimeMs: 1420,
        ocrConfidence: 0.97,
        imageQualityScore: 0.97,
        needsOcr: false,
        extractedText:
          'PURCHASE ORDER\nReference: INV-2025-001\nDate: 2025-12-01\nSupplier: ABC Corporation\nBuyer: XYZ Limited\nItems:\n- Enterprise Cloud Compute x2 = $1,000.00\n- Annual API Support Tier x1 = $1,000.00\nSubtotal: $2,000.00\nTax: $300.00\nTotal: $2,300.00 USD',
        extractedData: {
          invoiceNumber: 'INV-2025-001',
          invoiceDate: '2025-12-01',
          supplierName: 'ABC Corporation',
          customerName: 'XYZ Limited',
          subtotal: 2000,
          tax: 300,
          total: 2300,
          currency: 'USD',
          lineItems: [
            { description: 'Enterprise Cloud Compute', quantity: 2, unitPrice: 500, total: 1000 },
            { description: 'Annual API Support Tier', quantity: 1, unitPrice: 1000, total: 1000 },
          ],
          uncertainFields: [],
          extractionConfidence: 0.97,
          rawNotes: 'Purchase order companion PDF for cross-verification.',
        },
        spreadsheetRows: [],
      },
      {
        id: `${uidPrefix}-rcpt-scan-884`,
        daysAgo: 3,
        filename: 'Receipt_Scan_884.jpg',
        fileType: 'JPG',
        fileSizeBytes: 612480,
        pageCount: 1,
        sheetCount: 0,
        processingTimeMs: 2680,
        ocrConfidence: 0.74,
        imageQualityScore: 0.52,
        needsOcr: true,
        extractedText:
          'NORTHSTAR LOGISTICS RECEIPT\nInv #: NSL-8841\nDate: 2025-12-02\nVendor: Northstar Freight & Logistics\nBill To: XYZ Limited\nFreight Pallet Handling x4 @ $145.00 = $580.00\nCustoms Brokerage Fee x1 @ $95.00 = $95.00\nSubtotal: $675.00\nTax: $54.00\nTotal: $789.00 USD (printed total smudged)',
        extractedData: {
          invoiceNumber: 'NSL-8841',
          invoiceDate: '2025-12-02',
          supplierName: 'Northstar Freight & Logistics',
          customerName: 'XYZ Limited',
          subtotal: 675,
          tax: 54,
          total: 789,
          currency: 'USD',
          lineItems: [
            { description: 'Freight Pallet Handling', quantity: 4, unitPrice: 145, total: 580 },
            { description: 'Customs Brokerage Fee', quantity: 1, unitPrice: 95, total: 95 },
          ],
          uncertainFields: ['total'],
          extractionConfidence: 0.74,
          rawNotes: 'Thermal receipt scan showed $789.00 vs arithmetic $729.00; flagged for review.',
        },
        spreadsheetRows: [],
      },
      {
        id: `${uidPrefix}-ledger-q4-xlsx`,
        daysAgo: 2,
        filename: 'AP_Ledger_Q4_2025.xlsx',
        fileType: 'XLSX',
        fileSizeBytes: 94210,
        pageCount: 2,
        sheetCount: 2,
        processingTimeMs: 620,
        ocrConfidence: 0.99,
        imageQualityScore: null,
        needsOcr: false,
        extractedText:
          '=== Sheet: Invoices ===\nInvoiceNo,Date,Supplier,Customer,Subtotal,Tax,Total,Currency\nINV-2025-001,2025-12-01,ABC Corporation,XYZ Limited,2000,300,2300,USD\nNSL-8841,2025-12-02,Northstar Freight & Logistics,XYZ Limited,675,54,729,USD\nVTX-4092,2025-12-04,Vertex Cloud Security,XYZ Limited,1450,116,1566,USD',
        extractedData: {
          invoiceNumber: 'INV-2025-001',
          invoiceDate: '2025-12-01',
          supplierName: 'ABC Corporation',
          customerName: 'XYZ Limited',
          subtotal: 2000,
          tax: 300,
          total: 2300,
          currency: 'USD',
          lineItems: [
            { description: 'Inv INV-2025-001 — ABC Corporation', quantity: 1, unitPrice: 2300, total: 2300 },
          ],
          uncertainFields: [],
          extractionConfidence: 0.99,
          rawNotes: 'Multi-sheet AP ledger containing 3 reconciled invoice entries.',
        },
        spreadsheetRows: [
          {
            sheetName: 'Invoices',
            rowIndex: 2,
            invoiceNumber: 'INV-2025-001',
            invoiceDate: '2025-12-01',
            supplierName: 'ABC Corporation',
            customerName: 'XYZ Limited',
            subtotal: 2000,
            tax: 300,
            total: 2300,
            currency: 'USD',
            rawRow: {
              InvoiceNo: 'INV-2025-001',
              Date: '2025-12-01',
              Supplier: 'ABC Corporation',
              Customer: 'XYZ Limited',
              Subtotal: 2000,
              Tax: 300,
              Total: 2300,
              Currency: 'USD',
            },
          },
          {
            sheetName: 'Invoices',
            rowIndex: 3,
            invoiceNumber: 'NSL-8841',
            invoiceDate: '2025-12-02',
            supplierName: 'Northstar Freight & Logistics',
            customerName: 'XYZ Limited',
            subtotal: 675,
            tax: 54,
            total: 729,
            currency: 'USD',
            rawRow: {
              InvoiceNo: 'NSL-8841',
              Date: '2025-12-02',
              Supplier: 'Northstar Freight & Logistics',
              Customer: 'XYZ Limited',
              Subtotal: 675,
              Tax: 54,
              Total: 729,
              Currency: 'USD',
            },
          },
          {
            sheetName: 'Invoices',
            rowIndex: 4,
            invoiceNumber: 'VTX-4092',
            invoiceDate: '2025-12-04',
            supplierName: 'Vertex Cloud Security',
            customerName: 'XYZ Limited',
            subtotal: 1450,
            tax: 116,
            total: 1566,
            currency: 'USD',
            rawRow: {
              InvoiceNo: 'VTX-4092',
              Date: '2025-12-04',
              Supplier: 'Vertex Cloud Security',
              Customer: 'XYZ Limited',
              Subtotal: 1450,
              Tax: 116,
              Total: 1566,
              Currency: 'USD',
            },
          },
        ],
      },
      {
        id: `${uidPrefix}-vtx-4092-pdf`,
        daysAgo: 1,
        filename: 'Vertex_Security_VTX4092.pdf',
        fileType: 'PDF',
        fileSizeBytes: 312040,
        pageCount: 4,
        sheetCount: 0,
        processingTimeMs: 2150,
        ocrConfidence: 0.96,
        imageQualityScore: 0.96,
        needsOcr: false,
        extractedText:
          'VERTEX CLOUD SECURITY INC.\nInvoice Number: VTX-4092\nIssue Date: 2025-12-04\nBill To: XYZ Limited\nSOC2 Compliance Audit Module (Qty 1 x $950.00) = $950.00\nZero-Trust Gateway Seats (Qty 10 x $50.00) = $500.00\nSubtotal: $1,450.00\nTax (8%): $116.00\nTotal Due: $1,566.00 USD',
        extractedData: {
          invoiceNumber: 'VTX-4092',
          invoiceDate: '2025-12-04',
          supplierName: 'Vertex Cloud Security',
          customerName: 'XYZ Limited',
          subtotal: 1450,
          tax: 116,
          total: 1566,
          currency: 'USD',
          lineItems: [
            { description: 'SOC2 Compliance Audit Module', quantity: 1, unitPrice: 950, total: 950 },
            { description: 'Zero-Trust Gateway Seats', quantity: 10, unitPrice: 50, total: 500 },
          ],
          uncertainFields: [],
          extractionConfidence: 0.96,
          rawNotes: '4-page security subscription invoice.',
        },
        spreadsheetRows: [],
      },
      {
        id: `${uidPrefix}-batch-csv-11`,
        daysAgo: 0,
        filename: 'Vendor_Payouts_Dec.csv',
        fileType: 'CSV',
        fileSizeBytes: 18420,
        pageCount: 1,
        sheetCount: 1,
        processingTimeMs: 410,
        ocrConfidence: 0.99,
        imageQualityScore: null,
        needsOcr: false,
        extractedText:
          'InvoiceNo,Date,Supplier,Customer,Subtotal,Tax,Total,Currency\nMTR-9102,2025-12-06,Metro Office Supplies,XYZ Limited,420.00,33.60,453.60,USD',
        extractedData: {
          invoiceNumber: 'MTR-9102',
          invoiceDate: '2025-12-06',
          supplierName: 'Metro Office Supplies',
          customerName: 'XYZ Limited',
          subtotal: 420,
          tax: 33.6,
          total: 453.6,
          currency: 'USD',
          lineItems: [
            { description: 'Office Paper & Toner Refill', quantity: 12, unitPrice: 35, total: 420 },
          ],
          uncertainFields: [],
          extractionConfidence: 0.99,
          rawNotes: 'CSV payout export parsed cleanly.',
        },
        spreadsheetRows: [
          {
            sheetName: 'Sheet1',
            rowIndex: 2,
            invoiceNumber: 'MTR-9102',
            invoiceDate: '2025-12-06',
            supplierName: 'Metro Office Supplies',
            customerName: 'XYZ Limited',
            subtotal: 420,
            tax: 33.6,
            total: 453.6,
            currency: 'USD',
            rawRow: {
              InvoiceNo: 'MTR-9102',
              Date: '2025-12-06',
              Supplier: 'Metro Office Supplies',
              Customer: 'XYZ Limited',
              Subtotal: 420,
              Tax: 33.6,
              Total: 453.6,
              Currency: 'USD',
            },
          },
        ],
      },
    ];

    for (const s of samples) {
      const ts = new Date(now - s.daysAgo * 86400 * 1000).toISOString();
      const fileHash = `seed-${uidPrefix}-${s.id}`;
      const validation = validateExtractedInvoice(s.extractedData, {
        documentId: s.id,
        fileHash,
        ocrConfidence: s.ocrConfidence,
        imageQualityScore: s.imageQualityScore,
        existingDocuments: [],
        settings,
      });

      const embedding = computeLocalTrigramVector(
        `${s.filename} ${s.extractedData.supplierName ?? ''} ${s.extractedData.invoiceNumber ?? ''} ${s.extractedText}`
      );

      await insertDocument(
        {
          id: s.id,
          filename: s.filename,
          fileType: s.fileType,
          fileSizeBytes: s.fileSizeBytes,
          pageCount: s.pageCount,
          sheetCount: s.sheetCount,
          status: validation.requiresReview ? 'needs_review' : 'completed',
          progressPercent: 100,
          currentStage: validation.requiresReview ? 'Requires Manual Review' : 'Completed',
          extractedText: s.extractedText,
          extractedData: s.extractedData,
          spreadsheetRows: s.spreadsheetRows,
          validationErrors: validation.issues,
          processingHistory: [
            {
              timestamp: ts,
              stage: 'Parsing',
              status: 'success',
              message: `Parsed ${s.fileType} (${s.pageCount} page/sheet)`,
              durationMs: Math.round(s.processingTimeMs * 0.25),
            },
            {
              timestamp: ts,
              stage: 'AI Extraction',
              status: 'success',
              message: 'Structured JSON fields extracted',
              durationMs: Math.round(s.processingTimeMs * 0.55),
            },
            {
              timestamp: ts,
              stage: 'Validation',
              status: validation.requiresReview ? 'warning' : 'success',
              message: validation.requiresReview
                ? `Flagged ${validation.issues.length} validation issue(s)`
                : 'All financial math and required field checks passed',
              durationMs: Math.round(s.processingTimeMs * 0.2),
            },
          ],
          processingTimeMs: s.processingTimeMs,
          ocrConfidence: s.ocrConfidence,
          imageQualityScore: s.imageQualityScore,
          isDuplicateOf: validation.isDuplicateOf,
          needsOcr: s.needsOcr,
          errorMessage: null,
          fileHash,
          previewImageUrl: null,
          embedding,
          createdAt: ts,
          updatedAt: ts,
        },
        userUid
      );
    }

    seededUsersInMemory.add(userUid);
  } catch (error) {
    console.error('Database query failed (ensureUserDocumentsSeeded):', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
