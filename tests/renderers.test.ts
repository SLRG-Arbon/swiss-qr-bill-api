import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  renderQrBillPdf,
  renderQrBillRaster,
  renderQrBillSvg,
  validateQrBillInput,
} from '../src/qr-bill/index.js';

const SYNTHETIC_QR_IBAN = 'CH4431999123000889012';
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

const fullData = validateQrBillInput({
  creditorIban: SYNTHETIC_QR_IBAN,
  creditor: SYNTHETIC_CREDITOR,
  debtor: SYNTHETIC_DEBTOR,
  amount: 1949.75,
  currency: 'CHF',
  reference: '210000000003139471430009017',
  unstructuredMessage: 'Auftrag vom 15.06.2026 & <Test> "Štrba" €',
  language: 'de',
});

const emptyOptionalsData = validateQrBillInput({
  creditorIban: SYNTHETIC_QR_IBAN,
  creditor: SYNTHETIC_CREDITOR,
  currency: 'CHF',
  reference: '210000000003139471430009017',
  language: 'fr',
});

describe('SVG Renderer', () => {
  it('renders valid A4 and payment-slip SVGs with XML escaping and Swiss cross', () => {
    const svgA4 = renderQrBillSvg(fullData, 'a4');
    expect(svgA4.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(svgA4).toContain('width="210mm" height="297mm" viewBox="0 0 210 297"');
    expect(svgA4).toContain('Empfangsschein');
    expect(svgA4).toContain('Zahlteil');
    expect(svgA4).toContain('CH44 3199 9123 0008 8901 2');
    expect(svgA4).toContain('1 949.75');
    // XML escaping prevents injection
    expect(svgA4).toContain('&amp; &lt;Test&gt; &quot;Štrba&quot; €');
    // 7mm x 7mm Swiss cross outer white box + 6mm black box
    expect(svgA4).toContain('width="7" height="7" fill="#FFFFFF"');
    expect(svgA4).toContain('width="6" height="6" fill="#000000"');

    const svgSlip = renderQrBillSvg(emptyOptionalsData, 'payment-slip');
    expect(svgSlip).toContain('width="210mm" height="105mm" viewBox="0 0 210 105"');
    expect(svgSlip).toContain('Récépissé');
    expect(svgSlip).toContain('Section paiement');
    expect(svgSlip).toContain('Payable par (nom/adresse)');
  });

  it('renders official SIX v2.4 Romansh (rm) labels in SVG and PDF', async () => {
    const rmFull = validateQrBillInput({
      creditorIban: SYNTHETIC_QR_IBAN,
      creditor: SYNTHETIC_CREDITOR,
      debtor: SYNTHETIC_DEBTOR,
      amount: 250,
      currency: 'CHF',
      reference: '210000000003139471430009017',
      unstructuredMessage: 'Contribuziun 2026',
      language: 'rm',
    });

    const svgRm = renderQrBillSvg(rmFull, 'payment-slip');
    expect(svgRm).toContain('Quittanza');
    expect(svgRm).toContain('Part da pajament');
    expect(svgRm).toContain('Conto / Da pajar a');
    expect(svgRm).toContain('Referenza');
    expect(svgRm).toContain('Infurmaziuns supplementaras');
    expect(svgRm).toContain('Da pajar da');
    expect(svgRm).toContain('Valuta');
    expect(svgRm).toContain('Import');
    expect(svgRm).toContain('Post da recepziun');

    const rmEmpty = validateQrBillInput({
      creditorIban: SYNTHETIC_QR_IBAN,
      creditor: SYNTHETIC_CREDITOR,
      currency: 'CHF',
      reference: '210000000003139471430009017',
      language: 'rm',
    });
    expect(renderQrBillSvg(rmEmpty, 'payment-slip')).toContain('Da pajar da (num/adressa)');

    const pdfRm = await renderQrBillPdf(rmFull, 'payment-slip');
    expect(pdfRm.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});

describe('PDF Renderer', () => {
  it('generates valid PDF buffers with %PDF- magic bytes for a4 and payment-slip', async () => {
    const pdfA4 = await renderQrBillPdf(fullData, 'a4');
    expect(pdfA4.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfA4.length).toBeGreaterThan(2000);

    const pdfSlip = await renderQrBillPdf(emptyOptionalsData, 'payment-slip');
    expect(pdfSlip.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfSlip.length).toBeGreaterThan(2000);
  });
});

describe('Raster Renderer (sharp)', () => {
  it('produces valid PNG, JPG, and WebP buffers with expected magic bytes and DPI scaling', async () => {
    const png72 = await renderQrBillRaster(fullData, 'png', 'payment-slip', 72);
    const png300 = await renderQrBillRaster(fullData, 'png', 'payment-slip', 300);
    // PNG magic bytes: 89 50 4E 47
    expect(png72.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true);
    expect(png300.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true);

    const meta72 = await sharp(png72).metadata();
    const meta300 = await sharp(png300).metadata();
    expect(meta300.width!).toBeGreaterThan(meta72.width! * 3);
    expect(meta300.height!).toBeGreaterThan(meta72.height! * 3);

    const jpg = await renderQrBillRaster(fullData, 'jpg', 'payment-slip', 150);
    // JPEG magic bytes: FF D8 FF
    expect(jpg.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))).toBe(true);

    const webp = await renderQrBillRaster(fullData, 'webp', 'payment-slip', 150);
    // WebP magic bytes: RIFF....WEBP
    expect(webp.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(webp.subarray(8, 12).toString('ascii')).toBe('WEBP');
  });
});
