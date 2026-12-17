import {
  isValidSwissIban,
  normalizeIban,
  validateStructuredAddress,
} from './qr-bill/validators.js';
import type { StructuredAddress, ValidationErrorDetail } from './qr-bill/types.js';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  apiToken: string;
  creditorIban: string;
  creditor: StructuredAddress;
  allowedOrigins: string[];
  enableDocs: boolean;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  trustProxy: number | boolean;
}

const MIN_PRODUCTION_TOKEN_LENGTH = 24;

function parsePositiveInt(raw: string | undefined, fallback: number, name: string, errors: string[]): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    errors.push(`${name} must be a positive integer`);
    return fallback;
  }
  return parsed;
}

function parseTrustProxy(raw: string | undefined): number | boolean {
  if (raw === undefined || raw.trim() === '') return 1;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'true') return true;
  if (trimmed === 'false' || trimmed === '0') return false;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 1;
}

/**
 * Loads and validates all runtime configuration from environment variables.
 * Fails fast with descriptive messages (never logging secret values) if required
 * configuration is missing or violates SIX v2.3 / security constraints.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const errors: string[] = [];

  const nodeEnv = (env['NODE_ENV'] ?? 'development').trim() || 'development';
  const port = parsePositiveInt(env['PORT'], 8080, 'PORT', errors);
  if (port > 65535) {
    errors.push('PORT must be between 1 and 65535');
  }

  // Mandatory API_TOKEN check (strict >= 24 chars in production)
  const apiToken = (env['API_TOKEN'] ?? '').trim();
  if (apiToken.length === 0) {
    errors.push('API_TOKEN is required and must not be empty');
  } else if (nodeEnv === 'production' && apiToken.length < MIN_PRODUCTION_TOKEN_LENGTH) {
    errors.push(
      `API_TOKEN must be at least ${MIN_PRODUCTION_TOKEN_LENGTH} characters long when NODE_ENV=production`,
    );
  }

  // Creditor IBAN
  const rawIban = (env['CREDITOR_IBAN'] ?? '').trim();
  const creditorIban = normalizeIban(rawIban);
  if (rawIban.length === 0) {
    errors.push('CREDITOR_IBAN is required');
  } else if (!isValidSwissIban(creditorIban)) {
    errors.push('CREDITOR_IBAN must be a valid CH or LI IBAN passing ISO 13616 Mod-97');
  }

  // Creditor Structured Address (SIX v2.3)
  const addressErrors: ValidationErrorDetail[] = [];
  const creditor = validateStructuredAddress(
    {
      name: env['CREDITOR_NAME'] ?? '',
      street: env['CREDITOR_STREET'],
      houseNumber: env['CREDITOR_HOUSE_NUMBER'],
      postalCode: env['CREDITOR_POSTAL_CODE'] ?? '',
      city: env['CREDITOR_CITY'] ?? '',
      countryCode: (env['CREDITOR_COUNTRY_CODE'] ?? '').trim() || 'CH',
    },
    'CREDITOR',
    addressErrors,
  );

  for (const err of addressErrors) {
    errors.push(`${err.field}: ${err.message}`);
  }

  const allowedOrigins = (env['ALLOWED_ORIGINS'] ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  const enableDocsRaw = (env['ENABLE_DOCS'] ?? 'true').trim().toLowerCase();
  const enableDocs = enableDocsRaw !== 'false' && enableDocsRaw !== '0';

  const rateLimitWindowMs = parsePositiveInt(
    env['RATE_LIMIT_WINDOW_MS'],
    60_000,
    'RATE_LIMIT_WINDOW_MS',
    errors,
  );
  const rateLimitMax = parsePositiveInt(env['RATE_LIMIT_MAX'], 60, 'RATE_LIMIT_MAX', errors);
  const trustProxy = parseTrustProxy(env['TRUST_PROXY']);

  if (errors.length > 0) {
    throw new Error(`Invalid startup configuration:\n- ${errors.join('\n- ')}`);
  }

  return {
    nodeEnv,
    port,
    apiToken,
    creditorIban,
    creditor,
    allowedOrigins,
    enableDocs,
    rateLimitWindowMs,
    rateLimitMax,
    trustProxy,
  };
}
