# Swiss QR-Bill API (Node.js / TypeScript)

[![Security Audit & Tests](https://github.com/SLRG-Arbon/swiss-qr-bill-api/actions/workflows/security-audit.yml/badge.svg)](https://github.com/SLRG-Arbon/swiss-qr-bill-api/actions/workflows/security-audit.yml)
[![Build & Deploy](https://github.com/SLRG-Arbon/swiss-qr-bill-api/actions/workflows/deploy.yml/badge.svg)](https://github.com/SLRG-Arbon/swiss-qr-bill-api/actions/workflows/deploy.yml)
[![Version](https://img.shields.io/github/package-json/v/SLRG-Arbon/swiss-qr-bill-api?label=version&color=blue)](https://github.com/SLRG-Arbon/swiss-qr-bill-api/blob/main/package.json)
[![License: AGPL-3.0](https://img.shields.io/github/license/SLRG-Arbon/swiss-qr-bill-api?color=green)](https://github.com/SLRG-Arbon/swiss-qr-bill-api/blob/main/LICENSE)

![SIX Swiss Payment Standards v2.4](https://img.shields.io/badge/SIX%20QR--Bill-v2.4-D52B1E)
![Node.js 22 LTS](https://img.shields.io/badge/Node.js-22%20LTS-339933?logo=nodedotjs&logoColor=white)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
[![Docker / GHCR](https://img.shields.io/badge/GHCR-swiss--qr--bill--api-2496ED?logo=docker&logoColor=white)](https://github.com/SLRG-Arbon/swiss-qr-bill-api/pkgs/container/swiss-qr-bill-api)
[![Live API Docs](https://img.shields.io/badge/Live%20Docs-qr--rechnig.slrg--arbon.ch-0078D4?logo=swagger&logoColor=white)](https://qr-rechnig.slrg-arbon.ch/docs)

A production-ready, Dockerized REST API that generates **SIX Swiss Payment Standards v2.4** compliant Swiss QR-bills (`QR-Rechnung`) **completely from scratch** — with **zero** Swiss QR-bill libraries or wrappers.

Built on Node.js 22, TypeScript (strict mode), Express 5, Zod, `qrcode` (raw matrix only), `pdfkit` (bundled Liberation Sans fonts), pure millimeter-accurate SVG templates, and `sharp`.

## Features

- **100% SIX Swiss Payment Standards v2.4 Compliant**:
  - Structured addresses (`S`) only (combined `K` addresses disallowed)
  - Full SIX Extended Latin character set validation (`U+0020–U+007E`, `U+00A0–U+00FF` excl. soft hyphen, `U+0100–U+017F`, `U+0218–U+021B`, `€`)
  - ISO 13616 Mod-97 CH/LI IBAN validation & QR-IBAN detection (`IID 30000–31999`)
  - **CHF-only QR-IBAN / QRR enforcement (new in v2.4)**: following euroSIC discontinuation, `EUR` invoices require a regular IBAN with `SCOR` (`RF...`) or `NON` (unstructured message); QR-IBAN + `EUR` is rejected with `400`
  - Recursive Modulo 10 QRR validation & auto-completion (`≤ 26` non-zero numeric digits auto-padded with check digit; `27`-digit inputs strictly validated; all-zero QRR rejected per §2.12.1)
  - ISO 11649 `SCOR` (`RF...`) validation & strict IBAN/reference rule enforcement
  - Exact 31-line **SPC v0200** UTF-8 payload (`\n` LF, 7 empty Ultimate Creditor lines, `EPD`)
  - Exact SIX millimeter layout (`210×105 mm` payment slip or `210×297 mm` A4 with dashed scissor lines), `46×46 mm` QR code (Error Correction Level M) with centered `7×7 mm` Swiss Cross overlay, corner-mark boxes for empty optional fields, and all 5 official correspondence languages: `de`, `fr`, `it`, `en`, and **`rm` (Romansh / Rätoromanisch, new in v2.4)**
- **5 Output Formats**: `pdf`, `svg`, `png`, `jpg`, and `webp` (configurable `dpi` `72–600`, default `300`)
- **Hardened & Production-Ready**:
  - Fail-fast startup configuration validation
  - Mandatory `API_TOKEN` authentication (`Authorization: Bearer` or `X-API-Key`) via constant-time `crypto.timingSafeEqual` on SHA-256 digests
  - `helmet`, strict CORS allowlisting, rate limiting, `16kb` body limit, `Cache-Control: no-store`
  - Non-root Node 22 Alpine container image with built-in `/health` `HEALTHCHECK`
- **Interactive Documentation**: OpenAPI 3.1 (`openapi.yaml`), Swagger UI at `/docs`, raw JSON at `/openapi.json`
- **Automated Security & Cloud CI/CD**: Weekly security audit workflow (`npm audit`, Gitleaks, Trivy SARIF), Dependabot, and Azure Container Apps OIDC deployment configured for scale-to-zero (`minReplicas: 0`).

---

## Quickstart

### 1. Docker Compose (Recommended)

```bash
cp .env.example .env
# Edit .env with your creditor details and a strong random API_TOKEN (min 24 chars in production)
docker compose up --build
```

### 2. Local Node.js 22

```bash
npm ci
cp .env.example .env
# Export variables from .env, then run:
npm run dev
```

Verify health:

```bash
curl http://localhost:8080/health
# {"status":"ok"}
```

Open the service in your browser:
- **Landing Page (DE/EN)**: `http://localhost:8080/` (`/?lang=de` | `/?lang=en`)
- **Swagger UI**: `http://localhost:8080/docs`
- **Raw OpenAPI 3.1 JSON**: `http://localhost:8080/openapi.json`

---

## API Usage (`curl` Examples)

> All examples below use **strictly synthetic SIX test values** (test QR-IBAN `CH4431999123000889012`, test debtor `Pia-Maria Rutschmann-Schnyder`, placeholder token).

Set your local test token:

```bash
export API_TOKEN="replace-with-a-strong-random-token-min-24-chars"
```

### 1. PDF (A4, default format)

```bash
curl -X POST http://localhost:8080/api/qr-bill \
  -H "Authorization: Bearer ${API_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "debtor": {
      "name": "Pia-Maria Rutschmann-Schnyder",
      "street": "Grosse Marktgasse",
      "houseNumber": "28",
      "postalCode": "9400",
      "city": "Rorschach",
      "countryCode": "CH"
    },
    "amount": 1949.75,
    "currency": "CHF",
    "reference": "210000000003139471430009017",
    "unstructuredMessage": "Auftrag vom 15.06.2026",
    "language": "de",
    "format": "pdf",
    "outputSize": "a4"
  }' \
  --output qr-bill.pdf
```

### 2. SVG (Payment Slip `210mm x 105mm`)

```bash
curl -X POST http://localhost:8080/api/qr-bill \
  -H "X-API-Key: ${API_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 120.50,
    "currency": "CHF",
    "reference": "313947143000901",
    "language": "fr",
    "format": "svg",
    "outputSize": "payment-slip"
  }' \
  --output qr-bill.svg
```

### 3. PNG (300 DPI)

```bash
curl -X POST http://localhost:8080/api/qr-bill \
  -H "Authorization: Bearer ${API_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 50.00,
    "currency": "CHF",
    "reference": "210000000003139471430009017",
    "language": "it",
    "format": "png",
    "outputSize": "payment-slip",
    "dpi": 300
  }' \
  --output qr-bill.png
```

### 4. JPG (White-flattened, 300 DPI, Romansh `rm`)

```bash
curl -X POST http://localhost:8080/api/qr-bill \
  -H "Authorization: Bearer ${API_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "currency": "CHF",
    "reference": "210000000003139471430009017",
    "language": "rm",
    "format": "jpg",
    "outputSize": "payment-slip",
    "dpi": 300
  }' \
  --output qr-bill.jpg
```

*(Note: For `EUR` invoices under SIX v2.4, configure `CREDITOR_IBAN` with a regular IBAN and use either an ISO 11649 `SCOR` reference like `RF18539007547034` or omit `reference`.)*

### 5. WebP (White-flattened, 200 DPI)

```bash
curl -X POST http://localhost:8080/api/qr-bill \
  -H "Authorization: Bearer ${API_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 89.90,
    "currency": "CHF",
    "reference": "210000000003139471430009017",
    "language": "de",
    "format": "webp",
    "outputSize": "payment-slip",
    "dpi": 200
  }' \
  --output qr-bill.webp
```

---

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `API_TOKEN` | Yes | — | Secret API token for `/api/*`. Must be `>= 24` chars when `NODE_ENV=production`. |
| `CREDITOR_IBAN` | Yes | — | Valid CH/LI IBAN or QR-IBAN (ISO 13616 Mod-97). |
| `CREDITOR_NAME` | Yes | — | Creditor name (1–70 Extended Latin chars). |
| `CREDITOR_STREET` | No | — | Creditor street name (max 70 chars). |
| `CREDITOR_HOUSE_NUMBER` | No | — | Creditor building number (max 16 chars; requires `CREDITOR_STREET`). |
| `CREDITOR_POSTAL_CODE` | Yes | — | Creditor postal code (1–16 chars). |
| `CREDITOR_CITY` | Yes | — | Creditor city (1–35 chars). |
| `CREDITOR_COUNTRY_CODE` | No | `CH` | 2-letter ISO 3166-1 alpha-2 country code. |
| `PORT` | No | `8080` | HTTP listening port. |
| `NODE_ENV` | No | `development` | Runtime environment (`production` enforces `API_TOKEN >= 24` chars). |
| `ALLOWED_ORIGINS` | No | `""` | Comma-separated CORS allowlist (empty disables cross-origin browser access). |
| `ENABLE_DOCS` | No | `true` | Serves Swagger UI (`/docs`) and `/openapi.json` when `true`. |
| `RATE_LIMIT_WINDOW_MS` | No | `60000` | Rate limiter window in milliseconds. |
| `RATE_LIMIT_MAX` | No | `60` | Maximum requests per IP per window on `/api/*`. |
| `TRUST_PROXY` | No | `1` | Express `trust proxy` setting (use `1` behind Azure Container Apps). |

---

## Azure Container Apps Deployment (Scale-to-Zero)

This repository includes an idempotent setup script ([infra/setup-azure.sh](infra/setup-azure.sh)) and an OIDC CI/CD pipeline ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)) configured with `minReplicas: 0` to preserve Azure Nonprofit credits:

1. Authenticate locally with Azure CLI (`az login`).
2. Run the provisioning script (no secrets are stored in git — secrets are read interactively or from your shell env):
   ```bash
   export GITHUB_OWNER="slrg-arbon"
   export GITHUB_REPO="swiss-qr-bill-api"
   ./infra/setup-azure.sh
   ```
3. Copy the printed values into your GitHub repository settings:
   - **Secrets**: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`
   - **Variables**: `AZURE_RESOURCE_GROUP`, `AZURE_CONTAINER_APP_NAME`
4. Every push to `main` runs tests + `npm audit`, publishes the Docker image to `ghcr.io/<owner>/<repo>`, and deploys a scale-to-zero revision to Azure Container Apps via OIDC.
5. **Custom Domain & Free Managed TLS**: Add the `CNAME` and `TXT` (`asuid.<subdomain>`) DNS records printed by `setup-azure.sh` at your DNS provider, then bind the domain and issue a free Azure Managed TLS certificate:
   ```bash
   CUSTOM_DOMAIN=qr-rechnig.slrg-arbon.ch ./infra/bind-custom-domain.sh
   ```

---

## Testing & Security Audits

```bash
npm run typecheck
npm test
npm audit --audit-level=high
```

Project documentation and audit artifacts live in:
- [docs/prompts/initial-prompt.md](docs/prompts/initial-prompt.md)
- [docs/plans/implementation-plan.md](docs/plans/implementation-plan.md)
- `docs/audits/` — Local vulnerability and secret scan reports

---

## License

GNU Affero General Public License v3.0 (`AGPL-3.0-only`) — see [LICENSE](LICENSE). Bundled Liberation Sans fonts are licensed under the SIL Open Font License 1.1 (`assets/fonts/LICENSE-LIBERATION-SANS.txt`).
