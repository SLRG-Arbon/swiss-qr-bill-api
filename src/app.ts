import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { parse as parseYaml } from 'yaml';
import type { AppConfig } from './config.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createQrBillRouter } from './routes/qr-bill.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '..');

function loadOpenApiSpec(): Record<string, unknown> {
  const specPath = resolve(PROJECT_ROOT, 'openapi.yaml');
  const raw = readFileSync(specPath, 'utf8');
  return parseYaml(raw) as Record<string, unknown>;
}

export function createApp(config: AppConfig): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  // Strict security headers everywhere; Swagger UI CSP relaxation is scoped strictly to /docs
  const strictHelmet = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  });

  const docsHelmet = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  });

  app.use((req, res, next) => {
    if (config.enableDocs && req.path.startsWith('/docs')) {
      docsHelmet(req, res, next);
    } else {
      strictHelmet(req, res, next);
    }
  });

  // Strict CORS allowlist
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          // Non-browser / same-origin requests
          callback(null, true);
          return;
        }
        if (config.allowedOrigins.includes('*') || config.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'X-API-Key'],
      maxAge: 600,
    }),
  );

  // Strict JSON body size limit
  app.use(express.json({ limit: '16kb', strict: true }));

  // Public health check endpoint (no auth required)
  app.get('/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ status: 'ok' });
  });

  // Interactive OpenAPI 3.1 docs (public when ENABLE_DOCS=true)
  if (config.enableDocs) {
    const openApiDocument = loadOpenApiSpec();

    app.get('/openapi.json', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(openApiDocument);
    });

    app.use(
      '/docs',
      swaggerUi.serve,
      swaggerUi.setup(openApiDocument, {
        explorer: false,
        customSiteTitle: 'Swiss QR-Bill API Docs',
        swaggerOptions: {
          url: '/openapi.json',
          persistAuthorization: false,
        },
      }),
    );
  }

  // Protected /api/* routes: Cache-Control: no-store, Rate Limit, Timing-Safe Auth
  const apiLimiter = rateLimit({
    windowMs: config.rateLimitWindowMs,
    limit: config.rateLimitMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests' },
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', apiLimiter);
  app.use('/api', createAuthMiddleware(config.apiToken));
  app.use('/api', createQrBillRouter(config));

  // 404 handler
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Centralized error handler (handles malformed JSON, payload too large, unexpected errors)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const httpErr = err as { status?: number; statusCode?: number; type?: string; message?: string };
    const status = httpErr.status ?? httpErr.statusCode ?? 500;

    if (httpErr.type === 'entity.too.large' || status === 413) {
      res.status(413).json({ error: 'Payload too large' });
      return;
    }

    if (httpErr.type === 'entity.parse.failed' || (err instanceof SyntaxError && status === 400)) {
      res.status(400).json({ error: 'Invalid JSON request body' });
      return;
    }

    if (config.nodeEnv !== 'test') {
      console.error('Unhandled request error:', err instanceof Error ? err.message : 'Unknown error');
    }

    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
