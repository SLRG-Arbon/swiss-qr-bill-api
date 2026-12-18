import type { Language } from './types.js';

export interface QrBillLabels {
  paymentPart: string;
  accountPayableTo: string;
  reference: string;
  additionalInfo: string;
  currency: string;
  amount: string;
  receipt: string;
  acceptancePoint: string;
  payableBy: string;
  payableByEmpty: string;
}

/**
 * Official SIX Swiss Payment Standards v2.4 localized headings (IG QR-bill v2.4, Anhang C).
 */
export const QR_BILL_LABELS: Readonly<Record<Language, QrBillLabels>> = {
  de: {
    paymentPart: 'Zahlteil',
    accountPayableTo: 'Konto / Zahlbar an',
    reference: 'Referenz',
    additionalInfo: 'Zusätzliche Informationen',
    currency: 'Währung',
    amount: 'Betrag',
    receipt: 'Empfangsschein',
    acceptancePoint: 'Annahmestelle',
    payableBy: 'Zahlbar durch',
    payableByEmpty: 'Zahlbar durch (Name/Adresse)',
  },
  fr: {
    paymentPart: 'Section paiement',
    accountPayableTo: 'Compte / Payable à',
    reference: 'Référence',
    additionalInfo: 'Informations supplémentaires',
    currency: 'Monnaie',
    amount: 'Montant',
    receipt: 'Récépissé',
    acceptancePoint: 'Point de dépôt',
    payableBy: 'Payable par',
    payableByEmpty: 'Payable par (nom/adresse)',
  },
  it: {
    paymentPart: 'Sezione pagamento',
    accountPayableTo: 'Conto / Pagabile a',
    reference: 'Riferimento',
    additionalInfo: 'Informazioni supplementari',
    currency: 'Valuta',
    amount: 'Importo',
    receipt: 'Ricevuta',
    acceptancePoint: 'Punto di accettazione',
    payableBy: 'Pagabile da',
    payableByEmpty: 'Pagabile da (nome/indirizzo)',
  },
  en: {
    paymentPart: 'Payment part',
    accountPayableTo: 'Account / Payable to',
    reference: 'Reference',
    additionalInfo: 'Additional information',
    currency: 'Currency',
    amount: 'Amount',
    receipt: 'Receipt',
    acceptancePoint: 'Acceptance point',
    payableBy: 'Payable by',
    payableByEmpty: 'Payable by (name/address)',
  },
  rm: {
    paymentPart: 'Part da pajament',
    accountPayableTo: 'Conto / Da pajar a',
    reference: 'Referenza',
    additionalInfo: 'Infurmaziuns supplementaras',
    currency: 'Valuta',
    amount: 'Import',
    receipt: 'Quittanza',
    acceptancePoint: 'Post da recepziun',
    payableBy: 'Da pajar da',
    payableByEmpty: 'Da pajar da (num/adressa)',
  },
};
