export type LandingLanguage = 'de' | 'en';

export interface LandingPageOptions {
  enableDocs: boolean;
  repoUrl?: string;
}

const DEFAULT_REPO_URL = 'https://github.com/SLRG-Arbon/swiss-qr-bill-api';

interface LandingCopy {
  htmlLang: LandingLanguage;
  pageTitle: string;
  badge: string;
  heading: string;
  subtitle: string;
  ctaDocs: string;
  ctaGithub: string;
  aboutTitle: string;
  aboutBody: string;
  featuresTitle: string;
  features: Array<{ title: string; desc: string }>;
  endpointsTitle: string;
  endpoints: Array<{ method: string; path: string; auth: string; desc: string; href?: string }>;
  openSourceTitle: string;
  openSourceBody: string;
  openSourceCta: string;
  footerMaintainer: string;
  footerLicense: string;
}

function getCopy(lang: LandingLanguage, enableDocs: boolean): LandingCopy {
  if (lang === 'en') {
    return {
      htmlLang: 'en',
      pageTitle: 'Swiss QR-Bill API — SIX v2.3 Open Source REST Service',
      badge: 'SIX Swiss Payment Standards v2.3 · Open Source (AGPL-3.0)',
      heading: 'Swiss QR-Bill API',
      subtitle:
        'A lightweight, production-hardened REST API that generates SIX v2.3 compliant Swiss QR-bills (QR-Rechnung) completely from scratch in Node.js & TypeScript — with zero third-party QR-bill libraries.',
      ctaDocs: 'API Documentation (Swagger UI)',
      ctaGithub: 'View Source on GitHub',
      aboutTitle: 'What is this service?',
      aboutBody:
        'This service converts structured payment data into print-ready Swiss QR-bills according to official SIX Swiss Payment Standards v2.3 (structured addresses S only, full Extended Latin character set, Mod-97 IBAN, QR-IBAN IID detection, recursive Mod-10 QRR, and ISO 11649 SCOR validation).',
      featuresTitle: 'Highlights',
      features: [
        {
          title: '5 Output Formats',
          desc: 'Generate A4 or payment-slip documents as PDF, pure SVG, PNG, JPG, or WebP (72–600 DPI).',
        },
        {
          title: 'From Scratch & SIX v2.3 Compliant',
          desc: 'Exact SPC v0200 payload, millimeter coordinates, Swiss cross overlay, corner marks, and DE/FR/IT/EN labels.',
        },
        {
          title: 'Token-Protected API',
          desc: 'Every request to /api/* is protected via constant-time Bearer or X-API-Key authentication.',
        },
        {
          title: 'Hosted in Switzerland',
          desc: 'Runs in Azure Switzerland North (scale-to-zero) for SLRG Arbon and is freely self-hostable via Docker.',
        },
      ],
      endpointsTitle: 'Endpoints',
      endpoints: [
        ...(enableDocs
          ? [
              {
                method: 'GET',
                path: '/docs',
                auth: 'Public',
                desc: 'Interactive Swagger UI documentation with live PDF, SVG, and image previews.',
                href: '/docs',
              },
              {
                method: 'GET',
                path: '/openapi.json',
                auth: 'Public',
                desc: 'Machine-readable OpenAPI 3.1.0 specification.',
                href: '/openapi.json',
              },
            ]
          : []),
        {
          method: 'GET',
          path: '/health',
          auth: 'Public',
          desc: 'Service liveness endpoint returning JSON status.',
          href: '/health',
        },
        {
          method: 'POST',
          path: '/api/qr-bill',
          auth: 'Bearer / X-API-Key',
          desc: 'Generates a Swiss QR-bill document in PDF, SVG, PNG, JPG, or WebP format.',
        },
      ],
      openSourceTitle: 'Open Source (GNU AGPL-3.0 License)',
      openSourceBody:
        'The entire codebase, Dockerfile, automated test suite, security audit workflows, and Azure Container Apps deployment setup are open source under the GNU Affero General Public License v3.0 (AGPL-3.0). Anyone modifying or hosting a modified version must keep their changes open source under AGPL-3.0.',
      openSourceCta: 'Explore SLRG-Arbon/swiss-qr-bill-api on GitHub',
      footerMaintainer: 'Operated by SLRG Sektion Arbon',
      footerLicense: 'GNU AGPL-3.0',
    };
  }

  return {
    htmlLang: 'de',
    pageTitle: 'Swiss QR-Bill API — SIX v2.3 Open-Source REST-Dienst',
    badge: 'SIX Swiss Payment Standards v2.3 · Open Source (AGPL-3.0)',
    heading: 'Swiss QR-Bill API',
    subtitle:
      'Eine schlanke, produktionsreife REST-API, die Schweizer QR-Rechnungen gemäss SIX Swiss Payment Standards v2.3 komplett von Grund auf in Node.js & TypeScript erzeugt — ohne QR-Bill-Drittbibliotheken.',
    ctaDocs: 'API-Dokumentation (Swagger UI)',
    ctaGithub: 'Open Source auf GitHub',
    aboutTitle: 'Worum geht es?',
    aboutBody:
      'Dieser Dienst erstellt druckfertige Schweizer QR-Rechnungen nach den offiziellen SIX Swiss Payment Standards v2.3 (ausschliesslich strukturierte Adressen vom Typ S, vollständiger Extended-Latin-Zeichensatz, Mod-97 IBAN, QR-IBAN-Erkennung, rekursive Mod-10 QRR-Prüfung sowie ISO-11649-SCOR-Validierung).',
    featuresTitle: 'Funktionen',
    features: [
      {
        title: '5 Ausgabeformate',
        desc: 'Erzeugt A4-Bögen oder Zahlteile als PDF, reines SVG, PNG, JPG oder WebP (72–600 DPI).',
      },
      {
        title: 'Von Grund auf & SIX v2.3 konform',
        desc: 'Exakte SPC-v0200-Nutzdaten, Millimeter-Layout, Schweizer Kreuz, Eckmarken und DE/FR/IT/EN-Beschriftungen.',
      },
      {
        title: 'Token-geschützte API',
        desc: 'Alle Anfragen an /api/* sind per Constant-Time Bearer- oder X-API-Key-Authentifizierung geschützt.',
      },
      {
        title: 'Hosting in der Schweiz',
        desc: 'Betrieben in Azure Switzerland North (Scale-to-Zero) für die SLRG Arbon und frei per Docker selbst hostbar.',
      },
    ],
    endpointsTitle: 'Endpunkte',
    endpoints: [
      ...(enableDocs
        ? [
            {
              method: 'GET',
              path: '/docs',
              auth: 'Öffentlich',
              desc: 'Interaktive Swagger-UI-Dokumentation mit direkter PDF-, SVG- und Bildvorschau.',
              href: '/docs',
            },
            {
              method: 'GET',
              path: '/openapi.json',
              auth: 'Öffentlich',
              desc: 'Maschinenlesbare OpenAPI-3.1.0-Spezifikation.',
              href: '/openapi.json',
            },
          ]
        : []),
      {
        method: 'GET',
        path: '/health',
        auth: 'Öffentlich',
        desc: 'Health-Check-Endpunkt mit JSON-Status.',
        href: '/health',
      },
      {
        method: 'POST',
        path: '/api/qr-bill',
        auth: 'Bearer / X-API-Key',
        desc: 'Erstellt eine Schweizer QR-Rechnung als PDF, SVG, PNG, JPG oder WebP.',
      },
    ],
    openSourceTitle: 'Open Source (GNU AGPL-3.0-Lizenz)',
    openSourceBody:
      'Der gesamte Quellcode, das Dockerfile, die automatisierten Tests, Security-Audit-Workflows und das Azure-Container-Apps-Setup stehen unter der GNU Affero General Public License v3.0 (AGPL-3.0) frei zur Verfügung. Wer den Dienst anpasst oder verändert betreibt, muss die Änderungen ebenfalls unter AGPL-3.0 als Open Source bereitstellen.',
    openSourceCta: 'SLRG-Arbon/swiss-qr-bill-api auf GitHub öffnen',
    footerMaintainer: 'Betrieben von der SLRG Sektion Arbon',
    footerLicense: 'GNU AGPL-3.0',
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveLandingLanguage(raw: unknown): LandingLanguage {
  if (typeof raw === 'string' && raw.trim().toLowerCase() === 'en') {
    return 'en';
  }
  return 'de';
}

export function renderLandingPage(
  lang: LandingLanguage,
  options: LandingPageOptions,
): string {
  const repoUrl = options.repoUrl ?? DEFAULT_REPO_URL;
  const copy = getCopy(lang, options.enableDocs);

  const featureCards = copy.features
    .map(
      (f) => `
        <article class="card">
          <h3>${escapeHtml(f.title)}</h3>
          <p>${escapeHtml(f.desc)}</p>
        </article>`,
    )
    .join('');

  const endpointRows = copy.endpoints
    .map((ep) => {
      const pathHtml = ep.href
        ? `<a href="${escapeHtml(ep.href)}" class="endpoint-link"><code>${escapeHtml(ep.path)}</code></a>`
        : `<code>${escapeHtml(ep.path)}</code>`;
      return `
        <tr>
          <td><span class="method method-${escapeHtml(ep.method.toLowerCase())}">${escapeHtml(ep.method)}</span></td>
          <td>${pathHtml}</td>
          <td><span class="auth-tag">${escapeHtml(ep.auth)}</span></td>
          <td>${escapeHtml(ep.desc)}</td>
        </tr>`;
    })
    .join('');

  const docsCtaHtml = options.enableDocs
    ? `<a class="btn btn-primary" href="/docs">${escapeHtml(copy.ctaDocs)}</a>`
    : '';

  return `<!DOCTYPE html>
<html lang="${copy.htmlLang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="shortcut icon" href="/favicon.ico" type="image/x-icon" />
  <link rel="icon" href="/favicon.ico" type="image/x-icon" />
  <title>${escapeHtml(copy.pageTitle)}</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --text: #0f172a;
      --muted: #475569;
      --border: #e2e8f0;
      --accent: #d52b1e;
      --accent-hover: #b42217;
      --code-bg: #f1f5f9;
      --shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0b1120;
        --surface: #111827;
        --text: #f1f5f9;
        --muted: #94a3b8;
        --border: #1f2937;
        --accent: #ef4444;
        --accent-hover: #dc2626;
        --code-bg: #1e293b;
        --shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
    }
    .container {
      max-width: 960px;
      margin: 0 auto;
      padding: 24px 20px 56px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      padding-bottom: 24px;
      border-bottom: 1px solid var(--border);
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 1.05rem;
      color: var(--text);
      text-decoration: none;
    }
    .lang-switch {
      display: inline-flex;
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      background: var(--surface);
    }
    .lang-switch a {
      padding: 6px 12px;
      font-size: 0.875rem;
      font-weight: 600;
      text-decoration: none;
      color: var(--muted);
    }
    .lang-switch a[aria-current="page"] {
      background: var(--accent);
      color: #ffffff;
    }
    .hero {
      padding: 40px 0 28px;
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.82rem;
      font-weight: 600;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--muted);
      margin-bottom: 16px;
    }
    h1 {
      margin: 0 0 12px;
      font-size: clamp(1.9rem, 4vw, 2.6rem);
      line-height: 1.2;
      letter-spacing: -0.02em;
    }
    .subtitle {
      margin: 0 0 24px;
      font-size: 1.08rem;
      color: var(--muted);
      max-width: 720px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 11px 18px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.95rem;
      text-decoration: none;
      border: 1px solid transparent;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }
    .btn-primary {
      background: var(--accent);
      color: #ffffff;
    }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-secondary {
      background: var(--surface);
      color: var(--text);
      border-color: var(--border);
    }
    .btn-secondary:hover { border-color: var(--muted); }
    section {
      margin-top: 32px;
    }
    h2 {
      font-size: 1.25rem;
      margin: 0 0 12px;
    }
    .panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px 22px;
      box-shadow: var(--shadow);
    }
    .panel p { margin: 0; color: var(--muted); }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 14px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px;
      box-shadow: var(--shadow);
    }
    .card h3 {
      margin: 0 0 6px;
      font-size: 1rem;
    }
    .card p {
      margin: 0;
      font-size: 0.92rem;
      color: var(--muted);
    }
    .table-wrap {
      overflow-x: auto;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: var(--shadow);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.92rem;
    }
    th, td {
      text-align: left;
      padding: 12px 14px;
      border-bottom: 1px solid var(--border);
    }
    tr:last-child td { border-bottom: none; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.88em;
      background: var(--code-bg);
      padding: 2px 6px;
      border-radius: 5px;
    }
    .endpoint-link {
      color: var(--accent);
      text-decoration: none;
    }
    .endpoint-link:hover { text-decoration: underline; }
    .method {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 5px;
      font-size: 0.78rem;
      font-weight: 700;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .method-get { background: rgba(14, 165, 233, 0.14); color: #0284c7; }
    .method-post { background: rgba(34, 197, 94, 0.16); color: #16a34a; }
    .auth-tag {
      font-size: 0.82rem;
      color: var(--muted);
      white-space: nowrap;
    }
    .oss-box {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .brand-favicon {
      width: 20px;
      height: 20px;
      border-radius: 3px;
      vertical-align: middle;
    }
    .footer-brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    footer {
      margin-top: 44px;
      padding-top: 20px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
      font-size: 0.88rem;
      color: var(--muted);
    }
    footer a {
      color: var(--text);
      text-decoration: none;
    }
    footer a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <a class="brand" href="/?lang=${copy.htmlLang}">
        <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
          <rect width="26" height="26" rx="5" fill="#D52B1E" />
          <rect x="10.5" y="5" width="5" height="16" fill="#FFFFFF" />
          <rect x="5" y="10.5" width="16" height="5" fill="#FFFFFF" />
        </svg>
        <span>Swiss QR-Bill API</span>
      </a>
      <nav class="lang-switch" aria-label="Language">
        <a href="/?lang=de"${lang === 'de' ? ' aria-current="page"' : ''}>DE</a>
        <a href="/?lang=en"${lang === 'en' ? ' aria-current="page"' : ''}>EN</a>
      </nav>
    </header>

    <main>
      <div class="hero">
        <span class="badge">${escapeHtml(copy.badge)}</span>
        <h1>${escapeHtml(copy.heading)}</h1>
        <p class="subtitle">${escapeHtml(copy.subtitle)}</p>
        <div class="actions">
          ${docsCtaHtml}
          <a class="btn btn-secondary" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.ctaGithub)}</a>
        </div>
      </div>

      <section>
        <h2>${escapeHtml(copy.aboutTitle)}</h2>
        <div class="panel">
          <p>${escapeHtml(copy.aboutBody)}</p>
        </div>
      </section>

      <section>
        <h2>${escapeHtml(copy.featuresTitle)}</h2>
        <div class="grid">
          ${featureCards}
        </div>
      </section>

      <section>
        <h2>${escapeHtml(copy.endpointsTitle)}</h2>
        <div class="table-wrap">
          <table>
            <tbody>
              ${endpointRows}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>${escapeHtml(copy.openSourceTitle)}</h2>
        <div class="panel oss-box">
          <p>${escapeHtml(copy.openSourceBody)}</p>
          <div>
            <a class="btn btn-secondary" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.openSourceCta)}</a>
          </div>
        </div>
      </section>
    </main>

    <footer>
      <span class="footer-brand">
        <img class="brand-favicon" src="/favicon.ico" alt="SLRG Arbon" width="20" height="20" />
        <span>${escapeHtml(copy.footerMaintainer)}</span>
      </span>
      <span>
        <a href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">GitHub</a>
        &middot;
        <a href="${escapeHtml(repoUrl)}/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.footerLicense)}</a>${options.enableDocs ? ` &middot; <a href="/docs">Docs</a>` : ''}
      </span>
    </footer>
  </div>
</body>
</html>`;
}
