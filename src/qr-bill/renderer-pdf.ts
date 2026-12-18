import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { QR_BILL_LABELS } from './i18n.js';
import {
  LAYOUT_MM,
  PAGE_DIMENSIONS_MM,
  TYPOGRAPHY_PT,
  getCornerMarkSegments,
  mmToPt,
  ptToMm,
} from './layout.js';
import { buildSpcPayload, generateQrMatrix } from './payload.js';
import type { OutputSize, QrBillData } from './types.js';
import {
  formatAddressLines,
  formatAmountForDisplay,
  formatIbanForDisplay,
  formatReferenceForDisplay,
} from './validators.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '..', '..');

const FONT_REGULAR_CANDIDATES = [
  resolve(PROJECT_ROOT, 'assets', 'fonts', 'LiberationSans-Regular.ttf'),
  '/usr/share/fonts/liberation/LiberationSans-Regular.ttf',
  '/usr/share/fonts/TTF/LiberationSans-Regular.ttf',
];

const FONT_BOLD_CANDIDATES = [
  resolve(PROJECT_ROOT, 'assets', 'fonts', 'LiberationSans-Bold.ttf'),
  '/usr/share/fonts/liberation/LiberationSans-Bold.ttf',
  '/usr/share/fonts/TTF/LiberationSans-Bold.ttf',
];

function resolveFontPaths(): { regular: string; bold: string } | null {
  const regular = FONT_REGULAR_CANDIDATES.find((p) => existsSync(p));
  const bold = FONT_BOLD_CANDIDATES.find((p) => existsSync(p));
  if (regular && bold) {
    return { regular, bold };
  }
  return null;
}

function drawScissorsPdf(doc: PDFKit.PDFDocument, cxMm: number, cyMm: number, rotateDeg: number): void {
  doc.save();
  doc.translate(mmToPt(cxMm), mmToPt(cyMm));
  doc.rotate(rotateDeg);

  // White backing over dashed line
  doc.rect(mmToPt(-2.8), mmToPt(-1.8), mmToPt(5.6), mmToPt(3.6)).fill('#FFFFFF');

  doc.strokeColor('#000000').lineWidth(mmToPt(0.28)).lineCap('round');
  doc.circle(mmToPt(-1.3), mmToPt(-0.85), mmToPt(0.65)).stroke();
  doc.circle(mmToPt(-1.3), mmToPt(0.85), mmToPt(0.65)).stroke();
  doc.moveTo(mmToPt(-0.75), mmToPt(-0.55)).lineTo(mmToPt(2.3), mmToPt(0.85)).stroke();
  doc.moveTo(mmToPt(-0.75), mmToPt(0.55)).lineTo(mmToPt(2.3), mmToPt(-0.85)).stroke();

  doc.restore();
}

function drawCornerMarksPdf(
  doc: PDFKit.PDFDocument,
  xMm: number,
  yMm: number,
  wMm: number,
  hMm: number,
): void {
  const segments = getCornerMarkSegments(xMm, yMm, wMm, hMm);
  doc.save();
  doc.strokeColor('#000000').lineWidth(mmToPt(LAYOUT_MM.cornerStrokeWidth)).lineCap('square');
  for (const s of segments) {
    doc.moveTo(mmToPt(s.x1), mmToPt(s.y1)).lineTo(mmToPt(s.x2), mmToPt(s.y2)).stroke();
  }
  doc.restore();
}

/**
 * Renders a validated SIX v2.4 QR-bill directly to a PDF Buffer via pdfkit
 * with exact millimeter positioning and bundled Liberation Sans fonts.
 */
export async function renderQrBillPdf(
  data: QrBillData,
  outputSize: OutputSize = 'a4',
): Promise<Buffer> {
  const dims = PAGE_DIMENSIONS_MM[outputSize];
  const y0 = dims.slipTopY;
  const labels = QR_BILL_LABELS[data.language];

  const payload = buildSpcPayload(data);
  const qrMatrix = generateQrMatrix(payload);

  return new Promise<Buffer>((resolvePromise, rejectPromise) => {
    const doc = new PDFDocument({
      size: [mmToPt(dims.width), mmToPt(dims.height)],
      margin: 0,
      autoFirstPage: true,
      info: {
        Title: 'Swiss QR-Bill',
        Creator: 'swiss-qr-bill-api',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolvePromise(Buffer.concat(chunks)));
    doc.on('error', rejectPromise);

    // Register bundled Liberation Sans TTF (full SIX v2.4 Extended Latin support)
    const fontPaths = resolveFontPaths();
    let fontRegular = 'Helvetica';
    let fontBold = 'Helvetica-Bold';
    if (fontPaths) {
      doc.registerFont('LiberationSans', fontPaths.regular);
      doc.registerFont('LiberationSans-Bold', fontPaths.bold);
      fontRegular = 'LiberationSans';
      fontBold = 'LiberationSans-Bold';
    }

    // White background
    doc.rect(0, 0, mmToPt(dims.width), mmToPt(dims.height)).fill('#FFFFFF');

    // Dashed separation lines & scissors
    doc.save();
    doc
      .strokeColor('#000000')
      .lineWidth(mmToPt(LAYOUT_MM.dashStrokeWidth))
      .dash(mmToPt(LAYOUT_MM.dashLength), { space: mmToPt(LAYOUT_MM.dashGap) });

    if (outputSize === 'a4') {
      doc.moveTo(0, mmToPt(y0)).lineTo(mmToPt(dims.width), mmToPt(y0)).stroke();
    }
    doc
      .moveTo(mmToPt(LAYOUT_MM.receiptWidth), mmToPt(y0))
      .lineTo(mmToPt(LAYOUT_MM.receiptWidth), mmToPt(y0 + LAYOUT_MM.slipHeight))
      .stroke();
    doc.undash();
    doc.restore();

    if (outputSize === 'a4') {
      drawScissorsPdf(doc, 105, y0, 0);
    }
    drawScissorsPdf(doc, LAYOUT_MM.receiptWidth, y0 + 11, 90);

    doc.fillColor('#000000');

    // =========================================================================
    // RECEIPT (left 62mm)
    // =========================================================================
    const rLineH = ptToMm(TYPOGRAPHY_PT.receiptLineHeight);
    doc
      .font(fontBold)
      .fontSize(TYPOGRAPHY_PT.titleSize)
      .text(labels.receipt, mmToPt(LAYOUT_MM.receiptContentX), mmToPt(y0 + LAYOUT_MM.receiptTitleY), {
        width: mmToPt(LAYOUT_MM.receiptContentWidth),
        lineBreak: false,
      });

    let rY = y0 + LAYOUT_MM.receiptInfoY;
    const drawReceiptBlock = (lines: string[], fontSizePt: number, bold = false) => {
      doc.font(bold ? fontBold : fontRegular).fontSize(fontSizePt);
      const lineGapPt = Math.max(0, TYPOGRAPHY_PT.receiptLineHeight - fontSizePt);
      for (const line of lines) {
        const textHeightPt = doc.heightOfString(line, {
          width: mmToPt(LAYOUT_MM.receiptContentWidth),
          lineGap: lineGapPt,
        });
        doc.text(line, mmToPt(LAYOUT_MM.receiptContentX), mmToPt(rY), {
          width: mmToPt(LAYOUT_MM.receiptContentWidth),
          lineGap: lineGapPt,
        });
        rY += Math.max(rLineH, ptToMm(textHeightPt));
      }
    };

    // Account / Payable to
    drawReceiptBlock([labels.accountPayableTo], TYPOGRAPHY_PT.receiptHeadingSize, true);
    drawReceiptBlock(
      [formatIbanForDisplay(data.creditorIban), ...formatAddressLines(data.creditor)],
      TYPOGRAPHY_PT.receiptValueSize,
    );
    rY += rLineH * 0.7;

    // Reference
    if (data.referenceType !== 'NON' && data.reference.length > 0) {
      drawReceiptBlock([labels.reference], TYPOGRAPHY_PT.receiptHeadingSize, true);
      drawReceiptBlock(
        [formatReferenceForDisplay(data.referenceType, data.reference)],
        TYPOGRAPHY_PT.receiptValueSize,
      );
      rY += rLineH * 0.7;
    }

    // Payable by / empty corner-mark box
    if (data.debtor) {
      drawReceiptBlock([labels.payableBy], TYPOGRAPHY_PT.receiptHeadingSize, true);
      drawReceiptBlock(formatAddressLines(data.debtor), TYPOGRAPHY_PT.receiptValueSize);
    } else {
      drawReceiptBlock([labels.payableByEmpty], TYPOGRAPHY_PT.receiptHeadingSize, true);
      const boxTop = Math.min(rY + 0.5, y0 + LAYOUT_MM.receiptAmountY - LAYOUT_MM.receiptDebtorBoxH - 2);
      const boxH = Math.max(
        12,
        Math.min(LAYOUT_MM.receiptDebtorBoxH, y0 + LAYOUT_MM.receiptAmountY - boxTop - 2),
      );
      drawCornerMarksPdf(doc, LAYOUT_MM.receiptContentX, boxTop, LAYOUT_MM.receiptDebtorBoxW, boxH);
    }

    // Receipt Amount
    const rAmtY = y0 + LAYOUT_MM.receiptAmountY;
    doc.font(fontBold).fontSize(TYPOGRAPHY_PT.receiptHeadingSize);
    doc.text(labels.currency, mmToPt(LAYOUT_MM.receiptContentX), mmToPt(rAmtY), { lineBreak: false });
    doc.text(labels.amount, mmToPt(LAYOUT_MM.receiptAmountValueX), mmToPt(rAmtY), { lineBreak: false });

    doc.font(fontRegular).fontSize(TYPOGRAPHY_PT.receiptValueSize);
    doc.text(data.currency, mmToPt(LAYOUT_MM.receiptContentX), mmToPt(rAmtY + rLineH), {
      lineBreak: false,
    });
    if (data.amount !== undefined) {
      doc.text(
        formatAmountForDisplay(data.amount),
        mmToPt(LAYOUT_MM.receiptAmountValueX),
        mmToPt(rAmtY + rLineH),
        { lineBreak: false },
      );
    } else {
      drawCornerMarksPdf(
        doc,
        LAYOUT_MM.receiptAmountBoxX,
        y0 + LAYOUT_MM.receiptAmountBoxY,
        LAYOUT_MM.receiptAmountBoxW,
        LAYOUT_MM.receiptAmountBoxH,
      );
    }

    // Receipt Acceptance point
    doc
      .font(fontBold)
      .fontSize(TYPOGRAPHY_PT.receiptAcceptanceSize)
      .text(labels.acceptancePoint, mmToPt(LAYOUT_MM.receiptContentX), mmToPt(y0 + LAYOUT_MM.receiptAcceptanceY), {
        width: mmToPt(LAYOUT_MM.receiptContentWidth),
        align: 'right',
        lineBreak: false,
      });

    // =========================================================================
    // PAYMENT PART — Left column (Title, 46x46mm QR Code + Swiss Cross, Amount)
    // =========================================================================
    const pLineH = ptToMm(TYPOGRAPHY_PT.paymentLineHeight);
    doc
      .font(fontBold)
      .fontSize(TYPOGRAPHY_PT.titleSize)
      .text(labels.paymentPart, mmToPt(LAYOUT_MM.paymentLeftX), mmToPt(y0 + LAYOUT_MM.paymentTitleY), {
        width: mmToPt(LAYOUT_MM.paymentLeftWidth),
        lineBreak: false,
      });

    // QR Code matrix (horizontal run merging for clean vector PDF output)
    const qrTopY = y0 + LAYOUT_MM.qrY;
    const modMm = LAYOUT_MM.qrSize / qrMatrix.size;
    doc.save();
    doc.fillColor('#000000');
    for (let row = 0; row < qrMatrix.size; row++) {
      let col = 0;
      while (col < qrMatrix.size) {
        if (!qrMatrix.get(row, col)) {
          col++;
          continue;
        }
        const startCol = col;
        while (col < qrMatrix.size && qrMatrix.get(row, col)) {
          col++;
        }
        const rx = LAYOUT_MM.qrX + startCol * modMm;
        const ry = qrTopY + row * modMm;
        const rw = (col - startCol) * modMm;
        const rh = row < qrMatrix.size - 1 ? modMm + 0.015 : modMm;
        doc.rect(mmToPt(rx), mmToPt(ry), mmToPt(rw), mmToPt(rh));
      }
    }
    doc.fill();

    // Centered 7mm x 7mm Swiss Cross overlay
    const cx = LAYOUT_MM.qrX + LAYOUT_MM.qrSize / 2;
    const cy = qrTopY + LAYOUT_MM.qrSize / 2;
    const outer = LAYOUT_MM.swissCrossOuterSize;
    const black = LAYOUT_MM.swissCrossBlackSize;
    const armLen = LAYOUT_MM.swissCrossArmLength;
    const armW = LAYOUT_MM.swissCrossArmWidth;

    doc
      .rect(mmToPt(cx - outer / 2), mmToPt(cy - outer / 2), mmToPt(outer), mmToPt(outer))
      .fill('#FFFFFF');
    doc
      .rect(mmToPt(cx - black / 2), mmToPt(cy - black / 2), mmToPt(black), mmToPt(black))
      .fill('#000000');
    doc
      .rect(mmToPt(cx - armLen / 2), mmToPt(cy - armW / 2), mmToPt(armLen), mmToPt(armW))
      .fill('#FFFFFF');
    doc
      .rect(mmToPt(cx - armW / 2), mmToPt(cy - armLen / 2), mmToPt(armW), mmToPt(armLen))
      .fill('#FFFFFF');
    doc.restore();

    doc.fillColor('#000000');

    // Payment Part Amount
    const pAmtY = y0 + LAYOUT_MM.paymentAmountY;
    doc.font(fontBold).fontSize(TYPOGRAPHY_PT.paymentHeadingSize);
    doc.text(labels.currency, mmToPt(LAYOUT_MM.paymentLeftX), mmToPt(pAmtY), { lineBreak: false });
    doc.text(labels.amount, mmToPt(LAYOUT_MM.paymentAmountValueX), mmToPt(pAmtY), { lineBreak: false });

    doc.font(fontRegular).fontSize(TYPOGRAPHY_PT.paymentValueSize);
    doc.text(data.currency, mmToPt(LAYOUT_MM.paymentLeftX), mmToPt(pAmtY + pLineH), {
      lineBreak: false,
    });
    if (data.amount !== undefined) {
      doc.text(
        formatAmountForDisplay(data.amount),
        mmToPt(LAYOUT_MM.paymentAmountValueX),
        mmToPt(pAmtY + pLineH),
        { lineBreak: false },
      );
    } else {
      drawCornerMarksPdf(
        doc,
        LAYOUT_MM.paymentAmountBoxX,
        y0 + LAYOUT_MM.paymentAmountBoxY,
        LAYOUT_MM.paymentAmountBoxW,
        LAYOUT_MM.paymentAmountBoxH,
      );
    }

    // =========================================================================
    // PAYMENT PART — Right column (Information)
    // =========================================================================
    let pY = y0 + LAYOUT_MM.paymentInfoY;
    const drawPaymentBlock = (lines: string[], fontSizePt: number, bold = false) => {
      doc.font(bold ? fontBold : fontRegular).fontSize(fontSizePt);
      const lineGapPt = Math.max(0, TYPOGRAPHY_PT.paymentLineHeight - fontSizePt);
      for (const line of lines) {
        const textHeightPt = doc.heightOfString(line, {
          width: mmToPt(LAYOUT_MM.paymentInfoWidth),
          lineGap: lineGapPt,
        });
        doc.text(line, mmToPt(LAYOUT_MM.paymentInfoX), mmToPt(pY), {
          width: mmToPt(LAYOUT_MM.paymentInfoWidth),
          lineGap: lineGapPt,
        });
        pY += Math.max(pLineH, ptToMm(textHeightPt));
      }
    };

    // Account / Payable to
    drawPaymentBlock([labels.accountPayableTo], TYPOGRAPHY_PT.paymentHeadingSize, true);
    drawPaymentBlock(
      [formatIbanForDisplay(data.creditorIban), ...formatAddressLines(data.creditor)],
      TYPOGRAPHY_PT.paymentValueSize,
    );
    pY += pLineH * 0.7;

    // Reference
    if (data.referenceType !== 'NON' && data.reference.length > 0) {
      drawPaymentBlock([labels.reference], TYPOGRAPHY_PT.paymentHeadingSize, true);
      drawPaymentBlock(
        [formatReferenceForDisplay(data.referenceType, data.reference)],
        TYPOGRAPHY_PT.paymentValueSize,
      );
      pY += pLineH * 0.7;
    }

    // Additional information
    if (data.unstructuredMessage) {
      drawPaymentBlock([labels.additionalInfo], TYPOGRAPHY_PT.paymentHeadingSize, true);
      drawPaymentBlock([data.unstructuredMessage], TYPOGRAPHY_PT.paymentValueSize);
      pY += pLineH * 0.7;
    }

    // Payable by / empty corner-mark box
    if (data.debtor) {
      drawPaymentBlock([labels.payableBy], TYPOGRAPHY_PT.paymentHeadingSize, true);
      drawPaymentBlock(formatAddressLines(data.debtor), TYPOGRAPHY_PT.paymentValueSize);
    } else {
      drawPaymentBlock([labels.payableByEmpty], TYPOGRAPHY_PT.paymentHeadingSize, true);
      const boxTop = Math.min(
        pY + 0.5,
        y0 + LAYOUT_MM.slipHeight - LAYOUT_MM.margin - LAYOUT_MM.paymentDebtorBoxH,
      );
      const boxH = Math.max(
        16,
        Math.min(LAYOUT_MM.paymentDebtorBoxH, y0 + LAYOUT_MM.slipHeight - LAYOUT_MM.margin - boxTop),
      );
      drawCornerMarksPdf(doc, LAYOUT_MM.paymentInfoX, boxTop, LAYOUT_MM.paymentDebtorBoxW, boxH);
    }

    doc.end();
  });
}
