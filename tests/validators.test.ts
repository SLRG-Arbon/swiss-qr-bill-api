import { describe, expect, it } from 'vitest';
import {
  QrBillValidationError,
  computeMod10CheckDigit,
  formatAddressLines,
  formatAmountForDisplay,
  formatIbanForDisplay,
  formatQrrForDisplay,
  formatScorForDisplay,
  generateQrr,
  isExtendedLatin,
  isQrIban,
  isValidQrr,
  isValidScor,
  isValidSwissIban,
  normalizeOrGenerateQrr,
  validateQrBillInput,
} from '../src/qr-bill/index.js';

// Strictly synthetic official SIX specification test IBANs & addresses
const SYNTHETIC_QR_IBAN = 'CH4431999123000889012';
const SYNTHETIC_REGULAR_IBAN = 'CH9300762011623852957';
const SYNTHETIC_QRR = '210000000003139471430009017';
const SYNTHETIC_SCOR = 'RF18539007547034';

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

describe('IBAN Mod-97 & QR-IBAN detection', () => {
  it('accepts valid synthetic CH/LI IBANs with or without spaces', () => {
    expect(isValidSwissIban(SYNTHETIC_QR_IBAN)).toBe(true);
    expect(isValidSwissIban('CH44 3199 9123 0008 8901 2')).toBe(true);
    expect(isValidSwissIban(SYNTHETIC_REGULAR_IBAN)).toBe(true);
    expect(isValidSwissIban('LI21 0881 0000 2324 013A A')).toBe(true);
  });

  it('rejects invalid IBAN checksums, lengths, and non-CH/LI countries', () => {
    expect(isValidSwissIban('CH4531999123000889012')).toBe(false); // bad Mod-97
    expect(isValidSwissIban('DE89370400440532013000')).toBe(false); // DE unsupported
    expect(isValidSwissIban('CH443199912300088901')).toBe(false); // too short
    expect(isValidSwissIban('')).toBe(false);
  });

  it('detects QR-IBAN IID boundaries (30000..31999)', () => {
    // Helper to build a valid Mod-97 CH IBAN for any 5-digit IID
    const makeSyntheticChIban = (iid: string): string => {
      const bban = `${iid}123000889012`;
      const numStr = `${bban}121700`; // CH -> 12 17, check 00
      let rem = 0;
      for (const ch of numStr) {
        rem = (rem * 10 + Number(ch)) % 97;
      }
      const check = String(98 - rem).padStart(2, '0');
      return `CH${check}${bban}`;
    };

    expect(isQrIban(SYNTHETIC_QR_IBAN)).toBe(true);
    expect(isQrIban(SYNTHETIC_REGULAR_IBAN)).toBe(false);
    expect(isQrIban(makeSyntheticChIban('29999'))).toBe(false);
    expect(isQrIban(makeSyntheticChIban('30000'))).toBe(true);
    expect(isQrIban(makeSyntheticChIban('31999'))).toBe(true);
    expect(isQrIban(makeSyntheticChIban('32000'))).toBe(false);
  });
});

describe('QRR recursive Mod-10 & SCOR ISO 11649 validation', () => {
  it('computes Mod-10 check digit and validates official synthetic QRR', () => {
    expect(computeMod10CheckDigit('21000000000313947143000901')).toBe(7);
    expect(isValidQrr(SYNTHETIC_QRR)).toBe(true);
    expect(isValidQrr('21 00000 00003 13947 14300 09017')).toBe(true);
    expect(isValidQrr('210000000003139471430009018')).toBe(false); // wrong check digit
    expect(isValidQrr('000000000000000000000000000')).toBe(false); // all zeros forbidden (SIX v2.4 §2.12.1)
    expect(isValidQrr('12345')).toBe(false);
  });

  it('generates padded 27-digit QRR for <= 26 non-zero numeric digits and strictly validates 27-digit QRR', () => {
    const generated = generateQrr('21000000000313947143000901');
    expect(generated).toBe(SYNTHETIC_QRR);
    expect(isValidQrr(generated)).toBe(true);

    const shortGen = normalizeOrGenerateQrr('123456');
    expect(shortGen).not.toBeNull();
    expect(shortGen).toHaveLength(27);
    expect(shortGen?.startsWith('00000000000000000000123456')).toBe(true);
    expect(isValidQrr(shortGen!)).toBe(true);

    expect(normalizeOrGenerateQrr(SYNTHETIC_QRR)).toBe(SYNTHETIC_QRR);
    expect(normalizeOrGenerateQrr('210000000003139471430009010')).toBeNull();
    expect(normalizeOrGenerateQrr('0')).toBeNull();
    expect(normalizeOrGenerateQrr('000000000000000000000000000')).toBeNull();
    expect(() => generateQrr('0000')).toThrow();
    expect(normalizeOrGenerateQrr('ABC123')).toBeNull();
  });

  it('validates ISO 11649 SCOR (RF...) references', () => {
    expect(isValidScor(SYNTHETIC_SCOR)).toBe(true);
    expect(isValidScor('RF18 5390 0754 7034')).toBe(true);
    expect(isValidScor('RF19539007547034')).toBe(false); // bad checksum
    expect(isValidScor('XX18539007547034')).toBe(false);
    expect(isValidScor('RF18')).toBe(false);
  });
});

describe('Extended Latin & SIX v2.4 cross-field rules', () => {
  it('accepts SIX v2.4 Extended Latin characters and rejects unsupported Unicode/controls', () => {
    expect(isExtendedLatin('Müller-Štrba Čačić Łódź Ștefan Țepeș 100€')).toBe(true);
    expect(isExtendedLatin('Line1\nLine2')).toBe(false);
    expect(isExtendedLatin('Hello 🚀')).toBe(false);
    expect(isExtendedLatin('Кириллица')).toBe(false);
    expect(isExtendedLatin('Soft\u00ADHyphen')).toBe(false);
  });

  it('enforces QR-IBAN requires QRR and regular IBAN forbids QRR', () => {
    // QR-IBAN without reference -> rejected
    expect(() =>
      validateQrBillInput({
        creditorIban: SYNTHETIC_QR_IBAN,
        creditor: SYNTHETIC_CREDITOR,
      }),
    ).toThrow(QrBillValidationError);

    // QR-IBAN with SCOR -> rejected
    expect(() =>
      validateQrBillInput({
        creditorIban: SYNTHETIC_QR_IBAN,
        creditor: SYNTHETIC_CREDITOR,
        reference: SYNTHETIC_SCOR,
      }),
    ).toThrow(QrBillValidationError);

    // QR-IBAN with short numeric input -> auto-generated 27-digit QRR
    const autoQrr = validateQrBillInput({
      creditorIban: SYNTHETIC_QR_IBAN,
      creditor: SYNTHETIC_CREDITOR,
      reference: '42',
    });
    expect(autoQrr.referenceType).toBe('QRR');
    expect(autoQrr.reference).toHaveLength(27);
    expect(isValidQrr(autoQrr.reference)).toBe(true);

    // Regular IBAN with QRR -> rejected
    expect(() =>
      validateQrBillInput({
        creditorIban: SYNTHETIC_REGULAR_IBAN,
        creditor: SYNTHETIC_CREDITOR,
        reference: SYNTHETIC_QRR,
      }),
    ).toThrow(QrBillValidationError);

    // Regular IBAN with SCOR -> accepted
    const scorData = validateQrBillInput({
      creditorIban: SYNTHETIC_REGULAR_IBAN,
      creditor: SYNTHETIC_CREDITOR,
      reference: SYNTHETIC_SCOR,
    });
    expect(scorData.referenceType).toBe('SCOR');
    expect(scorData.reference).toBe(SYNTHETIC_SCOR);

    // Regular IBAN with no reference -> NON
    const nonData = validateQrBillInput({
      creditorIban: SYNTHETIC_REGULAR_IBAN,
      creditor: SYNTHETIC_CREDITOR,
    });
    expect(nonData.referenceType).toBe('NON');
    expect(nonData.reference).toBe('');
  });

  it('enforces SIX v2.4 EUR rules (QR-IBAN/QRR CHF-only; regular IBAN allows EUR with SCOR/NON) and Romansh (rm)', () => {
    // QR-IBAN + EUR -> strictly rejected under SIX v2.4
    expect(() =>
      validateQrBillInput({
        creditorIban: SYNTHETIC_QR_IBAN,
        creditor: SYNTHETIC_CREDITOR,
        currency: 'EUR',
        reference: SYNTHETIC_QRR,
      }),
    ).toThrow(QrBillValidationError);

    // Regular IBAN + EUR + SCOR -> accepted
    const eurScor = validateQrBillInput({
      creditorIban: SYNTHETIC_REGULAR_IBAN,
      creditor: SYNTHETIC_CREDITOR,
      currency: 'EUR',
      reference: SYNTHETIC_SCOR,
    });
    expect(eurScor.currency).toBe('EUR');
    expect(eurScor.referenceType).toBe('SCOR');

    // Regular IBAN + EUR + NON + unstructuredMessage -> accepted
    const eurMsg = validateQrBillInput({
      creditorIban: SYNTHETIC_REGULAR_IBAN,
      creditor: SYNTHETIC_CREDITOR,
      currency: 'EUR',
      unstructuredMessage: 'Invoice 2026-01',
    });
    expect(eurMsg.currency).toBe('EUR');
    expect(eurMsg.referenceType).toBe('NON');

    // Romansh (rm) correspondence language -> accepted per SIX v2.4 §3.2
    const rmData = validateQrBillInput({
      creditorIban: SYNTHETIC_QR_IBAN,
      creditor: SYNTHETIC_CREDITOR,
      currency: 'CHF',
      reference: SYNTHETIC_QRR,
      language: 'rm',
    });
    expect(rmData.language).toBe('rm');
  });

  it('validates structured address requirements and optional street/houseNumber rules', () => {
    // Missing street & houseNumber is allowed per SIX v2.3
    const withoutStreet = validateQrBillInput({
      creditorIban: SYNTHETIC_REGULAR_IBAN,
      creditor: {
        name: 'Robert Schneider AG',
        postalCode: '2501',
        city: 'Biel',
        countryCode: 'CH',
      },
      debtor: {
        name: 'Pia-Maria Rutschmann-Schnyder',
        postalCode: '9400',
        city: 'Rorschach',
        countryCode: 'CH',
      },
    });
    expect(withoutStreet.creditor.street).toBeUndefined();
    expect(withoutStreet.debtor?.street).toBeUndefined();

    // houseNumber without street -> rejected
    expect(() =>
      validateQrBillInput({
        creditorIban: SYNTHETIC_REGULAR_IBAN,
        creditor: SYNTHETIC_CREDITOR,
        debtor: {
          name: 'Test Debtor',
          houseNumber: '10',
          postalCode: '8000',
          city: 'Zürich',
          countryCode: 'CH',
        },
      }),
    ).toThrow(QrBillValidationError);

    // Missing required city/postalCode -> rejected
    expect(() =>
      validateQrBillInput({
        creditorIban: SYNTHETIC_REGULAR_IBAN,
        creditor: SYNTHETIC_CREDITOR,
        debtor: {
          ...SYNTHETIC_DEBTOR,
          city: '',
        },
      }),
    ).toThrow(QrBillValidationError);
  });

  it('formats display fields per SIX visual guidelines', () => {
    expect(formatIbanForDisplay(SYNTHETIC_QR_IBAN)).toBe('CH44 3199 9123 0008 8901 2');
    expect(formatQrrForDisplay(SYNTHETIC_QRR)).toBe('21 00000 00003 13947 14300 09017');
    expect(formatScorForDisplay(SYNTHETIC_SCOR)).toBe('RF18 5390 0754 7034');
    expect(formatAmountForDisplay(1949.75)).toBe('1 949.75');
    expect(formatAddressLines(SYNTHETIC_CREDITOR)).toEqual([
      'Robert Schneider AG',
      'Rue du Lac 1268',
      '2501 Biel',
    ]);
    expect(
      formatAddressLines({
        name: 'Muster GmbH',
        street: 'Hauptstrasse',
        houseNumber: '1',
        postalCode: '10115',
        city: 'Berlin',
        countryCode: 'DE',
      }),
    ).toEqual(['Muster GmbH', 'Hauptstrasse 1', 'DE-10115 Berlin']);
  });
});
