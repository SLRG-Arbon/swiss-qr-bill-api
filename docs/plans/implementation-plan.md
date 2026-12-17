# Implementation Plan: Swiss QR-Bill REST API (From Scratch, Node.js / TypeScript)

## Goal Description

Build a production-ready, Dockerized REST API in **Node.js 22 (TypeScript)** that generates **SIX Swiss Payment Standards v2.3** compliant Swiss QR-bills (`QR-Rechnung`) **completely from scratch** using only low-level primitives (`qrcode`, `pdfkit`, pure SVG templates, and `sharp`).

The project includes:
- A zero-QR-bill-library core engine (`src/qr-bill/`) implementing IBAN Mod-97, QR-IBAN detection, QRR Mod-10 recursive validation & auto-completion, SCOR ISO 11649 validation, SIX v2.3 structured address (`S`) & Extended Latin validation, SPC v0200 payload assembly, exact millimeter-accurate SVG and PDF renderers, and Sharp-based rasterization (`png`, `jpg`, `webp`).
- An **Express 5 + Zod** HTTP service hardened with fail-fast startup validation, constant-time `API_TOKEN` authentication, `helmet`, rate limiting, CORS allowlisting, body limits, `Cache-Control: no-store`, and OpenAPI 3.1 + Swagger UI (`/docs`, `/openapi.json`).
- Full Vitest + Supertest automated test coverage, local vulnerability & secret scanning (`npm audit`, Gitleaks, Trivy), weekly automated GitHub Actions security audits + Dependabot, and an Azure Container Apps (scale-to-zero) CI/CD + IaC setup.
- Publication to `slrg-arbon/swiss-qr-bill-api` (MIT license) under a strict **zero-credentials policy**.

### Confirmed Design Decisions

| Topic | Decision |
|---|---|
| **Debtor & Address Optionality** | `debtor` is optional on `POST /api/qr-bill` (omitted -> 7 empty SPC lines + SIX corner-mark boxes). Inside structured (`S`) addresses, `name`, `postalCode`, `city`, `countryCode` are required; `street` & `houseNumber` are optional per SIX v2.3. |
| **QRR Reference Handling** | For QR-IBANs: numeric inputs of `<= 26` digits are left-padded to 26 digits and completed with the recursive Mod-10 check digit; `27`-digit inputs are strictly validated; omitted reference is rejected (`400`). Regular IBANs forbid `QRR` and accept `SCOR` (`RF...`) or `NON`. |
| **HTTP & Validation Stack** | **Express 5** + **Zod** + `helmet` + `express-rate-limit` + `cors` + `swagger-ui-express`. |
| **Fonts & A4 Layout** | Bundle **Liberation Sans** (Regular & Bold TTF, SIL OFL) for `pdfkit` embedding + install `font-liberation` & `fontconfig` in Alpine Docker for `sharp`/`librsvg` SVG rasterization. Upper `192mm` of A4 remains blank with SIX dashed horizontal & vertical scissor lines. |
| **Docs & Creditor Model** | `/docs` and `/openapi.json` are public (toggleable via `ENABLE_DOCS=true`). Creditor details come strictly from environment variables (single-tenant, no per-request IBAN override). |
| **GitHub & Azure Scope** | Publish public repo under `slrg-arbon/swiss-qr-bill-api` after local tests, `npm audit`, Gitleaks, and Trivy pass. Azure deployment is IaC-only (`infra/setup-azure.sh` + `.github/workflows/deploy.yml`). |

---

## Architecture Overview

```mermaid
flowchart LR
    Client["API Client / Swagger UI"] -->|"HTTPS + Bearer / X-API-Key"| Express["Express 5 App"]
    Express --> Health["GET /health (public)"]
    Express --> Docs["GET /docs & /openapi.json"]
    Express --> Auth["timingSafeEqual Auth Middleware"]
    Auth --> RateLimit["Rate Limiter & Zod Validator"]
    RateLimit --> Core["src/qr-bill/ Core"]

    subgraph Core["From-Scratch SIX v2.3 Core"]
        Val["validators.ts\n(IBAN Mod-97, QR-IBAN,\nQRR Mod-10, SCOR,\nExtended Latin, S-Address)"]
        Pay["payload.ts\n(SPC v0200 UTF-8)"]
        QR["qrcode (matrix only,\nECL M)"]
        SVG["renderer-svg.ts\n(210x105 / 210x297 mm)"]
        PDF["renderer-pdf.ts\n(pdfkit + Liberation Sans)"]
        Raster["renderer-raster.ts\n(sharp -> png/jpg/webp)"]

        Val --> Pay
        Pay --> QR
        QR --> SVG
        QR --> PDF
        SVG --> Raster
    end

    PDF --> Response["Binary Stream + Content-Type\n+ Content-Disposition + no-store"]
    SVG --> Response
    Raster --> Response
```

---

## Module Breakdown

1. **`src/qr-bill/types.ts`** — Core TypeScript interfaces (`StructuredAddress`, `QrBillData`, `OutputFormat`, `OutputSize`, `Language`, `Currency`, `ReferenceType`, `ValidationErrorDetail`).
2. **`src/qr-bill/i18n.ts`** — Official SIX v2.3 translations for `de`, `fr`, `it`, `en`.
3. **`src/qr-bill/validators.ts`** — Extended Latin character set validator, ISO 13616 Mod-97 CH/LI IBAN validator, QR-IBAN IID `30000–31999` detector, recursive Mod-10 QRR generator/validator, ISO 11649 SCOR validator, IBAN/reference cross-field enforcement, structured address (`S`) validator, display formatters.
4. **`src/qr-bill/payload.ts`** — Exact 31-line SPC v0200 payload builder (`\n` LF, UTF-8 <= 997 bytes) and `qrcode` matrix generator (Error Correction Level `M`).
5. **`src/qr-bill/layout.ts`** — Shared millimeter geometry constants (`210x105mm` / `210x297mm`, `62mm` receipt, `148mm` payment part, `46x46mm` QR, `7x7mm` Swiss cross overlay, corner-mark boxes, text wrapping).
6. **`src/qr-bill/renderer-svg.ts`** — Pure XML-escaped SVG renderer with optimized single-path QR matrix, Swiss cross overlay, dashed scissor separation lines, corner marks, and localized text.
7. **`src/qr-bill/renderer-pdf.ts`** — `pdfkit` renderer using bundled Liberation Sans Regular & Bold TTF fonts with identical millimeter coordinates.
8. **`src/qr-bill/renderer-raster.ts`** — `sharp` rasterizer converting SVG to `png`, `jpg` (white-flattened), and `webp` (white-flattened) at configurable `dpi` (`72..600`, default `300`).
9. **`src/config.ts`** — Fail-fast environment variable configuration loader & validator.
10. **`src/middleware/auth.ts`** — Constant-time (`crypto.timingSafeEqual` on SHA-256 digests) `Bearer` / `X-API-Key` authentication middleware.
11. **`src/routes/qr-bill.ts`** — Zod request validation, SIX v2.3 domain validation, multi-format response streaming.
12. **`src/app.ts` & `src/server.ts`** — Express 5 app factory, `helmet`, `cors`, rate limiter, `/health`, `/docs`, `/openapi.json`, centralized error handling, graceful shutdown.

---

## SIX Swiss Payment Standards v2.3 Compliance Checklist

- Structured addresses (`S`) only (combined `K` addresses disallowed).
- Extended Latin character set enforced (`U+0020–U+007E`, `U+00A0–U+00FF` excl. `U+00AD`, `U+0100–U+017F`, `U+0218–U+021B`, `U+20AC`).
- IBAN Mod-97 (ISO 13616) restricted to 21-char `CH` / `LI` IBANs.
- QR-IBAN IID `30000–31999` detection; QR-IBAN mandates `QRR`, regular IBAN forbids `QRR` and permits `SCOR` / `NON`.
- QRR 27-digit recursive Mod-10 check digit validation & auto-padding generation for `<= 26` numeric inputs.
- SCOR ISO 11649 `RF...` Mod-97 validation.
- SPC v0200 payload exact 31-line ordering, 7 empty Ultimate Creditor lines, `EPD` trailer, `\n` line endings, UTF-8 <= 997 bytes.
- `46x46mm` QR code (Error Correction Level M) centered with `7x7mm` Swiss cross overlay (`0.5mm` white border, `6x6mm` black square, centered white Swiss cross).
- Exact SIX millimeter layout for `62mm` Receipt + `148mm` Payment Part, dashed scissor separation lines, corner-mark boxes for omitted optional debtor/amount, and official `de`/`fr`/`it`/`en` labels.
- Bundled Liberation Sans (Regular & Bold, SIL OFL) ensuring full Extended Latin coverage across PDF and raster outputs.

---

## API Contract

- **`GET /health`** (Public): `200 { "status": "ok" }`
- **`GET /openapi.json`** (Public when `ENABLE_DOCS=true`): OpenAPI 3.1 JSON document
- **`GET /docs`** (Public when `ENABLE_DOCS=true`): Swagger UI interactive documentation
- **`POST /api/qr-bill`** (Protected by `Authorization: Bearer <API_TOKEN>` or `X-API-Key: <API_TOKEN>`):
  - Body (JSON, max `16kb`):
    - `debtor?`: `{ name, street?, houseNumber?, postalCode, city, countryCode }`
    - `amount?`: number (`0.01..999999999.99`, max 2 decimals)
    - `currency?`: `"CHF" | "EUR"` (default `"CHF"`)
    - `reference?`: string
    - `unstructuredMessage?`: string (max 140 chars)
    - `language?`: `"de" | "fr" | "it" | "en"` (default `"de"`)
    - `format?`: `"pdf" | "svg" | "png" | "jpg" | "webp"` (default `"pdf"`)
    - `outputSize?`: `"a4" | "payment-slip"` (default `"a4"`)
    - `dpi?`: integer `72..600` (default `300`)
  - Responses:
    - `200`: Binary document with `Content-Type`, `Content-Disposition`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`
    - `400`: `{ "error": "Validation failed", "details": [{ "field": "...", "message": "..." }] }`
    - `401`: `{ "error": "Unauthorized" }`
    - `413`: `{ "error": "Payload too large" }`
    - `429`: `{ "error": "Too many requests" }`

---

## Threat Model & Zero-Credentials Policy

| Threat | Mitigation |
|---|---|
| Secret leakage in public repo / git history | `.gitignore`, synthetic SIX test IBANs only, Gitleaks scan locally + CI gate |
| Unauthorized API access / Azure credit drain | Mandatory `API_TOKEN` (>=24 chars in prod), SHA-256 + `crypto.timingSafeEqual`, rate limiting, `minReplicas: 0` & `maxReplicas: 3` |
| SVG injection / XSS | Strict XML escaping + Extended Latin whitelist + `helmet` + `X-Content-Type-Options: nosniff` |
| DoS via large payloads or extreme DPI | `16kb` JSON limit, `dpi` clamped `72..600`, strict field max lengths |
| IBAN spoofing | Single-tenant creditor loaded strictly from immutable server env vars |
| Supply-chain / container CVEs | Minimal dependencies, Node 22 Alpine multi-stage image, non-root `node` user, weekly `security-audit.yml` (npm audit, Trivy SARIF, Gitleaks) + Dependabot |

---

## Test Plan & Security Verification

- **Vitest + Supertest**:
  - `tests/validators.test.ts`: IBAN Mod-97, QR-IBAN IID boundaries, QRR Mod-10 validation & generation, SCOR Mod-97, IBAN/ref mismatches, structured address & Extended Latin edge cases.
  - `tests/payload.test.ts`: SPC v0200 31-line ordering, `\n` endings, 7 empty Ultimate Creditor lines, `EPD`, empty vs populated debtor.
  - `tests/renderers.test.ts`: SVG geometry/escaping/i18n/corner marks, PDF magic bytes (`%PDF-`), PNG/JPG/WebP magic bytes & DPI scaling.
  - `tests/api.test.ts`: `/health`, `/docs`, `/openapi.json`, `401` vs `200` auth (Bearer + X-API-Key), `400` validation errors, all 5 output formats + headers.
- **Security Scans**:
  - `npm audit`
  - Gitleaks across full git history (`0` leaks)
  - Trivy image scan (`HIGH`/`CRITICAL`)
  - Report persisted in `docs/audits/security-audit-2026-12-17.md`

---

## Azure Container Apps Deployment Design

- Multi-stage Node 22 Alpine `Dockerfile` (`USER node`, port `8080`, `HEALTHCHECK` against `/health`).
- `.github/workflows/deploy.yml`: runs tests + `npm audit` -> builds & pushes image to `ghcr.io/<owner>/<repo>` -> authenticates via OIDC (`azure/login@v2`) -> deploys revision to Azure Container Apps (`minReplicas: 0`, `maxReplicas: 3`, `0.25` CPU, `0.5Gi` RAM).
- `infra/setup-azure.sh`: placeholder-only idempotent script creating Resource Group, Log Analytics Workspace, Container Apps Environment, Container App with secrets read from environment/interactive prompt, and GitHub OIDC Federated Credential.
