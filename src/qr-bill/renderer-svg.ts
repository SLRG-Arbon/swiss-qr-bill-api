import { QR_BILL_LABELS } from './i18n.js';
import {
  LAYOUT_MM,
  PAGE_DIMENSIONS_MM,
  TYPOGRAPHY_PT,
  getCornerMarkSegments,
  ptToMm,
  wrapTextToWidthMm,
} from './layout.js';
import { buildSpcPayload, generateQrMatrix } from './payload.js';
import type { OutputSize, QrBillData, QrMatrix } from './types.js';
import {
  formatAddressLines,
  formatAmountForDisplay,
  formatIbanForDisplay,
  formatReferenceForDisplay,
} from './validators.js';

const FONT_FAMILY = 'Liberation Sans, Helvetica, Arial, sans-serif';

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmt(n: number): string {
  return Number(n.toFixed(4)).toString();
}

/**
 * Builds an optimized SVG path for the QR code by merging contiguous horizontal dark modules.
 * This eliminates sub-pixel seam artifacts during browser rendering and librsvg/sharp rasterization.
 */
function buildQrModulesPath(matrix: QrMatrix, x: number, y: number, sizeMm: number): string {
  const mod = sizeMm / matrix.size;
  const commands: string[] = [];

  for (let row = 0; row < matrix.size; row++) {
    let col = 0;
    while (col < matrix.size) {
      if (!matrix.get(row, col)) {
        col++;
        continue;
      }
      const startCol = col;
      while (col < matrix.size && matrix.get(row, col)) {
        col++;
      }
      const rx = x + startCol * mod;
      const ry = y + row * mod;
      const rw = (col - startCol) * mod;
      // Add tiny vertical overlap (0.015mm) for crisp gap-free rasterization without altering QR bounds
      const rh = row < matrix.size - 1 ? mod + 0.015 : mod;
      commands.push(`M${fmt(rx)} ${fmt(ry)}h${fmt(rw)}v${fmt(rh)}h${fmt(-rw)}Z`);
    }
  }

  return commands.join('');
}

/**
 * Renders the centered 7mm x 7mm Swiss Cross overlay (0.5mm white margin, 6mm black square, white cross).
 */
function buildSwissCrossSvg(qrX: number, qrY: number, qrSize: number): string {
  const cx = qrX + qrSize / 2;
  const cy = qrY + qrSize / 2;
  const outer = LAYOUT_MM.swissCrossOuterSize;
  const black = LAYOUT_MM.swissCrossBlackSize;
  const armLen = LAYOUT_MM.swissCrossArmLength;
  const armW = LAYOUT_MM.swissCrossArmWidth;

  return [
    `<rect x="${fmt(cx - outer / 2)}" y="${fmt(cy - outer / 2)}" width="${fmt(outer)}" height="${fmt(outer)}" fill="#FFFFFF"/>`,
    `<rect x="${fmt(cx - black / 2)}" y="${fmt(cy - black / 2)}" width="${fmt(black)}" height="${fmt(black)}" fill="#000000"/>`,
    `<rect x="${fmt(cx - armLen / 2)}" y="${fmt(cy - armW / 2)}" width="${fmt(armLen)}" height="${fmt(armW)}" fill="#FFFFFF"/>`,
    `<rect x="${fmt(cx - armW / 2)}" y="${fmt(cy - armLen / 2)}" width="${fmt(armW)}" height="${fmt(armLen)}" fill="#FFFFFF"/>`,
  ].join('');
}

/**
 * Minimal vector scissors icon centered at (0, 0) in millimeter coordinates (~4.5mm x 3mm).
 */
function buildScissorsIconSvg(cx: number, cy: number, rotateDeg: number): string {
  return [
    `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${rotateDeg})">`,
    `<rect x="-2.8" y="-1.8" width="5.6" height="3.6" fill="#FFFFFF"/>`,
    `<circle cx="-1.3" cy="-0.85" r="0.65" fill="none" stroke="#000000" stroke-width="0.28"/>`,
    `<circle cx="-1.3" cy="0.85" r="0.65" fill="none" stroke="#000000" stroke-width="0.28"/>`,
    `<line x1="-0.75" y1="-0.55" x2="2.3" y2="0.85" stroke="#000000" stroke-width="0.28" stroke-linecap="round"/>`,
    `<line x1="-0.75" y1="0.55" x2="2.3" y2="-0.85" stroke="#000000" stroke-width="0.28" stroke-linecap="round"/>`,
    `</g>`,
  ].join('');
}

function buildCornerMarksSvg(x: number, y: number, w: number, h: number): string {
  const segments = getCornerMarkSegments(x, y, w, h);
  const d = segments
    .map((s) => `M${fmt(s.x1)} ${fmt(s.y1)}L${fmt(s.x2)} ${fmt(s.y2)}`)
    .join('');
  return `<path d="${d}" fill="none" stroke="#000000" stroke-width="${fmt(LAYOUT_MM.cornerStrokeWidth)}" stroke-linecap="square"/>`;
}

function textEl(
  x: number,
  baselineY: number,
  content: string,
  fontSizePt: number,
  options?: { bold?: boolean; anchor?: 'start' | 'end' },
): string {
  const weight = options?.bold ? ' font-weight="700"' : '';
  const anchor = options?.anchor ? ` text-anchor="${options.anchor}"` : '';
  return `<text x="${fmt(x)}" y="${fmt(baselineY)}" font-family="${FONT_FAMILY}" font-size="${fmt(ptToMm(fontSizePt))}"${weight}${anchor} fill="#000000">${escapeXml(content)}</text>`;
}

/**
 * Renders a validated SIX v2.4 QR-bill as a pure, self-contained SVG string.
 */
export function renderQrBillSvg(data: QrBillData, outputSize: OutputSize = 'a4'): string {
  const dims = PAGE_DIMENSIONS_MM[outputSize];
  const y0 = dims.slipTopY;
  const labels = QR_BILL_LABELS[data.language];

  const payload = buildSpcPayload(data);
  const qrMatrix = generateQrMatrix(payload);

  const elements: string[] = [];

  // White page background
  elements.push(`<rect x="0" y="0" width="${dims.width}" height="${dims.height}" fill="#FFFFFF"/>`);

  // Separation dashed lines & scissors
  if (outputSize === 'a4') {
    elements.push(
      `<line x1="0" y1="${fmt(y0)}" x2="${dims.width}" y2="${fmt(y0)}" stroke="#000000" stroke-width="${fmt(LAYOUT_MM.dashStrokeWidth)}" stroke-dasharray="${LAYOUT_MM.dashLength} ${LAYOUT_MM.dashGap}"/>`,
    );
    elements.push(buildScissorsIconSvg(105, y0, 0));
  }
  elements.push(
    `<line x1="${LAYOUT_MM.receiptWidth}" y1="${fmt(y0)}" x2="${LAYOUT_MM.receiptWidth}" y2="${fmt(y0 + LAYOUT_MM.slipHeight)}" stroke="#000000" stroke-width="${fmt(LAYOUT_MM.dashStrokeWidth)}" stroke-dasharray="${LAYOUT_MM.dashLength} ${LAYOUT_MM.dashGap}"/>`,
  );
  elements.push(buildScissorsIconSvg(LAYOUT_MM.receiptWidth, y0 + 11, 90));

  // =========================================================================
  // RECEIPT (left 62mm, content x = 5..57mm, width 52mm)
  // =========================================================================
  const rLineH = ptToMm(TYPOGRAPHY_PT.receiptLineHeight);
  const rTitleBaseline = y0 + LAYOUT_MM.receiptTitleY + ptToMm(TYPOGRAPHY_PT.titleSize) * 0.85;
  elements.push(textEl(LAYOUT_MM.receiptContentX, rTitleBaseline, labels.receipt, TYPOGRAPHY_PT.titleSize, { bold: true }));

  let rY = y0 + LAYOUT_MM.receiptInfoY + ptToMm(TYPOGRAPHY_PT.receiptHeadingSize);
  const drawReceiptLines = (lines: string[], fontSizePt: number, bold = false) => {
    for (const line of lines) {
      const wrapped = wrapTextToWidthMm(line, LAYOUT_MM.receiptContentWidth, fontSizePt, bold);
      for (const wLine of wrapped) {
        elements.push(textEl(LAYOUT_MM.receiptContentX, rY, wLine, fontSizePt, { bold }));
        rY += rLineH;
      }
    }
  };

  // Account / Payable to
  drawReceiptLines([labels.accountPayableTo], TYPOGRAPHY_PT.receiptHeadingSize, true);
  drawReceiptLines(
    [formatIbanForDisplay(data.creditorIban), ...formatAddressLines(data.creditor)],
    TYPOGRAPHY_PT.receiptValueSize,
  );
  rY += rLineH * 0.7;

  // Reference (if QRR or SCOR)
  if (data.referenceType !== 'NON' && data.reference.length > 0) {
    drawReceiptLines([labels.reference], TYPOGRAPHY_PT.receiptHeadingSize, true);
    drawReceiptLines(
      [formatReferenceForDisplay(data.referenceType, data.reference)],
      TYPOGRAPHY_PT.receiptValueSize,
    );
    rY += rLineH * 0.7;
  }

  // Payable by (or empty corner-mark box)
  if (data.debtor) {
    drawReceiptLines([labels.payableBy], TYPOGRAPHY_PT.receiptHeadingSize, true);
    drawReceiptLines(formatAddressLines(data.debtor), TYPOGRAPHY_PT.receiptValueSize);
  } else {
    drawReceiptLines([labels.payableByEmpty], TYPOGRAPHY_PT.receiptHeadingSize, true);
    const boxTop = Math.min(rY - rLineH * 0.6, y0 + LAYOUT_MM.receiptAmountY - LAYOUT_MM.receiptDebtorBoxH - 2);
    const boxH = Math.max(12, Math.min(LAYOUT_MM.receiptDebtorBoxH, y0 + LAYOUT_MM.receiptAmountY - boxTop - 2));
    elements.push(
      buildCornerMarksSvg(LAYOUT_MM.receiptContentX, boxTop, LAYOUT_MM.receiptDebtorBoxW, boxH),
    );
  }

  // Receipt Amount section
  const rAmtHeadingY = y0 + LAYOUT_MM.receiptAmountY + ptToMm(TYPOGRAPHY_PT.receiptHeadingSize);
  const rAmtValueY = rAmtHeadingY + rLineH + 0.3;
  elements.push(
    textEl(LAYOUT_MM.receiptContentX, rAmtHeadingY, labels.currency, TYPOGRAPHY_PT.receiptHeadingSize, { bold: true }),
  );
  elements.push(
    textEl(LAYOUT_MM.receiptAmountValueX, rAmtHeadingY, labels.amount, TYPOGRAPHY_PT.receiptHeadingSize, { bold: true }),
  );
  elements.push(
    textEl(LAYOUT_MM.receiptContentX, rAmtValueY, data.currency, TYPOGRAPHY_PT.receiptValueSize),
  );
  if (data.amount !== undefined) {
    elements.push(
      textEl(
        LAYOUT_MM.receiptAmountValueX,
        rAmtValueY,
        formatAmountForDisplay(data.amount),
        TYPOGRAPHY_PT.receiptValueSize,
      ),
    );
  } else {
    elements.push(
      buildCornerMarksSvg(
        LAYOUT_MM.receiptAmountBoxX,
        y0 + LAYOUT_MM.receiptAmountBoxY,
        LAYOUT_MM.receiptAmountBoxW,
        LAYOUT_MM.receiptAmountBoxH,
      ),
    );
  }

  // Receipt Acceptance point (right-aligned)
  const rAcceptY = y0 + LAYOUT_MM.receiptAcceptanceY + ptToMm(TYPOGRAPHY_PT.receiptAcceptanceSize);
  elements.push(
    textEl(LAYOUT_MM.receiptRightX, rAcceptY, labels.acceptancePoint, TYPOGRAPHY_PT.receiptAcceptanceSize, {
      bold: true,
      anchor: 'end',
    }),
  );

  // =========================================================================
  // PAYMENT PART — Left column (Title, 46x46mm QR Code + Swiss Cross, Amount)
  // =========================================================================
  const pLineH = ptToMm(TYPOGRAPHY_PT.paymentLineHeight);
  const pTitleBaseline = y0 + LAYOUT_MM.paymentTitleY + ptToMm(TYPOGRAPHY_PT.titleSize) * 0.85;
  elements.push(
    textEl(LAYOUT_MM.paymentLeftX, pTitleBaseline, labels.paymentPart, TYPOGRAPHY_PT.titleSize, { bold: true }),
  );

  // QR Code matrix & Swiss Cross overlay
  const qrTopY = y0 + LAYOUT_MM.qrY;
  const qrPath = buildQrModulesPath(qrMatrix, LAYOUT_MM.qrX, qrTopY, LAYOUT_MM.qrSize);
  elements.push(`<path d="${qrPath}" fill="#000000"/>`);
  elements.push(buildSwissCrossSvg(LAYOUT_MM.qrX, qrTopY, LAYOUT_MM.qrSize));

  // Payment Part Amount section
  const pAmtHeadingY = y0 + LAYOUT_MM.paymentAmountY + ptToMm(TYPOGRAPHY_PT.paymentHeadingSize);
  const pAmtValueY = pAmtHeadingY + pLineH + 0.5;
  elements.push(
    textEl(LAYOUT_MM.paymentLeftX, pAmtHeadingY, labels.currency, TYPOGRAPHY_PT.paymentHeadingSize, { bold: true }),
  );
  elements.push(
    textEl(LAYOUT_MM.paymentAmountValueX, pAmtHeadingY, labels.amount, TYPOGRAPHY_PT.paymentHeadingSize, { bold: true }),
  );
  elements.push(
    textEl(LAYOUT_MM.paymentLeftX, pAmtValueY, data.currency, TYPOGRAPHY_PT.paymentValueSize),
  );
  if (data.amount !== undefined) {
    elements.push(
      textEl(
        LAYOUT_MM.paymentAmountValueX,
        pAmtValueY,
        formatAmountForDisplay(data.amount),
        TYPOGRAPHY_PT.paymentValueSize,
      ),
    );
  } else {
    elements.push(
      buildCornerMarksSvg(
        LAYOUT_MM.paymentAmountBoxX,
        y0 + LAYOUT_MM.paymentAmountBoxY,
        LAYOUT_MM.paymentAmountBoxW,
        LAYOUT_MM.paymentAmountBoxH,
      ),
    );
  }

  // =========================================================================
  // PAYMENT PART — Right column (Information, x = 118..205mm, width 87mm)
  // =========================================================================
  let pY = y0 + LAYOUT_MM.paymentInfoY + ptToMm(TYPOGRAPHY_PT.paymentHeadingSize);
  const drawPaymentLines = (lines: string[], fontSizePt: number, bold = false) => {
    for (const line of lines) {
      const wrapped = wrapTextToWidthMm(line, LAYOUT_MM.paymentInfoWidth, fontSizePt, bold);
      for (const wLine of wrapped) {
        elements.push(textEl(LAYOUT_MM.paymentInfoX, pY, wLine, fontSizePt, { bold }));
        pY += pLineH;
      }
    }
  };

  // Account / Payable to
  drawPaymentLines([labels.accountPayableTo], TYPOGRAPHY_PT.paymentHeadingSize, true);
  drawPaymentLines(
    [formatIbanForDisplay(data.creditorIban), ...formatAddressLines(data.creditor)],
    TYPOGRAPHY_PT.paymentValueSize,
  );
  pY += pLineH * 0.7;

  // Reference (if QRR or SCOR)
  if (data.referenceType !== 'NON' && data.reference.length > 0) {
    drawPaymentLines([labels.reference], TYPOGRAPHY_PT.paymentHeadingSize, true);
    drawPaymentLines(
      [formatReferenceForDisplay(data.referenceType, data.reference)],
      TYPOGRAPHY_PT.paymentValueSize,
    );
    pY += pLineH * 0.7;
  }

  // Additional information (unstructured message)
  if (data.unstructuredMessage) {
    drawPaymentLines([labels.additionalInfo], TYPOGRAPHY_PT.paymentHeadingSize, true);
    drawPaymentLines([data.unstructuredMessage], TYPOGRAPHY_PT.paymentValueSize);
    pY += pLineH * 0.7;
  }

  // Payable by (or empty 65mm x 25mm corner-mark box)
  if (data.debtor) {
    drawPaymentLines([labels.payableBy], TYPOGRAPHY_PT.paymentHeadingSize, true);
    drawPaymentLines(formatAddressLines(data.debtor), TYPOGRAPHY_PT.paymentValueSize);
  } else {
    drawPaymentLines([labels.payableByEmpty], TYPOGRAPHY_PT.paymentHeadingSize, true);
    const boxTop = Math.min(pY - pLineH * 0.5, y0 + LAYOUT_MM.slipHeight - LAYOUT_MM.margin - LAYOUT_MM.paymentDebtorBoxH);
    const boxH = Math.max(
      16,
      Math.min(LAYOUT_MM.paymentDebtorBoxH, y0 + LAYOUT_MM.slipHeight - LAYOUT_MM.margin - boxTop),
    );
    elements.push(
      buildCornerMarksSvg(LAYOUT_MM.paymentInfoX, boxTop, LAYOUT_MM.paymentDebtorBoxW, boxH),
    );
  }

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${dims.width}mm" height="${dims.height}mm" viewBox="0 0 ${dims.width} ${dims.height}">`,
    ...elements,
    `</svg>`,
  ].join('\n');
}
