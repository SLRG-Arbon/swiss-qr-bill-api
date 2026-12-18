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
import { renderLandingPage, resolveLandingLanguage } from './routes/landing.js';
import { createQrBillRouter } from './routes/qr-bill.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '..');

function loadOpenApiSpec(): Record<string, unknown> {
  const specPath = resolve(PROJECT_ROOT, 'openapi.yaml');
  const raw = readFileSync(specPath, 'utf8');
  return parseYaml(raw) as Record<string, unknown>;
}

function loadFavicon(): Buffer | null {
  const faviconPath = resolve(PROJECT_ROOT, 'assets', 'favicon.ico');
  try {
    return readFileSync(faviconPath);
  } catch {
    return null;
  }
}

const SWAGGER_PREVIEW_JS = `(function () {
  function extractFilename(table, fallback) {
    var lines = table.querySelectorAll('span.headerline');
    var contentType = '';
    for (var i = 0; i < lines.length; i++) {
      var text = lines[i].textContent || '';
      var dispMatch = /content-disposition:[^\\n]*filename="([^"]+)"/i.exec(text);
      if (dispMatch && dispMatch[1]) {
        return dispMatch[1];
      }
      var typeMatch = /content-type:\\s*([^\\s;]+)/i.exec(text);
      if (typeMatch && typeMatch[1]) {
        contentType = typeMatch[1].toLowerCase();
      }
    }
    if (contentType === 'image/jpeg') return 'qr-bill.jpg';
    if (contentType === 'image/webp') return 'qr-bill.webp';
    if (contentType === 'image/png') return 'qr-bill.png';
    if (contentType === 'image/svg+xml') return 'qr-bill.svg';
    if (contentType === 'application/pdf') return 'qr-bill.pdf';
    return fallback;
  }

  function removeAll(root, selector) {
    var nodes = root.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].remove();
    }
  }

  function enhanceResponses() {
    var tables = document.querySelectorAll('.live-responses-table');
    tables.forEach(function (table) {
      var pdfLink = table.querySelector('a[href^="blob:"][download$=".pdf"]');
      var svgLink = table.querySelector('a[href^="blob:"][download$=".svg"]');
      var nativeImg = table.querySelector('img[src^="blob:"]:not([data-qr-svg-preview])');

      // Remove stale injected nodes when switching response formats
      if (!pdfLink) {
        removeAll(table, '[data-qr-pdf-open], [data-qr-pdf-preview]');
      }
      if (!svgLink) {
        removeAll(table, '[data-qr-svg-open], [data-qr-svg-preview]');
      }
      if (!nativeImg) {
        removeAll(table, '[data-qr-img-download]');
      }

      // 1. Inline PDF preview + open-in-new-tab for binary PDF blob downloads
      if (pdfLink && pdfLink.parentElement) {
        var pdfContainer = pdfLink.parentElement;
        var pdfUrl = pdfLink.getAttribute('href');
        if (pdfUrl) {
          var openPdf = pdfContainer.querySelector('[data-qr-pdf-open]');
          if (!openPdf) {
            openPdf = document.createElement('a');
            openPdf.target = '_blank';
            openPdf.rel = 'noopener noreferrer';
            openPdf.textContent = 'Open PDF in new tab';
            openPdf.style.marginLeft = '12px';
            openPdf.setAttribute('data-qr-pdf-open', 'true');
            pdfContainer.appendChild(openPdf);
          }
          if (openPdf.getAttribute('href') !== pdfUrl) {
            openPdf.setAttribute('href', pdfUrl);
          }

          var frame = pdfContainer.querySelector('[data-qr-pdf-preview]');
          if (!frame) {
            frame = document.createElement('iframe');
            frame.title = 'Swiss QR-Bill PDF Preview';
            frame.className = 'qr-bill-pdf-preview';
            frame.setAttribute('data-qr-pdf-preview', 'true');
            pdfContainer.appendChild(frame);
          }
          if (frame.getAttribute('src') !== pdfUrl) {
            frame.setAttribute('src', pdfUrl);
          }
        }
      }

      // 2. Inline SVG vector preview + open-in-new-tab for raw SVG blob downloads
      if (svgLink && svgLink.parentElement) {
        var svgContainer = svgLink.parentElement;
        var svgUrl = svgLink.getAttribute('href');
        if (svgUrl) {
          var openSvg = svgContainer.querySelector('[data-qr-svg-open]');
          if (!openSvg) {
            openSvg = document.createElement('a');
            openSvg.target = '_blank';
            openSvg.rel = 'noopener noreferrer';
            openSvg.textContent = 'Open SVG in new tab';
            openSvg.style.marginLeft = '12px';
            openSvg.setAttribute('data-qr-svg-open', 'true');
            svgContainer.appendChild(openSvg);
          }
          if (openSvg.getAttribute('href') !== svgUrl) {
            openSvg.setAttribute('href', svgUrl);
          }

          var svgImg = svgContainer.querySelector('[data-qr-svg-preview]');
          if (!svgImg) {
            svgImg = document.createElement('img');
            svgImg.alt = 'Swiss QR-Bill SVG Preview';
            svgImg.className = 'qr-bill-svg-preview';
            svgImg.setAttribute('data-qr-svg-preview', 'true');
            svgContainer.appendChild(svgImg);
          }
          if (svgImg.getAttribute('src') !== svgUrl) {
            svgImg.setAttribute('src', svgUrl);
          }
        }
      }

      // 3. Download link (with exact extension) for inline raster images (PNG, JPG, WebP)
      if (nativeImg && nativeImg.parentElement) {
        var imgContainer = nativeImg.parentElement;
        var imgUrl = nativeImg.getAttribute('src');
        if (imgUrl) {
          var filename = extractFilename(table, 'qr-bill.png');
          var label = 'Download ' + filename;
          var wrapper = imgContainer.querySelector('[data-qr-img-download]');
          var dl;
          if (!wrapper) {
            wrapper = document.createElement('div');
            wrapper.style.marginBottom = '8px';
            wrapper.setAttribute('data-qr-img-download', 'true');

            dl = document.createElement('a');
            wrapper.appendChild(dl);
            imgContainer.insertBefore(wrapper, nativeImg);
          } else {
            dl = wrapper.querySelector('a');
          }

          if (dl) {
            if (dl.getAttribute('href') !== imgUrl) {
              dl.setAttribute('href', imgUrl);
            }
            if (dl.getAttribute('download') !== filename) {
              dl.setAttribute('download', filename);
            }
            if (dl.textContent !== label) {
              dl.textContent = label;
            }
          }
        }
      }
    });
  }

  function startObserver() {
    var root = document.getElementById('swagger-ui') || document.body;
    if (!root) return;
    var observer = new MutationObserver(enhanceResponses);
    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['href', 'src', 'download'],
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
  .swagger-ui .qr-bill-svg-preview {
    margin-top: 10px;
    width: 100%;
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

  // Public favicon from slrg-arbon.ch (bundled inside assets/favicon.ico)
  const faviconBuffer = loadFavicon();
  const serveFavicon = (_req: Request, res: Response) => {
    if (!faviconBuffer) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/x-icon');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.status(200).send(faviconBuffer);
  };
  app.get('/favicon.ico', serveFavicon);

  // Public bilingual landing page (DE default, ?lang=de|en)
  app.get('/', (req: Request, res: Response) => {
    const lang = resolveLandingLanguage(req.query['lang']);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(renderLandingPage(lang, { enableDocs: config.enableDocs }));
  });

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

    app.get('/docs/favicon-32x32.png', serveFavicon);
    app.get('/docs/favicon-16x16.png', serveFavicon);

    app.use(
      '/docs',
      swaggerUi.serve,
      swaggerUi.setup(openApiDocument, {
        explorer: false,
        customSiteTitle: 'Swiss QR-Bill API Docs',
        customfavIcon: '/favicon.ico',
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
