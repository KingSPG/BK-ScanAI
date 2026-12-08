import JSZip from 'jszip';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as XLSX from 'xlsx';
import type { DataEntryBlock, DataEntryDocument, DataEntryTable } from '../types.ts';

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_\u0980-\u09FF.-]/g, '_').replace(/\.[^/.]+$/, '');
}

/**
 * Generates a clean TXT export preserving reading order, headings, line breaks,
 * numbering, and readable ASCII table structures.
 */
export function generateTxtExport(doc: DataEntryDocument): string {
  const lines: string[] = [];
  const bar = '='.repeat(64);
  const subBar = '-'.repeat(64);

  lines.push(bar);
  lines.push(`BK SCANAI DATA ENTRY OPERATOR — DOCUMENT TRANSCRIPTION`);
  lines.push(`Document: ${doc.filename}`);
  lines.push(`Language: ${doc.detectedLanguage.toUpperCase()} | Quality Score: ${(doc.qualityScore * 100).toFixed(1)}%`);
  lines.push(`Confidence: ${(doc.confidenceScore * 100).toFixed(1)}% | Status: ${doc.status.toUpperCase()}`);
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push(bar);
  lines.push('');

  doc.pages.forEach((page) => {
    lines.push(`[PAGE ${page.pageNumber} OF ${doc.pageCount}]`);
    lines.push(subBar);
    lines.push('');

    page.blocks.forEach((block) => {
      const text = block.manualCorrection || block.text;
      if (!text.trim()) return;

      switch (block.type) {
        case 'title':
          lines.push(text.toUpperCase());
          lines.push('='.repeat(Math.min(text.length, 64)));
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
          lines.push(` • ${text}`);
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
      const cell = String(row[colIdx] || '');
      max = Math.max(max, cell.length);
    });
    return Math.min(Math.max(max, 6), 36);
  });

  const sep = '+' + colWidths.map((w) => '-'.repeat(w + 2)).join('+') + '+';
  const formatRow = (r: string[]) =>
    '| ' +
    colWidths
      .map((w, i) => {
        const val = String(r[i] || '').slice(0, w);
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
    language: doc.detectedLanguage,
    total_pages: doc.pageCount,
    status: doc.status,
    confidence_score: Number((doc.confidenceScore * 100).toFixed(2)),
    quality_score: Number((doc.qualityScore * 100).toFixed(2)),
    enhancements_applied: doc.enhancementsApplied,
    ocr_engine: doc.ocrEngineUsed,
    created_at: doc.createdAt,
    updated_at: doc.updatedAt,
    pages: doc.pages.map((p) => ({
      page_number: p.pageNumber,
      width: p.width,
      height: p.height,
      blocks: p.blocks.map((b) => ({
        id: b.id,
        type: b.type,
        text: b.manualCorrection || b.text,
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
        confidence: Number((t.confidence * 100).toFixed(2)),
        bounding_box: t.boundingBox || null,
      })),
    })),
  };

  return JSON.stringify(jsonOutput, null, 2);
}

/**
 * Generates an editable Microsoft Word .docx file using standard OpenXML.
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
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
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

  // Build document body paragraphs & tables
  const bodyXmlParts: string[] = [];

  // Header banner paragraph
  bodyXmlParts.push(
    `<w:p><w:pPr><w:jc w:val="center"/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="8" w:color="2563EB"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="2563EB"/><w:sz w:val="24"/></w:rPr><w:t>BK ScanAI — Data Entry Operator Transcript</w:t></w:r></w:p>`
  );
  bodyXmlParts.push(
    `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="18"/></w:rPr><w:t>Document: ${escapeXml(doc.filename)} | Confidence: ${(doc.confidenceScore * 100).toFixed(1)}%</w:t></w:r></w:p>`
  );
  bodyXmlParts.push(`<w:p><w:pPr><w:spacing w:after="240"/></w:pPr></w:p>`);

  doc.pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) {
      bodyXmlParts.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
    }

    bodyXmlParts.push(
      `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="475569"/><w:sz w:val="20"/></w:rPr><w:t>Page ${page.pageNumber}</w:t></w:r></w:p>`
    );

    page.blocks.forEach((block) => {
      const text = block.manualCorrection || block.text;
      if (!text.trim()) return;

      const escaped = escapeXml(text);
      if (block.type === 'title') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:jc w:val="center"/><w:spacing w:before="200" w:after="160"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="34"/></w:rPr><w:t>${escaped}</w:t></w:r></w:p>`
        );
      } else if (block.type === 'heading') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:pStyle w:val="Heading2"/><w:spacing w:before="160" w:after="100"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="1E3A8A"/></w:rPr><w:t>${escaped}</w:t></w:r></w:p>`
        );
      } else if (block.type === 'subheading') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:spacing w:before="120" w:after="80"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="334155"/></w:rPr><w:t>${escaped}</w:t></w:r></w:p>`
        );
      } else if (block.type === 'list_item') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:ind w:left="360"/><w:spacing w:after="60"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>• </w:t></w:r><w:r><w:t>${escaped}</w:t></w:r></w:p>`
        );
      } else if (block.type === 'form_field') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="1D4ED8"/></w:rPr><w:t>${escaped}</w:t></w:r></w:p>`
        );
      } else if (block.type === 'signature_stamp') {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="10B981"/></w:pBdr><w:spacing w:before="100" w:after="100"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="047857"/></w:rPr><w:t>[Verified Element: ${escaped}]</w:t></w:r></w:p>`
        );
      } else {
        bodyXmlParts.push(
          `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`
        );
      }
    });

    if (page.tables && page.tables.length > 0) {
      page.tables.forEach((tbl) => {
        bodyXmlParts.push(renderOpenXmlTable(tbl));
      });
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
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function renderOpenXmlTable(tbl: DataEntryTable): string {
  const trParts: string[] = [];

  // Table header row
  if (tbl.headers && tbl.headers.length > 0) {
    const thCells = tbl.headers.map(
      (h) => `<w:tc>
        <w:tcPr>
          <w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>
          <w:tcMar><w:top w:w="120"/><w:bottom w:w="120"/><w:left w:w="140"/><w:right w:w="140"/></w:tcMar>
        </w:tcPr>
        <w:p><w:r><w:rPr><w:b/><w:color w:val="0F172A"/></w:rPr><w:t>${escapeXml(h)}</w:t></w:r></w:p>
      </w:tc>`
    );
    trParts.push(`<w:tr><w:trPr><w:tblHeader/></w:trPr>${thCells.join('')}</w:tr>`);
  }

  // Table data rows
  tbl.rows.forEach((row) => {
    const tdCells = row.map(
      (cell) => `<w:tc>
        <w:tcPr>
          <w:tcMar><w:top w:w="100"/><w:bottom w:w="100"/><w:left w:w="140"/><w:right w:w="140"/></w:tcMar>
        </w:tcPr>
        <w:p><w:r><w:t>${escapeXml(cell)}</w:t></w:r></w:p>
      </w:tc>`
    );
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

/**
 * Generates an Excel spreadsheet (.xlsx) with tables and text blocks.
 */
export function generateXlsxExport(doc: DataEntryDocument): Buffer {
  const wb = XLSX.utils.book_new();

  // Document Summary Sheet
  const summaryData = [
    ['BK ScanAI Data Entry Operator — Export Summary'],
    ['Filename', doc.filename],
    ['Detected Language', doc.detectedLanguage],
    ['Confidence Score', `${(doc.confidenceScore * 100).toFixed(1)}%`],
    ['Total Pages', doc.pageCount],
    ['Status', doc.status],
    ['Quality Score', `${(doc.qualityScore * 100).toFixed(1)}%`],
    ['Created At', doc.createdAt],
    [],
    ['Page #', 'Block Type', 'Transcribed Text', 'Confidence %', 'Status', 'Is Corrected'],
  ];

  doc.pages.forEach((page) => {
    page.blocks.forEach((b) => {
      summaryData.push([
        page.pageNumber,
        b.type,
        b.manualCorrection || b.text,
        `${(b.confidence * 100).toFixed(1)}%`,
        b.status,
        b.isCorrected ? 'Yes' : 'No',
      ]);
    });
  });

  const summaryWs = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Document_Overview');

  // Add individual sheets for detected tables
  let tableCount = 0;
  doc.pages.forEach((page) => {
    page.tables.forEach((tbl) => {
      tableCount += 1;
      const sheetName = `Table_${tableCount}_P${page.pageNumber}`.slice(0, 31);
      const tableData = [
        [tbl.title || `Table ${tableCount} (Page ${page.pageNumber})`],
        tbl.headers,
        ...tbl.rows,
      ];
      const tableWs = XLSX.utils.aoa_to_sheet(tableData);
      XLSX.utils.book_append_sheet(wb, tableWs, sheetName);
    });
  });

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
}

/**
 * Generates a Searchable PDF document containing reconstructed layout,
 * digital text, headings, and tables using pdf-lib.
 */
export async function generatePdfExport(doc: DataEntryDocument): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const PAGE_WIDTH = 595.28; // A4 standard pt
  const PAGE_HEIGHT = 841.89; // A4 standard pt
  const MARGIN = 42;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = PAGE_HEIGHT - MARGIN;

  const checkPageBreak = (neededHeight: number) => {
    if (cursorY - neededHeight < MARGIN + 30) {
      // Add page footer
      page.drawText(`BK ScanAI Data Entry Operator — ${doc.filename}`, {
        x: MARGIN,
        y: 20,
        size: 8,
        font: fontRegular,
        color: rgb(0.4, 0.45, 0.5),
      });
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      cursorY = PAGE_HEIGHT - MARGIN;
    }
  };

  // Header Box
  page.drawRectangle({
    x: MARGIN,
    y: cursorY - 42,
    width: CONTENT_WIDTH,
    height: 42,
    color: rgb(0.06, 0.1, 0.2),
  });

  page.drawText('BK SCANAI — DATA ENTRY OPERATOR TRANSCRIPTION', {
    x: MARGIN + 12,
    y: cursorY - 20,
    size: 11,
    font: fontBold,
    color: rgb(0.2, 0.7, 1),
  });

  page.drawText(
    `Doc: ${doc.filename.slice(0, 40)} | Confidence: ${(doc.confidenceScore * 100).toFixed(1)}% | Lang: ${doc.detectedLanguage.toUpperCase()}`,
    {
      x: MARGIN + 12,
      y: cursorY - 34,
      size: 8,
      font: fontRegular,
      color: rgb(0.85, 0.9, 0.95),
    }
  );

  cursorY -= 58;

  for (const docPage of doc.pages) {
    checkPageBreak(30);

    // Page banner
    page.drawText(`PAGE ${docPage.pageNumber} OF ${doc.pageCount}`, {
      x: MARGIN,
      y: cursorY,
      size: 9,
      font: fontBold,
      color: rgb(0.15, 0.35, 0.75),
    });
    cursorY -= 14;

    page.drawLine({
      start: { x: MARGIN, y: cursorY },
      end: { x: PAGE_WIDTH - MARGIN, y: cursorY },
      thickness: 0.75,
      color: rgb(0.8, 0.85, 0.9),
    });
    cursorY -= 12;

    for (const block of docPage.blocks) {
      const text = block.manualCorrection || block.text;
      if (!text.trim()) continue;

      let fontSize = 10;
      let font = fontRegular;
      let color = rgb(0.1, 0.12, 0.15);

      if (block.type === 'title') {
        fontSize = 15;
        font = fontBold;
        color = rgb(0.05, 0.1, 0.2);
      } else if (block.type === 'heading') {
        fontSize = 12;
        font = fontBold;
        color = rgb(0.1, 0.2, 0.4);
      } else if (block.type === 'subheading') {
        fontSize = 10.5;
        font = fontBold;
        color = rgb(0.2, 0.25, 0.3);
      } else if (block.type === 'signature_stamp') {
        fontSize = 9;
        color = rgb(0.05, 0.5, 0.3);
      }

      // Word wrapping
      const words = text.split(/\s+/);
      let line = '';
      const lines: string[] = [];

      for (const word of words) {
        const testLine = line ? `${line} ${word}` : word;
        const testWidth = font.widthOfTextAtSize(testLine, fontSize);
        if (testWidth > CONTENT_WIDTH && line) {
          lines.push(line);
          line = word;
        } else {
          line = testLine;
        }
      }
      if (line) lines.push(line);

      const neededHeight = lines.length * (fontSize + 4) + 6;
      checkPageBreak(neededHeight);

      for (const l of lines) {
        page.drawText(l, {
          x: MARGIN,
          y: cursorY,
          size: fontSize,
          font,
          color,
        });
        cursorY -= fontSize + 4;
      }
      cursorY -= 4;
    }

    // Draw tables if present
    if (docPage.tables && docPage.tables.length > 0) {
      for (const tbl of docPage.tables) {
        checkPageBreak(60);
        if (tbl.title) {
          page.drawText(`Table: ${tbl.title}`, {
            x: MARGIN,
            y: cursorY,
            size: 10,
            font: fontBold,
            color: rgb(0.1, 0.2, 0.35),
          });
          cursorY -= 14;
        }

        const colCount = Math.max(tbl.headers.length, 1);
        const colWidth = CONTENT_WIDTH / colCount;
        const rowHeight = 18;

        // Draw header row
        checkPageBreak(rowHeight + 4);
        page.drawRectangle({
          x: MARGIN,
          y: cursorY - rowHeight + 4,
          width: CONTENT_WIDTH,
          height: rowHeight,
          color: rgb(0.93, 0.95, 0.98),
        });

        tbl.headers.forEach((h, cIdx) => {
          const truncated = String(h).slice(0, Math.floor(colWidth / 6.5));
          page.drawText(truncated, {
            x: MARGIN + cIdx * colWidth + 4,
            y: cursorY - 10,
            size: 8,
            font: fontBold,
            color: rgb(0.1, 0.15, 0.2),
          });
        });
        cursorY -= rowHeight;

        // Draw data rows
        for (const row of tbl.rows) {
          checkPageBreak(rowHeight);
          row.forEach((cell, cIdx) => {
            const truncated = String(cell || '').slice(0, Math.floor(colWidth / 6.5));
            page.drawText(truncated, {
              x: MARGIN + cIdx * colWidth + 4,
              y: cursorY - 10,
              size: 8,
              font: fontRegular,
              color: rgb(0.15, 0.2, 0.25),
            });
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

  // Draw final footer
  page.drawText(`BK ScanAI Data Entry Operator — ${doc.filename}`, {
    x: MARGIN,
    y: 20,
    size: 8,
    font: fontRegular,
    color: rgb(0.4, 0.45, 0.5),
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

/**
 * Bundles all 5 output formats (TXT, JSON, DOCX, XLSX, PDF) into a single ZIP archive.
 */
export async function generateZipExport(doc: DataEntryDocument): Promise<Buffer> {
  const zip = new JSZip();
  const safeName = sanitizeFilename(doc.filename);

  const txtContent = generateTxtExport(doc);
  const jsonContent = generateJsonExport(doc);
  const docxBuffer = await generateDocxExport(doc);
  const xlsxBuffer = generateXlsxExport(doc);
  const pdfBuffer = await generatePdfExport(doc);

  zip.file(`${safeName}.txt`, txtContent);
  zip.file(`${safeName}.json`, jsonContent);
  zip.file(`${safeName}.docx`, docxBuffer);
  zip.file(`${safeName}.xlsx`, xlsxBuffer);
  zip.file(`${safeName}.pdf`, pdfBuffer);

  const readme = `BK SCANAI DATA ENTRY OPERATOR — EXPORT BUNDLE
===================================================
Document: ${doc.filename}
Status: ${doc.status}
Overall Confidence: ${(doc.confidenceScore * 100).toFixed(1)}%
Quality Score: ${(doc.qualityScore * 100).toFixed(1)}%
Language Detected: ${doc.detectedLanguage}
OCR Engine: ${doc.ocrEngineUsed}
Exported At: ${new Date().toISOString()}

Included Formats:
1. ${safeName}.txt   — Clean ASCII text preserving paragraphs and aligned tables
2. ${safeName}.json  — Full machine-readable structure with bounding boxes and confidence
3. ${safeName}.docx  — Microsoft Word document with headings, tables and styles
4. ${safeName}.xlsx  — Microsoft Excel workbook with extracted tabular sheets
5. ${safeName}.pdf   — Searchable PDF with reconstructed layout and text layer

Support: support@bkscanai.com
`;
  zip.file('README.txt', readme);

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
