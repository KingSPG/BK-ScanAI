try {
  process.loadEnvFile?.();
} catch {
  // .env file is optional
}
import express from 'express';
import path from 'node:path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/server/auth.ts';
import type { ExtractedInvoice, SystemSettings } from './src/types.ts';
import { generateDocumentEmbedding } from './src/server/aiExtractor.ts';
import {
  DEFAULT_SETTINGS,
  deleteDocument,
  ensureUserDocumentsSeeded,
  getDashboardMetrics,
  getDocumentById,
  getExistingInvoiceSignatures,
  getLatestEvaluationReport,
  getSettings,
  listCrossVerifications,
  listDocuments,
  saveCrossVerification,
  saveSettings,
  updateDocument,
} from './src/server/db.ts';
import { runLabeledEvaluationSuite } from './src/server/evaluator.ts';
import { detectDocumentType } from './src/server/parsers.ts';
import {
  broadcastEvent,
  buildRealSampleFilesForLiveIngestion,
  enqueueUploadedFile,
  registerSseClient,
  reprocessExistingDocument,
} from './src/server/queue.ts';
import { searchDocuments } from './src/server/search.ts';
import { crossVerifyDocuments, validateExtractedInvoice } from './src/server/validator.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024,
    files: 25,
  },
});

export async function createAppServer(options?: { skipVite?: boolean }) {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/cms/info', async (_req, res) => {
    const cmsBase = (process.env.WORKSHOP_CMS_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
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

    res.json({
      connected,
      projectRoot: 'public_html/bk-scanai',
      adminUrl: '/ws-admin/',
      settingsUrl: '/ws-admin/plugin-page?slug=bk-scanai-settings',
      pipelineUrl: '/ws-admin/plugin-page?slug=bk-scanai-pipeline',
      publicHtmlUrl: '/ws-admin/public-html?dir=bk-scanai',
      cmsSettings,
    });
  });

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
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const mode =
        req.query.mode === 'semantic' || req.query.mode === 'keyword' || req.query.mode === 'hybrid'
          ? req.query.mode
          : 'hybrid';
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
        semanticWeight: settings.semanticWeight,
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
        const uploadedFiles = (req.files as Express.Multer.File[] | undefined) ?? [];
        if (uploadedFiles.length === 0) {
          res.status(400).json({ error: 'No files provided in multipart field "files".' });
          return;
        }

        const queuedDocs = [];
        const rejectedFiles: Array<{ filename: string; reason: string }> = [];

        for (const file of uploadedFiles) {
          const docType = detectDocumentType(file.originalname, file.mimetype);
          if (!docType) {
            rejectedFiles.push({
              filename: file.originalname,
              reason: 'Unsupported file format. Accepted: PDF, JPG, PNG, TIFF, XLSX, XLS, CSV.',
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

        res.status(202).json({
          queued: queuedDocs,
          rejected: rejectedFiles,
        });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Upload failed' });
      }
    }
  );

  app.post('/api/documents/sample-batch', requireAuth, async (req: AuthRequest, res) => {
    try {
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

      const settings = await getSettings(userUid);
      const existingDocs = await getExistingInvoiceSignatures(userUid);
      const validation = validateExtractedInvoice(corrected, {
        documentId: existing.id,
        fileHash: existing.fileHash,
        ocrConfidence: 1,
        imageQualityScore: existing.imageQualityScore,
        existingDocuments: existingDocs,
        settings,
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
      const settings = await getSettings(userUid);
      const result = crossVerifyDocuments(docA, docB, settings.mathTolerance);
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

  app.put('/api/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userUid = req.user!.uid;
      const current = await getSettings(userUid);
      const body = req.body as Partial<SystemSettings>;
      const updated: SystemSettings = {
        ocrConfidenceThreshold:
          typeof body.ocrConfidenceThreshold === 'number'
            ? Math.max(0.3, Math.min(0.99, body.ocrConfidenceThreshold))
            : current.ocrConfidenceThreshold,
        mathTolerance:
          typeof body.mathTolerance === 'number'
            ? Math.max(0, Math.min(10, body.mathTolerance))
            : current.mathTolerance,
        autoFlagDuplicates:
          typeof body.autoFlagDuplicates === 'boolean'
            ? body.autoFlagDuplicates
            : current.autoFlagDuplicates,
        batchConcurrency:
          typeof body.batchConcurrency === 'number'
            ? Math.max(1, Math.min(5, Math.round(body.batchConcurrency)))
            : current.batchConcurrency,
        maxPagesPerChunk:
          typeof body.maxPagesPerChunk === 'number'
            ? Math.max(5, Math.min(100, Math.round(body.maxPagesPerChunk)))
            : current.maxPagesPerChunk,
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

  if (!options?.skipVite) {
    if (IS_PROD) {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    }
  }

  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  createAppServer().then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`DocIntel server running at http://localhost:${PORT}`);
    });
  });
}
