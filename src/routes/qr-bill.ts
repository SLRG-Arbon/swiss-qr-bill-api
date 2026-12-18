import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import {
  DEFAULT_DPI,
  MAX_DPI,
  MIN_DPI,
  QrBillValidationError,
  renderQrBillPdf,
  renderQrBillRaster,
  renderQrBillSvg,
  validateQrBillInput,
  type OutputFormat,
  type OutputSize,
  type ValidationErrorDetail,
} from '../qr-bill/index.js';

const structuredAddressSchema = z
  .object({
    name: z.string().min(1, 'Name is required').max(70),
    street: z.string().max(70).optional(),
    houseNumber: z.string().max(16).optional(),
    postalCode: z.string().min(1, 'Postal code is required').max(16),
    city: z.string().min(1, 'City is required').max(35),
    countryCode: z.string().length(2, 'Country code must be 2 letters (ISO 3166-1 alpha-2)'),
  })
  .strict();

const qrBillRequestSchema = z
  .object({
    debtor: structuredAddressSchema.optional(),
    amount: z
      .number()
      .finite()
      .min(0.01, 'Amount must be at least 0.01')
      .max(999999999.99, 'Amount must be at most 999999999.99')
      .optional(),
    currency: z.enum(['CHF', 'EUR']).default('CHF'),
    reference: z.string().max(40).optional(),
    unstructuredMessage: z.string().max(140).optional(),
    language: z.enum(['de', 'fr', 'it', 'en', 'rm']).default('de'),
    format: z
      .enum(['pdf', 'svg', 'png', 'jpg', 'jpeg', 'webp'])
      .default('pdf')
      .transform((val): OutputFormat => (val === 'jpeg' ? 'jpg' : val)),
    outputSize: z.enum(['a4', 'payment-slip']).default('a4'),
    dpi: z
      .number()
      .int('DPI must be an integer')
      .min(MIN_DPI, `DPI must be at least ${MIN_DPI}`)
      .max(MAX_DPI, `DPI must be at most ${MAX_DPI}`)
      .default(DEFAULT_DPI),
  })
  .strict();

const CONTENT_TYPES: Readonly<Record<OutputFormat, string>> = {
  pdf: 'application/pdf',
  svg: 'image/svg+xml; charset=utf-8',
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};

function formatZodIssues(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>,
): ValidationErrorDetail[] {
  return issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.map(String).join('.') : 'body',
    message: issue.message,
  }));
}

export function createQrBillRouter(config: AppConfig): Router {
  const router = Router();

  router.post('/qr-bill', async (req: Request, res: Response): Promise<void> => {
    const parsed = qrBillRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: formatZodIssues(parsed.error.issues),
      });
      return;
    }

    const body = parsed.data;
    let qrBillData;
    try {
      qrBillData = validateQrBillInput({
        creditorIban: config.creditorIban,
        creditor: config.creditor,
        debtor: body.debtor,
        amount: body.amount,
        currency: body.currency,
        reference: body.reference,
        unstructuredMessage: body.unstructuredMessage,
        language: body.language,
      });
    } catch (err) {
      if (err instanceof QrBillValidationError) {
        res.status(400).json({
          error: 'Validation failed',
          details: err.details,
        });
        return;
      }
      throw err;
    }

    const format: OutputFormat = body.format;
    const outputSize: OutputSize = body.outputSize;

    let payloadBuffer: Buffer;
    if (format === 'svg') {
      const svgString = renderQrBillSvg(qrBillData, outputSize);
      payloadBuffer = Buffer.from(svgString, 'utf8');
    } else if (format === 'pdf') {
      payloadBuffer = await renderQrBillPdf(qrBillData, outputSize);
    } else {
      payloadBuffer = await renderQrBillRaster(qrBillData, format, outputSize, body.dpi);
    }

    const dispositionType = format === 'pdf' || format === 'svg' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', CONTENT_TYPES[format]);
    res.setHeader('Content-Disposition', `${dispositionType}; filename="qr-bill.${format}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(payloadBuffer);
  });

  return router;
}
