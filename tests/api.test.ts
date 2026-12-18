import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const TEST_TOKEN = 'synthetic-test-token-for-unit-tests-only-123456';

function createTestEnv(overrides: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'test',
    PORT: '8080',
    API_TOKEN: TEST_TOKEN,
    CREDITOR_IBAN: 'CH4431999123000889012',
    CREDITOR_NAME: 'Robert Schneider AG',
    CREDITOR_STREET: 'Rue du Lac',
    CREDITOR_HOUSE_NUMBER: '1268',
    CREDITOR_POSTAL_CODE: '2501',
    CREDITOR_CITY: 'Biel',
    CREDITOR_COUNTRY_CODE: 'CH',
    ENABLE_DOCS: 'true',
    RATE_LIMIT_MAX: '1000',
    ...overrides,
  };
}

const VALID_BODY = {
  debtor: {
    name: 'Pia-Maria Rutschmann-Schnyder',
    street: 'Grosse Marktgasse',
    houseNumber: '28',
    postalCode: '9400',
    city: 'Rorschach',
    countryCode: 'CH',
  },
  amount: 1949.75,
  currency: 'CHF',
  reference: '210000000003139471430009017',
  unstructuredMessage: 'Auftrag vom 15.06.2026',
  language: 'de',
};

describe('Config fail-fast validation', () => {
  it('refuses to start in production when API_TOKEN is missing or < 24 chars', () => {
    expect(() => loadConfig(createTestEnv({ NODE_ENV: 'production', API_TOKEN: '' }))).toThrow(
      /API_TOKEN/,
    );
    expect(() =>
      loadConfig(createTestEnv({ NODE_ENV: 'production', API_TOKEN: 'too-short-token' })),
    ).toThrow(/at least 24 characters/);
    expect(() => loadConfig(createTestEnv({ NODE_ENV: 'production' }))).not.toThrow();
  });

  it('refuses to start with an invalid CREDITOR_IBAN', () => {
    expect(() => loadConfig(createTestEnv({ CREDITOR_IBAN: 'CH0000000000000000000' }))).toThrow(
      /CREDITOR_IBAN/,
    );
  });
});

describe('HTTP API Endpoints & Authentication', () => {
  const app = createApp(loadConfig(createTestEnv()));

  it('GET / serves bilingual (DE default, ?lang=de|en) landing page with GitHub and /docs links', async () => {
    const deRes = await request(app).get('/');
    expect(deRes.status).toBe(200);
    expect(deRes.headers['content-type']).toContain('text/html');
    expect(deRes.headers['cache-control']).toBe('no-store');
    expect(deRes.text).toContain('<html lang="de">');
    expect(deRes.text).toContain('Swiss QR-Bill API');
    expect(deRes.text).toContain('https://github.com/SLRG-Arbon/swiss-qr-bill-api');
    expect(deRes.text).toContain('href="/docs"');
    expect(deRes.text).toContain('href="/favicon.ico"');
    expect(deRes.text).toContain('src="/favicon.ico"');
    expect(deRes.text).toContain('AGPL-3.0');

    const enRes = await request(app).get('/?lang=en');
    expect(enRes.status).toBe(200);
    expect(enRes.text).toContain('<html lang="en">');
    expect(enRes.text).toContain('API Documentation (Swagger UI)');
    expect(enRes.text).toContain('https://github.com/SLRG-Arbon/swiss-qr-bill-api');
  });

  it('GET /favicon.ico returns the bundled SLRG Arbon ICO favicon', async () => {
    const res = await request(app).get('/favicon.ico');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/x-icon');
    // ICO magic header: 00 00 01 00
    expect(Buffer.from(res.body).subarray(0, 4).equals(Buffer.from([0x00, 0x00, 0x01, 0x00]))).toBe(
      true,
    );
  });

  it('GET /health returns 200 without authentication', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /openapi.json and /docs serve interactive documentation', async () => {
    const specRes = await request(app).get('/openapi.json');
    expect(specRes.status).toBe(200);
    expect(specRes.body.openapi).toBe('3.1.0');
    expect(specRes.body.components.securitySchemes.bearerAuth).toBeDefined();

    const docsRes = await request(app).get('/docs').redirects(1);
    expect(docsRes.status).toBe(200);
    expect(docsRes.text).toContain('Swiss QR-Bill API Docs');
    expect(docsRes.text).toContain('id="swagger-ui"');
    expect(docsRes.text).toContain('/favicon.ico');
    expect(docsRes.headers['content-security-policy']).toContain("img-src 'self' data: blob:");
    expect(docsRes.headers['content-security-policy']).toContain("frame-src 'self' blob:");

    const previewJsRes = await request(app).get('/docs/preview.js');
    expect(previewJsRes.status).toBe(200);
    expect(previewJsRes.headers['content-type']).toContain('application/javascript');
    expect(previewJsRes.text).toContain('qr-bill-pdf-preview');
    expect(previewJsRes.text).toContain('qr-bill-svg-preview');
    expect(previewJsRes.text).toContain('span.headerline');
  });

  it('disables /docs and /openapi.json when ENABLE_DOCS=false', async () => {
    const noDocsApp = createApp(loadConfig(createTestEnv({ ENABLE_DOCS: 'false' })));
    expect((await request(noDocsApp).get('/openapi.json')).status).toBe(404);
    expect((await request(noDocsApp).get('/docs')).status).toBe(404);
    const rootRes = await request(noDocsApp).get('/');
    expect(rootRes.status).toBe(200);
    expect(rootRes.text).not.toContain('href="/docs"');
  });

  it('handles regular IBAN (SCOR & NON), omitted debtor/amount, malformed JSON, and oversized payloads', async () => {
    const regularIbanApp = createApp(
      loadConfig(createTestEnv({ CREDITOR_IBAN: 'CH9300762011623852957' })),
    );

    // NON reference with omitted debtor & amount -> 200 SVG with corner marks
    const nonRes = await request(regularIbanApp)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .buffer(true)
      .send({ currency: 'CHF', language: 'en', format: 'svg' });
    expect(nonRes.status).toBe(200);
    expect(Buffer.from(nonRes.body).toString('utf8')).toContain('Payable by (name/address)');

    // Valid SCOR reference -> 200
    const scorRes = await request(regularIbanApp)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .buffer(true)
      .send({ reference: 'RF18539007547034', format: 'svg' });
    expect(scorRes.status).toBe(200);
    expect(Buffer.from(scorRes.body).toString('utf8')).toContain('RF18 5390 0754 7034');

    // QRR forbidden with regular IBAN -> 400
    const qrrRejected = await request(regularIbanApp)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ reference: '210000000003139471430009017', format: 'svg' });
    expect(qrrRejected.status).toBe(400);

    // Malformed JSON -> 400
    const badJson = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(badJson.status).toBe(400);

    // Oversized body (>16kb) -> 413
    const hugeRes = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ unstructuredMessage: 'A'.repeat(20_000) });
    expect(hugeRes.status).toBe(413);
  });

  it('POST /api/qr-bill returns 401 when token is missing or invalid', async () => {
    const missing = await request(app).post('/api/qr-bill').send(VALID_BODY);
    expect(missing.status).toBe(401);

    const wrongBearer = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', 'Bearer wrong-token')
      .send(VALID_BODY);
    expect(wrongBearer.status).toBe(401);

    const wrongKey = await request(app)
      .post('/api/qr-bill')
      .set('X-API-Key', 'wrong-token')
      .send(VALID_BODY);
    expect(wrongKey.status).toBe(401);
  });

  it('POST /api/qr-bill accepts Authorization: Bearer and X-API-Key', async () => {
    const bearerRes = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ ...VALID_BODY, format: 'svg' });
    expect(bearerRes.status).toBe(200);
    expect(bearerRes.headers['cache-control']).toBe('no-store');

    const keyRes = await request(app)
      .post('/api/qr-bill')
      .set('X-API-Key', TEST_TOKEN)
      .send({ ...VALID_BODY, format: 'svg' });
    expect(keyRes.status).toBe(200);
  });

  it('POST /api/qr-bill returns 400 with structured validation errors for invalid input', async () => {
    // Missing QRR reference for QR-IBAN
    const missingRef = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ amount: 50, currency: 'CHF' });
    expect(missingRef.status).toBe(400);
    expect(missingRef.body.error).toBe('Validation failed');
    expect(missingRef.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'reference' })]),
    );

    // Invalid DPI
    const badDpi = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ ...VALID_BODY, dpi: 1200 });
    expect(badDpi.status).toBe(400);

    // SIX v2.4: EUR is rejected when server is configured with a QR-IBAN
    const eurWithQrIban = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ ...VALID_BODY, currency: 'EUR' });
    expect(eurWithQrIban.status).toBe(400);
    expect(eurWithQrIban.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'currency' })]),
    );

    // SIX v2.4: Romansh (rm) correspondence language works via HTTP API
    const rmRes = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .buffer(true)
      .send({ ...VALID_BODY, language: 'rm', format: 'svg' });
    expect(rmRes.status).toBe(200);
    expect(Buffer.from(rmRes.body).toString('utf8')).toContain('Part da pajament');
  });

  it('POST /api/qr-bill generates valid binary streams & magic bytes for all 5 formats', async () => {
    const binaryParser = (res: request.Response, callback: (err: Error | null, body: Buffer) => void) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    };

    // 1. PDF
    const pdfRes = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .buffer(true)
      .parse(binaryParser)
      .send({ ...VALID_BODY, format: 'pdf', outputSize: 'a4' });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.headers['content-disposition']).toBe('attachment; filename="qr-bill.pdf"');
    expect((pdfRes.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // 2. SVG
    const svgRes = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .buffer(true)
      .parse(binaryParser)
      .send({ ...VALID_BODY, format: 'svg', outputSize: 'payment-slip' });
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers['content-type']).toContain('image/svg+xml');
    expect(svgRes.headers['content-disposition']).toBe('attachment; filename="qr-bill.svg"');
    expect((svgRes.body as Buffer).toString('utf8')).toContain('<svg ');

    // 3. PNG
    const pngRes = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .buffer(true)
      .parse(binaryParser)
      .send({ ...VALID_BODY, format: 'png', outputSize: 'payment-slip', dpi: 150 });
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers['content-type']).toContain('image/png');
    expect(pngRes.headers['content-disposition']).toBe('inline; filename="qr-bill.png"');
    expect(
      (pngRes.body as Buffer).subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
    ).toBe(true);

    // 4. JPG
    const jpgRes = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .buffer(true)
      .parse(binaryParser)
      .send({ ...VALID_BODY, format: 'jpg', outputSize: 'payment-slip', dpi: 150 });
    expect(jpgRes.status).toBe(200);
    expect(jpgRes.headers['content-type']).toContain('image/jpeg');
    expect(jpgRes.headers['content-disposition']).toBe('inline; filename="qr-bill.jpg"');
    expect((jpgRes.body as Buffer).subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))).toBe(
      true,
    );

    // 5. WebP
    const webpRes = await request(app)
      .post('/api/qr-bill')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .buffer(true)
      .parse(binaryParser)
      .send({ ...VALID_BODY, format: 'webp', outputSize: 'payment-slip', dpi: 150 });
    expect(webpRes.status).toBe(200);
    expect(webpRes.headers['content-type']).toContain('image/webp');
    expect(webpRes.headers['content-disposition']).toBe('inline; filename="qr-bill.webp"');
    expect((webpRes.body as Buffer).subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect((webpRes.body as Buffer).subarray(8, 12).toString('ascii')).toBe('WEBP');
  });
});
