import { describe, expect, it } from 'vitest';
import { buildSpcPayload, generateQrMatrix, validateQrBillInput } from '../src/qr-bill/index.js';

const SYNTHETIC_QR_IBAN = 'CH4431999123000889012';
const SYNTHETIC_REGULAR_IBAN = 'CH9300762011623852957';

const SYNTHETIC_CREDITOR = {
  name: 'Robert Schneider AG',
  street: 'Rue du Lac',
  houseNumber: '1268',
  postalCode: '2501',
  city: 'Biel',
  countryCode: 'CH',
};

const SYNTHETIC_DEBTOR = {
  name: 'Pia-Maria Rutschmann-Schnyder',
  street: 'Grosse Marktgasse',
  houseNumber: '28',
  postalCode: '9400',
  city: 'Rorschach',
  countryCode: 'CH',
};

describe('SPC v0200 Payload Builder', () => {
  it('produces exact 31-line SPC v0200 payload with populated debtor and QRR', () => {
    const data = validateQrBillInput({
      creditorIban: SYNTHETIC_QR_IBAN,
      creditor: SYNTHETIC_CREDITOR,
      debtor: SYNTHETIC_DEBTOR,
      amount: 1949.75,
      currency: 'CHF',
      reference: '210000000003139471430009017',
      unstructuredMessage: 'Auftrag vom 15.06.2026',
      language: 'de',
    });

    const payload = buildSpcPayload(data);
    expect(payload.includes('\r')).toBe(false);
    expect(payload.endsWith('\n')).toBe(false);

    const lines = payload.split('\n');
    expect(lines).toHaveLength(31);
    expect(lines).toEqual([
      'SPC',
      '0200',
      '1',
      'CH4431999123000889012',
      'S',
      'Robert Schneider AG',
      'Rue du Lac',
      '1268',
      '2501',
      'Biel',
      'CH',
      '', // 12: Ultimate Creditor Address Type
      '', // 13
      '', // 14
      '', // 15
      '', // 16
      '', // 17
      '', // 18
      '1949.75',
      'CHF',
      'S',
      'Pia-Maria Rutschmann-Schnyder',
      'Grosse Marktgasse',
      '28',
      '9400',
      'Rorschach',
      'CH',
      'QRR',
      '210000000003139471430009017',
      'Auftrag vom 15.06.2026',
      'EPD',
    ]);
  });

  it('produces 7 empty debtor lines and empty amount when omitted (NON reference)', () => {
    const data = validateQrBillInput({
      creditorIban: SYNTHETIC_REGULAR_IBAN,
      creditor: SYNTHETIC_CREDITOR,
      currency: 'EUR',
    });

    const lines = buildSpcPayload(data).split('\n');
    expect(lines).toHaveLength(31);
    expect(lines[18]).toBe(''); // Amount
    expect(lines[19]).toBe('EUR'); // Currency
    expect(lines.slice(20, 27)).toEqual(['', '', '', '', '', '', '']); // Empty debtor
    expect(lines[27]).toBe('NON');
    expect(lines[28]).toBe('');
    expect(lines[29]).toBe('');
    expect(lines[30]).toBe('EPD');
  });

  it('generates a valid QR module matrix with Extended Latin UTF-8 payload', () => {
    const data = validateQrBillInput({
      creditorIban: SYNTHETIC_REGULAR_IBAN,
      creditor: { ...SYNTHETIC_CREDITOR, name: 'Štrba & Ștefan AG' },
      unstructuredMessage: 'Rechnung € 100 - Łódź',
    });

    const payload = buildSpcPayload(data);
    const matrix = generateQrMatrix(payload);
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    // Top-left finder pattern corner must be dark
    expect(matrix.get(0, 0)).toBe(true);
    expect(matrix.get(0, 6)).toBe(true);
    expect(matrix.get(6, 0)).toBe(true);
  });
});
