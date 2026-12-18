import type { OutputSize } from './types.js';

export const MM_TO_PT = 72 / 25.4;
export const PT_TO_MM = 25.4 / 72;

export const PAGE_DIMENSIONS_MM: Readonly<
  Record<OutputSize, { width: number; height: number; slipTopY: number }>
> = {
  'payment-slip': { width: 210, height: 105, slipTopY: 0 },
  a4: { width: 210, height: 297, slipTopY: 192 },
};

/**
 * Exact SIX Swiss Payment Standards v2.4 Style Guide geometry (in millimeters, relative to slip top-left).
 */
export const LAYOUT_MM = {
  slipWidth: 210,
  slipHeight: 105,
  margin: 5,

  // Receipt (left 62mm)
  receiptWidth: 62,
  receiptContentX: 5,
  receiptContentWidth: 52,
  receiptTitleY: 5,
  receiptInfoY: 12,
  receiptAmountY: 68,
  receiptAmountValueX: 19,
  receiptAmountBoxX: 27,
  receiptAmountBoxY: 72.5,
  receiptAmountBoxW: 30,
  receiptAmountBoxH: 10,
  receiptDebtorBoxW: 52,
  receiptDebtorBoxH: 20,
  receiptAcceptanceY: 86,
  receiptRightX: 57,

  // Payment Part (right 148mm)
  paymentX: 62,
  paymentLeftX: 67,
  paymentLeftWidth: 46,
  paymentTitleY: 5,

  // Swiss QR Code (46mm x 46mm, ECL M) + centered 7mm x 7mm Swiss cross overlay
  qrX: 67,
  qrY: 17,
  qrSize: 46,
  swissCrossOuterSize: 7,
  swissCrossBlackSize: 6,
  swissCrossArmLength: 3.89,
  swissCrossArmWidth: 1.17,

  // Payment Part Amount
  paymentAmountY: 68,
  paymentAmountValueX: 83,
  paymentAmountBoxX: 77,
  paymentAmountBoxY: 73.5,
  paymentAmountBoxW: 40,
  paymentAmountBoxH: 15,

  // Payment Part Information Column (right)
  paymentInfoX: 118,
  paymentInfoY: 5,
  paymentInfoWidth: 87,
  paymentDebtorBoxW: 65,
  paymentDebtorBoxH: 25,

  // Corner marks (L-ticks)
  cornerTickLength: 3,
  cornerStrokeWidth: 0.26, // ~0.75pt

  // Dashed separation lines
  dashStrokeWidth: 0.2,
  dashLength: 1,
  dashGap: 1,
} as const;

export const TYPOGRAPHY_PT = {
  titleSize: 11,
  receiptHeadingSize: 6,
  receiptValueSize: 8,
  receiptLineHeight: 9,
  receiptAcceptanceSize: 6,
  paymentHeadingSize: 8,
  paymentValueSize: 10,
  paymentLineHeight: 11,
} as const;

export function mmToPt(mm: number): number {
  return mm * MM_TO_PT;
}

export function ptToMm(pt: number): number {
  return pt * PT_TO_MM;
}

/**
 * Estimates the width of a string in millimeters for Liberation Sans / Helvetica at a given pt size.
 * Used for deterministic word wrapping in pure SVG without requiring a native DOM layout engine.
 */
export function estimateTextWidthMm(text: string, fontSizePt: number, bold = false): number {
  let units = 0;
  for (const ch of text) {
    if (' ilIjtfr.,:;!|\'`()[]'.includes(ch)) {
      units += 0.28;
    } else if ('mwMW@%&'.includes(ch)) {
      units += 0.86;
    } else if (ch >= 'A' && ch <= 'Z') {
      units += 0.68;
    } else if (ch >= '0' && ch <= '9') {
      units += 0.56;
    } else if (ch === ' ') {
      units += 0.28;
    } else {
      units += 0.54;
    }
  }
  const weightFactor = bold ? 1.06 : 1.0;
  return units * fontSizePt * PT_TO_MM * weightFactor;
}

/**
 * Wraps a line of text cleanly to fit within maxWidthMm.
 * Breaks on spaces when possible, and hard-wraps single unbroken tokens (e.g. long URLs or IDs).
 */
export function wrapTextToWidthMm(
  text: string,
  maxWidthMm: number,
  fontSizePt: number,
  bold = false,
): string[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';

  const pushHardWrapped = (word: string) => {
    let chunk = '';
    for (const ch of word) {
      const candidate = chunk + ch;
      if (chunk.length > 0 && estimateTextWidthMm(candidate, fontSizePt, bold) > maxWidthMm) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk = candidate;
      }
    }
    if (chunk.length > 0) {
      current = chunk;
    }
  };

  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`;
    if (estimateTextWidthMm(candidate, fontSizePt, bold) <= maxWidthMm) {
      current = candidate;
    } else if (current.length === 0) {
      pushHardWrapped(word);
    } else {
      lines.push(current);
      current = '';
      if (estimateTextWidthMm(word, fontSizePt, bold) <= maxWidthMm) {
        current = word;
      } else {
        pushHardWrapped(word);
      }
    }
  }

  if (current.length > 0) {
    lines.push(current);
  }

  return lines;
}

/**
 * Computes the 8 line segments forming the 4 corner marks (L-shaped ticks) of an empty SIX field box.
 */
export function getCornerMarkSegments(
  x: number,
  y: number,
  w: number,
  h: number,
  tick = LAYOUT_MM.cornerTickLength,
): Array<{ x1: number; y1: number; x2: number; y2: number }> {
  return [
    // Top-left
    { x1: x, y1: y, x2: x + tick, y2: y },
    { x1: x, y1: y, x2: x, y2: y + tick },
    // Top-right
    { x1: x + w - tick, y1: y, x2: x + w, y2: y },
    { x1: x + w, y1: y, x2: x + w, y2: y + tick },
    // Bottom-left
    { x1: x, y1: y + h, x2: x + tick, y2: y + h },
    { x1: x, y1: y + h - tick, x2: x, y2: y + h },
    // Bottom-right
    { x1: x + w - tick, y1: y + h, x2: x + w, y2: y + h },
    { x1: x + w, y1: y + h - tick, x2: x + w, y2: y + h },
  ];
}
