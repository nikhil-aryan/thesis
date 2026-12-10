import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { ReviewRecord } from '../types/domain';
import { countCriteriaStatuses, getFitStatusLabel } from './pdfValidation';

function sanitizeWinAnsiText(input: string): string {
  // Replace common Unicode symbols with safe WinAnsi equivalents while preserving Spanish accents
  return input
    .replace(/\u2022/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u2013/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u20AC/g, 'EUR ')
    .replace(/\u00A3/g, 'GBP ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapText(
  text: string,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>,
  fontSize: number,
  maxWidth: number
): string[] {
  const safe = sanitizeWinAnsiText(text);
  const paragraphs = safe.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let currentLine = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${currentLine} ${words[i]}`;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        currentLine = candidate;
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }
    lines.push(currentLine);
  }
  return lines;
}

export async function generateReviewBriefPdfBytes(review: ReviewRecord): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;

  const forest = rgb(0.063, 0.137, 0.102);
  const muted = rgb(0.28, 0.32, 0.28);
  const border = rgb(0.83, 0.81, 0.74);

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < margin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const drawParagraph = (
    text: string,
    options: {
      font?: typeof sans;
      size?: number;
      color?: ReturnType<typeof rgb>;
      lineHeight?: number;
      indent?: number;
    } = {}
  ) => {
    const font = options.font ?? sans;
    const size = options.size ?? 10;
    const color = options.color ?? forest;
    const lineHeight = options.lineHeight ?? size * 1.42;
    const indent = options.indent ?? 0;

    const lines = wrapText(text, font, size, contentWidth - indent);
    for (const line of lines) {
      ensureSpace(lineHeight + 2);
      if (line.length > 0) {
        page.drawText(line, { x: margin + indent, y, size, font, color });
      }
      y -= lineHeight;
    }
  };

  const drawDivider = () => {
    ensureSpace(14);
    page.drawLine({
      start: { x: margin, y: y + 4 },
      end: { x: pageWidth - margin, y: y + 4 },
      thickness: 0.75,
      color: border,
    });
    y -= 10;
  };

  // Header
  const companyFact = review.savedOutput.facts.find((f) => f.key === 'company');
  const companyName = companyFact?.value || review.filename.replace(/\.pdf$/i, '');

  drawParagraph('THESIS SCREENING -- PARTNER BRIEF', {
    font: sansBold,
    size: 9,
    color: muted,
  });
  y -= 2;
  drawParagraph(companyName, {
    font: serifBold,
    size: 20,
    color: forest,
    lineHeight: 24,
  });
  drawParagraph(
    `Source File: ${review.filename} (${review.pages} pages, ${review.language.toUpperCase()}) | Revision ${review.revision} | Saved ${new Date(
      review.lastSavedAt
    ).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} by ${review.lastSavedBy}`,
    { font: sans, size: 9, color: muted }
  );
  y -= 6;
  drawDivider();

  // Thesis Snapshot
  drawParagraph(`FUND THESIS SNAPSHOT (VERSION ${review.thesisSnapshot.version})`, {
    font: sansBold,
    size: 10,
    color: forest,
  });
  drawParagraph(
    `Stage: ${review.thesisSnapshot.selections.stage} | Sector: ${review.thesisSnapshot.selections.sector} | Geography: ${review.thesisSnapshot.selections.geography}`,
    { size: 9.5, color: muted }
  );
  if (review.thesisSnapshot.guidance.trim()) {
    drawParagraph(`Guidance: ${review.thesisSnapshot.guidance}`, { size: 9.5, color: forest });
  }
  y -= 4;
  drawDivider();

  // Executive Summary
  drawParagraph('EXECUTIVE SCREENING SUMMARY', { font: sansBold, size: 10, color: forest });
  drawParagraph(review.savedOutput.summary, { size: 10, color: forest });
  y -= 4;
  drawDivider();

  // Thesis Fit Assessment
  const counts = countCriteriaStatuses(review.savedOutput.criteria);
  drawParagraph(
    `THESIS FIT EVALUATION (${counts.matches} Matches, ${counts.unclear} Unclear, ${counts.outsideFocus} Outside Focus)`,
    { font: sansBold, size: 10, color: forest }
  );
  y -= 2;

  for (const c of review.savedOutput.criteria) {
    ensureSpace(44);
    const pageRef = c.page ? `Page ${c.page}` : 'No cited page';
    const reevalNote = c.needsReevaluation ? ' [Needs re-evaluation]' : '';
    drawParagraph(
      `${c.label}: ${getFitStatusLabel(c.status)} (${pageRef})${reevalNote}`,
      { font: sansBold, size: 10, color: forest }
    );
    drawParagraph(`Reason: ${c.reason}`, { size: 9.5, color: forest, indent: 10 });
    drawParagraph(`Evidence: ${c.evidence}`, { size: 9, color: muted, indent: 10 });
    y -= 4;
  }
  drawDivider();

  // Extracted Facts
  drawParagraph('EXTRACTED DECK FACTS & PAGE REFERENCES', {
    font: sansBold,
    size: 10,
    color: forest,
  });
  y -= 2;

  for (const f of review.savedOutput.facts) {
    ensureSpace(36);
    const pageRef = f.page ? `Page ${f.page}` : 'Not cited';
    const periodCurrency = [f.currency, f.period].filter(Boolean).join(' / ');
    const meta = periodCurrency ? ` (${periodCurrency})` : '';
    const flagText = f.flag !== 'none' ? ` [Flag: ${f.flag.replace('_', ' ')}]` : '';
    drawParagraph(`${f.label}: ${f.value}${meta} [${pageRef}]${flagText}`, {
      font: sansBold,
      size: 9.5,
      color: forest,
    });
    if (f.excerpt) {
      drawParagraph(`Excerpt: "${f.excerpt}"`, { size: 9, color: muted, indent: 10 });
    }
    if (f.flagReason) {
      drawParagraph(`Verification Note: ${f.flagReason}`, { size: 9, color: muted, indent: 10 });
    }
    y -= 3;
  }
  drawDivider();

  // Diligence Questions
  drawParagraph('UNANSWERED DILIGENCE QUESTIONS', { font: sansBold, size: 10, color: forest });
  y -= 2;
  if (review.savedOutput.questions.length === 0) {
    drawParagraph('No open diligence questions recorded.', { size: 9.5, color: muted });
  } else {
    review.savedOutput.questions.forEach((q, idx) => {
      ensureSpace(32);
      const ref = q.page ? ` (Page ${q.page})` : '';
      drawParagraph(`${idx + 1}. ${q.question}${ref}`, {
        font: sansBold,
        size: 9.5,
        color: forest,
      });
      if (q.context) {
        drawParagraph(q.context, { size: 9, color: muted, indent: 12 });
      }
      y -= 2;
    });
  }

  // Analyst Notes
  if (review.savedOutput.analystNotes.trim()) {
    y -= 4;
    drawDivider();
    drawParagraph('ANALYST NOTES', { font: sansBold, size: 10, color: forest });
    drawParagraph(review.savedOutput.analystNotes, { size: 9.5, color: forest });
  }

  y -= 6;
  drawDivider();
  drawParagraph(
    'Note: Evidence-checked screening brief exported locally from Thesis Screening. Local PDF exports cannot be recalled after download.',
    { size: 8.5, color: muted }
  );

  return pdfDoc.save();
}

export async function downloadReviewBriefPdf(review: ReviewRecord): Promise<void> {
  const bytes = await generateReviewBriefPdfBytes(review);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const safeBase = review.filename.replace(/\.pdf$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeBase}_Brief_Rev${review.revision}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
