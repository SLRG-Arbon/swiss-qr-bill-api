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

const SWAGGER_PREVIEW_JS = `(function () {
  function extractFilename(table, fallback) {
    var headersPre = table.querySelector('.headers-wrapper pre');
    if (headersPre && headersPre.textContent) {
      var match = /content-disposition:[^\\n]*filename="([^"]+)"/i.exec(headersPre.textContent);
      if (match && match[1]) return match[1];
    }
    return fallback;
  }

  function enhanceResponses() {
    var tables = document.querySelectorAll('.live-responses-table');
    tables.forEach(function (table) {
      // 1. Inline PDF preview + open-in-new-tab for binary PDF blob downloads
      var pdfLinks = table.querySelectorAll('a[href^="blob:"][download$=".pdf"]');
      pdfLinks.forEach(function (link) {
        var container = link.parentElement;
        if (!container) return;

        var blobUrl = link.getAttribute('href');
        if (!blobUrl) return;

        var openLink = container.querySelector('[data-qr-pdf-open]');
        if (!openLink) {
          openLink = document.createElement('a');
          openLink.target = '_blank';
          openLink.rel = 'noopener noreferrer';
          openLink.textContent = 'Open PDF in new tab';
          openLink.style.marginLeft = '12px';
          openLink.setAttribute('data-qr-pdf-open', 'true');
          container.appendChild(openLink);
        }
        if (openLink.getAttribute('href') !== blobUrl) {
          openLink.setAttribute('href', blobUrl);
        }

        var frame = container.querySelector('[data-qr-pdf-preview]');
        if (!frame) {
          frame = document.createElement('iframe');
          frame.title = 'Swiss QR-Bill PDF Preview';
          frame.className = 'qr-bill-pdf-preview';
          frame.setAttribute('data-qr-pdf-preview', 'true');
          container.appendChild(frame);
        }
        if (frame.getAttribute('src') !== blobUrl) {
          frame.setAttribute('src', blobUrl);
        }
      });

      // 2. Download link (with exact extension) for inline raster images (PNG, JPG, WebP)
      var imgs = table.querySelectorAll('img[src^="blob:"]');
      imgs.forEach(function (img) {
        var container = img.parentElement;
        if (!container) return;

        var blobUrl = img.getAttribute('src');
        if (!blobUrl) return;

        var filename = extractFilename(table, 'qr-bill.png');
        var wrapper = container.querySelector('[data-qr-img-download]');
        var dl;
        if (!wrapper) {
          wrapper = document.createElement('div');
          wrapper.style.marginBottom = '8px';
          wrapper.setAttribute('data-qr-img-download', 'true');

          dl = document.createElement('a');
          dl.textContent = 'Download image';
          wrapper.appendChild(dl);
          container.insertBefore(wrapper, img);
        } else {
          dl = wrapper.querySelector('a');
        }

        if (dl) {
          if (dl.getAttribute('href') !== blobUrl) {
            dl.setAttribute('href', blobUrl);
          }
          if (dl.getAttribute('download') !== filename) {
            dl.setAttribute('download', filename);
          }
        }
      });
    });
  }

  function startObserver() {
    var root = document.getElementById('swagger-ui') || document.body;
    if (!root) return;
    var observer = new MutationObserver(enhanceResponses);
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href', 'src'],
    });
    enhanceResponses();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver);
  } else {
    startObserver();
  }
})();
`;

const SWAGGER_CUSTOM_CSS = `
  .swagger-ui .live-responses-table img {
    max-width: 100%;
    height: auto;
    border: 1px solid #d9d9d9;
    border-radius: 4px;
    background: #ffffff;
    display: block;
  }
  .swagger-ui .qr-bill-pdf-preview {
    width: 100%;
    height: 680px;
    border: 1px solid #d9d9d9;
    border-radius: 4px;
    background: #ffffff;
    margin-top: 10px;
    display: block;
  }
`;

export function createApp(config: AppConfig): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  // Strict security headers everywhere; Swagger UI CSP adjustments are scoped strictly to /docs
  const strictHelmet = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        ...(config.nodeEnv !== 'production' ? { upgradeInsecureRequests: null } : {}),
      },
    },
  });

  const docsHelmet = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        frameSrc: ["'self'", 'blob:'],
        objectSrc: ["'self'", 'blob:'],
        connectSrc: ["'self'", 'blob:'],
        frameAncestors: ["'self'"],
        upgradeInsecureRequests: null,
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

    app.get('/docs/preview.js', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(SWAGGER_PREVIEW_JS);
    });

    app.use(
      '/docs',
      swaggerUi.serve,
      swaggerUi.setup(openApiDocument, {
        explorer: false,
        customSiteTitle: 'Swiss QR-Bill API Docs',
        customCss: SWAGGER_CUSTOM_CSS,
        customJs: '/docs/preview.js',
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
