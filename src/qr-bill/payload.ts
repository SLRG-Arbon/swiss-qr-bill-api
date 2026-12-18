import QRCode from 'qrcode';
import { QrBillValidationError, type QrBillData, type QrMatrix } from './types.js';

const MAX_PAYLOAD_UTF8_BYTES = 997;

/**
 * Builds the official SIX Swiss Payment Standards v2.4 SPC v0200 payload string.
 * Per IG QR-bill v2.4 §4.2.2, Version remains fixed at "0200" for all 2.x specifications.
 *
 * Structure (exact 31 lines when Billing Information and Alternative Procedures are empty):
 *  1. QRType: "SPC"
 *  2. Version: "0200"
 *  3. Coding: "1" (UTF-8)
 *  4. Account (IBAN / QR-IBAN without spaces)
 *  5-11. Creditor structured address (S, Name, Street, HouseNumber, PostalCode, City, Country)
 * 12-18. Ultimate Creditor (7 empty lines reserved for future use)
 * 19. Amount (e.g. "1949.75" or empty)
 * 20. Currency ("CHF" or "EUR")
 * 21-27. Ultimate Debtor structured address (7 lines, or 7 empty lines if omitted)
 * 28. Reference type ("QRR", "SCOR", or "NON")
 * 29. Reference (normalized, no spaces, or empty)
 * 30. Unstructured message (or empty)
 * 31. Trailer: "EPD"
 *
 * Line separator is strictly LF ("\n"), with no trailing newline after EPD.
 */
export function buildSpcPayload(data: QrBillData): string {
  const debtorLines: string[] = data.debtor
    ? [
        'S',
        data.debtor.name,
        data.debtor.street ?? '',
        data.debtor.houseNumber ?? '',
        data.debtor.postalCode,
        data.debtor.city,
        data.debtor.countryCode,
      ]
    : ['', '', '', '', '', '', ''];

  const lines: string[] = [
    'SPC',
    '0200',
    '1',
    data.creditorIban,
    'S',
    data.creditor.name,
    data.creditor.street ?? '',
    data.creditor.houseNumber ?? '',
    data.creditor.postalCode,
    data.creditor.city,
    data.creditor.countryCode,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    data.amountFormatted ?? '',
    data.currency,
    ...debtorLines,
    data.referenceType,
    data.reference,
    data.unstructuredMessage ?? '',
    'EPD',
  ];

  const payload = lines.join('\n');
  const utf8Bytes = Buffer.byteLength(payload, 'utf8');
  if (utf8Bytes > MAX_PAYLOAD_UTF8_BYTES) {
    throw new QrBillValidationError([
      {
        field: 'payload',
        message: `SPC v0200 payload exceeds maximum UTF-8 size of ${MAX_PAYLOAD_UTF8_BYTES} bytes (${utf8Bytes} bytes)`,
      },
    ]);
  }

  return payload;
}

/**
 * Generates the raw QR code boolean module matrix using Error Correction Level M
 * and explicit UTF-8 byte mode encoding per SIX Swiss Payment Standards v2.4.
 */
export function generateQrMatrix(payload: string): QrMatrix {
  const utf8Bytes = new Uint8Array(Buffer.from(payload, 'utf8'));
  const qr = QRCode.create([{ data: utf8Bytes, mode: 'byte' }], {
    errorCorrectionLevel: 'M',
  });

  const { size, data } = qr.modules;
  return {
    size,
    get(row: number, col: number): boolean {
      if (row < 0 || col < 0 || row >= size || col >= size) {
        return false;
      }
      return Boolean(data[row * size + col]);
    },
  };
}
