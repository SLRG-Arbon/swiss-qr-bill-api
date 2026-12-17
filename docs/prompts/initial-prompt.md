# Antigravity Prompt: Swiss QR-Bill API (From Scratch, Node.js / TypeScript)

Build a production-ready Dockerized REST API in **Node.js (TypeScript)** that generates Swiss QR-bills (QR-Rechnung) **completely from scratch** according to the official **SIX Swiss Payment Standards v2.3** (structured addresses only, Extended Latin character set).

**Hard constraint:** Do **NOT** use any Swiss QR-bill library or wrapper package. Only use low-level primitives: a generic QR matrix generator (`qrcode`) and generic PDF/image writers (`pdfkit` for PDF, pure SVG strings for SVG, and `sharp` for rasterizing to `png`, `jpg`, and `webp`).

Publish the project to a new public GitHub repository with an **MIT license**, include automated tests, API documentation, and a scheduled security audit workflow, and configure a GitHub Actions CI/CD pipeline to deploy it to **Azure Container Apps** (scale-to-zero to preserve Azure Nonprofit credits).

---

## 0. Plan First, Save Artifacts & Zero-Credentials Policy (Mandatory)

**Before writing any application code:**
1. Create a **`docs/`** folder structure to persist all project artifacts:
   - `docs/prompts/` — Save a copy of this prompt as `initial-prompt.md`
   - `docs/plans/` — Write and save `implementation-plan.md` covering architecture, module breakdown, SIX v2.3 compliance checklist, API contract, test plan, threat model, and Azure deployment design
   - `docs/audits/` — Save initial and subsequent vulnerability audit reports (e.g., `security-audit-YYYY-MM-DD.md`)
2. Present the plan summary for confirmation before executing the build steps.
3. **Public Repository Security Rule (Zero Credentials):**
   - This repository is **public**. No real credentials, API tokens, real personal/company IBANs, Azure subscription/tenant/client IDs, or `.env` files may **ever** be committed, echoed in logs, or embedded in tests, docs, or commit history.
   - Use strictly synthetic placeholder values in `.env.example`, unit tests, OpenAPI examples, and `README.md` (e.g., dummy Swiss test IBANs clearly marked as synthetic).
   - Configure `.gitignore` and a **Gitleaks** pre-commit/CI check before pushing anything to GitHub.

---

## 1. From-Scratch Swiss QR-Bill Core (`src/qr-bill/`)

Implement all specification logic cleanly with zero QR-bill-specific dependencies:

- **`validators.ts`**
  - IBAN normalization & ISO 13616 Mod-97 validation
  - QR-IBAN detection (CH/LI IBAN with IID in range `30000`–`31999`)
  - QRR (27-digit QR reference) generation & recursive Modulo 10 check digit validation
  - SCOR (ISO 11649 `RF...`) validation
  - Rule enforcement: QR-IBAN requires `QRR`; regular IBAN forbids `QRR` (allows `SCOR` or `NON`)
  - Structured address validation (`name`, `street`, `houseNumber`, `postalCode`, `city`, `countryCode`, max lengths, Extended Latin character set checks)
- **`payload.ts`**
  - Build the exact SPC v0200 payload string (`SPC`, `0200`, `1`, IBAN, Creditor S-address, 7 empty Ultimate Creditor lines, Amount, Currency, Debtor S-address, Ref Type, Reference, Unstructured Message, `EPD`, empty Bill Info/Alt Schemes) using `\n` line endings and strict UTF-8 validation.
- **`renderer-svg.ts`**
  - Pure SVG string (`210mm x 105mm` payment slip or `210mm x 297mm` A4) with exact SIX millimeter coordinates:
    - Receipt (`62mm` wide) and Payment part (`148mm` wide) separated by dashed scissor lines
    - `46mm x 46mm` QR code (Error Correction Level M) centered with the `7mm x 7mm` black square & white Swiss cross overlay
    - Corner mark boxes for empty optional fields
    - Localized labels (`de`, `fr`, `it`, `en`)
- **`renderer-pdf.ts`**
  - Render the exact same millimeter layout to PDF (`a4` or `payment-slip`) using `pdfkit` with Liberation Sans / Helvetica-compatible font metrics.
- **`renderer-raster.ts`**
  - Rasterize the generated SVG via **`sharp`** into `png`, `jpg`/`jpeg` (white background flattened), and `webp` (white background flattened), supporting configurable `dpi` (default `300`, min `72`, max `600`).

---

## 2. Configuration & Authentication (Fail-Fast at Startup)

Load configuration once from environment variables and fail fast if required values are missing or invalid:

- **Creditor (receiver) details:** `CREDITOR_IBAN`, `CREDITOR_NAME`, `CREDITOR_STREET`, `CREDITOR_HOUSE_NUMBER`, `CREDITOR_POSTAL_CODE`, `CREDITOR_CITY`, `CREDITOR_COUNTRY_CODE` (default: `CH`)
- **Authentication (Mandatory):** `API_TOKEN` — required secret token. Every request to `/api/*` must provide `Authorization: Bearer <API_TOKEN>` (or `X-API-Key: <API_TOKEN>`), compared with `crypto.timingSafeEqual()`. Return HTTP `401` if missing or invalid. Refuse to start in production if unset or shorter than 24 characters.
- **Hardening:** `helmet`, strict request body size limit, rate limiting, configurable `ALLOWED_ORIGINS`, `Cache-Control: no-store`.

---

## 3. API Endpoints & Documentation

- **`GET /health`** — Public (no token required). Returns `{ "status": "ok" }`.
- **`POST /api/qr-bill`** — Protected by `API_TOKEN`. Accepts:
  - `debtor`: `{ name, street, houseNumber, postalCode, city, countryCode }`
  - `amount?`, `currency?` (`CHF` | `EUR`, default `CHF`), `reference?`, `unstructuredMessage?` (max 140 chars), `language?` (`de` | `fr` | `it` | `en`, default `de`), `format` (`pdf` | `svg` | `png` | `jpg` | `webp`, default `pdf`), `outputSize` (`a4` | `payment-slip`, default `a4`), `dpi?` (72–600, default `300`)
  - Returns binary stream with proper `Content-Type` and `Content-Disposition`, or HTTP `400` with structured validation errors.
- **Interactive API Docs:** OpenAPI 3.1 spec (`openapi.yaml`) with `bearerAuth` security scheme, served via Swagger UI at `/docs` and raw spec at `/openapi.json`.

---

## 4. Testing, Vulnerability Checks & Weekly Audit Cronjob

- **Tests (Vitest + Supertest):** Mod-97 IBAN, QR-IBAN detection, Mod-10 QRR, SCOR, mismatched IBAN/ref rejections, missing structured address fields, SPC v0200 payload line count/ordering, `401` vs `200` auth tests, and magic-byte smoke tests for `pdf`, `svg`, `png`, `jpg`, and `webp`.
- **Run Vulnerability Checks Locally Before Publishing:**
  - Execute `npm audit` (fix or document findings)
  - Run secret scanning (`gitleaks`) across the repo and git history
  - Run **Trivy** against the built Docker image
  - Save a concise report of findings and remediations to `docs/audits/security-audit-YYYY-MM-DD.md`
- **Automated Weekly Security Workflow (`.github/workflows/security-audit.yml`):**
  - Triggers: weekly cron (`0 3 * * 1`), push/PR to `main`, and `workflow_dispatch`
  - Steps: `npm audit --audit-level=high`, Trivy container image scan (`aquasecurity/trivy-action`), Gitleaks secret scan, TypeScript strict check, upload SARIF to GitHub Security tab.
- **Dependabot (`.github/dependabot.yml`):** Weekly updates for `npm`, `docker`, and `github-actions`.

---

## 5. Docker, Public GitHub Repo & Azure Nonprofit CI/CD

- Multi-stage **`Dockerfile`** (Node 22 Alpine, non-root user, port `8080`, `HEALTHCHECK` against `/health`) + `docker-compose.yml` + `.env.example`.
- MIT **`LICENSE`**, clean `.gitignore`, and `README.md` (quickstart, `curl` examples for all 5 formats, env vars, `/docs`, Azure setup).
- Publish to a new public GitHub repository named `swiss-qr-bill-api` (confirm zero secrets present before `git push`).
- **`.github/workflows/deploy.yml`:** Run tests & `npm audit` -> build & push Docker image to `ghcr.io/<owner>/<repo>` -> deploy to **Azure Container Apps** via OIDC (`azure/login@v2`, `minReplicas: 0`), plus `infra/setup-azure.sh` (using placeholders only, reading secrets from environment/prompt).
