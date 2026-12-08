import fs from 'node:fs';
import JSZip from 'jszip';
import { PDFDocument, type PDFFont, rgb, StandardFonts } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import * as XLSX from 'xlsx';
import type { DataEntryBlock, DataEntryDocument, DataEntrySettings, DataEntryTable } from '../types.ts';

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_\u0980-\u09FF.-]/g, '_').replace(/\.[^/.]+$/, '');
}

/**
 * Generates a clean TXT export preserving reading order, headings, line breaks,
 * numbering, headers/footers, and readable ASCII table structures.
 */
export function generateTxtExport(doc: DataEntryDocument): string {
  const lines: string[] = [];
  const bar = '='.repeat(68);
  const subBar = '-'.repeat(68);

  lines.push(bar);
  lines.push('BK SCANAI · BK DATA ENTRY — DOCUMENT TRANSCRIPTION');
  lines.push(`Document: ${doc.filename} (${doc.detectedFormat})`);
  lines.push(`Language: ${doc.detectedLanguage.toUpperCase()} | Quality Score: ${(doc.qualityScore * 100).toFixed(1)}%`);
  lines.push(`Confidence: ${(doc.confidenceScore * 100).toFixed(1)}% | Status: ${doc.status.toUpperCase()}`);
  lines.push(`Engine: ${doc.ocrEngineUsed} | Generated: ${new Date().toISOString()}`);
  if (doc.layoutDifferences && doc.layoutDifferences.length > 0) {
    lines.push(`Layout Reconstruction Notes: ${doc.layoutDifferences.join('; ')}`);
  }
  lines.push(bar);
  lines.push('');

  doc.pages.forEach((page) => {
    lines.push(`[PAGE ${page.pageNumber} OF ${doc.pageCount}]`);
    if (page.headerText || doc.headerText) {
      lines.push(`[HEADER] ${page.headerText || doc.headerText}`);
    }
    lines.push(subBar);
    lines.push('');

    page.blocks.forEach((block) => {
      const text = block.manualCorrection ?? block.text;
      if (!text.trim()) return;

      switch (block.type) {
        case 'title':
          lines.push(text.toUpperCase());
          lines.push('='.repeat(Math.min(Math.max(text.length, 8), 68)));
          lines.push('');
          break;
        case 'heading':
          lines.push(`## ${text}`);
          lines.push('');
          break;
        case 'subheading':
          lines.push(`### ${text}`);
          lines.push('');
          break;
        case 'list_item':
          lines.push(`  • ${text}`);
          break;
        case 'form_field':
          lines.push(`[FIELD] ${text}`);
          break;
        case 'signature_stamp':
          lines.push(`[VERIFIED STAMP / SIGNATURE: ${text}]`);
          lines.push('');
          break;
        case 'footer':
          lines.push(`--- ${text} ---`);
          lines.push('');
          break;
        case 'paragraph':
        default:
          lines.push(text);
          lines.push('');
          break;
      }
    });

    if (page.tables && page.tables.length > 0) {
      page.tables.forEach((tbl, idx) => {
        lines.push('');
        lines.push(`[TABLE ${idx + 1}${tbl.title ? `: ${tbl.title}` : ''}]`);
        lines.push(formatAsciiTable(tbl));
        lines.push('');
      });
    }

    if (page.footerText || doc.footerText) {
      lines.push(`[FOOTER] ${page.footerText || doc.footerText}`);
    }
    lines.push('');
  });

  return lines.join('\n');
}

function formatAsciiTable(tbl: DataEntryTable): string {
  const allRows = [tbl.headers, ...tbl.rows];
  if (allRows.length === 0 || tbl.headers.length === 0) return '(Empty Table)';

  const colWidths = tbl.headers.map((_, colIdx) => {
    let max = 0;
    allRows.forEach((row) => {
      const cell = String(row[colIdx] ?? '');
      max = Math.max(max, cell.length);
    });
    return Math.min(Math.max(max, 6), 36);
  });

  const sep = '+' + colWidths.map((w) => '-'.repeat(w + 2)).join('+') + '+';
  const formatRow = (r: string[]) =>
    '| ' +
    colWidths
      .map((w, i) => {
        const val = String(r[i] ?? '').slice(0, w);
        return val.padEnd(w, ' ');
      })
      .join(' | ') +
    ' |';

  const out: string[] = [sep, formatRow(tbl.headers), sep.replace(/-/g, '=')];
  tbl.rows.forEach((row) => {
    out.push(formatRow(row));
  });
  out.push(sep);
  return out.join('\n');
}

/**
 * Generates structured, machine-readable JSON matching Requirement 6.B.
 */
export function generateJsonExport(doc: DataEntryDocument): string {
  const jsonOutput = {
    document_name: doc.filename,
    detected_format: doc.detectedFormat,
    language: doc.detectedLanguage,
    orientation: doc.orientation,
    total_pages: doc.pageCount,
    status: doc.status,
    confidence_score: Number((doc.confidenceScore * 100).toFixed(2)),
    quality_score: Number((doc.qualityScore * 100).toFixed(2)),
    quality_issues: doc.qualityIssues,
    enhancements_applied: doc.enhancementsApplied,
    ocr_engine: doc.ocrEngineUsed,
    header_text: doc.headerText || null,
    footer_text: doc.footerText || null,
    layout_differences: doc.layoutDifferences || [],
    correction_history: doc.correctionHistory || [],
    created_at: doc.createdAt,
    updated_at: doc.updatedAt,
    pages: doc.pages.map((p) => ({
      page_number: p.pageNumber,
      width: p.width,
      height: p.height,
      header_text: p.headerText || null,
      footer_text: p.footerText || null,
      blocks: p.blocks.map((b) => ({
        id: b.id,
        type: b.type,
        text: b.manualCorrection ?? b.text,
        original_ocr_text: b.originalOcrText,
        confidence: Number((b.confidence * 100).toFixed(2)),
        status: b.status,
        is_corrected: Boolean(b.isCorrected),
        bounding_box: b.boundingBox,
        uncertain_words: b.uncertainWords || [],
        font_style: b.fontStyle || {},
      })),
      tables: p.tables.map((t) => ({
        id: t.id,
        title: t.title || null,
        headers: t.headers,
        rows: t.rows,
        merged_cells: t.mergedCells || [],
        confidence: Number((t.confidence * 100).toFixed(2)),
        bounding_box: t.boundingBox || null,
      })),
    })),
  };

  return JSON.stringify(jsonOutput, null, 2);
}

/**
 * Generates an editable Microsoft Word .docx file using standard OpenXML,
 * preserving headings, bold/italic/alignment styles, headers/footers, and table borders/merges.
 */
export async function generateDocxExport(doc: DataEntryDocument): Promise<Buffer> {
  const zip = new JSZip();

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Nirmala UI"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:rPr>
      <w:b/>
      <w:color w:val="0F172A"/>
      <w:sz w:val="36"/>
      <w:szCs w:val="36"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:rPr>
      <w:b/>
      <w:color w:val="1E293B"/>
      <w:sz w:val="28"/>
      <w:szCs w:val="28"/>
    </w:rPr>
  </w:style>
</w:styles>`
  );

  const bodyXmlParts: string[] = [];

  bodyXmlParts.push(
    `<w:p><w:pPr><w:jc w:val="center"/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="8" w:color="2563EB"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="2563EB"/><w:sz w:val="24"/></w:rPr><w:t>BK ScanAI — BK Data Entry Transcript</w:t></w:r></w:p>`
  );
  bodyXmlParts.push(
    `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="18"/></w:rPr><w:t>Document: ${escapeXml(doc.filename)} | Lang: ${escapeXml(doc.detectedLanguage.toUpperCase())} | Confidence: ${(doc.confidenceScore * 100).toFixed(1)}%</w:t></w:r></w:p>`
  );
  bodyXmlParts.push(`<w:p><w:pPr><w:spacing w:after="200"/></w:pPr></w:p>`);

  doc.pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) {
      bodyXmlParts.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
    }

    if (page.headerText || doc.headerText) {
      bodyXmlParts.push(
        `<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="64748B"/><w:sz w:val="18"/></w:rPr><w:t>${escapeXml(page.headerText || doc.headerText || '')}</w:t></w:r></w:p>`
      );
    }

    bodyXmlParts.push(
      `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="475569"/><w:sz w:val="20"/></w:rPr><w:t>Page ${page.pageNumber} of ${doc.pageCount}</w:t></w:r></w:p>`
    );

    page.blocks.forEach((block: DataEntryBlock) => {
      const text = block.manualCorrection ?? block.text;
      if (!text.trim()) return;

      const escaped = escapeXml(text);
      const jc = block.fontStyle?.alignment || (block.type === 'title' ? 'center' : 'left');
      const jcVal = jc === 'justify' ? 'both' : jc;
      const runPrParts: string[] = [];
      if (block.fontStyle?.bold || block.type === 'title' || block.type === 'heading' || block.type === 'subheading') {
        runPrParts.push('<w:b/>');
      }
      if (block.fontStyle?.italic || block.type === 'signature_stamp') {
        runPrParts.push('<w:i/>');
      }

      if (block.type === 'title') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:jc w:val="${jcVal}"/><w:spacing w:before="200" w:after="140"/></w:pPr><w:r><w:rPr>${runPrParts.join('')}<w:sz w:val="34"/></w:rPr><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`
        );
      } else if (block.type === 'heading') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:pStyle w:val="Heading2"/><w:jc w:val="${jcVal}"/><w:spacing w:before="160" w:after="90"/></w:pPr><w:r><w:rPr>${runPrParts.join('')}<w:sz w:val="26"/><w:color w:val="1E3A8A"/></w:rPr><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`
        );
      } else if (block.type === 'subheading') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:jc w:val="${jcVal}"/><w:spacing w:before="120" w:after="70"/></w:pPr><w:r><w:rPr>${runPrParts.join('')}<w:sz w:val="22"/><w:color w:val="334155"/></w:rPr><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`
        );
      } else if (block.type === 'list_item') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:ind w:left="360"/><w:spacing w:after="60"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>• </w:t></w:r><w:r><w:rPr>${runPrParts.join('')}</w:rPr><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`
        );
      } else if (block.type === 'form_field') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:jc w:val="${jcVal}"/><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="1D4ED8"/></w:rPr><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`
        );
      } else if (block.type === 'signature_stamp') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="10B981"/></w:pBdr><w:spacing w:before="100" w:after="100"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="047857"/></w:rPr><w:t xml:space="preserve">[Verified Element: ${escaped}]</w:t></w:r></w:p>`
        );
      } else {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:jc w:val="${jcVal}"/><w:spacing w:after="110"/></w:pPr><w:r><w:rPr>${runPrParts.join('')}</w:rPr><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`
        );
      }
    });

    if (page.tables && page.tables.length > 0) {
      page.tables.forEach((tbl) => {
        if (tbl.title) {
          bodyXmlParts.push(
            `<w:p><w:pPr><w:spacing w:before="120" w:after="60"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="0F172A"/></w:rPr><w:t>${escapeXml(tbl.title)}</w:t></w:r></w:p>`
          );
        }
        bodyXmlParts.push(renderOpenXmlTable(tbl));
      });
    }

    if (page.footerText || doc.footerText) {
      bodyXmlParts.push(
        `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="64748B"/><w:sz w:val="18"/></w:rPr><w:t>${escapeXml(page.footerText || doc.footerText || '')}</w:t></w:r></w:p>`
      );
    }
  });

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyXmlParts.join('\n')}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  zip.file('word/document.xml', documentXml);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderOpenXmlTable(tbl: DataEntryTable): string {
  const trParts: string[] = [];
  const mergeMap = new Map<string, { colSpan?: number; vMerge?: 'restart' | 'continue' }>();
  (tbl.mergedCells || []).forEach((m) => {
    for (let r = 0; r < m.rowSpan; r++) {
      for (let c = 0; c < m.colSpan; c++) {
        const key = `${m.row + r}:${m.col + c}`;
        if (r === 0 && c === 0) {
          mergeMap.set(key, {
            colSpan: m.colSpan > 1 ? m.colSpan : undefined,
            vMerge: m.rowSpan > 1 ? 'restart' : undefined,
          });
        } else if (c === 0) {
          mergeMap.set(key, {
            colSpan: m.colSpan > 1 ? m.colSpan : undefined,
            vMerge: 'continue',
          });
        } else {
          mergeMap.set(key, { colSpan: 0 });
        }
      }
    }
  });

  if (tbl.headers && tbl.headers.length > 0) {
    const thCells = tbl.headers.map(
      (h) => `<w:tc>
        <w:tcPr>
          <w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>
          <w:tcMar><w:top w:w="120"/><w:bottom w:w="120"/><w:left w:w="140"/><w:right w:w="140"/></w:tcMar>
        </w:tcPr>
        <w:p><w:r><w:rPr><w:b/><w:color w:val="0F172A"/></w:rPr><w:t xml:space="preserve">${escapeXml(h)}</w:t></w:r></w:p>
      </w:tc>`
    );
    trParts.push(`<w:tr><w:trPr><w:tblHeader/></w:trPr>${thCells.join('')}</w:tr>`);
  }

  tbl.rows.forEach((row, rIdx) => {
    const tdCells: string[] = [];
    row.forEach((cell, cIdx) => {
      const m = mergeMap.get(`${rIdx + 1}:${cIdx}`);
      if (m && m.colSpan === 0) return;
      const spanXml = m?.colSpan && m.colSpan > 1 ? `<w:gridSpan w:val="${m.colSpan}"/>` : '';
      const vMergeXml =
        m?.vMerge === 'restart'
          ? '<w:vMerge w:val="restart"/>'
          : m?.vMerge === 'continue'
            ? '<w:vMerge/>'
            : '';
      tdCells.push(`<w:tc>
        <w:tcPr>
          ${spanXml}${vMergeXml}
          <w:tcMar><w:top w:w="100"/><w:bottom w:w="100"/><w:left w:w="140"/><w:right w:w="140"/></w:tcMar>
        </w:tcPr>
        <w:p><w:r><w:t xml:space="preserve">${escapeXml(m?.vMerge === 'continue' ? '' : cell)}</w:t></w:r></w:p>
      </w:tc>`);
    });
    trParts.push(`<w:tr>${tdCells.join('')}</w:tr>`);
  });

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="5000" w:type="pct"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
      </w:tblBorders>
    </w:tblPr>
    ${trParts.join('')}
  </w:tbl>
  <w:p><w:pPr><w:spacing w:after="160"/></w:pPr></w:p>`;
}

function coerceSpreadsheetValue(raw: string): string | number {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  // Preserve plain integer or decimal numbers cleanly
  if (/^-?\d{1,3}(?:,\d{3})*(?:\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed.replace(/,/g, ''));
    if (Number.isFinite(n)) return n;
  }
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  return trimmed;
}

/**
 * Generates an Excel spreadsheet (.xlsx) with tables, numeric coercion, column widths,
 * merged cells, and full document overview.
 */
export function generateXlsxExport(doc: DataEntryDocument): Buffer {
  const wb = XLSX.utils.book_new();

  const summaryData: Array<Array<string | number>> = [
    ['BK Data Entry — Export Summary'],
    ['Filename', doc.filename],
    ['Format', doc.detectedFormat],
    ['Detected Language', doc.detectedLanguage],
    ['Confidence Score', `${(doc.confidenceScore * 100).toFixed(1)}%`],
    ['Total Pages', doc.pageCount],
    ['Status', doc.status],
    ['Quality Score', `${(doc.qualityScore * 100).toFixed(1)}%`],
    ['OCR Engine', doc.ocrEngineUsed],
    ['Created At', doc.createdAt],
    [],
    ['Page #', 'Block Type', 'Transcribed Text', 'Confidence %', 'Status', 'Is Corrected'],
  ];

  doc.pages.forEach((page) => {
    page.blocks.forEach((b) => {
      summaryData.push([
        page.pageNumber,
        b.type,
        b.manualCorrection ?? b.text,
        Number((b.confidence * 100).toFixed(1)),
        b.status,
        b.isCorrected ? 'Yes' : 'No',
      ]);
    });
  });

  const summaryWs = XLSX.utils.aoa_to_sheet(summaryData);
  summaryWs['!cols'] = [{ wch: 14 }, { wch: 18 }, { wch: 56 }, { wch: 14 }, { wch: 22 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Document_Overview');

  let tableCount = 0;
  doc.pages.forEach((page) => {
    page.tables.forEach((tbl) => {
      tableCount += 1;
      const sheetName = `Table_${tableCount}_P${page.pageNumber}`.slice(0, 31);
      const tableData: Array<Array<string | number>> = [
        [tbl.title || `Table ${tableCount} (Page ${page.pageNumber})`],
        tbl.headers,
        ...tbl.rows.map((r) => r.map(coerceSpreadsheetValue)),
      ];
      const tableWs = XLSX.utils.aoa_to_sheet(tableData);

      // Compute clean column widths
      const colWidths = tbl.headers.map((h, cIdx) => {
        let max = Math.max(String(h).length, 10);
        tbl.rows.forEach((r) => {
          max = Math.max(max, String(r[cIdx] ?? '').length);
        });
        return { wch: Math.min(max + 4, 48) };
      });
      tableWs['!cols'] = colWidths;

      if (tbl.mergedCells && tbl.mergedCells.length > 0) {
        tableWs['!merges'] = tbl.mergedCells.map((m) => ({
          s: { r: m.row + 1, c: m.col },
          e: { r: m.row + m.rowSpan, c: m.col + m.colSpan - 1 },
        }));
      }

      XLSX.utils.book_append_sheet(wb, tableWs, sheetName);
    });
  });

  if (doc.correctionHistory && doc.correctionHistory.length > 0) {
    const corrRows: Array<Array<string | number>> = [
      ['Timestamp', 'Target Type', 'Target ID', 'Previous Text', 'Corrected Text', 'Operator'],
      ...doc.correctionHistory.map((c) => [
        c.timestamp,
        c.targetType,
        c.targetId,
        c.previousText,
        c.correctedText,
        c.actorUid || 'operator',
      ]),
    ];
    const corrWs = XLSX.utils.aoa_to_sheet(corrRows);
    corrWs['!cols'] = [{ wch: 24 }, { wch: 14 }, { wch: 18 }, { wch: 32 }, { wch: 32 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, corrWs, 'Correction_History');
  }

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
}

// ==========================================
// Unicode-Safe Searchable PDF Font Pipeline
// ==========================================

interface PdfFontSet {
  latinRegular: PDFFont;
  latinBold: PDFFont;
  latinItalic: PDFFont;
  bengaliRegular: PDFFont;
  bengaliBold: PDFFont;
  arabicRegular: PDFFont;
  hindiRegular: PDFFont;
}

const FONT_PATHS = {
  latinRegular: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
  latinBold: '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
  latinItalic: '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf',
  bengaliRegular: '/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf',
  bengaliBold: '/usr/share/fonts/truetype/noto/NotoSansBengali-Bold.ttf',
  arabicRegular: '/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf',
  hindiRegular: '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf',
};

async function loadPdfFonts(pdfDoc: PDFDocument): Promise<PdfFontSet> {
  pdfDoc.registerFontkit(fontkit);
  const stdRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const stdBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const stdItalic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  const tryEmbed = async (filePath: string, fallback: PDFFont): Promise<PDFFont> => {
    try {
      if (fs.existsSync(filePath)) {
        const bytes = fs.readFileSync(filePath);
        return await pdfDoc.embedFont(bytes, { subset: true });
      }
    } catch {
      // fallback safely
    }
    return fallback;
  };

  const latinRegular = await tryEmbed(FONT_PATHS.latinRegular, stdRegular);
  const latinBold = await tryEmbed(FONT_PATHS.latinBold, stdBold);
  const latinItalic = await tryEmbed(FONT_PATHS.latinItalic, stdItalic);
  const bengaliRegular = await tryEmbed(FONT_PATHS.bengaliRegular, latinRegular);
  const bengaliBold = await tryEmbed(FONT_PATHS.bengaliBold, bengaliRegular);
  const arabicRegular = await tryEmbed(FONT_PATHS.arabicRegular, latinRegular);
  const hindiRegular = await tryEmbed(FONT_PATHS.hindiRegular, latinRegular);

  return {
    latinRegular,
    latinBold,
    latinItalic,
    bengaliRegular,
    bengaliBold,
    arabicRegular,
    hindiRegular,
  };
}

function pickFontForChar(ch: string, fonts: PdfFontSet, bold: boolean, italic: boolean): PDFFont {
  const code = ch.charCodeAt(0);
  if (code >= 0x0980 && code <= 0x09ff) {
    return bold ? fonts.bengaliBold : fonts.bengaliRegular;
  }
  if (code >= 0x0600 && code <= 0x06ff) {
    return fonts.arabicRegular;
  }
  if (code >= 0x0900 && code <= 0x097f) {
    return fonts.hindiRegular;
  }
  if (bold) return fonts.latinBold;
  if (italic) return fonts.latinItalic;
  return fonts.latinRegular;
}

function segmentTextByFont(
  text: string,
  fonts: PdfFontSet,
  bold: boolean,
  italic: boolean
): Array<{ text: string; font: PDFFont }> {
  const segments: Array<{ text: string; font: PDFFont }> = [];
  for (const ch of text) {
    const f = pickFontForChar(ch, fonts, bold, italic);
    const last = segments[segments.length - 1];
    if (last && last.font === f) {
      last.text += ch;
    } else {
      segments.push({ text: ch, font: f });
    }
  }
  return segments;
}

function safeWidthOfSegment(segText: string, font: PDFFont, size: number): number {
  try {
    return font.widthOfTextAtSize(segText, size);
  } catch {
    // Strip unencodable chars one-by-one if a rare symbol lacks glyph
    let w = 0;
    for (const ch of segText) {
      try {
        w += font.widthOfTextAtSize(ch, size);
      } catch {
        w += size * 0.5;
      }
    }
    return w;
  }
}

function measureMixedWidth(text: string, size: number, fonts: PdfFontSet, bold: boolean, italic: boolean): number {
  const segs = segmentTextByFont(text, fonts, bold, italic);
  return segs.reduce((sum, s) => sum + safeWidthOfSegment(s.text, s.font, size), 0);
}

function drawMixedLine(
  page: ReturnType<PDFDocument['addPage']>,
  text: string,
  x: number,
  y: number,
  size: number,
  color: ReturnType<typeof rgb>,
  fonts: PdfFontSet,
  bold = false,
  italic = false
): void {
  const segs = segmentTextByFont(text, fonts, bold, italic);
  let cursorX = x;
  for (const seg of segs) {
    try {
      page.drawText(seg.text, { x: cursorX, y, size, font: seg.font, color });
      cursorX += safeWidthOfSegment(seg.text, seg.font, size);
    } catch {
      // Fallback per character so rare symbols never crash PDF export
      for (const ch of seg.text) {
        try {
          page.drawText(ch, { x: cursorX, y, size, font: seg.font, color });
          cursorX += safeWidthOfSegment(ch, seg.font, size);
        } catch {
          try {
            page.drawText('?', { x: cursorX, y, size, font: fonts.latinRegular, color });
            cursorX += size * 0.5;
          } catch {
            // skip
          }
        }
      }
    }
  }
}

/**
 * Generates a Searchable PDF document containing reconstructed layout,
 * Unicode multilingual text (English, Bengali, Arabic, Hindi), headings, and tables.
 */
export async function generatePdfExport(doc: DataEntryDocument): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const fonts = await loadPdfFonts(pdfDoc);

  const PAGE_WIDTH = 595.28; // A4 pt
  const PAGE_HEIGHT = 841.89; // A4 pt
  const MARGIN = 42;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = PAGE_HEIGHT - MARGIN;

  const drawFooter = (p: ReturnType<PDFDocument['addPage']>, pageIdxLabel: string) => {
    drawMixedLine(
      p,
      `BK Data Entry — ${doc.filename.slice(0, 48)} | ${pageIdxLabel}`,
      MARGIN,
      20,
      8,
      rgb(0.4, 0.45, 0.5),
      fonts
    );
  };

  let pdfPageNum = 1;
  const checkPageBreak = (neededHeight: number) => {
    if (cursorY - neededHeight < MARGIN + 30) {
      drawFooter(page, `Sheet ${pdfPageNum}`);
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      pdfPageNum += 1;
      cursorY = PAGE_HEIGHT - MARGIN;
    }
  };

  page.drawRectangle({
    x: MARGIN,
    y: cursorY - 42,
    width: CONTENT_WIDTH,
    height: 42,
    color: rgb(0.06, 0.1, 0.2),
  });

  drawMixedLine(
    page,
    'BK SCANAI — BK DATA ENTRY TRANSCRIPTION',
    MARGIN + 12,
    cursorY - 20,
    11,
    rgb(0.2, 0.7, 1),
    fonts,
    true
  );

  drawMixedLine(
    page,
    `Doc: ${doc.filename.slice(0, 40)} | Confidence: ${(doc.confidenceScore * 100).toFixed(1)}% | Lang: ${doc.detectedLanguage.toUpperCase()}`,
    MARGIN + 12,
    cursorY - 34,
    8,
    rgb(0.85, 0.9, 0.95),
    fonts
  );

  cursorY -= 58;

  for (const docPage of doc.pages) {
    checkPageBreak(34);

    drawMixedLine(
      page,
      `PAGE ${docPage.pageNumber} OF ${doc.pageCount}`,
      MARGIN,
      cursorY,
      9,
      rgb(0.15, 0.35, 0.75),
      fonts,
      true
    );
    cursorY -= 14;

    page.drawLine({
      start: { x: MARGIN, y: cursorY },
      end: { x: PAGE_WIDTH - MARGIN, y: cursorY },
      thickness: 0.75,
      color: rgb(0.8, 0.85, 0.9),
    });
    cursorY -= 12;

    for (const block of docPage.blocks) {
      const text = (block.manualCorrection ?? block.text).trim();
      if (!text) continue;

      let fontSize = 10;
      let bold = Boolean(block.fontStyle?.bold);
      const italic = Boolean(block.fontStyle?.italic);
      let color = rgb(0.1, 0.12, 0.15);

      if (block.type === 'title') {
        fontSize = 14.5;
        bold = true;
        color = rgb(0.05, 0.1, 0.2);
      } else if (block.type === 'heading') {
        fontSize = 12;
        bold = true;
        color = rgb(0.1, 0.2, 0.4);
      } else if (block.type === 'subheading') {
        fontSize = 10.5;
        bold = true;
        color = rgb(0.2, 0.25, 0.3);
      } else if (block.type === 'signature_stamp') {
        fontSize = 9;
        color = rgb(0.05, 0.5, 0.3);
      }

      const words = text.split(/\s+/);
      let line = '';
      const wrappedLines: string[] = [];

      for (const word of words) {
        const testLine = line ? `${line} ${word}` : word;
        const testWidth = measureMixedWidth(testLine, fontSize, fonts, bold, italic);
        if (testWidth > CONTENT_WIDTH && line) {
          wrappedLines.push(line);
          line = word;
        } else {
          line = testLine;
        }
      }
      if (line) wrappedLines.push(line);

      const neededHeight = wrappedLines.length * (fontSize + 4) + 6;
      checkPageBreak(neededHeight);

      for (const l of wrappedLines) {
        let drawX = MARGIN;
        if (block.fontStyle?.alignment === 'center') {
          const lw = measureMixedWidth(l, fontSize, fonts, bold, italic);
          drawX = MARGIN + Math.max(0, (CONTENT_WIDTH - lw) / 2);
        } else if (block.fontStyle?.alignment === 'right') {
          const lw = measureMixedWidth(l, fontSize, fonts, bold, italic);
          drawX = MARGIN + Math.max(0, CONTENT_WIDTH - lw);
        }
        drawMixedLine(page, l, drawX, cursorY, fontSize, color, fonts, bold, italic);
        cursorY -= fontSize + 4;
      }
      cursorY -= 4;
    }

    if (docPage.tables && docPage.tables.length > 0) {
      for (const tbl of docPage.tables) {
        checkPageBreak(60);
        if (tbl.title) {
          drawMixedLine(
            page,
            `Table: ${tbl.title}`,
            MARGIN,
            cursorY,
            10,
            rgb(0.1, 0.2, 0.35),
            fonts,
            true
          );
          cursorY -= 14;
        }

        const colCount = Math.max(tbl.headers.length, 1);
        const colWidth = CONTENT_WIDTH / colCount;
        const rowHeight = 18;

        checkPageBreak(rowHeight + 4);
        page.drawRectangle({
          x: MARGIN,
          y: cursorY - rowHeight + 4,
          width: CONTENT_WIDTH,
          height: rowHeight,
          color: rgb(0.93, 0.95, 0.98),
        });

        tbl.headers.forEach((h, cIdx) => {
          const maxChars = Math.max(4, Math.floor(colWidth / 5.5));
          const truncated = String(h ?? '').slice(0, maxChars);
          drawMixedLine(
            page,
            truncated,
            MARGIN + cIdx * colWidth + 4,
            cursorY - 10,
            8,
            rgb(0.1, 0.15, 0.2),
            fonts,
            true
          );
        });
        cursorY -= rowHeight;

        for (const row of tbl.rows) {
          checkPageBreak(rowHeight);
          row.forEach((cell, cIdx) => {
            const maxChars = Math.max(4, Math.floor(colWidth / 5.5));
            const truncated = String(cell ?? '').slice(0, maxChars);
            drawMixedLine(
              page,
              truncated,
              MARGIN + cIdx * colWidth + 4,
              cursorY - 10,
              8,
              rgb(0.15, 0.2, 0.25),
              fonts
            );
          });

          page.drawLine({
            start: { x: MARGIN, y: cursorY - rowHeight + 4 },
            end: { x: PAGE_WIDTH - MARGIN, y: cursorY - rowHeight + 4 },
            thickness: 0.5,
            color: rgb(0.88, 0.9, 0.93),
          });
          cursorY -= rowHeight;
        }
        cursorY -= 10;
      }
    }

    cursorY -= 14;
  }

  drawFooter(page, `Sheet ${pdfPageNum}`);
  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

/**
 * Bundles all enabled output formats (TXT, JSON, DOCX, XLSX, PDF) into a single ZIP archive.
 */
export async function generateZipExport(
  doc: DataEntryDocument,
  enabledFormats?: DataEntrySettings['enabledExportFormats']
): Promise<Buffer> {
  const zip = new JSZip();
  const safeName = sanitizeFilename(doc.filename);

  const allow = (fmt: keyof DataEntrySettings['enabledExportFormats']) =>
    enabledFormats ? enabledFormats[fmt] !== false : true;

  if (allow('txt')) zip.file(`${safeName}.txt`, generateTxtExport(doc));
  if (allow('json')) zip.file(`${safeName}.json`, generateJsonExport(doc));
  if (allow('docx')) zip.file(`${safeName}.docx`, await generateDocxExport(doc));
  if (allow('xlsx')) zip.file(`${safeName}.xlsx`, generateXlsxExport(doc));
  if (allow('pdf')) zip.file(`${safeName}.pdf`, await generatePdfExport(doc));

  const readme = `BK SCANAI · BK DATA ENTRY — EXPORT BUNDLE
===================================================
Document: ${doc.filename}
Format: ${doc.detectedFormat}
Status: ${doc.status}
Overall Confidence: ${(doc.confidenceScore * 100).toFixed(1)}%
Quality Score: ${(doc.qualityScore * 100).toFixed(1)}%
Language Detected: ${doc.detectedLanguage}
OCR Engine: ${doc.ocrEngineUsed}
Exported At: ${new Date().toISOString()}

Included Formats:
- ${safeName}.txt   — Clean layout-preserving text and ASCII tables
- ${safeName}.json  — Machine-readable structure with bounding boxes and confidence
- ${safeName}.docx  — Microsoft Word document with headings, tables and styles
- ${safeName}.xlsx  — Microsoft Excel workbook with extracted tabular sheets
- ${safeName}.pdf   — Searchable Unicode PDF with reconstructed layout

Support: support@bkscanai.com
`;
  zip.file('README.txt', readme);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
