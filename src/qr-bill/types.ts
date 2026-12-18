export type Currency = 'CHF' | 'EUR';
export type Language = 'de' | 'fr' | 'it' | 'en' | 'rm';
export type ReferenceType = 'QRR' | 'SCOR' | 'NON';
export type OutputFormat = 'pdf' | 'svg' | 'png' | 'jpg' | 'webp';
export type OutputSize = 'a4' | 'payment-slip';

export interface StructuredAddress {
  name: string;
  street?: string;
  houseNumber?: string;
  postalCode: string;
  city: string;
  countryCode: string;
}

export interface QrBillInput {
  creditorIban: string;
  creditor: StructuredAddress;
  debtor?: StructuredAddress;
  amount?: number;
  currency?: Currency;
  reference?: string;
  unstructuredMessage?: string;
  language?: Language;
}

export interface QrBillData {
  creditorIban: string;
  creditor: StructuredAddress;
  debtor?: StructuredAddress;
  amount?: number;
  amountFormatted?: string;
  currency: Currency;
  referenceType: ReferenceType;
  reference: string;
  unstructuredMessage?: string;
  language: Language;
}

export interface ValidationErrorDetail {
  field: string;
  message: string;
}

export class QrBillValidationError extends Error {
  public readonly details: ValidationErrorDetail[];

  constructor(details: ValidationErrorDetail[]) {
    super('QR-bill validation failed');
    this.name = 'QrBillValidationError';
    this.details = details;
  }
}

export interface QrMatrix {
  size: number;
  get(row: number, col: number): boolean;
}
