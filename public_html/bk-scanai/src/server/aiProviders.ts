import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AiProviderRecord,
  AiTaskType,
  ExtractedInvoice,
  ExtractionConfigPolicy,
} from '../types.ts';
import type { ParsedDocumentOutput } from './parsers.ts';
import {
  getActivePromptForTask,
  getAiProviderRuntimeById,
  getPlatformConfig,
  listAiProvidersRuntime,
  logAiUsage,
  updateAiProviderStatus,
} from './db.ts';

export type RuntimeProvider = AiProviderRecord & { decryptedApiKey: string | null };

const EXTRACTION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    invoiceNumber: {
      type: Type.STRING,
      nullable: true,
      description: 'Exact invoice, receipt, or PO number observed.',
    },
    invoiceDate: {
      type: Type.STRING,
      nullable: true,
      description: 'Invoice date in YYYY-MM-DD if possible, or exact observed date.',
    },
    supplierName: {
      type: Type.STRING,
      nullable: true,
      description: 'Vendor / supplier company name.',
    },
    customerName: {
      type: Type.STRING,
      nullable: true,
      description: 'Bill-to / customer company or individual name.',
    },
    subtotal: { type: Type.NUMBER, nullable: true, description: 'Pre-tax subtotal amount.' },
    tax: { type: Type.NUMBER, nullable: true, description: 'Tax / VAT / GST amount.' },
    total: { type: Type.NUMBER, nullable: true, description: 'Grand total amount.' },
    currency: {
      type: Type.STRING,
      nullable: true,
      description: '3-letter ISO currency code e.g. USD, EUR, GBP.',
    },
    ocrTextTranscript: {
      type: Type.STRING,
      nullable: true,
      description: 'Full transcribed text from scanned document or image if OCR was performed.',
    },
    lineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          quantity: { type: Type.NUMBER, nullable: true },
          unitPrice: { type: Type.NUMBER, nullable: true },
          total: { type: Type.NUMBER, nullable: true },
          uncertaintyReason: { type: Type.STRING, nullable: true },
        },
        required: ['description'],
      },
    },
    uncertainFields: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of field names that were missing, illegible, blurred, or ambiguous.',
    },
    extractionConfidence: {
      type: Type.NUMBER,
      description: 'Confidence score between 0.0 and 1.0 reflecting document clarity and completeness.',
    },
    rawNotes: {
      type: Type.STRING,
      nullable: true,
      description: 'Notes about ambiguities, multi-sheet summaries, or scan quality issues.',
    },
  },
  required: ['lineItems', 'uncertainFields', 'extractionConfidence'],
};

const BASE_SYSTEM_INSTRUCTION = `You are an enterprise financial document extraction and OCR specialist.
Extract structured invoice/receipt/ledger fields accurately from the supplied document or image.
CRITICAL ANTI-HALLUCINATION RULES:
1. Extract ONLY values directly observable in the document.
2. NEVER invent, estimate, or calculate missing values to fill blank fields. If a field is missing, obscured, or illegible, return null and add that field name to "uncertainFields".
3. Preserve exact numeric amounts as printed. Do not silently "fix" arithmetic errors on the document — extract the printed subtotal, tax, and total verbatim so the validation engine can audit them.
4. For multi-page documents or multi-sheet spreadsheets representing a single invoice with line items, consolidate the line items and header metadata. For ledger spreadsheets containing multiple invoices, extract the primary/first invoice summary and note total row count in rawNotes.
5. Normalize currency to ISO-4217 3-letter codes (e.g., USD, EUR, GBP, CAD, AUD) when symbol is unambiguous ($ with US context -> USD, € -> EUR, £ -> GBP).
Respond strictly with a single valid JSON object matching keys: invoiceNumber, invoiceDate, supplierName, customerName, subtotal, tax, total, currency, ocrTextTranscript, lineItems (array of {description, quantity, unitPrice, total, uncertaintyReason}), uncertainFields (array of strings), extractionConfidence (number 0..1), rawNotes.`;

function buildEffectiveSystemInstruction(
  extractionCfg?: ExtractionConfigPolicy,
  activePromptSystem?: string | null
): string {
  const parts: string[] = [activePromptSystem?.trim() || BASE_SYSTEM_INSTRUCTION];
  if (extractionCfg) {
    const enabledList = Object.entries(extractionCfg.enabledFields || {})
      .filter(([, v]) => v)
      .map(([k]) => k);
    if (enabledList.length > 0) {
      parts.push(`Enabled extraction fields: ${enabledList.join(', ')}.`);
    }
    if (extractionCfg.currencyDefault) {
      parts.push(`Default currency fallback when unambiguous symbol matches local ledger: ${extractionCfg.currencyDefault}.`);
    }
    if (extractionCfg.dateFormat) {
      parts.push(`Format normalized dates as ${extractionCfg.dateFormat} where unambiguous.`);
    }
    if (extractionCfg.antiHallucinationStrict) {
      parts.push('STRICT ANTI-HALLUCINATION ACTIVE: Never fabricate unreadable values; return null and list them in uncertainFields.');
    }
    if (extractionCfg.customSchemaNotes?.trim()) {
      parts.push(`Schema Notes: ${extractionCfg.customSchemaNotes.trim()}`);
    }
    if (extractionCfg.customInstructions?.trim()) {
      parts.push(`Additional Admin Extraction Rules: ${extractionCfg.customInstructions.trim()}`);
    }
  }
  return parts.join('\n\n');
}

function normalizeExtractedPayload(
  parsedJson: Partial<ExtractedInvoice> & { ocrTextTranscript?: string | null },
  fallbackText: string,
  extractionCfg?: ExtractionConfigPolicy
): { extracted: ExtractedInvoice; ocrTranscript: string } {
  const ocrTranscript =
    fallbackText && fallbackText.length > 0
      ? fallbackText
      : (parsedJson.ocrTextTranscript ?? '').trim();

  const ef = extractionCfg?.enabledFields;
  const keep = (k: string) => (ef ? ef[k] !== false : true);

  const extracted: ExtractedInvoice = {
    invoiceNumber: keep('invoiceNumber') ? (parsedJson.invoiceNumber ?? null) : null,
    invoiceDate: keep('invoiceDate') ? (parsedJson.invoiceDate ?? null) : null,
    supplierName: keep('supplierName') ? (parsedJson.supplierName ?? null) : null,
    customerName: keep('customerName') ? (parsedJson.customerName ?? null) : null,
    subtotal: keep('subtotal') && typeof parsedJson.subtotal === 'number' ? parsedJson.subtotal : null,
    tax: keep('tax') && typeof parsedJson.tax === 'number' ? parsedJson.tax : null,
    total: keep('total') && typeof parsedJson.total === 'number' ? parsedJson.total : null,
    currency: keep('currency')
      ? (parsedJson.currency ?? extractionCfg?.currencyDefault ?? null)
      : null,
    lineItems: keep('lineItems') && Array.isArray(parsedJson.lineItems) ? parsedJson.lineItems : [],
    uncertainFields: Array.isArray(parsedJson.uncertainFields) ? parsedJson.uncertainFields : [],
    extractionConfidence:
      typeof parsedJson.extractionConfidence === 'number'
        ? Math.max(0, Math.min(1, parsedJson.extractionConfidence))
        : 0.75,
    rawNotes: parsedJson.rawNotes ?? null,
  };

  return { extracted, ocrTranscript };
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function estimateTokenCount(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function buildAuthHeaders(provider: RuntimeProvider, apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (provider.authType === 'x-api-key') {
    headers['x-api-key'] = apiKey;
  } else if (provider.authType === 'custom-header' && provider.customAuthHeader) {
    headers[provider.customAuthHeader] = apiKey;
  } else {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

async function runGeminiExtraction(
  provider: RuntimeProvider,
  apiKey: string,
  parsed: ParsedDocumentOutput,
  filename: string,
  systemInstruction: string,
  userPrefix?: string | null,
  modelOverride?: string | null
): Promise<{
  rawText: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
}> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const model = modelOverride?.trim() || provider.defaultModel || 'gemini-4-hydrogen';
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  const MAX_INLINE_BASE64_BYTES = 18 * 1024 * 1024;
  let promptCharCount = 0;

  const prefixText = userPrefix ? `${userPrefix.replaceAll('{{filename}}', filename)}\n\n` : '';

  if (
    parsed.needsOcr &&
    parsed.ocrImageBase64 &&
    parsed.ocrMimeType &&
    Buffer.byteLength(parsed.ocrImageBase64, 'utf8') <= MAX_INLINE_BASE64_BYTES
  ) {
    parts.push({
      inlineData: {
        mimeType: parsed.ocrMimeType,
        data: parsed.ocrImageBase64,
      },
    });
    const textPrompt = `${prefixText}Perform high-accuracy OCR and structured financial field extraction on this file ("${filename}", ${parsed.pageCount} page(s)). Also return the full plain-text transcript in ocrTextTranscript.`;
    parts.push({ text: textPrompt });
    promptCharCount = textPrompt.length + 1200;
  } else {
    const fallbackNote =
      parsed.needsOcr && parsed.ocrImageBase64
        ? '\n\n[Large scanned PDF exceeded 18MB inlineData ceiling; extracting from chunked text layers.]'
        : '';
    const truncatedText =
      parsed.extractedText.length > 48000
        ? `${parsed.extractedText.slice(0, 48000)}\n\n[Truncated after 48,000 characters of ${parsed.extractedText.length} total]`
        : parsed.extractedText;
    const textPrompt = `${prefixText}Extract structured financial information from "${filename}" (${parsed.fileType}, ${parsed.pageCount} page(s), ${parsed.sheetCount} sheet(s)).${fallbackNote}\n\nDocument Content:\n${truncatedText || 'No digital text layer detected.'}`;
    parts.push({ text: textPrompt });
    promptCharCount = textPrompt.length;
  }

  const thinkingMap = {
    low: ThinkingLevel.LOW,
    medium: ThinkingLevel.MEDIUM,
    high: ThinkingLevel.HIGH,
  } as const;

  const response = await ai.models.generateContent({
    model,
    contents: { parts },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: EXTRACTION_RESPONSE_SCHEMA,
      temperature: provider.parameters.temperature ?? 0.1,
      thinkingConfig: {
        thinkingLevel: thinkingMap[provider.parameters.thinkingLevel ?? 'low'] ?? ThinkingLevel.LOW,
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const usageMeta = (
    response as unknown as {
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    }
  ).usageMetadata;

  return {
    rawText,
    inputTokens: usageMeta?.promptTokenCount ?? estimateTokenCount(String(promptCharCount)),
    outputTokens: usageMeta?.candidatesTokenCount ?? estimateTokenCount(rawText),
    model,
  };
}

async function runOpenAiCompatibleExtraction(
  provider: RuntimeProvider,
  apiKey: string,
  parsed: ParsedDocumentOutput,
  filename: string,
  systemInstruction: string,
  userPrefix?: string | null,
  modelOverride?: string | null
): Promise<{
  rawText: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
}> {
  const base = (provider.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const model = modelOverride?.trim() || provider.defaultModel || 'gpt-4o-mini';
  const prefixText = userPrefix ? `${userPrefix.replaceAll('{{filename}}', filename)}\n\n` : '';

  const contentBlocks: Array<
    { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
  > = [];

  if (parsed.needsOcr && parsed.ocrImageBase64 && parsed.ocrMimeType) {
    contentBlocks.push({
      type: 'image_url',
      image_url: { url: `data:${parsed.ocrMimeType};base64,${parsed.ocrImageBase64}` },
    });
    contentBlocks.push({
      type: 'text',
      text: `${prefixText}Perform OCR and extract financial invoice JSON from "${filename}". Include plain text in ocrTextTranscript.`,
    });
  } else {
    const truncatedText = parsed.extractedText.slice(0, 48000);
    contentBlocks.push({
      type: 'text',
      text: `${prefixText}Extract structured financial JSON from "${filename}" (${parsed.fileType}, ${parsed.pageCount} page(s)).\n\nContent:\n${truncatedText || 'No digital text layer detected.'}`,
    });
  }

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: buildAuthHeaders(provider, apiKey),
    signal: AbortSignal.timeout(provider.parameters.timeoutMs || 45000),
    body: JSON.stringify({
      model,
      temperature: provider.parameters.temperature ?? 0.1,
      max_tokens: provider.parameters.maxTokens ?? 4096,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemInstruction },
        {
          role: 'user',
          content:
            contentBlocks.length === 1 && contentBlocks[0].type === 'text'
              ? contentBlocks[0].text
              : contentBlocks,
        },
      ],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`HTTP ${resp.status} from ${provider.name}: ${errText.slice(0, 200)}`);
  }

  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const rawText = stripJsonCodeFences(data.choices?.[0]?.message?.content ?? '{}');
  return {
    rawText,
    inputTokens: data.usage?.prompt_tokens ?? estimateTokenCount(parsed.extractedText),
    outputTokens: data.usage?.completion_tokens ?? estimateTokenCount(rawText),
    model,
  };
}

async function runAnthropicExtraction(
  provider: RuntimeProvider,
  apiKey: string,
  parsed: ParsedDocumentOutput,
  filename: string,
  systemInstruction: string,
  userPrefix?: string | null,
  modelOverride?: string | null
): Promise<{
  rawText: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
}> {
  const base = (provider.baseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '');
  const endpoint = base.endsWith('/messages') ? base : `${base}/messages`;
  const model = modelOverride?.trim() || provider.defaultModel || 'claude-3-5-sonnet-latest';
  const prefixText = userPrefix ? `${userPrefix.replaceAll('{{filename}}', filename)}\n\n` : '';

  const contentBlocks: Array<
    | { type: 'text'; text: string }
    | {
        type: 'image';
        source: { type: 'base64'; media_type: string; data: string };
      }
  > = [];

  if (parsed.needsOcr && parsed.ocrImageBase64 && parsed.ocrMimeType) {
    contentBlocks.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: parsed.ocrMimeType,
        data: parsed.ocrImageBase64,
      },
    });
    contentBlocks.push({
      type: 'text',
      text: `${prefixText}Perform OCR and extract structured invoice JSON from "${filename}". Return ONLY a valid JSON object.`,
    });
  } else {
    contentBlocks.push({
      type: 'text',
      text: `${prefixText}Extract structured financial JSON from "${filename}" (${parsed.fileType}). Return ONLY a valid JSON object.\n\nContent:\n${parsed.extractedText.slice(0, 48000)}`,
    });
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'anthropic-version': '2023-06-01',
    'x-api-key': apiKey,
  };

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(provider.parameters.timeoutMs || 45000),
    body: JSON.stringify({
      model,
      max_tokens: provider.parameters.maxTokens ?? 4096,
      temperature: provider.parameters.temperature ?? 0.1,
      system: systemInstruction,
      messages: [{ role: 'user', content: contentBlocks }],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`HTTP ${resp.status} from ${provider.name}: ${errText.slice(0, 200)}`);
  }

  const data = (await resp.json()) as {
    content?: Array<{ type?: string; text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const textPart = data.content?.find((c) => c.type === 'text')?.text ?? '{}';
  const rawText = stripJsonCodeFences(textPart);
  return {
    rawText,
    inputTokens: data.usage?.input_tokens ?? estimateTokenCount(parsed.extractedText),
    outputTokens: data.usage?.output_tokens ?? estimateTokenCount(rawText),
    model,
  };
}

async function executeProviderExtraction(
  provider: RuntimeProvider,
  parsed: ParsedDocumentOutput,
  filename: string,
  systemInstruction: string,
  userPrefix?: string | null,
  modelOverride?: string | null
) {
  const apiKey = provider.decryptedApiKey;
  if (!apiKey) {
    throw new Error(`No API key configured for provider "${provider.name}".`);
  }
  if (provider.providerType === 'gemini') {
    return runGeminiExtraction(provider, apiKey, parsed, filename, systemInstruction, userPrefix, modelOverride);
  }
  if (provider.providerType === 'anthropic') {
    return runAnthropicExtraction(provider, apiKey, parsed, filename, systemInstruction, userPrefix, modelOverride);
  }
  return runOpenAiCompatibleExtraction(provider, apiKey, parsed, filename, systemInstruction, userPrefix, modelOverride);
}

function orderProvidersForTask(
  providers: RuntimeProvider[],
  taskType: AiTaskType,
  routedProviderId: string | null
): RuntimeProvider[] {
  const enabled = providers.filter((p) => p.enabled && Boolean(p.decryptedApiKey));
  const routed = routedProviderId ? enabled.find((p) => p.id === routedProviderId) : undefined;
  const taskMatched = enabled.filter(
    (p) => p.id !== routed?.id && (p.taskAssignments.length === 0 || p.taskAssignments.includes(taskType))
  );
  const primaries = taskMatched.filter((p) => p.isPrimary).sort((a, b) => a.priority - b.priority);
  const fallbacks = taskMatched
    .filter((p) => !p.isPrimary && p.isFallback)
    .sort((a, b) => a.priority - b.priority);
  const remaining = enabled
    .filter(
      (p) =>
        p.id !== routed?.id &&
        !primaries.some((x) => x.id === p.id) &&
        !fallbacks.some((x) => x.id === p.id)
    )
    .sort((a, b) => a.priority - b.priority);

  return [...(routed ? [routed] : []), ...primaries, ...fallbacks, ...remaining];
}

export async function extractInvoiceWithFailover(
  parsed: ParsedDocumentOutput,
  filename: string,
  context?: {
    userUid?: string | null;
    documentId?: string | null;
    taskType?: AiTaskType;
    modelOverride?: string | null;
  }
): Promise<{
  extracted: ExtractedInvoice;
  ocrTranscript: string;
  providerUsed: string;
  modelUsed: string;
  failoverTriggered: boolean;
}> {
  const taskType: AiTaskType = context?.taskType ?? (parsed.needsOcr ? 'ocr' : 'invoice_extraction');
  const [platformConfig, allRuntime, activePrompt] = await Promise.all([
    getPlatformConfig(),
    listAiProvidersRuntime(),
    getActivePromptForTask(taskType),
  ]);

  const effectiveSystem = buildEffectiveSystemInstruction(
    platformConfig.extractionConfig,
    activePrompt?.systemPrompt
  );
  const preferredProviderId =
    activePrompt?.providerId ||
    platformConfig.aiServices.taskRouting[taskType] ||
    platformConfig.aiServices.taskRouting.extraction ||
    null;
  const effectiveModelOverride =
    context?.modelOverride?.trim() || activePrompt?.model?.trim() || null;

  const ordered = orderProvidersForTask(allRuntime, taskType, preferredProviderId);

  if (ordered.length === 0) {
    const envGemini = process.env.GEMINI_API_KEY?.trim();
    if (envGemini && envGemini !== 'MY_GEMINI_API_KEY') {
      ordered.push({
        id: 'env-gemini-fallback',
        name: 'Environment Gemini Fallback',
        providerType: 'gemini',
        baseUrl: '',
        authType: 'google-genai',
        customAuthHeader: null,
        hasApiKey: true,
        keyHint: 'ENV',
        useEnvFallback: true,
        models: ['gemini-4-hydrogen'],
        defaultModel: 'gemini-4-hydrogen',
        taskAssignments: ['ocr', 'extraction', 'invoice_extraction'],
        parameters: {
          temperature: platformConfig.aiServices.defaultTemperature,
          maxTokens: platformConfig.aiServices.defaultMaxTokens,
          timeoutMs: 45000,
          thinkingLevel: 'low',
        },
        priority: 99,
        isPrimary: true,
        isFallback: true,
        enabled: true,
        costPer1kInputUsd: 0.00015,
        costPer1kOutputUsd: 0.0006,
        lastTestedAt: null,
        lastStatus: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        decryptedApiKey: envGemini,
      });
    }
  }

  if (ordered.length === 0) {
    throw new Error('No active AI API provider with a valid key is configured.');
  }

  const candidates = platformConfig.aiServices.autoFailover ? ordered : [ordered[0]];
  let lastErr: unknown = null;

  for (let idx = 0; idx < candidates.length; idx++) {
    const provider = candidates[idx];
    const isFallbackAttempt = idx > 0;
    const callStart = Date.now();
    try {
      const res = await executeProviderExtraction(
        provider,
        parsed,
        filename,
        effectiveSystem,
        activePrompt?.userTemplate,
        effectiveModelOverride
      );
      const parsedJson = JSON.parse(stripJsonCodeFences(res.rawText)) as Partial<ExtractedInvoice> & {
        ocrTextTranscript?: string | null;
      };
      const normalized = normalizeExtractedPayload(
        parsedJson,
        parsed.extractedText,
        platformConfig.extractionConfig
      );
      const latencyMs = Date.now() - callStart;
      const estimatedCostUsd = Number(
        (
          (res.inputTokens / 1000) * provider.costPer1kInputUsd +
          (res.outputTokens / 1000) * provider.costPer1kOutputUsd
        ).toFixed(6)
      );

      await logAiUsage({
        userUid: context?.userUid ?? null,
        documentId: context?.documentId ?? null,
        providerId: provider.id,
        providerName: provider.name,
        model: res.model,
        taskType,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
        latencyMs,
        estimatedCostUsd,
        status: isFallbackAttempt ? 'fallback_used' : 'success',
        errorMessage: null,
      });

      return {
        ...normalized,
        providerUsed: provider.name,
        modelUsed: res.model,
        failoverTriggered: isFallbackAttempt,
      };
    } catch (err) {
      lastErr = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      await logAiUsage({
        userUid: context?.userUid ?? null,
        documentId: context?.documentId ?? null,
        providerId: provider.id,
        providerName: provider.name,
        model: effectiveModelOverride || provider.defaultModel,
        taskType,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: Date.now() - callStart,
        estimatedCostUsd: 0,
        status: 'failed',
        errorMessage: errMsg.slice(0, 280),
      });
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('All configured AI providers failed.');
}

export async function testAiPromptWithSample(input: {
  systemPrompt: string;
  userTemplate?: string;
  sampleText: string;
  providerId?: string | null;
  model?: string | null;
}): Promise<{
  ok: boolean;
  outputJson: unknown;
  providerUsed: string;
  modelUsed: string;
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();
  const [platformConfig, allRuntime] = await Promise.all([
    getPlatformConfig(),
    listAiProvidersRuntime(),
  ]);
  const ordered = orderProvidersForTask(
    allRuntime,
    'extraction',
    input.providerId || platformConfig.aiServices.taskRouting.extraction || null
  );
  if (ordered.length === 0) {
    return {
      ok: false,
      outputJson: null,
      providerUsed: 'none',
      modelUsed: input.model || 'n/a',
      latencyMs: Date.now() - start,
      error: 'No active AI provider with API key found.',
    };
  }
  const provider = ordered[0];
  const fakeParsed: ParsedDocumentOutput = {
    fileType: 'PDF',
    pageCount: 1,
    sheetCount: 0,
    extractedText: input.sampleText,
    spreadsheetRows: [],
    needsOcr: false,
    imageQualityScore: 1,
    qualityWarnings: [],
    fileHash: 'prompt-test',
  };
  try {
    const res = await executeProviderExtraction(
      provider,
      fakeParsed,
      'prompt_sample_test.pdf',
      buildEffectiveSystemInstruction(platformConfig.extractionConfig, input.systemPrompt),
      input.userTemplate,
      input.model
    );
    const parsedJson = JSON.parse(stripJsonCodeFences(res.rawText));
    return {
      ok: true,
      outputJson: parsedJson,
      providerUsed: provider.name,
      modelUsed: res.model,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      ok: false,
      outputJson: null,
      providerUsed: provider.name,
      modelUsed: input.model || provider.defaultModel,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Prompt test failed',
    };
  }
}

export async function generateEmbeddingWithProviders(text: string): Promise<number[] | null> {
  const trimmed = text.trim().slice(0, 8000);
  if (!trimmed) return null;

  const [platformConfig, allRuntime] = await Promise.all([
    getPlatformConfig(),
    listAiProvidersRuntime(),
  ]);
  const ordered = orderProvidersForTask(
    allRuntime,
    'embeddings',
    platformConfig.aiServices.taskRouting.embeddings ?? null
  );

  for (const prov of ordered) {
    if (!prov.decryptedApiKey) continue;
    try {
      if (prov.providerType === 'gemini') {
        const ai = new GoogleGenAI({
          apiKey: prov.decryptedApiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const res = await ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: trimmed,
        });
        const values = res.embeddings?.[0]?.values;
        if (Array.isArray(values) && values.length > 0) {
          return values;
        }
      } else if (prov.providerType === 'openai' || prov.providerType === 'custom' || prov.providerType === 'self_hosted') {
        const base = (prov.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
        const resp = await fetch(`${base}/embeddings`, {
          method: 'POST',
          headers: buildAuthHeaders(prov, prov.decryptedApiKey),
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            model: 'text-embedding-3-small',
            input: trimmed,
          }),
        });
        if (resp.ok) {
          const json = (await resp.json()) as { data?: Array<{ embedding?: number[] }> };
          const emb = json.data?.[0]?.embedding;
          if (Array.isArray(emb) && emb.length > 0) return emb;
        }
      }
    } catch {
      if (!platformConfig.aiServices.autoFailover) break;
    }
  }

  return null;
}

export async function testAiProviderConnection(providerId: string): Promise<{
  ok: boolean;
  statusText: string;
  latencyMs: number;
  model: string;
}> {
  const provider = await getAiProviderRuntimeById(providerId);
  if (!provider) {
    throw new Error('AI Provider not found.');
  }
  const start = Date.now();
  if (!provider.decryptedApiKey) {
    const statusText = 'No API key configured';
    await updateAiProviderStatus(provider.id, statusText);
    return { ok: false, statusText, latencyMs: 0, model: provider.defaultModel };
  }

  try {
    if (provider.providerType === 'gemini') {
      const ai = new GoogleGenAI({
        apiKey: provider.decryptedApiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const res = await ai.models.generateContent({
        model: provider.defaultModel || 'gemini-4-hydrogen',
        contents: 'Respond with JSON: {"status":"ok"}',
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      if (!res.text) throw new Error('Empty response from Gemini');
    } else if (provider.providerType === 'anthropic') {
      const base = (provider.baseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '');
      const resp = await fetch(base.endsWith('/messages') ? base : `${base}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'anthropic-version': '2023-06-01',
          'x-api-key': provider.decryptedApiKey,
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          model: provider.defaultModel || 'claude-3-5-haiku-latest',
          max_tokens: 32,
          messages: [{ role: 'user', content: 'Reply OK' }],
        }),
      });
      if (!resp.ok) {
        const msg = await resp.text().catch(() => '');
        throw new Error(`HTTP ${resp.status}: ${msg.slice(0, 120)}`);
      }
    } else {
      const base = (provider.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const resp = await fetch(
        base.endsWith('/chat/completions') ? base : `${base}/chat/completions`,
        {
          method: 'POST',
          headers: buildAuthHeaders(provider, provider.decryptedApiKey),
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            model: provider.defaultModel || 'gpt-4o-mini',
            max_tokens: 16,
            messages: [{ role: 'user', content: 'Reply OK' }],
          }),
        }
      );
      if (!resp.ok) {
        const msg = await resp.text().catch(() => '');
        throw new Error(`HTTP ${resp.status}: ${msg.slice(0, 120)}`);
      }
    }

    const latencyMs = Date.now() - start;
    const statusText = `Connected (${latencyMs}ms)`;
    await updateAiProviderStatus(provider.id, statusText);
    return { ok: true, statusText, latencyMs, model: provider.defaultModel };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const errMsg = err instanceof Error ? err.message : 'Connection failed';
    const statusText = `Error: ${errMsg.slice(0, 90)}`;
    await updateAiProviderStatus(provider.id, statusText);
    return { ok: false, statusText, latencyMs, model: provider.defaultModel };
  }
}
