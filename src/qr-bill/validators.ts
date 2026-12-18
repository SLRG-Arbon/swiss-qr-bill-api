import {
  QrBillValidationError,
  type Currency,
  type Language,
  type QrBillData,
  type QrBillInput,
  type ReferenceType,
  type StructuredAddress,
  type ValidationErrorDetail,
} from './types.js';

const MOD10_TABLE = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5] as const;

/**
 * Checks whether a single Unicode code point is within the SIX Swiss Payment Standards v2.4
 * Extended Latin character set (IG QR-bill v2.4 §4.1.1).
 *
 * Allowed ranges:
 * - Basic Latin printable: U+0020..U+007E
 * - Latin-1 Supplement printable: U+00A0..U+00FF (excluding soft hyphen U+00AD)
 * - Latin Extended-A: U+0100..U+017F
 * - Romanian comma-below letters: U+0218..U+021B (Ș, ș, Ț, ț)
 * - Euro sign: U+20AC (€)
 */
export function isExtendedLatinCodePoint(cp: number): boolean {
  if (cp >= 0x0020 && cp <= 0x007e) return true;
  if (cp >= 0x00a0 && cp <= 0x00ff && cp !== 0x00ad) return true;
  if (cp >= 0x0100 && cp <= 0x017f) return true;
  if (cp >= 0x0218 && cp <= 0x021b) return true;
  if (cp === 0x20ac) return true;
  return false;
}

export function isExtendedLatin(value: string): boolean {
  for (const ch of value) {
    const cp = ch.codePointAt(0);
    if (cp === undefined || !isExtendedLatinCodePoint(cp)) {
      return false;
    }
  }
  return true;
}

/**
 * Computes ISO 7064 Mod-97-10 remainder over an alphanumeric string (A=10..Z=35).
 */
function mod97Alphanumeric(input: string): number {
  let remainder = 0;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      // '0'..'9'
      remainder = (remainder * 10 + (code - 48)) % 97;
    } else if (code >= 65 && code <= 90) {
      // 'A'..'Z' -> 10..35 (two decimal digits)
      const val = code - 55;
      remainder = (remainder * 100 + val) % 97;
    } else {
      return -1;
    }
  }
  return remainder;
}

/**
 * Removes all whitespace and uppercases an IBAN.
 */
export function normalizeIban(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

/**
 * Validates a Swiss (CH) or Liechtenstein (LI) IBAN according to ISO 13616 (Mod-97).
 */
export function isValidSwissIban(raw: string): boolean {
  const iban = normalizeIban(raw);
  // CH or LI, 2 check digits, 5-digit numeric IID, 12 alphanumeric account chars (21 chars total)
  if (!/^(CH|LI)[0-9]{2}[0-9]{5}[A-Z0-9]{12}$/.test(iban)) {
    return false;
  }
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  return mod97Alphanumeric(rearranged) === 1;
}

/**
 * Returns true if the IBAN is a valid CH/LI QR-IBAN (IID in range 30000..31999).
 */
export function isQrIban(raw: string): boolean {
  const iban = normalizeIban(raw);
  if (!isValidSwissIban(iban)) {
    return false;
  }
  const iid = Number.parseInt(iban.slice(4, 9), 10);
  return iid >= 30000 && iid <= 31999;
}

/**
 * Computes the recursive Modulo 10 check digit defined by SIX for 27-digit QRR references.
 */
export function computeMod10CheckDigit(digits: string): number {
  if (!/^[0-9]+$/.test(digits)) {
    throw new Error('Mod-10 input must contain only ASCII digits');
  }
  let carry = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = digits.charCodeAt(i) - 48;
    carry = MOD10_TABLE[(carry + d) % 10]!;
  }
  return (10 - carry) % 10;
}

/**
 * Generates a 27-digit QRR by left-padding a 1..26 digit numeric reference and appending
 * the recursive Modulo 10 check digit. Rejects all-zero references per SIX v2.4 §2.12.1.
 */
export function generateQrr(numericInput: string): string {
  const cleaned = numericInput.replace(/\s+/g, '');
  if (!/^[0-9]{1,26}$/.test(cleaned) || /^0+$/.test(cleaned)) {
    throw new Error(
      'QRR input for generation must contain 1 to 26 numeric digits and must not be all zeros',
    );
  }
  const padded = cleaned.padStart(26, '0');
  const checkDigit = computeMod10CheckDigit(padded);
  return `${padded}${checkDigit}`;
}

/**
 * Strictly validates a 27-digit QRR reference including its recursive Modulo 10 check digit
 * and non-all-zero rule per SIX v2.4 §2.12.1.
 */
export function isValidQrr(raw: string): boolean {
  const cleaned = raw.replace(/\s+/g, '');
  if (!/^[0-9]{27}$/.test(cleaned) || /^0+$/.test(cleaned)) {
    return false;
  }
  const expected = computeMod10CheckDigit(cleaned.slice(0, 26));
  return expected === cleaned.charCodeAt(26) - 48;
}

/**
 * Normalizes a QRR reference:
 * - 1..26 non-zero digits -> left-pads to 26 digits and appends Mod-10 check digit
 * - 27 non-zero digits -> validates Mod-10 check digit strictly
 * - anything else (including all zeros) -> returns null
 */
export function normalizeOrGenerateQrr(raw: string): string | null {
  const cleaned = raw.replace(/\s+/g, '');
  if (/^0+$/.test(cleaned)) {
    return null;
  }
  if (/^[0-9]{1,26}$/.test(cleaned)) {
    return generateQrr(cleaned);
  }
  if (/^[0-9]{27}$/.test(cleaned)) {
    return isValidQrr(cleaned) ? cleaned : null;
  }
  return null;
}

/**
 * Validates an ISO 11649 Creditor Reference (SCOR, e.g. RF18539007547034).
 */
export function isValidScor(raw: string): boolean {
  const cleaned = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^RF[0-9]{2}[A-Z0-9]{1,21}$/.test(cleaned)) {
    return false;
  }
  const rearranged = cleaned.slice(4) + cleaned.slice(0, 4);
  return mod97Alphanumeric(rearranged) === 1;
}

export function normalizeScor(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

/**
 * Validates a SIX v2.4 Structured Address (type S).
 * Required: name, postalCode, city, countryCode.
 * Optional: street, houseNumber (houseNumber requires street).
 */
export function validateStructuredAddress(
  address: StructuredAddress,
  prefix: string,
  errors: ValidationErrorDetail[],
): StructuredAddress {
  const name = address.name.trim();
  const street = address.street?.trim() || undefined;
  const houseNumber = address.houseNumber?.trim() || undefined;
  const postalCode = address.postalCode.trim();
  const city = address.city.trim();
  const countryCode = address.countryCode.trim().toUpperCase();

  if (name.length === 0) {
    errors.push({ field: `${prefix}.name`, message: 'Name is required' });
  } else if (name.length > 70) {
    errors.push({ field: `${prefix}.name`, message: 'Name must be at most 70 characters' });
  } else if (!isExtendedLatin(name)) {
    errors.push({
      field: `${prefix}.name`,
      message: 'Name contains characters outside the SIX v2.4 Extended Latin set',
    });
  }

  if (street !== undefined) {
    if (street.length > 70) {
      errors.push({ field: `${prefix}.street`, message: 'Street must be at most 70 characters' });
    } else if (!isExtendedLatin(street)) {
      errors.push({
        field: `${prefix}.street`,
        message: 'Street contains characters outside the SIX v2.4 Extended Latin set',
      });
    }
  }

  if (houseNumber !== undefined) {
    if (street === undefined) {
      errors.push({
        field: `${prefix}.houseNumber`,
        message: 'House number cannot be specified without a street',
      });
    }
    if (houseNumber.length > 16) {
      errors.push({
        field: `${prefix}.houseNumber`,
        message: 'House number must be at most 16 characters',
      });
    } else if (!isExtendedLatin(houseNumber)) {
      errors.push({
        field: `${prefix}.houseNumber`,
        message: 'House number contains characters outside the SIX v2.4 Extended Latin set',
      });
    }
  }

  if (postalCode.length === 0) {
    errors.push({ field: `${prefix}.postalCode`, message: 'Postal code is required' });
  } else if (postalCode.length > 16) {
    errors.push({
      field: `${prefix}.postalCode`,
      message: 'Postal code must be at most 16 characters',
    });
  } else if (!isExtendedLatin(postalCode)) {
    errors.push({
      field: `${prefix}.postalCode`,
      message: 'Postal code contains characters outside the SIX v2.4 Extended Latin set',
    });
  }

  if (city.length === 0) {
    errors.push({ field: `${prefix}.city`, message: 'City is required' });
  } else if (city.length > 35) {
    errors.push({ field: `${prefix}.city`, message: 'City must be at most 35 characters' });
  } else if (!isExtendedLatin(city)) {
    errors.push({
      field: `${prefix}.city`,
      message: 'City contains characters outside the SIX v2.4 Extended Latin set',
    });
  }

  if (!/^[A-Z]{2}$/.test(countryCode)) {
    errors.push({
      field: `${prefix}.countryCode`,
      message: 'Country code must be a 2-letter ISO 3166-1 alpha-2 code (e.g. CH)',
    });
  }

  return {
    name,
    ...(street !== undefined ? { street } : {}),
    ...(houseNumber !== undefined ? { houseNumber } : {}),
    postalCode,
    city,
    countryCode,
  };
}

/**
 * Validates and normalizes full QR-bill input according to SIX Swiss Payment Standards v2.4.
 * Throws QrBillValidationError with structured details on any violation.
 */
export function validateQrBillInput(input: QrBillInput): QrBillData {
  const errors: ValidationErrorDetail[] = [];

  const creditorIban = normalizeIban(input.creditorIban);
  const validIban = isValidSwissIban(creditorIban);
  if (!validIban) {
    errors.push({
      field: 'creditorIban',
      message: 'Creditor IBAN must be a valid CH or LI IBAN passing ISO 13616 Mod-97',
    });
  }

  const creditor = validateStructuredAddress(input.creditor, 'creditor', errors);
  const debtor = input.debtor
    ? validateStructuredAddress(input.debtor, 'debtor', errors)
    : undefined;

  const currency: Currency = input.currency ?? 'CHF';
  if (currency !== 'CHF' && currency !== 'EUR') {
    errors.push({ field: 'currency', message: 'Currency must be CHF or EUR' });
  }

  const language: Language = input.language ?? 'de';
  if (
    language !== 'de' &&
    language !== 'fr' &&
    language !== 'it' &&
    language !== 'en' &&
    language !== 'rm'
  ) {
    errors.push({ field: 'language', message: 'Language must be one of de, fr, it, en, rm' });
  }

  let amountFormatted: string | undefined;
  let amount: number | undefined;
  if (input.amount !== undefined) {
    if (
      typeof input.amount !== 'number' ||
      !Number.isFinite(input.amount) ||
      input.amount < 0.01 ||
      input.amount > 999999999.99
    ) {
      errors.push({
        field: 'amount',
        message: 'Amount must be a number between 0.01 and 999999999.99',
      });
    } else if (Math.abs(input.amount * 100 - Math.round(input.amount * 100)) > 1e-6) {
      errors.push({
        field: 'amount',
        message: 'Amount must have at most 2 decimal places',
      });
    } else {
      amount = Math.round(input.amount * 100) / 100;
      amountFormatted = amount.toFixed(2);
    }
  }

  // Reference & currency validation (SIX v2.4 §2.8, §2.10, §2.12, §4.2.2, §4.3.2)
  let referenceType: ReferenceType = 'NON';
  let reference = '';
  const rawRef = input.reference?.trim() ?? '';

  if (validIban) {
    const qrIban = isQrIban(creditorIban);
    if (qrIban) {
      if (currency === 'EUR') {
        errors.push({
          field: 'currency',
          message:
            'QR-IBAN and QR references (QRR) are exclusively permitted for CHF invoices under SIX v2.4; use a regular IBAN for EUR',
        });
      }
      if (rawRef.length === 0) {
        errors.push({
          field: 'reference',
          message: 'A QRR reference is mandatory when using a QR-IBAN',
        });
      } else if (/^RF/i.test(rawRef.replace(/\s+/g, ''))) {
        errors.push({
          field: 'reference',
          message:
            'SCOR (RF...) references cannot be used with a QR-IBAN; provide a numeric QRR reference',
        });
      } else {
        const normalizedQrr = normalizeOrGenerateQrr(rawRef);
        if (normalizedQrr === null) {
          errors.push({
            field: 'reference',
            message:
              'Invalid QRR reference: provide 1-26 non-zero digits (check digit auto-appended) or a valid non-zero 27-digit QRR with valid Mod-10 check digit',
          });
        } else {
          referenceType = 'QRR';
          reference = normalizedQrr;
        }
      }
    } else {
      // Regular IBAN: forbids QRR, allows SCOR or NON (both CHF and EUR)
      if (rawRef.length === 0) {
        referenceType = 'NON';
        reference = '';
      } else {
        const compactRef = rawRef.replace(/\s+/g, '').toUpperCase();
        if (compactRef.startsWith('RF')) {
          if (!isValidScor(compactRef)) {
            errors.push({
              field: 'reference',
              message: 'Invalid SCOR (ISO 11649 RF...) reference checksum or format',
            });
          } else {
            referenceType = 'SCOR';
            reference = normalizeScor(compactRef);
          }
        } else if (/^[0-9]+$/.test(compactRef)) {
          errors.push({
            field: 'reference',
            message:
              'QRR numeric references are forbidden with a regular IBAN; use a SCOR (RF...) reference or omit reference',
          });
        } else {
          errors.push({
            field: 'reference',
            message:
              'Invalid reference for a regular IBAN; provide a valid SCOR (RF...) reference or omit reference',
          });
        }
      }
    }
  }

  let unstructuredMessage: string | undefined;
  if (input.unstructuredMessage !== undefined) {
    const trimmed = input.unstructuredMessage.trim();
    if (trimmed.length > 0) {
      if (trimmed.length > 140) {
        errors.push({
          field: 'unstructuredMessage',
          message: 'Unstructured message must be at most 140 characters',
        });
      } else if (!isExtendedLatin(trimmed)) {
        errors.push({
          field: 'unstructuredMessage',
          message:
            'Unstructured message contains characters outside the SIX v2.4 Extended Latin set',
        });
      } else {
        unstructuredMessage = trimmed;
      }
    }
  }

  if (errors.length > 0) {
    throw new QrBillValidationError(errors);
  }

  return {
    creditorIban,
    creditor,
    ...(debtor !== undefined ? { debtor } : {}),
    ...(amount !== undefined ? { amount, amountFormatted } : {}),
    currency,
    referenceType,
    reference,
    ...(unstructuredMessage !== undefined ? { unstructuredMessage } : {}),
    language,
  };
}

// ============================================================================
// SIX v2.4 Visual Display Formatters
// ============================================================================

export function formatIbanForDisplay(iban: string): string {
  const clean = normalizeIban(iban);
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

export function formatQrrForDisplay(qrr: string): string {
  const clean = qrr.replace(/\s+/g, '');
  if (clean.length !== 27) return clean;
  // SIX visual format: 2 digits + five 5-digit groups
  return `${clean.slice(0, 2)} ${clean.slice(2, 7)} ${clean.slice(7, 12)} ${clean.slice(12, 17)} ${clean.slice(17, 22)} ${clean.slice(22, 27)}`;
}

export function formatScorForDisplay(scor: string): string {
  const clean = normalizeScor(scor);
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

export function formatReferenceForDisplay(type: ReferenceType, ref: string): string {
  if (type === 'QRR') return formatQrrForDisplay(ref);
  if (type === 'SCOR') return formatScorForDisplay(ref);
  return '';
}

export function formatAmountForDisplay(amount: number): string {
  const [intPart = '0', fracPart = '00'] = amount.toFixed(2).split('.');
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${groupedInt}.${fracPart}`;
}

/**
 * Formats a SIX v2.4 structured address into printable lines.
 * Per SIX v2.4 §3.5.4: country prefix is omitted for CH and LI, and prefixed (e.g. "DE-10115 Berlin") for other countries.
 */
export function formatAddressLines(address: StructuredAddress): string[] {
  const lines: string[] = [address.name];
  if (address.street) {
    lines.push(address.houseNumber ? `${address.street} ${address.houseNumber}` : address.street);
  }
  const cityLine =
    address.countryCode === 'CH' || address.countryCode === 'LI'
      ? `${address.postalCode} ${address.city}`
      : `${address.countryCode}-${address.postalCode} ${address.city}`;
  lines.push(cityLine);
  return lines;
}
