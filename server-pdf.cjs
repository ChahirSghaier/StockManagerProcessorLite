'use strict';

/**
 * Minimal, dependency-free PDF 1.4 generator for SMP Lite preview server.
 * Produces real, valid, printable PDF documents (A4 & thermal 58/80mm) so
 * preview iframes, downloads, and print flows work end-to-end with genuine
 * figures from the in-memory store.
 *
 * Note: Built-in PDF Type1 Helvetica supports Latin/WinAnsi characters cleanly;
 * Arabic labels are accompanied by structured ASCII/Latin headers and numeric
 * codes in preview mode (full HarfBuzz/Arabic shaping belongs to the Java backend).
 */

function sanitizePdfText(input) {
  if (input == null) return '';
  const str = String(input)
    .replace(/\u2019|\u2018/g, "'")
    .replace(/\u201c|\u201d/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00a0|\u202f/g, ' ')
    .replace(/\u2192/g, '->')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, '');
  return str
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function buildPdfFromStreams(pageStreams, widthPt, heightPt) {
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length; // 1-indexed PDF object id
  };

  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pageIds = [];
  for (const stream of pageStreams) {
    const contentBuf = Buffer.from(stream, 'latin1');
    const contentId = addObj(
      `<< /Length ${contentBuf.length} >>\nstream\n${stream}\nendstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent PAGES_REF /MediaBox [0 0 ${widthPt} ${heightPt}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  const pagesId = addObj(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`
  );
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  // Patch placeholder parent refs
  for (const pid of pageIds) {
    objects[pid - 1] = objects[pid - 1].replace('PAGES_REF', `${pagesId} 0 R`);
  }

  const chunks = [];
  const offsets = [0];
  let cursor = 0;

  const pushStr = (s) => {
    const b = Buffer.from(s, 'latin1');
    chunks.push(b);
    cursor += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  for (let i = 0; i < objects.length; i++) {
    offsets.push(cursor);
    pushStr(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );
  return Buffer.concat(chunks);
}

function drawText(cmds, x, y, text, size = 10, bold = false, gray = 0.08) {
  const font = bold ? 'F2' : 'F1';
  cmds.push(`BT /${font} ${size} Tf ${gray.toFixed(2)} g 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${sanitizePdfText(text)}) Tj ET`);
}

function drawRect(cmds, x, y, w, h, r, g, b, fill = true) {
  cmds.push(`${r.toFixed(2)} ${g.toFixed(2)} ${b.toFixed(2)} ${fill ? 'rg' : 'RG'} ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re ${fill ? 'f' : 'S'}`);
}

function drawLine(cmds, x1, y1, x2, y2, width = 0.7, gray = 0.78) {
  cmds.push(`${gray.toFixed(2)} G ${width} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`);
}

/**
 * Generates a structured A4 corporate PDF document.
 * @param {object} doc
 * @param {object} doc.company - { companyName, storeName, address, phone, email, currency }
 * @param {string} doc.title
 * @param {string} [doc.subtitle]
 * @param {string} [doc.reference]
 * @param {string} [doc.generatedAt]
 * @param {string} [doc.notice]
 * @param {Array<{label: string, value: string}>} [doc.meta]
 * @param {Array<{label: string, value: string}>} [doc.kpis]
 * @param {Array<{headers: string[], colWidths: number[], rows: string[][]}>} [doc.tables]
 * @param {Array<{label: string, value: string, bold?: boolean}>} [doc.totals]
 * @param {string} [doc.footer]
 */
function renderCorporatePdf(doc) {
  const W = 595; // A4 width pt
  const H = 842; // A4 height pt
  const M = 40;
  const CW = W - M * 2;
  const pages = [];
  let cmds = [];
  let y = H - M;

  const newPage = (isFirst = false) => {
    if (!isFirst) {
      pages.push(cmds.join('\n'));
      cmds = [];
      y = H - M;
    }
    // Top accent bar
    drawRect(cmds, 0, H - 8, W, 8, 0.11, 0.31, 0.85, true);
    if (isFirst) {
      const c = doc.company || {};
      drawText(cmds, M, y - 16, c.companyName || 'SMP Lite', 15, true, 0.07);
      drawText(cmds, M, y - 30, [c.storeName, c.address].filter(Boolean).join(' - '), 8.5, false, 0.35);
      drawText(cmds, M, y - 42, [c.phone, c.email].filter(Boolean).join(' | '), 8, false, 0.42);

      // Right title block
      const refText = doc.reference ? `REF: ${doc.reference}` : '';
      drawText(cmds, W - M - 180, y - 16, doc.title || 'DOCUMENT', 13, true, 0.11);
      if (refText) drawText(cmds, W - M - 180, y - 30, refText, 9, true, 0.25);
      drawText(cmds, W - M - 180, y - 42, doc.generatedAt || new Date().toISOString().slice(0, 16).replace('T', ' '), 8, false, 0.42);

      y -= 58;
      drawLine(cmds, M, y, W - M, y, 1.2, 0.15);
      y -= 16;

      if (doc.subtitle) {
        drawText(cmds, M, y, doc.subtitle, 9.5, false, 0.30);
        y -= 18;
      }
      if (doc.notice) {
        drawRect(cmds, M, y - 18, CW, 24, 0.99, 0.95, 0.82, true);
        drawRect(cmds, M, y - 18, CW, 24, 0.85, 0.55, 0.12, false);
        drawText(cmds, M + 8, y - 9, doc.notice, 8.2, true, 0.45);
        y -= 32;
      }
    } else {
      drawText(cmds, M, y - 10, `${doc.title || 'DOCUMENT'} - ${doc.reference || ''}`, 9, true, 0.30);
      y -= 24;
      drawLine(cmds, M, y, W - M, y, 0.6, 0.78);
      y -= 14;
    }
  };

  newPage(true);

  // Meta grid (2 columns)
  if (Array.isArray(doc.meta) && doc.meta.length) {
    drawRect(cmds, M, y - Math.ceil(doc.meta.length / 2) * 16 - 10, CW, Math.ceil(doc.meta.length / 2) * 16 + 14, 0.96, 0.97, 0.99, true);
    let my = y - 8;
    for (let i = 0; i < doc.meta.length; i++) {
      const col = i % 2;
      const mx = M + 10 + col * (CW / 2);
      drawText(cmds, mx, my, `${doc.meta[i].label}:`, 8, true, 0.38);
      drawText(cmds, mx + 92, my, doc.meta[i].value || '-', 8.5, false, 0.08);
      if (col === 1 || i === doc.meta.length - 1) my -= 16;
    }
    y = my - 12;
  }

  // KPI strip
  if (Array.isArray(doc.kpis) && doc.kpis.length) {
    const count = Math.min(doc.kpis.length, 4);
    const gap = 8;
    const kw = (CW - gap * (count - 1)) / count;
    const kh = 42;
    for (let i = 0; i < doc.kpis.length; i++) {
      const col = i % count;
      if (col === 0 && i > 0) y -= kh + 8;
      if (y < 90) newPage(false);
      const kx = M + col * (kw + gap);
      drawRect(cmds, kx, y - kh + 6, kw, kh, 0.95, 0.96, 0.99, true);
      drawRect(cmds, kx, y - kh + 6, kw, kh, 0.84, 0.87, 0.92, false);
      drawText(cmds, kx + 8, y - 8, doc.kpis[i].label, 7.2, true, 0.40);
      drawText(cmds, kx + 8, y - 26, doc.kpis[i].value, 11, true, 0.07);
    }
    y -= kh + 18;
  }

  // Tables
  for (const table of doc.tables || []) {
    if (y < 120) newPage(false);
    const totalRatio = table.colWidths.reduce((s, w) => s + w, 0) || 1;
    const widths = table.colWidths.map((w) => (w / totalRatio) * CW);

    if (table.title) {
      drawText(cmds, M, y, table.title, 9.5, true, 0.12);
      y -= 14;
    }

    const drawHeader = () => {
      drawRect(cmds, M, y - 14, CW, 19, 0.12, 0.22, 0.36, true);
      let hx = M + 6;
      for (let c = 0; c < table.headers.length; c++) {
        drawText(cmds, hx, y - 8, table.headers[c], 7.8, true, 1.0);
        hx += widths[c];
      }
      y -= 20;
    };

    drawHeader();

    for (let r = 0; r < table.rows.length; r++) {
      if (y < 76) {
        newPage(false);
        drawHeader();
      }
      if (r % 2 === 1) {
        drawRect(cmds, M, y - 12, CW, 16, 0.97, 0.98, 0.99, true);
      }
      let rx = M + 6;
      for (let c = 0; c < table.rows[r].length; c++) {
        const val = String(table.rows[r][c] ?? '');
        const maxChars = Math.max(8, Math.floor(widths[c] / 4.4));
        const clipped = val.length > maxChars ? `${val.slice(0, maxChars - 2)}..` : val;
        drawText(cmds, rx, y - 7, clipped, 8, false, 0.12);
        rx += widths[c];
      }
      drawLine(cmds, M, y - 12, W - M, y - 12, 0.35, 0.88);
      y -= 16;
    }
    y -= 12;
  }

  // Totals box
  if (Array.isArray(doc.totals) && doc.totals.length) {
    if (y < 100) newPage(false);
    const boxW = 240;
    const bx = W - M - boxW;
    const bh = doc.totals.length * 16 + 12;
    drawRect(cmds, bx, y - bh + 6, boxW, bh, 0.95, 0.97, 1.0, true);
    drawRect(cmds, bx, y - bh + 6, boxW, bh, 0.78, 0.83, 0.91, false);
    let ty = y - 10;
    for (const row of doc.totals) {
      drawText(cmds, bx + 10, ty, row.label, row.bold ? 9.2 : 8.5, !!row.bold, 0.15);
      drawText(cmds, bx + boxW - 92, ty, row.value, row.bold ? 9.6 : 8.5, !!row.bold, row.bold ? 0.08 : 0.18);
      ty -= 16;
    }
    y -= bh + 12;
  }

  pages.push(cmds.join('\n'));

  // Add page numbers + footer to every page
  const totalPages = pages.length;
  const finalized = pages.map((stream, idx) => {
    const f = [];
    drawLine(f, M, 40, W - M, 40, 0.5, 0.82);
    drawText(f, M, 28, doc.footer || 'SMP Lite - Document genere en mode previsualisation (donnees de demonstration)', 7.5, false, 0.45);
    drawText(f, W - M - 58, 28, `Page ${idx + 1} / ${totalPages}`, 7.5, true, 0.35);
    return `${stream}\n${f.join('\n')}`;
  });

  return buildPdfFromStreams(finalized, W, H);
}

/**
 * Generates a thermal receipt PDF (58mm or 80mm width).
 */
function renderThermalPdf(invoice, company, widthMm = 80) {
  const mmToPt = 2.83465;
  const W = Math.round((Number(widthMm) === 58 ? 58 : 80) * mmToPt);
  const linesCount = (invoice.lignes || []).length;
  const H = Math.max(260, 210 + linesCount * 22);
  const M = 10;
  const cmds = [];
  let y = H - 18;

  drawText(cmds, M, y, company.companyName || 'SMP Lite', 10.5, true, 0.05);
  y -= 12;
  drawText(cmds, M, y, company.storeName || '', 7.5, false, 0.3);
  y -= 10;
  if (company.phone) { drawText(cmds, M, y, company.phone, 7, false, 0.35); y -= 10; }
  drawLine(cmds, M, y, W - M, y, 0.6, 0.5);
  y -= 12;

  drawText(cmds, M, y, `RECU: ${invoice.numeroFacture || invoice.id}`, 8, true, 0.05);
  y -= 11;
  drawText(cmds, M, y, `Date: ${invoice.dateEmission || ''}`, 7, false, 0.25);
  y -= 10;
  drawText(cmds, M, y, `Client: ${invoice.acheteur?.nom || 'Passager'}`, 7, false, 0.25);
  y -= 10;
  drawLine(cmds, M, y, W - M, y, 0.6, 0.5);
  y -= 12;

  const cur = invoice.currencyCode || company.currency || 'TND';
  for (const l of invoice.lignes || []) {
    const label = String(l.designation || l.nomProduit || l.produitId || 'Article').slice(0, Number(widthMm) === 58 ? 22 : 34);
    drawText(cmds, M, y, label, 7.2, true, 0.1);
    y -= 9;
    const qtyLine = `${l.quantite} ${l.unite || ''} x ${Number(l.prixUnitaire || 0).toFixed(3)}`;
    drawText(cmds, M, y, qtyLine, 6.8, false, 0.3);
    drawText(cmds, W - M - 48, y, `${Number(l.totalTTC ?? l.sousTotal ?? 0).toFixed(3)} ${cur}`, 7, true, 0.1);
    y -= 12;
  }

  drawLine(cmds, M, y, W - M, y, 0.6, 0.5);
  y -= 12;
  drawText(cmds, M, y, 'NET TTC', 8.5, true, 0.05);
  drawText(cmds, W - M - 60, y, `${Number(invoice.netAEncaisser ?? invoice.montantTTC ?? 0).toFixed(3)} ${cur}`, 8.8, true, 0.05);
  y -= 12;
  drawText(cmds, M, y, `Paye: ${Number(invoice.montantPaye || 0).toFixed(3)} ${cur}`, 7, false, 0.25);
  y -= 10;
  drawText(cmds, M, y, `Reste: ${Number(invoice.resteAPayer || 0).toFixed(3)} ${cur}`, 7, false, 0.25);
  y -= 14;
  drawLine(cmds, M, y, W - M, y, 0.5, 0.6);
  y -= 11;
  drawText(cmds, M, y, 'Merci de votre visite - SMP Lite', 6.8, false, 0.4);

  return buildPdfFromStreams([cmds.join('\n')], W, H);
}

/**
 * Renders a UTF-8 BOM CSV buffer so Excel opens accents & TND decimals cleanly.
 */
function renderCsv(headers, rows) {
  const esc = (v) => {
    const s = String(v ?? '');
    if (/[;"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.map(esc).join(';'), ...rows.map((r) => r.map(esc).join(';'))];
  return Buffer.from('\uFEFF' + lines.join('\r\n') + '\r\n', 'utf8');
}

module.exports = {
  renderCorporatePdf,
  renderThermalPdf,
  renderCsv,
};
