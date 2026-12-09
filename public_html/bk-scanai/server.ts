try {
  process.loadEnvFile?.();
} catch {
  // .env file is optional
}
import express from 'express';
import path from 'node:path';
import multer from 'multer';
import fs from 'node:fs';
import crypto from 'node:crypto';
import http from 'node:http';
import { spawn, type ChildProcess } from 'node:child_process';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import { getWorkshopBridgeSecret, requireAdmin, requireAuth, type AuthRequest } from './src/server/auth.ts';
import { generateDocumentEmbedding } from './src/server/aiExtractor.ts';
import { testAiPromptWithSample, testAiProviderConnection } from './src/server/aiProviders.ts';
import {
  addDataEntryBlock,
  applyDataEntryCorrection,
  applyDataEntryTableCorrection,
  createAndProcessDataEntryJob,
  getDataEntryAnalyticsAdmin,
  getDataEntryJobById,
  getDataEntrySettings,
  listDataEntryJobs,
  listDataEntryLogs,
  recordDataEntryLog,
  reprocessDataEntryJob,
  saveDataEntrySettings,
} from './src/server/dataEntryService.ts';
import type { DataEntryToolMode } from './src/types.ts';
import {
  generateDocxExport,
  generateJsonExport,
  generatePdfExport,
  generateTxtExport,
  generateXlsxExport,
  generateZipExport,
} from './src/server/dataEntryExporter.ts';
import {
  DEFAULT_SETTINGS,
  UPLOAD_ROOT_DIR,
  consumeUserCredit,
  createApiKeyAdmin,
  createNotification,
  createOrInviteUserByAdmin,
  deleteAiPromptAdmin,
  deleteAiProviderAdmin,
  deleteDocument,
  deleteUserAdmin,
  ensureUserDocumentsSeeded,
  getAdminDashboardOverview,
  getAiUsageSummary,
  getApiTrafficSummary,
  getDashboardMetrics,
  getDatabaseHealthAdmin,
  getDocumentById,
  getExistingInvoiceSignatures,
  getLatestEvaluationReport,
  getPlatformConfig,
  getPublicPlatformConfig,
  getSettings,
  getUserActivityAdmin,
  getUserProfile,
  listAiPromptsAdmin,
  listAiProvidersAdmin,
  listAiUsageLogs,
  listAllBillingTransactionsAdmin,
  listAllUsersAdmin,
  listApiKeysAdmin,
  listApiRequestLogs,
  listAuditLogs,
  listCrossVerifications,
  listCrossVerificationsAdmin,
  listDocuments,
  listNotificationsAdmin,
  listUserBillingTransactions,
  listUserNotifications,
  markNotificationRead,
  recordAuditLog,
  recordBillingTransaction,
  revokeApiKeyAdmin,
  saveCrossVerification,
  savePlatformConfig,
  saveSettings,
  selectUserPlanAndBill,
  updateDocument,
  updateUserByAdmin,
  updateUserSelfProfile,
  upsertAiPromptAdmin,
  upsertAiProviderAdmin,
  logApiRequest,
} from './src/server/db.ts';
import { runLabeledEvaluationSuite } from './src/server/evaluator.ts';
import { detectDocumentType } from './src/server/parsers.ts';
import {
  broadcastEvent,
  buildRealSampleFilesForLiveIngestion,
  cancelQueueJobAdmin,
  enqueueUploadedFile,
  getLiveQueueStatusAdmin,
  registerSseClient,
  reprocessExistingDocument,
  retryAllFailedJobsAdmin,
  retryQueueJobAdmin,
} from './src/server/queue.ts';
import { searchDocuments } from './src/server/search.ts';
import { crossVerifyDocuments, validateExtractedInvoice } from './src/server/validator.ts';
import type {
  AiAuthType,
  AiProviderType,
  AiTaskType,
  ApiAdminConfigPolicy,
  ExtractedInvoice,
  PlatformConfig,
  SubscriptionPlanId,
  SystemSettings,
  UserDashboardTab,
  UserRole,
  UserStatus,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || Number(process.env.APP_PORT) || Number(process.env.DEFAULT_APP_PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const WORKSHOP_PORT = Number(process.env.WORKSHOP_PORT || 3200);
const WORKSHOP_HOST = '127.0.0.1';

function resolveWorkshopRoot(): string | null {
  const candidates = [
    path.resolve(import.meta.dirname, '../..'),
    path.resolve(process.cwd(), '../..'),
    process.cwd(),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'manage.py'))) {
      return dir;
    }
  }
  return null;
}

const WORKSHOP_ROOT = resolveWorkshopRoot();
let workshopChild: ChildProcess | null = null;
let workshopStopping = false;
let workshopUnavailable = false;
let workshopRestartCount = 0;

function ensureWorkshopRunning(): void {
  if (!WORKSHOP_ROOT || workshopChild || workshopStopping || workshopUnavailable) return;
  const pythonBin = process.env.WORKSHOP_PYTHON_BIN || 'python3';
  const bridgeSecret = getWorkshopBridgeSecret();
  try {
    const child = spawn(
      pythonBin,
      ['manage.py', 'runserver', `${WORKSHOP_HOST}:${WORKSHOP_PORT}`],
      {
        cwd: WORKSHOP_ROOT,
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1',
          BK_SCANAI_PORT: String(PORT),
          WORKSHOP_ADMIN_BRIDGE_SECRET: bridgeSecret,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );
    workshopChild = child;

    child.on('error', (err: NodeJS.ErrnoException) => {
      workshopChild = null;
      if (err.code === 'ENOENT') {
        workshopUnavailable = true;
        console.warn(`[ws-admin] "${pythonBin}" not found — Workshop CMS proxy disabled in this runtime.`);
      } else {
        console.warn(`[ws-admin] spawn error (${err.code || 'UNKNOWN'}): ${err.message}`);
      }
    });

    child.stdout?.on('data', (chunk: Buffer) => {
      workshopRestartCount = 0;
      const line = chunk.toString('utf8').trim();
      if (line) console.log(`[ws-admin] ${line}`);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      const line = chunk.toString('utf8').trim();
      if (line) console.error(`[ws-admin] ${line}`);
    });
    child.on('exit', (code, signal) => {
      workshopChild = null;
      if (workshopStopping || workshopUnavailable) return;
      workshopRestartCount += 1;
      if (workshopRestartCount > 5) {
        workshopUnavailable = true;
        console.warn('[ws-admin] exceeded max restart attempts; disabling Workshop CMS auto-restart.');
        return;
      }
      console.warn(`[ws-admin] exited (code=${code}, signal=${signal}); restarting in 1.5s`);
      setTimeout(() => {
        ensureWorkshopRunning();
      }, 1500);
    });
  } catch (err) {
    workshopChild = null;
    workshopUnavailable = true;
    console.warn('[ws-admin] failed to launch Workshop CMS:', err instanceof Error ? err.message : err);
  }
}

const shutdownWorkshop = () => {
  workshopStopping = true;
  if (workshopChild && !workshopChild.killed) {
    try {
      workshopChild.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
};
process.once('SIGINT', shutdownWorkshop);
process.once('SIGTERM', shutdownWorkshop);
process.once('exit', shutdownWorkshop);

const WORKSHOP_PREFIXES = [
  '/ws-admin',
  '/wp-admin',
  '/ws-login',
  '/wp-login',
  '/ws-signup',
  '/ws-activate',
  '/ws-json',
  '/wp-json',
  '/ws-content',
  '/ws-includes',
  '/apps',
  '/ws-cron',
  '/ws-comments-post',
  '/ws-links-opml',
  '/ws-mail',
  '/ws-trackback',
  '/ws-rpc',
  '/xmlrpc.php',
  '/feed',
  '/sitemap.xml',
  '/robots.txt',
  '/public-html',
];

function isWorkshopPath(urlPath: string): boolean {
  const clean = urlPath.split('?')[0] || '/';
  return WORKSHOP_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`) || clean.startsWith(`${prefix}.`)
  );
}

function proxyToWorkshop(req: express.Request, res: express.Response, attempt = 0): void {
  if (workshopUnavailable) {
    const cleanPath = req.path.split('?')[0];
    if (cleanPath.includes('/ws-json/bk-scanai/v1/settings') || cleanPath.includes('/api/cms/info')) {
      res.json({
        connected: false,
        projectRoot: 'public_html/bk-scanai',
        cmsSettings: {
          siteName: 'DocIntel — AI Document Intelligence',
          tagline: 'Automated financial document processing & multimodal OCR',
          defaultLanguage: 'EN',
          defaultTheme: 'light',
          heroTitle: 'AI-Powered Document Intelligence for Financial Teams',
          heroSubtitle: 'Automate PDF, Scan, Image, Excel & CSV extraction, math validation, and cross-verification with Gemini AI.',
          enableCrossVerification: true,
          enableSemanticSearch: true,
          maxUploadMb: 50,
        },
      });
      return;
    }
    if (cleanPath.startsWith('/ws-json/')) {
      res.json({ ok: true, items: [], note: 'Cloud Node.js backend active' });
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>DocIntel Backend — Google Cloud Hosting</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
    .card { background: #1e293b; padding: 32px; border-radius: 16px; border: 1px solid #334155; max-width: 500px; text-align: center; }
    h1 { color: #38bdf8; margin-top: 0; }
    a { background: #0284c7; color: white; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-weight: 600; display: inline-block; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>DocIntel AI Document Intelligence</h1>
    <p>Google Cloud hosting Node.js backend is running successfully. Python worker subprocess is not required in this cloud container environment.</p>
    <a href="/">Open Application Dashboard</a>
  </div>
</body>
</html>`);
    return;
  }
  const headers: Record<string, string | string[] | undefined> = { ...req.headers };
  headers['x-forwarded-host'] = req.headers.host || `127.0.0.1:${PORT}`;
  headers['x-forwarded-proto'] = req.protocol || 'http';
  headers['connection'] = 'close';

  const proxyReq = http.request(
    {
      hostname: WORKSHOP_HOST,
      port: WORKSHOP_PORT,
      path: req.originalUrl,
      method: req.method,
      headers,
    },
    (proxyRes) => {
      res.status(proxyRes.statusCode || 200);
      for (const [k, v] of Object.entries(proxyRes.headers)) {
        if (v !== undefined && k.toLowerCase() !== 'transfer-encoding') {
          res.setHeader(k, v);
        }
      }
      proxyRes.pipe(res);
    }
  );

  proxyReq.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'ECONNREFUSED' && attempt < 18 && !res.headersSent) {
      setTimeout(() => proxyToWorkshop(req, res, attempt + 1), 160);
      return;
    }
    if (!res.headersSent) {
      res.status(502).json({
        error: 'Workshop admin service is starting. Please refresh in a moment.',
        detail: err.message,
      });
    }
  });

  if (req.readableEnded) {
    proxyReq.end();
  } else {
    req.pipe(proxyReq);
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 200 * 1024 * 1024,
    files: 25,
  },
});

function getClientIp(req: express.Request): string | null {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  return req.ip ?? null;
}

const rateLimitWindowMap = new Map<string, { windowStartMs: number; count: number }>();

function resolveApiEndpointKey(req: express.Request): keyof ApiAdminConfigPolicy['endpoints'] | null {
  const p = req.path;
  if (p === '/api/documents/upload' || p === '/api/documents/sample-batch') return 'upload';
  if (p === '/api/documents/search') {
    return req.query.mode === 'semantic' ? 'semantic_search' : 'search';
  }
  if (/^\/api\/documents\/[^/]+\/status$/.test(p)) return 'status';
  if (/^\/api\/documents\/[^/]+\/correct$/.test(p)) return 'correct';
  if (/^\/api\/documents\/[^/]+\/reprocess$/.test(p)) return 'reprocess';
  if (p === '/api/documents' || p.startsWith('/api/documents/')) return 'documents';
  if (p.startsWith('/api/cross-verify')) return 'cross_verify';
  if (p === '/api/me/usage') return 'usage';
  return null;
}

function checkFeatureAccess(
  config: PlatformConfig,
  tab: UserDashboardTab,
  profileRole?: UserRole
): { ok: boolean; status: number; error?: string } {
  const isGlobalAdmin = profileRole === 'super_admin' || profileRole === 'admin';
  if (config.system.maintenanceMode && !isGlobalAdmin) {
    return {
      ok: false,
      status: 503,
      error: 'Platform maintenance is currently active. Please retry shortly.',
    };
  }
  const mod = config.dashboard.modules[tab];
  if (!mod || !mod.enabled) {
    return {
      ok: false,
      status: 403,
      error: `Module "${mod?.label || tab}" has been disabled by platform administration.`,
    };
  }
  if (mod.maintenanceMode && !isGlobalAdmin) {
    return {
      ok: false,
      status: 503,
      error: `Module "${mod.label}" is temporarily in maintenance mode.`,
    };
  }
  if (
    profileRole &&
    !isGlobalAdmin &&
    Array.isArray(mod.allowedRoles) &&
    mod.allowedRoles.length > 0 &&
    !mod.allowedRoles.includes(profileRole)
  ) {
    return {
      ok: false,
      status: 403,
      error: `Your workspace role (${profileRole}) does not have access to "${mod.label}".`,
    };
  }
  return { ok: true, status: 200 };
}

export async function createAppServer(options?: { skipVite?: boolean }) {
  if (!options?.skipVite) {
    setImmediate(() => ensureWorkshopRunning());
  }

  const app = express();

  // Streaming reverse proxy to Workshop CMS (ws-admin, ws-login, ws-json, etc.) before body parsers
  app.use((req, res, next) => {
    if (!options?.skipVite && isWorkshopPath(req.path)) {
      proxyToWorkshop(req, res);
      return;
    }
    next();
  });

  app.use(express.json({ limit: '10mb' }));

  // Public API Gateway policy enforcement, rate limiting & traffic logging for REST endpoints
  app.use((req: AuthRequest, res, next) => {
    const endpointKey = resolveApiEndpointKey(req);
    if (!endpointKey) {
      next();
      return;
    }

    const reqStart = Date.now();
    res.on('finish', () => {
      void logApiRequest({
        endpoint: req.path,
        method: req.method,
        statusCode: res.statusCode,
        latencyMs: Date.now() - reqStart,
        actorUid: req.user?.uid ?? null,
        apiKeyId: req.apiKey?.id ?? null,
        errorMessage: res.statusCode >= 400 ? `HTTP ${res.statusCode}` : null,
      });
    });

    void getPlatformConfig()
      .then((cfg) => {
        if (!cfg.apiAdminConfig.endpoints[endpointKey]) {
          res.status(503).json({
            error: `REST endpoint group "${endpointKey}" is currently disabled by administrator.`,
          });
          return;
        }
        const limitPerMin = Math.max(
          5,
          req.apiKey?.rateLimitPerMin ?? cfg.apiAdminConfig.rateLimitPerMin ?? 120
        );
        const bucketKey = req.apiKey?.id ?? getClientIp(req) ?? 'anonymous';
        const now = Date.now();
        const current = rateLimitWindowMap.get(bucketKey);
        if (!current || now - current.windowStartMs > 60_000) {
          rateLimitWindowMap.set(bucketKey, { windowStartMs: now, count: 1 });
        } else {
          current.count += 1;
          if (current.count > limitPerMin) {
            res.status(429).json({
              error: `Rate limit exceeded (${limitPerMin} requests/min). Retry shortly.`,
            });
            return;
          }
        }
        next();
      })
      .catch(() => next());
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/cms/info', async (_req, res) => {
    const cmsBase = (process.env.WORKSHOP_CMS_URL || '').replace(/\/+$/, '');
    const fallbackSettings = {
      siteName: 'BK ScanAI',
      tagline: 'AI-Powered Document Intelligence System',
      defaultLanguage: 'EN',
      defaultTheme: 'light',
      heroTitle: 'AI-Powered Document Intelligence for Financial Teams',
      heroSubtitle:
        'Automate PDF, Scan, Image, Excel & CSV extraction, math validation, and cross-verification with Gemini AI.',
      enableCrossVerification: true,
      enableSemanticSearch: true,
      maxUploadMb: 50,
      ...DEFAULT_SETTINGS,
    };

    let connected = false;
    let cmsSettings: Record<string, unknown> = fallbackSettings;

    if (cmsBase) {
      try {
        const resp = await fetch(`${cmsBase}/ws-json/bk-scanai/v1/settings`, {
          signal: AbortSignal.timeout(1500),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { settings?: Record<string, unknown> };
          if (data?.settings && typeof data.settings === 'object') {
            const { supportEmail: _omitEmail, ...safeSettings } = data.settings;
            cmsSettings = { ...fallbackSettings, ...safeSettings };
            connected = true;
          }
        }
      } catch {
        // Standalone run without active Workshop CMS proxy
      }
    }

    res.json({
      connected,
      projectRoot: 'public_html/bk-scanai',
      cmsSettings,
    });
  });

  // Public sanitized config for Homepage & User Dashboard layout rendering
  app.get('/api/platform-config', async (_req, res) => {
    try {
      const config = await getPublicPlatformConfig();
      res.json({ config });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to load platform config' });
    }
  });

  // Strictly Admin-only: never allow normal users to overwrite platform/homepage/dashboard config
  app.put('/api/platform-config', requireAdmin('admin:config'), async (req: AuthRequest, res) => {
    try {
      const incoming = req.body as Partial<PlatformConfig> | undefined;
      if (!incoming || typeof incoming !== 'object') {
        res.status(400).json({ error: 'Invalid platform configuration payload.' });
        return;
      }
      const saved = await savePlatformConfig(incoming);
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: 'Updated platform customization',
        category: 'config',
        targetId: 'platform_config',
        details: { keys: Object.keys(incoming) },
        ipAddress: getClientIp(req),
      });
      res.json({ config: saved });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to save platform config' });
    }
  });

  // ---------- Authenticated User Account, Notifications, Billing ----------

  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = req.dbUser ?? (await getUserProfile(req.user!.uid));
      res.json({ profile });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load profile' });
    }
  });

  app.patch('/api/me/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const displayName =
        typeof req.body?.displayName === 'string' ? req.body.displayName : undefined;
      const updated = await updateUserSelfProfile(req.user!.uid, { displayName });
      await recordAuditLog({
        actorUid: req.user!.uid,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: 'Updated user profile display name',
        category: 'auth',
        targetId: req.user!.uid,
        details: { displayName: updated?.displayName },
        ipAddress: getClientIp(req),
      });
      res.json({ profile: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update profile' });
    }
  });

  app.get('/api/me/notifications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await listUserNotifications(req.user!.uid);
      res.json({ notifications: items });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to load notifications' });
    }
  });

  app.post('/api/me/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
    try {
      await markNotificationRead(String(req.params.id), req.user!.uid);
      res.json({ ok: true });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to mark notification read' });
    }
  });

  app.get('/api/me/billing', requireAuth, async (req: AuthRequest, res) => {
    try {
      const [profile, transactions, platformConfig] = await Promise.all([
        getUserProfile(req.user!.uid),
        listUserBillingTransactions(req.user!.uid),
        getPublicPlatformConfig(),
      ]);
      res.json({
        profile,
        transactions,
        pricing: platformConfig.pricing,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load billing' });
    }
  });

  app.post('/api/me/subscription/select', requireAuth, async (req: AuthRequest, res) => {
    try {
      const planId = req.body?.planId as SubscriptionPlanId;
      const billingCycle = req.body?.billingCycle === 'annual' ? 'annual' : 'monthly';
      const planAllowed = ['starter', 'professional', 'enterprise'].includes(planId) ||
        (await getPlatformConfig()).subscriptionPlans.some((pl) => pl.id === planId && pl.active);
      if (!planAllowed) {
        res.status(400).json({ error: 'Invalid subscription plan identifier.' });
        return;
      }
      const result = await selectUserPlanAndBill(req.user!.uid, planId, billingCycle);
      await recordAuditLog({
        actorUid: req.user!.uid,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Changed subscription plan to ${planId} (${billingCycle})`,
        category: 'billing',
        targetId: result.transaction.id,
        details: { planId, billingCycle, amountUsd: result.transaction.amountUsd },
        ipAddress: getClientIp(req),
      });
      res.json(result);
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Subscription activation failed' });
    }
  });

  app.get('/api/me/usage', requireAuth, async (req: AuthRequest, res) => {
    try {
      const [profile, docs] = await Promise.all([
        getUserProfile(req.user!.uid),
        listDocuments(req.user!.uid, { limit: 500 }),
      ]);
      res.json({
        uid: req.user!.uid,
        plan: profile?.plan ?? 'starter',
        creditsBalance: profile?.creditsBalance ?? 0,
        creditsUsed: profile?.creditsUsed ?? 0,
        monthlyDocLimit: profile?.monthlyDocLimit ?? 500,
        documentsProcessed: docs.length,
        pagesProcessed: docs.reduce((s, d) => s + (d.pageCount || 1), 0),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load usage' });
    }
  });

  app.post('/api/me/support-request', requireAuth, async (req: AuthRequest, res) => {
    try {
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!subject || !message) {
        res.status(400).json({ error: 'Subject and message are required.' });
        return;
      }
      await recordAuditLog({
        actorUid: req.user!.uid,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Support request: ${subject.slice(0, 80)}`,
        category: 'auth',
        targetId: req.user!.uid,
        details: { subject, message: message.slice(0, 1000) },
        ipAddress: getClientIp(req),
      });
      await createNotification({
        targetUid: req.user!.uid,
        title: `Support Ticket Received: ${subject.slice(0, 50)}`,
        message: 'Your request has been logged for platform support review.',
        type: 'info',
      });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Support submission failed' });
    }
  });

  // ---------- User Document Pipeline ----------

  app.get('/api/events', requireAuth, (req: AuthRequest, res) => {
    registerSseClient(req.user!.uid, res);
  });

  app.get('/api/metrics', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureUserDocumentsSeeded(req.user!.uid);
      const metrics = await getDashboardMetrics(req.user!.uid);
      res.json(metrics);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load metrics' });
    }
  });

  app.get('/api/documents', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureUserDocumentsSeeded(req.user!.uid);
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const fileType = typeof req.query.fileType === 'string' ? req.query.fileType : undefined;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
      const docs = await listDocuments(req.user!.uid, { status, fileType, limit });
      res.json({ documents: docs });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list documents' });
    }
  });

  app.get('/api/documents/search', requireAuth, async (req: AuthRequest, res) => {
    try {
      const platformConfig = await getPlatformConfig();
      const access = checkFeatureAccess(platformConfig, 'search', req.dbUser?.role);
      if (!access.ok) {
        res.status(access.status).json({ error: access.error });
        return;
      }

      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const mode =
        req.query.mode === 'semantic' || req.query.mode === 'keyword' || req.query.mode === 'hybrid'
          ? req.query.mode
          : platformConfig.searchConfig.defaultMode;
      const fileType = typeof req.query.fileType === 'string' ? req.query.fileType : 'all';
      const status = typeof req.query.status === 'string' ? req.query.status : 'all';
      const currency = typeof req.query.currency === 'string' ? req.query.currency : 'all';
      const minAmount =
        typeof req.query.minAmount === 'string' && req.query.minAmount !== ''
          ? Number(req.query.minAmount)
          : undefined;
      const maxAmount =
        typeof req.query.maxAmount === 'string' && req.query.maxAmount !== ''
          ? Number(req.query.maxAmount)
          : undefined;
      const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
      const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;

      const settings = await getSettings(req.user!.uid);
      const results = await searchDocuments(req.user!.uid, {
        q,
        mode,
        fileType,
        status,
        currency,
        minAmount,
        maxAmount,
        dateFrom,
        dateTo,
        semanticWeight: platformConfig.searchConfig.semanticWeight ?? settings.semanticWeight,
        searchConfig: platformConfig.searchConfig,
      });
      res.json({ results, total: results.length });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Search failed' });
    }
  });

  app.post(
    '/api/documents/upload',
    requireAuth,
    upload.array('files', 25),
    async (req: AuthRequest, res) => {
      try {
        const platformConfig = await getPlatformConfig();
        const access = checkFeatureAccess(platformConfig, 'upload', req.dbUser?.role);
        if (!access.ok) {
          res.status(access.status).json({ error: access.error });
          return;
        }

        const uploadedFiles = (req.files as Express.Multer.File[] | undefined) ?? [];
        if (uploadedFiles.length === 0) {
          res.status(400).json({ error: 'No files provided in multipart field "files".' });
          return;
        }
        const maxFiles = Math.max(
          1,
          platformConfig.documentProcessing.maxFilesPerUpload ||
            platformConfig.dashboard.uploadLimits.maxFilesPerUpload ||
            25
        );
        if (uploadedFiles.length > maxFiles) {
          res.status(400).json({
            error: `Batch exceeds configured limit of ${maxFiles} files per upload.`,
          });
          return;
        }

        const maxMb =
          platformConfig.documentProcessing.maxFileSizeMb ||
          platformConfig.dashboard.uploadLimits.maxFileSizeMb ||
          50;
        const maxBytes = maxMb * 1024 * 1024;
        const allowedFormats = new Set(
          platformConfig.documentProcessing.allowedFormats.length > 0
            ? platformConfig.documentProcessing.allowedFormats
            : platformConfig.dashboard.uploadLimits.allowedFormats
        );
        const creditsPerDoc = Math.max(1, platformConfig.dashboard.uploadLimits.creditsPerDocument || 1);

        const queuedDocs = [];
        const rejectedFiles: Array<{ filename: string; reason: string }> = [];

        for (const file of uploadedFiles) {
          const docType = detectDocumentType(file.originalname, file.mimetype);
          if (!docType) {
            rejectedFiles.push({
              filename: file.originalname,
              reason: 'Unsupported file format.',
            });
            continue;
          }
          if (!allowedFormats.has(docType)) {
            rejectedFiles.push({
              filename: file.originalname,
              reason: `Format "${docType}" is currently disabled by platform policy.`,
            });
            continue;
          }
          if (file.size > maxBytes) {
            rejectedFiles.push({
              filename: file.originalname,
              reason: `Exceeds maximum file limit of ${platformConfig.dashboard.uploadLimits.maxFileSizeMb} MB.`,
            });
            continue;
          }

          const creditCheck = await consumeUserCredit(req.user!.uid, creditsPerDoc);
          if (!creditCheck.ok) {
            rejectedFiles.push({
              filename: file.originalname,
              reason: `Insufficient credits (${creditCheck.remaining} remaining). Upgrade plan in Usage & Billing.`,
            });
            continue;
          }

          const queued = await enqueueUploadedFile(
            file.buffer,
            file.originalname,
            docType,
            req.user!.uid
          );
          queuedDocs.push(queued);
        }

        const updatedProfile = await getUserProfile(req.user!.uid);
        res.status(queuedDocs.length > 0 ? 202 : 400).json({
          queued: queuedDocs,
          rejected: rejectedFiles,
          profile: updatedProfile,
        });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Upload failed' });
      }
    }
  );

  app.post('/api/documents/sample-batch', requireAuth, async (req: AuthRequest, res) => {
    try {
      const platformConfig = await getPlatformConfig();
      if (
        platformConfig.system.maintenanceMode &&
        req.dbUser?.role !== 'super_admin' &&
        req.dbUser?.role !== 'admin'
      ) {
        res.status(503).json({
          error: 'Platform maintenance is currently active. Sample ingestion paused.',
        });
        return;
      }

      const samples = buildRealSampleFilesForLiveIngestion();
      const queued = [];
      for (const s of samples) {
        queued.push(await enqueueUploadedFile(s.buffer, s.filename, s.fileType, req.user!.uid));
      }
      res.status(202).json({ queued });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to enqueue sample batch' });
    }
  });

  app.get('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const doc = await getDocumentById(String(req.params.id), req.user!.uid);
      if (!doc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      const { storagePath: _sp, embedding: _emb, ...safeDoc } = doc;
      res.json({ document: safeDoc });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load document' });
    }
  });

  app.get('/api/documents/:id/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const doc = await getDocumentById(String(req.params.id), req.user!.uid);
      if (!doc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      res.json({
        id: doc.id,
        status: doc.status,
        progressPercent: doc.progressPercent,
        currentStage: doc.currentStage,
        errorMessage: doc.errorMessage,
        updatedAt: doc.updatedAt,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load status' });
    }
  });

  app.patch('/api/documents/:id/correct', requireAuth, async (req: AuthRequest, res) => {
    try {
      const docId = String(req.params.id);
      const userUid = req.user!.uid;
      const existing = await getDocumentById(docId, userUid);
      if (!existing) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      const incoming = req.body?.extractedData as Partial<ExtractedInvoice> | undefined;
      if (!incoming || typeof incoming !== 'object') {
        res.status(400).json({ error: 'Missing extractedData payload.' });
        return;
      }

      const base: ExtractedInvoice = existing.extractedData ?? {
        invoiceNumber: null,
        invoiceDate: null,
        supplierName: null,
        customerName: null,
        subtotal: null,
        tax: null,
        total: null,
        currency: 'USD',
        lineItems: [],
        uncertainFields: [],
        extractionConfidence: 1,
      };

      const corrected: ExtractedInvoice = {
        ...base,
        invoiceNumber: incoming.invoiceNumber !== undefined ? incoming.invoiceNumber : base.invoiceNumber,
        invoiceDate: incoming.invoiceDate !== undefined ? incoming.invoiceDate : base.invoiceDate,
        supplierName: incoming.supplierName !== undefined ? incoming.supplierName : base.supplierName,
        customerName: incoming.customerName !== undefined ? incoming.customerName : base.customerName,
        subtotal: incoming.subtotal !== undefined ? incoming.subtotal : base.subtotal,
        tax: incoming.tax !== undefined ? incoming.tax : base.tax,
        total: incoming.total !== undefined ? incoming.total : base.total,
        currency: incoming.currency !== undefined ? incoming.currency : base.currency,
        lineItems: Array.isArray(incoming.lineItems) ? incoming.lineItems : base.lineItems,
        uncertainFields: [],
        extractionConfidence: 1,
        rawNotes: incoming.rawNotes !== undefined ? incoming.rawNotes : base.rawNotes,
      };

      const [settings, platformConfig, existingDocs] = await Promise.all([
        getSettings(userUid),
        getPlatformConfig(),
        getExistingInvoiceSignatures(userUid),
      ]);
      const validation = validateExtractedInvoice(corrected, {
        documentId: existing.id,
        fileHash: existing.fileHash,
        ocrConfidence: 1,
        imageQualityScore: existing.imageQualityScore,
        existingDocuments: existingDocs,
        settings,
        validationConfig: platformConfig.validationConfig,
      });

      const approveOverride = Boolean(req.body?.approveOverride);
      const nextStatus =
        approveOverride || !validation.requiresReview ? 'completed' : 'needs_review';

      const history = [
        ...existing.processingHistory,
        {
          timestamp: new Date().toISOString(),
          stage: 'Manual Correction',
          status: nextStatus === 'completed' ? ('success' as const) : ('warning' as const),
          message: approveOverride
            ? 'Reviewer corrected and manually approved document'
            : validation.requiresReview
              ? `Corrected fields; ${validation.issues.length} validation rule(s) still flagged`
              : 'Reviewer corrections verified cleanly against all validation rules',
        },
      ];

      const embedding = await generateDocumentEmbedding(
        `${existing.filename} ${corrected.invoiceNumber ?? ''} ${corrected.supplierName ?? ''} ${corrected.customerName ?? ''} ${existing.extractedText}`
      );

      const updated = await updateDocument(existing.id, userUid, {
        extractedData: corrected,
        validationErrors: approveOverride ? [] : validation.issues,
        status: nextStatus,
        currentStage: nextStatus === 'completed' ? 'Verified (Manual)' : 'Requires Manual Review',
        progressPercent: 100,
        ocrConfidence: 1,
        isDuplicateOf: validation.isDuplicateOf,
        processingHistory: history,
        embedding,
      });

      if (updated) broadcastEvent(userUid, 'document:completed', updated);
      res.json({ document: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to apply correction' });
    }
  });

  app.post('/api/documents/:id/reprocess', requireAuth, async (req: AuthRequest, res) => {
    try {
      const updated = await reprocessExistingDocument(String(req.params.id), req.user!.uid);
      res.status(202).json({ document: updated });
    } catch (err) {
      res
        .status(400)
        .json({ error: err instanceof Error ? err.message : 'Failed to reprocess document' });
    }
  });

  app.delete('/api/documents/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const docId = String(req.params.id);
      const deleted = await deleteDocument(docId, req.user!.uid);
      if (!deleted) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      broadcastEvent(req.user!.uid, 'document:deleted', { id: docId });
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete document' });
    }
  });

  app.post('/api/cross-verify', requireAuth, async (req: AuthRequest, res) => {
    try {
      const platformConfig = await getPlatformConfig();
      const access = checkFeatureAccess(platformConfig, 'cross_verify', req.dbUser?.role);
      if (!access.ok) {
        res.status(access.status).json({ error: access.error });
        return;
      }

      const docAId = typeof req.body?.docAId === 'string' ? req.body.docAId : '';
      const docBId = typeof req.body?.docBId === 'string' ? req.body.docBId : '';
      if (!docAId || !docBId) {
        res.status(400).json({ error: 'Both docAId and docBId are required.' });
        return;
      }
      if (docAId === docBId) {
        res.status(400).json({ error: 'Please select two distinct documents to cross-verify.' });
        return;
      }
      const userUid = req.user!.uid;
      const docA = await getDocumentById(docAId, userUid);
      const docB = await getDocumentById(docBId, userUid);
      if (!docA || !docB) {
        res.status(404).json({ error: 'One or both selected documents could not be found.' });
        return;
      }

      const isSpreadsheet =
        ['XLSX', 'XLS', 'CSV'].includes(docA.fileType) ||
        ['XLSX', 'XLS', 'CSV'].includes(docB.fileType);
      if (isSpreadsheet && !platformConfig.crossVerificationConfig.pdfToExcelEnabled) {
        res.status(403).json({
          error: 'PDF-to-Excel cross-verification is currently disabled by administrator policy.',
        });
        return;
      }
      if (!isSpreadsheet && !platformConfig.crossVerificationConfig.pdfToPdfEnabled) {
        res.status(403).json({
          error: 'PDF-to-PDF cross-verification is currently disabled by administrator policy.',
        });
        return;
      }

      const settings = await getSettings(userUid);
      const result = crossVerifyDocuments(
        docA,
        docB,
        settings.mathTolerance,
        platformConfig.crossVerificationConfig
      );
      await saveCrossVerification(result, userUid);
      res.json({ result });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Cross-verification failed' });
    }
  });

  app.get('/api/cross-verify/history', requireAuth, async (req: AuthRequest, res) => {
    try {
      const history = await listCrossVerifications(req.user!.uid, 25);
      res.json({ history });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to load history' });
    }
  });

  app.post('/api/evaluation/run', requireAuth, async (req: AuthRequest, res) => {
    try {
      const platformConfig = await getPlatformConfig();
      const access = checkFeatureAccess(platformConfig, 'analytics', req.dbUser?.role);
      if (!access.ok) {
        res.status(access.status).json({ error: access.error });
        return;
      }
      const report = await runLabeledEvaluationSuite(req.user!.uid);
      res.json({ report });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Evaluation run failed' });
    }
  });

  app.get('/api/evaluation/latest', requireAuth, async (req: AuthRequest, res) => {
    try {
      const report = await getLatestEvaluationReport(req.user!.uid);
      res.json({ report });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load evaluation' });
    }
  });

  app.get('/api/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const settings = await getSettings(req.user!.uid);
      res.json({ settings });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load settings' });
    }
  });

  // Personal user preferences only: pipeline thresholds remain governed globally by Workshop Administration
  app.put('/api/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userUid = req.user!.uid;
      const current = await getSettings(userUid);
      const body = req.body as Partial<SystemSettings>;
      const updated: SystemSettings = {
        ...current,
        semanticWeight:
          typeof body.semanticWeight === 'number'
            ? Math.max(0, Math.min(1, body.semanticWeight))
            : current.semanticWeight,
      };
      await saveSettings(updated, userUid);
      res.json({ settings: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save settings' });
    }
  });

  // ==========================================
  // ==========================================
  // BK DATA ENTRY OPERATOR REST APIS
  // ==========================================

  // Upload single file for data entry
  app.post('/api/data-entry/upload', requireAuth, upload.single('file'), async (req: AuthRequest, res) => {
    try {
      const userUid = req.user!.uid;
      const settings = await getDataEntrySettings();
      const isAdmin = req.dbUser?.role === 'super_admin' || req.dbUser?.role === 'admin';
      if (!settings.enabled || (settings.maintenanceMode && !isAdmin)) {
        res.status(503).json({ error: 'BK Data Entry is currently disabled or under maintenance.' });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No document file uploaded.' });
        return;
      }

      const planId = req.dbUser?.plan || 'starter';
      const planLimit = settings.userDashboardConfig?.planGating?.[planId];
      const maxMb = Math.min(
        settings.processingLimits.maxUploadMb || 100,
        planLimit?.maxUploadMb || settings.processingLimits.maxUploadMb || 100
      );
      if (file.size > maxMb * 1024 * 1024) {
        res.status(413).json({ error: `File exceeds limit (${maxMb} MB maximum).` });
        return;
      }

      const tempDir = path.resolve(process.cwd(), 'data', 'temp');
      fs.mkdirSync(tempDir, { recursive: true });
      const tempPath = path.join(tempDir, `${Date.now()}_${file.originalname}`);
      fs.writeFileSync(tempPath, file.buffer);

      const jobName = (typeof req.body?.jobName === 'string' && req.body.jobName.trim()) || `Data Entry — ${file.originalname}`;
      const defaultLanguage = (typeof req.body?.defaultLanguage === 'string' && req.body.defaultLanguage) || settings.defaultLanguage;
      const defaultQualityMode = (typeof req.body?.qualityMode === 'string' && req.body.qualityMode) || settings.defaultQualityMode;
      const processingMode = (typeof req.body?.processingMode === 'string' ? req.body.processingMode : 'auto') as DataEntryToolMode;

      const job = await createAndProcessDataEntryJob(
        userUid,
        jobName,
        [
          {
            filename: file.originalname,
            originalPath: tempPath,
            fileSizeBytes: file.size,
            mimeType: file.mimetype,
          },
        ],
        {
          defaultLanguage: defaultLanguage as typeof settings.defaultLanguage,
          defaultQualityMode: defaultQualityMode as typeof settings.defaultQualityMode,
          processingMode,
        }
      );

      try { fs.unlinkSync(tempPath); } catch {}
      res.status(201).json({ job });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Data entry upload failed' });
    }
  });

  // Batch upload multiple files for data entry
  app.post('/api/data-entry/batch-upload', requireAuth, upload.array('files', 100), async (req: AuthRequest, res) => {
    try {
      const userUid = req.user!.uid;
      const settings = await getDataEntrySettings();
      const isAdmin = req.dbUser?.role === 'super_admin' || req.dbUser?.role === 'admin';
      if (!settings.enabled || (settings.maintenanceMode && !isAdmin)) {
        res.status(503).json({ error: 'BK Data Entry is currently disabled or under maintenance.' });
        return;
      }

      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) {
        res.status(400).json({ error: 'No files provided for batch processing.' });
        return;
      }

      const planId = req.dbUser?.plan || 'starter';
      const planLimit = settings.userDashboardConfig?.planGating?.[planId];
      const maxBatch = Math.min(
        settings.processingLimits.maxFilesPerBatch || 50,
        planLimit?.maxFilesPerBatch || settings.processingLimits.maxFilesPerBatch || 50
      );
      if (files.length > maxBatch) {
        res.status(400).json({ error: `Batch exceeds plan limit (${maxBatch} files max).` });
        return;
      }

      const tempDir = path.resolve(process.cwd(), 'data', 'temp');
      fs.mkdirSync(tempDir, { recursive: true });

      const filePayloads = files.map((f) => {
        const tempPath = path.join(tempDir, `${Date.now()}_${crypto.randomBytes(3).toString('hex')}_${f.originalname}`);
        fs.writeFileSync(tempPath, f.buffer);
        return {
          filename: f.originalname,
          originalPath: tempPath,
          fileSizeBytes: f.size,
          mimeType: f.mimetype,
        };
      });

      const jobName = (typeof req.body?.jobName === 'string' && req.body.jobName.trim()) || `Batch Data Entry (${files.length} documents)`;
      const defaultLanguage = (typeof req.body?.defaultLanguage === 'string' && req.body.defaultLanguage) || settings.defaultLanguage;
      const defaultQualityMode = (typeof req.body?.qualityMode === 'string' && req.body.qualityMode) || settings.defaultQualityMode;
      const processingMode = (typeof req.body?.processingMode === 'string' ? req.body.processingMode : 'batch') as DataEntryToolMode;

      const job = await createAndProcessDataEntryJob(
        userUid,
        jobName,
        filePayloads,
        {
          defaultLanguage: defaultLanguage as typeof settings.defaultLanguage,
          defaultQualityMode: defaultQualityMode as typeof settings.defaultQualityMode,
          processingMode,
        }
      );

      filePayloads.forEach((fp) => {
        try { fs.unlinkSync(fp.originalPath); } catch {}
      });

      res.status(201).json({ job });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Batch data entry failed' });
    }
  });

  // Instant sample document batch creation
  app.post('/api/data-entry/sample-batch', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userUid = req.user!.uid;
      const tempDir = path.resolve(process.cwd(), 'data', 'temp');
      fs.mkdirSync(tempDir, { recursive: true });

      const sample1Path = path.join(tempDir, 'Standard_Corporate_Invoice_9941.txt');
      fs.writeFileSync(
        sample1Path,
        `Apex Global Logistics & Enterprise Services
Suite 400, Financial District, New York, NY 10005
INVOICE NUMBER: AG-2026-9941
Date: 2026-12-08 | Terms: Net 30

Item No | Scope of Work | Units | Rate ($) | Total ($)
1 | Cloud Infrastructure & Document Pipeline Audit | 1 | 14,500.00 | 14,500.00
2 | AI Vision OCR Engine Integration & Training | 45 | 180.00 | 8,100.00
3 | Automated Cross-Verification Reconciliation Engine | 1 | 9,250.00 | 9,250.00
4 | Enterprise SLA Support & High-Concurrency Cluster | 12 | 650.00 | 7,800.00

Subtotal Amount: $39,650.00
Applicable State Tax (8.875%): $3,518.94
Grand Total Due: $43,168.94
Authorized Officer: Verified Corporate Seal & Signature`
      );

      const sample2Path = path.join(tempDir, 'Bengal_Trade_Challan_Voucher_0891.txt');
      fs.writeFileSync(
        sample2Path,
        `মেসার্স বেঙ্গল ট্রেডার্স অ্যান্ড ডিস্ট্রিবিউটরস
৪২ মতিঝিল বাণিজ্যিক এলাকা, ঢাকা-১০০০
চালান নং: BT-২০২৬-০৮৯১
তারিখ: ০৮ ডিসেম্বর ২০২৬
ক্রেতার নাম: করিম এন্টারপ্রাইজ

ক্রমিক | পণ্যের বিবরণ | একক | পরিমাণ | দর (টাকা) | মোট টাকা
১ | প্রিমিয়াম মিনিকেট চাল (৫০ কেজি) | বস্তা | ১০০ | ৩,৬০০ | ৩,৬০,০০০
২ | চিনিগুঁড়া সুগন্ধি পোলাও চাল | বস্তা | ২৫ | ৫,২০০ | ১,৩০,০০০
৩ | পরিশোধিত সয়াবিন তেল (৫ লিটার) | কার্টন | ৫০ | ৮৮০ | ৪৪,০০০
৪ | আমদানি মসুর ডাল (কানাডা গ্রেড-১) | বস্তা | ৪০ | ৪,১০০ | ১,৬৪,০০০

সর্বমোট পরিমাণ: ৬,৯৮,০০০ টাকা
ভ্যাট (৫%): ৩৪,৯০০ টাকা
চূড়ান্ত মোট প্রদেয়: ৭,৩২,৯০০ টাকা
পণ্য বুঝে পেলাম: [অনুমোদিত স্বাক্ষর ও সিল]`
      );

      const sample3Path = path.join(tempDir, 'Quarterly_Expense_Audit_Ledger.csv');
      fs.writeFileSync(
        sample3Path,
        `Category,Reference_ID,Vendor,Transaction_Date,Debit_USD,Credit_USD,Audit_Status
Data Center Operations,DC-8810,Amazon Web Services,2026-11-01,8420.50,0.00,Approved
OCR Compute Instances,OCR-9012,Google Cloud Platform,2026-11-04,3210.00,0.00,Approved
Office Leasehold,LS-4011,Brookfield Properties,2026-11-05,12500.00,0.00,Verified
Client Retainer Receipt,CR-1049,Vanguard Capital,2026-11-10,0.00,50000.00,Audited
Software Licenses,LIC-7719,Atlassian & JetBrains,2026-11-15,1950.00,0.00,Approved`
      );

      const job = await createAndProcessDataEntryJob(
        userUid,
        'Sample Multi-Format Ingestion Batch',
        [
          { filename: 'Standard_Corporate_Invoice_9941.txt', originalPath: sample1Path, fileSizeBytes: 1024, mimeType: 'text/plain' },
          { filename: 'Bengal_Trade_Challan_Voucher_0891.txt', originalPath: sample2Path, fileSizeBytes: 1400, mimeType: 'text/plain' },
          { filename: 'Quarterly_Expense_Audit_Ledger.csv', originalPath: sample3Path, fileSizeBytes: 850, mimeType: 'text/csv' },
        ],
        { defaultLanguage: 'auto' }
      );

      [sample1Path, sample2Path, sample3Path].forEach((p) => {
        try { fs.unlinkSync(p); } catch {}
      });

      res.status(201).json({ job });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Sample batch ingestion failed' });
    }
  });

  // List all data entry jobs
  app.get('/api/data-entry/jobs', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userUid = req.user!.uid;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
      const jobs = await listDataEntryJobs(userUid, limit);
      res.json({ jobs });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list jobs' });
    }
  });

  // Get specific data entry job
  app.get('/api/data-entry/jobs/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const jobId = String(req.params.id);
      const userUid = req.user!.uid;
      const job = await getDataEntryJobById(jobId, userUid);
      if (!job) {
        res.status(404).json({ error: 'Job not found' });
        return;
      }
      res.json({ job });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to get job' });
    }
  });

  // Stream original or enhanced media safely for Left Panel viewer
  app.get('/api/data-entry/jobs/:id/media/:kind', requireAuth, async (req: AuthRequest, res) => {
    try {
      const jobId = String(req.params.id);
      const kind = String(req.params.kind).toLowerCase();
      const docId = typeof req.query.docId === 'string' ? req.query.docId : undefined;
      const job = await getDataEntryJobById(jobId, req.user!.uid);
      if (!job) {
        res.status(404).json({ error: 'Job not found' });
        return;
      }
      const doc = docId ? job.documents.find((d) => d.id === docId) : job.documents[0];
      if (!doc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      const targetPath = kind === 'enhanced' ? doc.enhancedPath || doc.originalPath : doc.originalPath;
      if (!targetPath || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Media file not found on disk' });
        return;
      }
      const ext = path.extname(targetPath).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.bmp': 'image/bmp',
        '.tif': 'image/tiff',
        '.tiff': 'image/tiff',
        '.pdf': 'application/pdf',
      };
      res.setHeader('Content-Type', mimeMap[ext] || doc.mimeType || 'application/octet-stream');
      fs.createReadStream(targetPath).pipe(res);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to stream media' });
    }
  });

  // Get job results
  app.get('/api/data-entry/jobs/:id/results', requireAuth, async (req: AuthRequest, res) => {
    try {
      const jobId = String(req.params.id);
      const userUid = req.user!.uid;
      const job = await getDataEntryJobById(jobId, userUid);
      if (!job) {
        res.status(404).json({ error: 'Job not found' });
        return;
      }
      res.json({
        jobId: job.id,
        status: job.status,
        overallConfidence: job.overallConfidence,
        documents: job.documents,
        batchStats: job.batchStats,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load results' });
    }
  });

  // Get specific page of document
  app.get('/api/data-entry/jobs/:id/pages/:pageNumber', requireAuth, async (req: AuthRequest, res) => {
    try {
      const jobId = String(req.params.id);
      const pNum = Number(req.params.pageNumber) || 1;
      const docId = typeof req.query.docId === 'string' ? req.query.docId : undefined;
      const job = await getDataEntryJobById(jobId, req.user!.uid);
      if (!job) {
        res.status(404).json({ error: 'Job not found' });
        return;
      }
      const doc = docId ? job.documents.find((d) => d.id === docId) : job.documents[0];
      if (!doc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      const page = doc.pages.find((p) => p.pageNumber === pNum) || doc.pages[0];
      res.json({ page, document: doc });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to get page' });
    }
  });

  // Human-in-the-Loop: Update block text, add missing block, or update table cells
  app.patch('/api/data-entry/jobs/:id/corrections', requireAuth, async (req: AuthRequest, res) => {
    try {
      const jobId = String(req.params.id);
      const documentId = String(req.body?.documentId || '');
      const action = typeof req.body?.action === 'string' ? req.body.action : 'edit_block';
      const userUid = req.user!.uid;

      if (!documentId) {
        res.status(400).json({ error: 'documentId is required' });
        return;
      }

      if (action === 'add_block') {
        const pageNumber = Number(req.body?.pageNumber) || 1;
        const blockType = String(req.body?.blockType || 'paragraph') as any;
        const text = String(req.body?.text || '').trim();
        if (!text) {
          res.status(400).json({ error: 'text is required when adding a block' });
          return;
        }
        const result = await addDataEntryBlock(jobId, documentId, pageNumber, { type: blockType, text }, userUid);
        res.json({ job: result.job, createdBlock: result.createdBlock });
        return;
      }

      if (action === 'edit_table') {
        const tableId = String(req.body?.tableId || '');
        const headers = Array.isArray(req.body?.headers) ? req.body.headers.map(String) : [];
        const rows = Array.isArray(req.body?.rows)
          ? req.body.rows.map((r: unknown) => (Array.isArray(r) ? r.map(String) : []))
          : [];
        if (!tableId) {
          res.status(400).json({ error: 'tableId is required for table edits' });
          return;
        }
        const result = await applyDataEntryTableCorrection(jobId, documentId, tableId, headers, rows, userUid);
        res.json({ job: result.job, updatedTable: result.updatedTable });
        return;
      }

      const blockId = String(req.body?.blockId || '');
      const correctedText = String(req.body?.correctedText || '');
      const isResolved = req.body?.isResolved !== undefined ? Boolean(req.body.isResolved) : true;

      if (!blockId) {
        res.status(400).json({ error: 'documentId and blockId are required' });
        return;
      }

      const result = await applyDataEntryCorrection(jobId, documentId, blockId, correctedText, isResolved, userUid);
      res.json({ job: result.job, updatedBlock: result.updatedBlock });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Correction failed' });
    }
  });

  // Reprocess a job or specific document from original source
  app.post('/api/data-entry/jobs/:id/reprocess', requireAuth, async (req: AuthRequest, res) => {
    try {
      const jobId = String(req.params.id);
      const job = await reprocessDataEntryJob(jobId, req.user!.uid, {
        documentId: typeof req.body?.documentId === 'string' ? req.body.documentId : undefined,
        qualityMode: req.body?.qualityMode,
        defaultLanguage: req.body?.defaultLanguage,
        processingMode: req.body?.processingMode,
      });
      res.json({ message: 'Reprocessed from original source document', job });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Reprocess failed' });
    }
  });

  // Export URLs
  app.post('/api/data-entry/jobs/:id/export', requireAuth, async (req: AuthRequest, res) => {
    try {
      const jobId = String(req.params.id);
      const docId = typeof req.query.docId === 'string' ? req.query.docId : undefined;
      const job = await getDataEntryJobById(jobId, req.user!.uid);
      if (!job) {
        res.status(404).json({ error: 'Job not found' });
        return;
      }
      const targetDoc = docId ? job.documents.find((d) => d.id === docId) : job.documents[0];
      if (!targetDoc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }
      res.json({ exportUrls: targetDoc.exportUrls });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Export failed' });
    }
  });

  // Download export format (TXT, JSON, DOCX, XLSX, PDF, ZIP)
  app.get('/api/data-entry/jobs/:id/download/:format', requireAuth, async (req: AuthRequest, res) => {
    try {
      const jobId = String(req.params.id);
      const format = String(req.params.format).toLowerCase();
      const docId = typeof req.query.docId === 'string' ? req.query.docId : undefined;

      const settings = await getDataEntrySettings();
      const formatKey = format as keyof typeof settings.enabledExportFormats;
      if (formatKey in settings.enabledExportFormats && settings.enabledExportFormats[formatKey] === false) {
        res.status(403).json({ error: `Export format ${format.toUpperCase()} is disabled by administrator.` });
        return;
      }

      const job = await getDataEntryJobById(jobId, req.user!.uid);
      if (!job) {
        res.status(404).json({ error: 'Job not found' });
        return;
      }
      const targetDoc = docId ? job.documents.find((d) => d.id === docId) : job.documents[0];
      if (!targetDoc) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      const safeBase = targetDoc.filename.replace(/[^a-zA-Z0-9_\u0980-\u09FF.-]/g, '_').replace(/\.[^/.]+$/, '');
      recordDataEntryLog({
        level: 'info',
        category: 'export',
        jobId,
        documentId: targetDoc.id,
        userUid: req.user!.uid,
        message: `Exported ${targetDoc.filename} as ${format.toUpperCase()}`,
      });

      if (format === 'txt') {
        const txt = generateTxtExport(targetDoc);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeBase)}_transcription.txt"`);
        res.send(txt);
      } else if (format === 'json') {
        const json = generateJsonExport(targetDoc);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeBase)}_reconstructed.json"`);
        res.send(json);
      } else if (format === 'docx') {
        const docxBuf = await generateDocxExport(targetDoc);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeBase)}_document.docx"`);
        res.send(docxBuf);
      } else if (format === 'xlsx') {
        const xlsxBuf = generateXlsxExport(targetDoc);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeBase)}_tables.xlsx"`);
        res.send(xlsxBuf);
      } else if (format === 'pdf') {
        const pdfBuf = await generatePdfExport(targetDoc);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeBase)}_searchable.pdf"`);
        res.send(pdfBuf);
      } else if (format === 'zip') {
        const zipBuf = await generateZipExport(targetDoc, settings.enabledExportFormats);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeBase)}_all_formats.zip"`);
        res.send(zipBuf);
      } else {
        res.status(400).json({ error: `Unsupported export format: ${format}. Supported: txt, json, docx, xlsx, pdf, zip` });
      }
    } catch (err) {
      console.error('Download export failed:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Download failed' });
    }
  });

  // User Settings for Data Entry
  app.get('/api/data-entry/settings', requireAuth, async (_req, res) => {
    try {
      const settings = await getDataEntrySettings();
      res.json({ settings });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load settings' });
    }
  });

  app.put('/api/data-entry/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const current = await getDataEntrySettings();
      const safePatch: Record<string, unknown> = {};
      if (body.defaultLanguage) safePatch.defaultLanguage = body.defaultLanguage;
      if (body.defaultQualityMode && current.userDashboardConfig?.allowUserQualitySelection !== false) {
        safePatch.defaultQualityMode = body.defaultQualityMode;
      }
      if (body.enhancementToggles && current.userDashboardConfig?.allowUserEnhancementToggle !== false) {
        safePatch.enhancementToggles = body.enhancementToggles;
      }
      const updated = await saveDataEntrySettings(safePatch, req.user!.uid);
      res.json({ settings: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update settings' });
    }
  });

  // Admin Data Entry Management APIs
  app.get('/api/admin/data-entry/settings', requireAdmin('admin:config'), async (_req, res) => {
    try {
      const settings = await getDataEntrySettings();
      res.json({ settings });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load admin settings' });
    }
  });

  app.put('/api/admin/data-entry/settings', requireAdmin('admin:config'), async (req: AuthRequest, res) => {
    try {
      const patch = req.body ?? {};
      const updated = await saveDataEntrySettings(patch, req.dbUser?.uid ?? undefined);
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: 'Updated BK Data Entry admin configuration',
        category: 'admin',
        details: patch,
        targetId: null,
        ipAddress: getClientIp(req),
      });
      res.json({ settings: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update admin settings' });
    }
  });

  app.get('/api/admin/data-entry/analytics', requireAdmin('admin:reports'), async (_req, res) => {
    try {
      const analytics = await getDataEntryAnalyticsAdmin();
      res.json({ analytics });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load analytics' });
    }
  });

  app.get('/api/admin/data-entry/logs', requireAdmin('admin:audit'), async (req, res) => {
    try {
      const level = typeof req.query.level === 'string' ? req.query.level : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 150;
      const logs = listDataEntryLogs({ level, category, limit });
      res.json({ logs });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load logs' });
    }
  });

  app.post('/api/admin/data-entry/providers/test', requireAdmin('admin:ai_providers'), async (req, res) => {
    try {
      const providerId = typeof req.body?.providerId === 'string' ? req.body.providerId : '';
      if (providerId) {
        const result = await testAiProviderConnection(providerId);
        res.json({ result });
        return;
      }

      const customEndpoint = typeof req.body?.customOcrEndpoint === 'string' ? req.body.customOcrEndpoint.trim() : '';
      if (customEndpoint) {
        const t0 = Date.now();
        try {
          const resp = await fetch(customEndpoint, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
          res.json({
            result: {
              ok: resp.ok || resp.status < 500,
              status: `HTTP ${resp.status}`,
              latencyMs: Date.now() - t0,
              message: `Custom OCR endpoint responded with HTTP ${resp.status}`,
            },
          });
        } catch (netErr) {
          res.json({
            result: {
              ok: false,
              status: 'unreachable',
              latencyMs: Date.now() - t0,
              message: netErr instanceof Error ? netErr.message : 'Endpoint unreachable',
            },
          });
        }
        return;
      }

      const hasEnvGemini = Boolean(process.env.GEMINI_API_KEY);
      res.json({
        result: {
          ok: hasEnvGemini,
          status: hasEnvGemini ? 'configured' : 'missing_key',
          latencyMs: 1,
          message: hasEnvGemini
            ? 'Server-side GEMINI_API_KEY is active for Gemini Vision OCR.'
            : 'GEMINI_API_KEY is not set in server environment; heuristic OCR baseline is active.',
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Provider test failed' });
    }
  });

  // ========== WORKSHOP ADMINISTRATION EXCLUSIVE BACKEND APIs (/api/admin/*) ==========

  app.get('/api/admin/workshop-sso', requireAdmin('admin:overview'), (req: AuthRequest, res) => {
    const actor = String(req.dbUser?.email || 'workshop-admin');
    const ts = Date.now();
    const sig = crypto
      .createHmac('sha256', getWorkshopBridgeSecret())
      .update(`ws-sso:${actor}:${ts}`)
      .digest('hex');
    const rawRedirect = typeof req.query.redirect === 'string' ? req.query.redirect : '/ws-admin/';
    const safeRedirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/ws-admin/';
    const ssoUrl =
      `/ws-login?action=sso&actor=${encodeURIComponent(actor)}` +
      `&ts=${ts}&sig=${sig}&redirect_to=${encodeURIComponent(safeRedirect)}`;
    res.json({ ssoUrl });
  });

  app.get('/api/admin/overview', requireAdmin('admin:overview'), async (req, res) => {
    try {
      const days = typeof req.query.days === 'string' ? Number(req.query.days) : 30;
      const overview = await getAdminDashboardOverview(Number.isFinite(days) ? days : 30);
      res.json({ overview });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load overview' });
    }
  });

  app.get('/api/admin/config', requireAdmin('admin:config'), async (_req, res) => {
    try {
      const config = await getPlatformConfig();
      res.json({ config });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load config' });
    }
  });

  app.put('/api/admin/config', requireAdmin('admin:config'), async (req: AuthRequest, res) => {
    try {
      const incoming = req.body as Partial<PlatformConfig> | undefined;
      if (!incoming || typeof incoming !== 'object') {
        res.status(400).json({ error: 'Invalid configuration object.' });
        return;
      }
      const config = await savePlatformConfig(incoming);
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: 'Updated admin platform configuration',
        category: 'config',
        targetId: 'platform_config',
        details: { sections: Object.keys(incoming) },
        ipAddress: getClientIp(req),
      });
      res.json({ config });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save config' });
    }
  });

  app.get('/api/admin/users', requireAdmin('admin:users'), async (req, res) => {
    try {
      const usersList = await listAllUsersAdmin({
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        role: typeof req.query.role === 'string' ? req.query.role : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        plan: typeof req.query.plan === 'string' ? req.query.plan : undefined,
      });
      res.json({ users: usersList });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list users' });
    }
  });

  app.post('/api/admin/users', requireAdmin('admin:users'), async (req: AuthRequest, res) => {
    try {
      const created = await createOrInviteUserByAdmin({
        email: String(req.body?.email || ''),
        displayName: typeof req.body?.displayName === 'string' ? req.body.displayName : undefined,
        role: (req.body?.role as UserRole) || 'user',
        plan: (req.body?.plan as SubscriptionPlanId) || 'starter',
        creditsBalance:
          typeof req.body?.creditsBalance === 'number' ? req.body.creditsBalance : undefined,
        monthlyDocLimit:
          typeof req.body?.monthlyDocLimit === 'number' ? req.body.monthlyDocLimit : undefined,
      });
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Created/invited user ${created.email}`,
        category: 'user_mgmt',
        targetId: created.uid,
        details: { role: created.role, plan: created.plan },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ user: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create user' });
    }
  });

  app.patch('/api/admin/users/:uid', requireAdmin('admin:users'), async (req: AuthRequest, res) => {
    try {
      const uid = String(req.params.uid);
      const updated = await updateUserByAdmin(uid, {
        displayName:
          req.body?.displayName !== undefined ? (req.body.displayName as string | null) : undefined,
        role: req.body?.role as UserRole | undefined,
        status: req.body?.status as UserStatus | undefined,
        plan: req.body?.plan as SubscriptionPlanId | undefined,
        creditsBalance:
          typeof req.body?.creditsBalance === 'number' ? req.body.creditsBalance : undefined,
        monthlyDocLimit:
          typeof req.body?.monthlyDocLimit === 'number' ? req.body.monthlyDocLimit : undefined,
        permissions: Array.isArray(req.body?.permissions)
          ? (req.body.permissions as string[])
          : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Updated user ${updated.email}`,
        category: 'user_mgmt',
        targetId: uid,
        details: req.body ?? {},
        ipAddress: getClientIp(req),
      });
      res.json({ user: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update user' });
    }
  });

  app.delete('/api/admin/users/:uid', requireAdmin('admin:users'), async (req: AuthRequest, res) => {
    try {
      const uid = String(req.params.uid);
      if (req.dbUser?.uid === uid) {
        res.status(400).json({ error: 'Cannot delete the active administrator session user.' });
        return;
      }
      const ok = await deleteUserAdmin(uid);
      if (!ok) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Deleted user ${uid}`,
        category: 'user_mgmt',
        targetId: uid,
        details: {},
        ipAddress: getClientIp(req),
      });
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete user' });
    }
  });

  app.get('/api/admin/users/:uid/details', requireAdmin('admin:users'), async (req, res) => {
    try {
      const details = await getUserActivityAdmin(String(req.params.uid));
      if (!details) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ details });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load user details' });
    }
  });

  app.post(
    '/api/admin/users/:uid/reset-password',
    requireAdmin('admin:users'),
    async (req: AuthRequest, res) => {
      try {
        const uid = String(req.params.uid);
        const user = await getUserProfile(uid);
        if (!user) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }
        let resetLink: string | null = null;
        try {
          resetLink = await adminAuth.generatePasswordResetLink(user.email);
        } catch {
          resetLink = null;
        }
        await createNotification({
          targetUid: uid,
          title: 'Security Notice: Password Reset Initiated',
          message: resetLink
            ? 'An administrator issued a Firebase password reset link for your account.'
            : 'An administrator flagged your account for password reset on next sign-in.',
          type: 'warning',
        }).catch(() => undefined);
        await recordAuditLog({
          actorUid: req.dbUser?.uid ?? null,
          actorEmail: req.dbUser?.email ?? null,
          actorRole: req.dbUser?.role ?? null,
          action: `Initiated password reset for ${user.email}`,
          category: 'user_mgmt',
          targetId: uid,
          details: { firebaseLinkGenerated: Boolean(resetLink) },
          ipAddress: getClientIp(req),
        });
        res.json({
          ok: true,
          email: user.email,
          firebaseLinkGenerated: Boolean(resetLink),
          resetLink,
        });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Password reset failed' });
      }
    }
  );

  app.get('/api/admin/ai-providers', requireAdmin('admin:ai_providers'), async (_req, res) => {
    try {
      const providers = await listAiProvidersAdmin();
      res.json({ providers });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to load AI providers' });
    }
  });

  app.post('/api/admin/ai-providers', requireAdmin('admin:ai_providers'), async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const provider = await upsertAiProviderAdmin({
        id: typeof b.id === 'string' ? b.id : undefined,
        name: String(b.name || 'Custom AI Provider'),
        providerType: (b.providerType as AiProviderType) || 'openai',
        baseUrl: typeof b.baseUrl === 'string' ? b.baseUrl : '',
        authType: b.authType as AiAuthType | undefined,
        customAuthHeader: typeof b.customAuthHeader === 'string' ? b.customAuthHeader : null,
        apiKey: typeof b.apiKey === 'string' ? b.apiKey : undefined,
        clearApiKey: Boolean(b.clearApiKey),
        useEnvFallback: b.useEnvFallback !== undefined ? Boolean(b.useEnvFallback) : undefined,
        models: Array.isArray(b.models) ? b.models : undefined,
        defaultModel: String(b.defaultModel || 'gpt-4o-mini'),
        taskAssignments: Array.isArray(b.taskAssignments) ? (b.taskAssignments as AiTaskType[]) : undefined,
        parameters: typeof b.parameters === 'object' ? b.parameters : undefined,
        priority: typeof b.priority === 'number' ? b.priority : undefined,
        isPrimary: b.isPrimary !== undefined ? Boolean(b.isPrimary) : undefined,
        isFallback: b.isFallback !== undefined ? Boolean(b.isFallback) : undefined,
        enabled: b.enabled !== undefined ? Boolean(b.enabled) : undefined,
        costPer1kInputUsd:
          typeof b.costPer1kInputUsd === 'number' ? b.costPer1kInputUsd : undefined,
        costPer1kOutputUsd:
          typeof b.costPer1kOutputUsd === 'number' ? b.costPer1kOutputUsd : undefined,
      });
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Saved AI provider ${provider.name} (${provider.providerType})`,
        category: 'ai_provider',
        targetId: provider.id,
        details: {
          providerType: provider.providerType,
          defaultModel: provider.defaultModel,
          enabled: provider.enabled,
          keyUpdated: Boolean(b.apiKey),
        },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ provider });
    } catch (err) {
      res
        .status(400)
        .json({ error: err instanceof Error ? err.message : 'Failed to save AI provider' });
    }
  });

  app.put('/api/admin/ai-providers/:id', requireAdmin('admin:ai_providers'), async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id);
      const b = req.body ?? {};
      const provider = await upsertAiProviderAdmin({
        ...b,
        id,
        name: String(b.name || 'AI Provider'),
        providerType: (b.providerType as AiProviderType) || 'gemini',
        defaultModel: String(b.defaultModel || 'gemini-4-hydrogen'),
      });
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Updated AI provider ${provider.name}`,
        category: 'ai_provider',
        targetId: provider.id,
        details: { enabled: provider.enabled, isPrimary: provider.isPrimary, keyUpdated: Boolean(b.apiKey) },
        ipAddress: getClientIp(req),
      });
      res.json({ provider });
    } catch (err) {
      res
        .status(400)
        .json({ error: err instanceof Error ? err.message : 'Failed to update AI provider' });
    }
  });

  app.delete(
    '/api/admin/ai-providers/:id',
    requireAdmin('admin:ai_providers'),
    async (req: AuthRequest, res) => {
      try {
        const id = String(req.params.id);
        const deleted = await deleteAiProviderAdmin(id);
        if (!deleted) {
          res.status(404).json({ error: 'Provider not found.' });
          return;
        }
        await recordAuditLog({
          actorUid: req.dbUser?.uid ?? null,
          actorEmail: req.dbUser?.email ?? null,
          actorRole: req.dbUser?.role ?? null,
          action: `Deleted AI provider ${id}`,
          category: 'ai_provider',
          targetId: id,
          details: {},
          ipAddress: getClientIp(req),
        });
        res.json({ deleted: true });
      } catch (err) {
        res
          .status(400)
          .json({ error: err instanceof Error ? err.message : 'Failed to delete AI provider' });
      }
    }
  );

  app.post(
    '/api/admin/ai-providers/:id/test',
    requireAdmin('admin:ai_providers'),
    async (req: AuthRequest, res) => {
      try {
        const id = String(req.params.id);
        const result = await testAiProviderConnection(id);
        await recordAuditLog({
          actorUid: req.dbUser?.uid ?? null,
          actorEmail: req.dbUser?.email ?? null,
          actorRole: req.dbUser?.role ?? null,
          action: `Tested AI provider ${id}: ${result.statusText}`,
          category: 'ai_provider',
          targetId: id,
          details: result,
          ipAddress: getClientIp(req),
        });
        res.json({ test: result });
      } catch (err) {
        res
          .status(400)
          .json({ error: err instanceof Error ? err.message : 'Connection test failed' });
      }
    }
  );

  app.get('/api/admin/ai-usage', requireAdmin('admin:ai_providers'), async (req, res) => {
    try {
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 100;
      const [logs, summary] = await Promise.all([
        listAiUsageLogs({ limit }),
        getAiUsageSummary(),
      ]);
      res.json({ logs, summary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load AI usage' });
    }
  });

  app.get('/api/admin/notifications', requireAdmin('admin:config'), async (_req, res) => {
    try {
      const items = await listNotificationsAdmin(80);
      res.json({ notifications: items });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to load notifications' });
    }
  });

  app.post('/api/admin/notifications', requireAdmin('admin:config'), async (req: AuthRequest, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      const message = String(req.body?.message || '').trim();
      const targetUid =
        typeof req.body?.targetUid === 'string' && req.body.targetUid.trim()
          ? req.body.targetUid.trim()
          : null;
      const type = (req.body?.type as 'info' | 'warning' | 'success' | 'alert') || 'info';
      if (!title || !message) {
        res.status(400).json({ error: 'Notification title and message are required.' });
        return;
      }
      const created = await createNotification({ targetUid, title, message, type });
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Sent ${targetUid ? 'user' : 'broadcast'} notification: ${title}`,
        category: 'admin',
        targetId: created.id,
        details: { targetUid, type },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ notification: created });
    } catch (err) {
      res
        .status(400)
        .json({ error: err instanceof Error ? err.message : 'Failed to send notification' });
    }
  });

  app.get('/api/admin/billing', requireAdmin('admin:billing'), async (_req, res) => {
    try {
      const [transactions, usersList, config] = await Promise.all([
        listAllBillingTransactionsAdmin(150),
        listAllUsersAdmin(),
        getPlatformConfig(),
      ]);
      res.json({ transactions, users: usersList, pricing: config.pricing });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load billing' });
    }
  });

  app.post('/api/admin/billing/adjust', requireAdmin('admin:billing'), async (req: AuthRequest, res) => {
    try {
      const userUid = String(req.body?.userUid || '').trim();
      const creditsDelta = Number(req.body?.creditsDelta || 0);
      const description = String(req.body?.description || 'Administrator credit adjustment').trim();
      if (!userUid || !Number.isFinite(creditsDelta) || creditsDelta === 0) {
        res.status(400).json({ error: 'Valid userUid and non-zero creditsDelta required.' });
        return;
      }
      const user = await getUserProfile(userUid);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const nextBalance = Math.max(0, user.creditsBalance + Math.round(creditsDelta));
      const updatedUser = await updateUserByAdmin(userUid, { creditsBalance: nextBalance });
      const tx = await recordBillingTransaction({
        userUid,
        planId: user.plan,
        billingCycle: 'monthly',
        amountUsd: 0,
        currency: 'USD',
        creditsGranted: Math.round(creditsDelta),
        status: 'paid',
        description,
      });
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Adjusted credits (${creditsDelta >= 0 ? '+' : ''}${creditsDelta}) for ${user.email}`,
        category: 'billing',
        targetId: userUid,
        details: { creditsDelta, nextBalance, description },
        ipAddress: getClientIp(req),
      });
      res.json({ user: updatedUser, transaction: tx });
    } catch (err) {
      res
        .status(400)
        .json({ error: err instanceof Error ? err.message : 'Failed to adjust credits' });
    }
  });

  app.get('/api/admin/audit-logs', requireAdmin('admin:audit'), async (req, res) => {
    try {
      const logs = await listAuditLogs({
        limit: typeof req.query.limit === 'string' ? Number(req.query.limit) : 120,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      });
      res.json({ logs });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to load audit logs' });
    }
  });

  app.get('/api/admin/reports', requireAdmin('admin:reports'), async (_req, res) => {
    try {
      const [overview, usageLogs, transactions, usersList] = await Promise.all([
        getAdminDashboardOverview(),
        listAiUsageLogs({ limit: 200 }),
        listAllBillingTransactionsAdmin(100),
        listAllUsersAdmin(),
      ]);
      res.json({
        generatedAt: new Date().toISOString(),
        overview,
        usageLogs,
        transactions,
        topCreditUsers: [...usersList]
          .sort((a, b) => b.creditsUsed - a.creditsUsed)
          .slice(0, 15),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate report' });
    }
  });

  // ---------- Prompts, External API Keys, Queue Monitor, Cross-Verify & DB Health ----------

  app.get('/api/admin/prompts', requireAdmin('admin:ai_providers'), async (_req, res) => {
    try {
      const prompts = await listAiPromptsAdmin();
      res.json({ prompts });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load prompts' });
    }
  });

  app.post('/api/admin/prompts', requireAdmin('admin:ai_providers'), async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const prompt = await upsertAiPromptAdmin({
        id: typeof b.id === 'string' ? b.id : undefined,
        name: String(b.name || 'Custom Prompt Template'),
        taskType: (b.taskType as AiTaskType) || 'extraction',
        documentType: typeof b.documentType === 'string' ? b.documentType : 'invoice',
        systemPrompt: String(b.systemPrompt || ''),
        userTemplate: typeof b.userTemplate === 'string' ? b.userTemplate : '',
        jsonSchemaJson: typeof b.jsonSchemaJson === 'object' ? b.jsonSchemaJson : {},
        providerId: typeof b.providerId === 'string' && b.providerId ? b.providerId : null,
        model: typeof b.model === 'string' && b.model ? b.model : null,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : true,
        createdBy: req.dbUser?.email ?? 'admin',
      });
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Saved prompt template "${prompt.name}" (v${prompt.version})`,
        category: 'ai_provider',
        targetId: prompt.id,
        details: { taskType: prompt.taskType, isActive: prompt.isActive },
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ prompt });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save prompt' });
    }
  });

  app.put('/api/admin/prompts/:id', requireAdmin('admin:ai_providers'), async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id);
      const b = req.body ?? {};
      const prompt = await upsertAiPromptAdmin({
        id,
        name: String(b.name || 'Updated Prompt'),
        taskType: (b.taskType as AiTaskType) || 'extraction',
        documentType: typeof b.documentType === 'string' ? b.documentType : 'invoice',
        systemPrompt: String(b.systemPrompt || ''),
        userTemplate: typeof b.userTemplate === 'string' ? b.userTemplate : '',
        jsonSchemaJson: typeof b.jsonSchemaJson === 'object' ? b.jsonSchemaJson : {},
        providerId: typeof b.providerId === 'string' && b.providerId ? b.providerId : null,
        model: typeof b.model === 'string' && b.model ? b.model : null,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : true,
        createdBy: req.dbUser?.email ?? 'admin',
      });
      res.json({ prompt });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update prompt' });
    }
  });

  app.delete('/api/admin/prompts/:id', requireAdmin('admin:ai_providers'), async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id);
      const ok = await deleteAiPromptAdmin(id);
      if (!ok) {
        res.status(404).json({ error: 'Prompt not found.' });
        return;
      }
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Deleted prompt template ${id}`,
        category: 'ai_provider',
        targetId: id,
        details: {},
        ipAddress: getClientIp(req),
      });
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete prompt' });
    }
  });

  app.post('/api/admin/prompts/test', requireAdmin('admin:ai_providers'), async (req, res) => {
    try {
      const result = await testAiPromptWithSample({
        systemPrompt: String(req.body?.systemPrompt || ''),
        userTemplate: typeof req.body?.userTemplate === 'string' ? req.body.userTemplate : '',
        sampleText: String(
          req.body?.sampleText ||
            'INVOICE: TEST-1001\nDate: 2026-01-15\nSupplier: Acme Cloud LLC\nSubtotal: 500.00\nTax: 50.00\nTotal: 550.00 USD'
        ),
        providerId: typeof req.body?.providerId === 'string' ? req.body.providerId : null,
        model: typeof req.body?.model === 'string' ? req.body.model : null,
      });
      res.json({ test: result });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Prompt test failed' });
    }
  });

  app.get('/api/admin/api-keys', requireAdmin('admin:api_keys'), async (_req, res) => {
    try {
      const keys = await listApiKeysAdmin();
      res.json({ apiKeys: keys });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load API keys' });
    }
  });

  app.post('/api/admin/api-keys', requireAdmin('admin:api_keys'), async (req: AuthRequest, res) => {
    try {
      const created = await createApiKeyAdmin({
        name: String(req.body?.name || 'Integration Client'),
        scopes: Array.isArray(req.body?.scopes) ? (req.body.scopes as string[]) : undefined,
        rateLimitPerMin:
          typeof req.body?.rateLimitPerMin === 'number' ? req.body.rateLimitPerMin : 120,
        createdBy: req.dbUser?.uid ?? null,
      });
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Created external API key "${created.apiKey.name}" (${created.apiKey.keyPrefix})`,
        category: 'api_admin',
        targetId: created.apiKey.id,
        details: { scopes: created.apiKey.scopes, rateLimitPerMin: created.apiKey.rateLimitPerMin },
        ipAddress: getClientIp(req),
      });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create API key' });
    }
  });

  app.delete('/api/admin/api-keys/:id', requireAdmin('admin:api_keys'), async (req: AuthRequest, res) => {
    try {
      const id = String(req.params.id);
      const ok = await revokeApiKeyAdmin(id);
      if (!ok) {
        res.status(404).json({ error: 'API key not found.' });
        return;
      }
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Revoked external API key ${id}`,
        category: 'api_admin',
        targetId: id,
        details: {},
        ipAddress: getClientIp(req),
      });
      res.json({ revoked: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to revoke API key' });
    }
  });

  app.get('/api/admin/api-traffic', requireAdmin('admin:api_keys'), async (req, res) => {
    try {
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 120;
      const [summary, logs] = await Promise.all([
        getApiTrafficSummary(),
        listApiRequestLogs(limit),
      ]);
      res.json({ summary, logs });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load API traffic' });
    }
  });

  app.get('/api/admin/queue', requireAdmin('admin:queue'), async (_req, res) => {
    try {
      const queue = await getLiveQueueStatusAdmin();
      res.json({ queue });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load queue' });
    }
  });

  app.post('/api/admin/queue/retry-failed', requireAdmin('admin:queue'), async (req: AuthRequest, res) => {
    try {
      const result = await retryAllFailedJobsAdmin();
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Retried failed queue jobs (${result.retried} re-queued, ${result.skipped} skipped)`,
        category: 'queue',
        targetId: 'queue_batch',
        details: result,
        ipAddress: getClientIp(req),
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Retry failed' });
    }
  });

  app.post('/api/admin/queue/:id/retry', requireAdmin('admin:queue'), async (req: AuthRequest, res) => {
    try {
      const doc = await retryQueueJobAdmin(String(req.params.id));
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Retried queue job ${doc.filename}`,
        category: 'queue',
        targetId: doc.id,
        details: {},
        ipAddress: getClientIp(req),
      });
      res.json({ document: doc });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Retry failed' });
    }
  });

  app.post('/api/admin/queue/:id/cancel', requireAdmin('admin:queue'), async (req: AuthRequest, res) => {
    try {
      const doc = await cancelQueueJobAdmin(String(req.params.id));
      if (!doc) {
        res.status(404).json({ error: 'Job not found.' });
        return;
      }
      await recordAuditLog({
        actorUid: req.dbUser?.uid ?? null,
        actorEmail: req.dbUser?.email ?? null,
        actorRole: req.dbUser?.role ?? null,
        action: `Cancelled queue job ${doc.filename}`,
        category: 'queue',
        targetId: doc.id,
        details: {},
        ipAddress: getClientIp(req),
      });
      res.json({ document: doc });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Cancel failed' });
    }
  });

  app.get('/api/admin/cross-verifications', requireAdmin('admin:reports'), async (req, res) => {
    try {
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 80;
      const history = await listCrossVerificationsAdmin(limit);
      res.json({ history });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to load cross-verifications' });
    }
  });

  app.get('/api/admin/database/health', requireAdmin('admin:config'), async (_req, res) => {
    try {
      const health = await getDatabaseHealthAdmin();
      res.json({ health });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database health check failed' });
    }
  });

  app.get('/api/admin/database/export', requireAdmin('admin:config'), async (_req, res) => {
    try {
      const [config, usersList, providers, prompts, apiKeysList, audit, txs] = await Promise.all([
        getPlatformConfig(),
        listAllUsersAdmin(),
        listAiProvidersAdmin(),
        listAiPromptsAdmin(),
        listApiKeysAdmin(),
        listAuditLogs({ limit: 200 }),
        listAllBillingTransactionsAdmin(200),
      ]);
      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="bk-scanai-backup-${new Date().toISOString().slice(0, 10)}.json"`
      );
      res.send(
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            platformConfig: config,
            users: usersList,
            aiProviders: providers,
            aiPrompts: prompts,
            apiKeys: apiKeysList,
            auditLogs: audit,
            billingTransactions: txs,
          },
          null,
          2
        )
      );
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Export failed' });
    }
  });

  app.get('/api/admin/system/health', requireAdmin('admin:overview'), async (_req, res) => {
    try {
      const [dbHealth, queue, providers, cfg] = await Promise.all([
        getDatabaseHealthAdmin(),
        getLiveQueueStatusAdmin(),
        listAiProvidersAdmin(),
        getPlatformConfig(),
      ]);
      const storageExists = fs.existsSync(UPLOAD_ROOT_DIR);
      const activeProviders = providers.filter((p) => p.enabled && p.hasApiKey);
      res.json({
        checkedAt: new Date().toISOString(),
        uptimeSec: Math.round(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        services: [
          {
            name: 'Backend API Server',
            status: 'healthy',
            detail: `Node ${process.version} • Express`,
          },
          {
            name: 'Cloud SQL PostgreSQL',
            status: dbHealth.connected ? 'healthy' : 'error',
            detail: `${dbHealth.postgresVersion} • ${dbHealth.latencyMs}ms latency`,
          },
          {
            name: 'Document Queue Worker',
            status: 'healthy',
            detail: `${queue.activeWorkers}/${queue.workerConcurrency} active • ${queue.pendingInMemory} pending`,
          },
          {
            name: 'AI Extraction Providers',
            status: activeProviders.length > 0 ? 'healthy' : 'warning',
            detail: `${activeProviders.length}/${providers.length} active with keys`,
          },
          {
            name: 'OCR Engine Pipeline',
            status: 'healthy',
            detail: `Primary: ${cfg.ocr.defaultEngine} (${cfg.ocr.preprocessing.dpi} DPI)`,
          },
          {
            name: 'Upload File Storage',
            status: storageExists ? 'healthy' : 'warning',
            detail: storageExists ? UPLOAD_ROOT_DIR : 'Storage directory missing',
          },
        ],
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'System health probe failed' });
    }
  });

  if (!options?.skipVite) {
    if (IS_PROD) {
      const candidateDist = path.resolve(import.meta.dirname, 'dist');
      const distDir = fs.existsSync(candidateDist)
        ? candidateDist
        : path.resolve(process.cwd(), 'dist');
      if (fs.existsSync(distDir)) {
        app.use(express.static(distDir));
        app.get('/{*splat}', (_req, res) => {
          const indexFile = path.join(distDir, 'index.html');
          if (fs.existsSync(indexFile)) {
            res.sendFile(indexFile);
          } else {
            res.status(503).send('Application build missing. Run npm run build.');
          }
        });
      }
    } else {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    }
  }

  return app;
}

const isEntrypoint = (() => {
  if (!process.argv[1] || !import.meta.filename) return false;
  try {
    const realArgv1 = fs.realpathSync(path.resolve(process.argv[1]));
    const realFilename = fs.realpathSync(path.resolve(import.meta.filename));
    return (
      realArgv1 === realFilename ||
      realArgv1.endsWith('server.ts') ||
      realArgv1.endsWith('server.js')
    );
  } catch {
    return (
      path.resolve(process.argv[1]) === path.resolve(import.meta.filename) ||
      process.argv[1].endsWith('server.ts') ||
      process.argv[1].endsWith('server.js')
    );
  }
})();

if (isEntrypoint) {
  createAppServer()
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`DocIntel server running at http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
