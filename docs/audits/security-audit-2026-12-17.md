# Security Audit Report — 2026-12-17

**Repository:** `slrg-arbon/swiss-qr-bill-api`  
**Audit Scope:** Dependency tree (`npm audit`), container image (`aquasec/trivy:latest`), secret scan across repo & git history (`zricethezav/gitleaks:latest`), and runtime container security posture.  
**Final Verdict:** **PASS** — 0 npm vulnerabilities, 0 Trivy HIGH/CRITICAL vulnerabilities, 0 Gitleaks secrets.

---

## 1. Dependency Audit (`npm audit`)

| Pass | Tool | Findings | Remediation | Final Status |
|---|---|---|---|---|
| Initial | `npm audit` (Node 22 Alpine) | 5 vulnerabilities (1 moderate, 2 high, 2 critical): `sharp@0.33.5` (libvips/libheif/librsvg CVEs), `zod@3.24.2` (GHSA-mrhx-c7xc-m3w5), `vitest@3.2.7` / `tinypool` / `@vitest/mocker` | Upgraded `sharp` → `^0.35.6`, `zod` → `^4.6.7`, `vitest` → `^5.1.2` and regenerated `package-lock.json` | **0 vulnerabilities** across 210 packages (135 prod packages) |

---

## 2. Container Image Vulnerability Scan (Trivy)

- **Image scanned:** `swiss-qr-bill-api:local` (`node:22-alpine` multi-stage build, Alpine `3.25.1`)
- **Scanner:** `aquasec/trivy:latest image --exit-code 1 --severity HIGH,CRITICAL`

| Pass | Scope | Findings | Remediation | Final Status |
|---|---|---|---|---|
| Initial | Alpine OS + Node.js packages | 35 findings (34 HIGH, 1 CRITICAL) — all located inside unused global `npm`/`yarn`/`corepack` shipped by the base `node:22-alpine` image (`tar`, `cross-spawn`, `brace-expansion`, `pacote`, `picomatch`, `sigstore`, `ip-address`). 0 findings in Alpine OS or `/app/node_modules`. | Stripped unused global package managers (`/usr/local/lib/node_modules`, `npm`, `npx`, `corepack`, `yarn`) in `Dockerfile` runtime stage (runtime executes `node dist/server.js` only). | **0 HIGH / 0 CRITICAL vulnerabilities**, **0 secrets** across Alpine 3.25.1 (26 OS pkgs) and 135 prod Node.js packages (exit code `0`). |

---

## 3. Secret Scan (Gitleaks)

- **Scanner:** `zricethezav/gitleaks:latest detect --source /repo --verbose`
- **Scope:** Full git history and working tree (`298.67 KB` scanned)
- **Result:** **0 leaks found**
- **Zero-Credentials Verification:**
  - `.gitignore` excludes `.env`, `.env.*` (except `.env.example`), private keys, `node_modules/`, `dist/`.
  - All example IBANs (`CH4431999123000889012`, `CH9300762011623852957`), addresses, QRR/SCOR references, and tokens in `.env.example`, `openapi.yaml`, `README.md`, `tests/`, and `infra/setup-azure.sh` are strictly synthetic SIX test placeholders.
  - `infra/setup-azure.sh` reads `API_TOKEN` and creditor details exclusively from environment variables or interactive terminal prompts.

---

## 4. Runtime & Application Hardening Verification

- **Non-root container user:** Verified `whoami` inside running container returns `node`.
- **Fail-fast config & timing-safe auth:** Verified `API_TOKEN` is mandatory (refuses startup in `production` when `< 24` chars), compared via `crypto.timingSafeEqual` on SHA-256 digests; unauthenticated `POST /api/qr-bill` returns `401`.
- **HTTP hardening:** Verified `helmet` headers, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `16kb` JSON body limit (`413` on oversized payloads), malformed JSON handling (`400`), and rate limiting on `/api/*`.
- **Continuous Security:** Weekly `.github/workflows/security-audit.yml` (cron `0 3 * * 1`, push/PR to `main`) and `.github/dependabot.yml` (npm, Docker, GitHub Actions) configured.
