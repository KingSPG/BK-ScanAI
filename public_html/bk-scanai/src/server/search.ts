import type { SearchConfigPolicy, SearchResultItem } from '../types.ts';
import { cosineSimilarity, generateDocumentEmbedding, computeLocalTrigramVector } from './aiExtractor.ts';
import { listDocumentsWithEmbeddings } from './db.ts';

export interface SearchQueryOptions {
  q?: string;
  fileType?: string;
  status?: string;
  currency?: string;
  minAmount?: number;
  maxAmount?: number;
  dateFrom?: string;
  dateTo?: string;
  mode?: 'hybrid' | 'semantic' | 'keyword';
  semanticWeight?: number;
  searchConfig?: SearchConfigPolicy;
}

function buildSnippet(text: string, queryTerms: string[]): string {
  if (!text) return '';
  const lower = text.toLowerCase();
  for (const term of queryTerms) {
    const idx = lower.indexOf(term);
    if (idx >= 0) {
      const start = Math.max(0, idx - 50);
      const end = Math.min(text.length, idx + 130);
      return (start > 0 ? '...' : '') + text.slice(start, end).replace(/\s+/g, ' ').trim() + (end < text.length ? '...' : '');
    }
  }
  return text.slice(0, 140).replace(/\s+/g, ' ').trim() + (text.length > 140 ? '...' : '');
}

export async function searchDocuments(
  userUid: string,
  opts: SearchQueryOptions
): Promise<SearchResultItem[]> {
  const all = await listDocumentsWithEmbeddings(userUid);
  const query = (opts.q ?? '').trim();
  const sc = opts.searchConfig;

  let mode = opts.mode ?? sc?.defaultMode ?? 'hybrid';
  if (sc && !sc.semanticEnabled && mode === 'semantic') mode = 'keyword';
  if (sc && !sc.keywordEnabled && mode === 'keyword') mode = 'semantic';
  if (sc && !sc.semanticEnabled && mode === 'hybrid') mode = 'keyword';
  if (sc && !sc.keywordEnabled && mode === 'hybrid') mode = 'semantic';

  const semanticWeight = opts.semanticWeight ?? sc?.semanticWeight ?? 0.45;
  const resultLimit = Math.max(5, Math.min(200, sc?.resultLimit ?? 50));

  const queryTerms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  let queryEmbedding: number[] | null = null;
  if (query && (mode === 'semantic' || mode === 'hybrid') && (!sc || sc.vectorStrategy === 'provider_cosine')) {
    queryEmbedding = await generateDocumentEmbedding(query);
  }
  const localQueryVec = query ? computeLocalTrigramVector(query) : null;

  const results: SearchResultItem[] = [];

  for (const { doc, embedding } of all) {
    if (opts.fileType && opts.fileType !== 'all' && doc.fileType !== opts.fileType) continue;
    if (opts.status && opts.status !== 'all' && doc.status !== opts.status) continue;
    if (
      opts.currency &&
      opts.currency !== 'all' &&
      (doc.extractedData?.currency ?? '').toUpperCase() !== opts.currency.toUpperCase()
    ) {
      continue;
    }

    const total = doc.extractedData?.total;
    if (typeof opts.minAmount === 'number' && !Number.isNaN(opts.minAmount)) {
      if (total === null || total === undefined || total < opts.minAmount) continue;
    }
    if (typeof opts.maxAmount === 'number' && !Number.isNaN(opts.maxAmount)) {
      if (total === null || total === undefined || total > opts.maxAmount) continue;
    }

    const invDate = doc.extractedData?.invoiceDate ?? doc.createdAt.slice(0, 10);
    if (opts.dateFrom && invDate < opts.dateFrom) continue;
    if (opts.dateTo && invDate > opts.dateTo) continue;

    if (!query) {
      results.push({
        document: doc,
        score: 1,
        keywordScore: 1,
        semanticScore: 1,
        matchedFields: [],
        snippet: buildSnippet(doc.extractedText, []),
      });
      continue;
    }

    const matchedFields: string[] = [];
    let kwHits = 0;
    const lowerQ = query.toLowerCase();

    const fieldCandidates: Array<[string, string | null | undefined, number]> = [
      ['invoiceNumber', doc.extractedData?.invoiceNumber, 3.0],
      ['supplierName', doc.extractedData?.supplierName, 2.5],
      ['customerName', doc.extractedData?.customerName, 2.0],
      ['filename', doc.filename, 2.0],
      ['invoiceDate', doc.extractedData?.invoiceDate, 1.5],
      ...(sc?.fullTextEnabled === false ? [] : ([['extractedText', doc.extractedText, 1.0]] as Array<[string, string | null | undefined, number]>)),
    ];

    for (const [fieldName, fieldVal, weight] of fieldCandidates) {
      if (!fieldVal) continue;
      const lowerVal = fieldVal.toLowerCase();
      if (lowerVal.includes(lowerQ)) {
        kwHits += weight * 1.4;
        matchedFields.push(fieldName);
      } else {
        let termMatches = 0;
        for (const t of queryTerms) {
          if (lowerVal.includes(t)) termMatches++;
        }
        if (termMatches > 0) {
          kwHits += (termMatches / Math.max(1, queryTerms.length)) * weight;
          matchedFields.push(fieldName);
        }
      }
    }

    if (doc.extractedData?.lineItems?.some((li) => li.description.toLowerCase().includes(lowerQ))) {
      kwHits += 2.0;
      matchedFields.push('lineItems');
    }

    const keywordScore = Math.min(1, kwHits / 4.0);

    let semanticScore = 0;
    if (queryEmbedding && embedding && embedding.length === queryEmbedding.length) {
      semanticScore = Math.max(0, cosineSimilarity(queryEmbedding, embedding));
    } else if (localQueryVec) {
      const docLocal = computeLocalTrigramVector(
        `${doc.filename} ${doc.extractedData?.supplierName ?? ''} ${doc.extractedData?.invoiceNumber ?? ''} ${doc.extractedText}`
      );
      semanticScore = Math.max(0, cosineSimilarity(localQueryVec, docLocal));
    }

    let combinedScore = 0;
    if (mode === 'keyword') combinedScore = keywordScore;
    else if (mode === 'semantic') combinedScore = semanticScore;
    else combinedScore = (1 - semanticWeight) * keywordScore + semanticWeight * semanticScore;

    if (mode === 'keyword' && keywordScore === 0) continue;
    if (mode === 'hybrid' && keywordScore === 0 && semanticScore < 0.12) continue;
    if (mode === 'semantic' && semanticScore < 0.1) continue;

    results.push({
      document: doc,
      score: Number(combinedScore.toFixed(3)),
      keywordScore: Number(keywordScore.toFixed(3)),
      semanticScore: Number(semanticScore.toFixed(3)),
      matchedFields: Array.from(new Set(matchedFields)),
      snippet: buildSnippet(doc.extractedText, queryTerms),
    });
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, resultLimit);
}
