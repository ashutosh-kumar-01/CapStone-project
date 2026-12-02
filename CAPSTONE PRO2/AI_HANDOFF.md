# PackPramaan AI — AI Handoff and TODO

Use this file as the continuation brief when handing this repository to another AI or developer. Read it before changing code.

## Project and workspace

- Project: PackPramaan AI
- Git repository: `ashutosh-kumar-01/CapStone-project`
- Repository root: `C:\Users\ashus\OneDrive\Desktop\CAPSTONE PRO2`
- **Application root:** `C:\Users\ashus\OneDrive\Desktop\CAPSTONE PRO2\CAPSTONE PRO2`
- The application lives one directory below the Git root. Run frontend commands from the application root; run backend commands from its `backend` child.
- Preserve existing UI and working behavior. Do not rebuild from scratch or overwrite unrelated work.

## Current local connections

- Local MongoDB URI is configured in the ignored `backend\.env` as `mongodb://localhost:27017/packpramaan`.
- Backend health was verified at `http://localhost:4000/api/health`; it reported `ok: true` and `database: connected`.
- MongoDB registration and login with JWT issuance were verified against the local database.
- Gemini extraction was tested successfully via the backend using the official `@google/genai` SDK. The API key lives only in the ignored backend `.env`.
- Frontend dev server was verified at `http://localhost:5173`.
- A separate Atlas URI was attempted, but Atlas authentication failed. Local MongoDB was restored. Do not switch to Atlas without a verified Compass connection string and working database-user credentials.
- **Credential safety:** credentials were pasted into chat. Rotate the Gemini API key and the Atlas database-user password before production use. Never put secrets in `VITE_*`, source files, markdown, logs, or commits. Do not print `.env` contents.

## Architecture

- Frontend: React 19, Vite 8, React Router 7, Tailwind CSS 4, Lucide icons.
- Backend: Node.js ES modules, Express 5, Mongoose, JWT, bcrypt, Multer, QRCode, official Google GenAI SDK.
- OCR service scaffold: Python FastAPI, OpenCV, PaddleOCR, Pillow.
- Database: MongoDB. Mongoose schema definitions exist in `backend/src/models.js`.
- The existing UI originated as a mock-data prototype in `src/data/mock.js`. Most dashboard/domain pages still display curated sample records and are not yet API-integrated.
- A classroom dataset seeder creates 20 synthetic products, 20 sample scan records, and public sample passports. Dashboard/history/compare/passport pages read this dataset through the authenticated backend catalog API.
- No complete compliance rules engine, verified official legal corpus, RAG pipeline, ReportLab service, or end-to-end suite exists.

## New features added to this codebase

These are additions made during the current development session, not a claim that every requested PackPramaan module is complete.

### Implemented and verified

- Fixed a syntax error in the landing page that prevented the frontend production build.
- Added API-backed registration and login screens. The server hashes passwords with bcrypt, issues JWTs, and registration cannot self-select the admin role.
- Added a frontend API helper that attaches the JWT and returns explicit backend/configuration errors.
- Added an Express backend with MongoDB startup connection checks and health endpoint.
- Added Mongoose models for users, products, scans, compliance rules, passports, food preferences, reports, regulatory documents, and audit logs, including timestamps and key indexes.
- Added a server-side Gemini extraction endpoint using the official Google GenAI SDK with JSON response schema configuration.
- Added initial scan metadata, public passport lookup, QR generation, and admin user-list endpoints.
- Added local and service-specific `.env.example` files and ignored local `.env` files.
- Added a FastAPI OCR service scaffold with OpenCV image preprocessing, PaddleOCR invocation, upload validation, and a health route.
- Added an idempotent development seeder for 20 synthetic classroom products/scans/passports and a demo login helper in the frontend.
- Connected the dashboard, sample history, comparison, passport list, and public passport view to backend/MongoDB sample data.
- Replaced the simulated scan timer with package image upload/mobile-camera capture, server-side image validation, barcode decoding, OCR proxying, multimodal Gemini extraction, and MongoDB scan/product persistence.
- Added UPC/EAN/QR decoding through ZXing and Open Food Facts lookup for supported numeric barcodes. Catalog data is labeled third-party and not verified.
- Added a live scan result page showing extracted fields, nutrition, OCR text, barcode match, and explicit "compliance not assessed" messaging.
- Added this AI handoff file with commands, safe setup details, verification evidence, and a prioritized continuation TODO.
- Verified frontend build, backend health against local MongoDB, registration/login JWT issuance, and a live Gemini extraction request.
- Verified the classroom demo login, authenticated catalog API returning 20 products and 20 scans, and public retrieval of a sample passport.
- Verified structured Gemini extraction with test label text, a generated QR-image decode, and a known barcode lookup through Open Food Facts.
- Added two backend tests covering QR image decoding and rejection of unsupported barcode input.

### Present but incomplete or not verified

- The scanner implementation is present, but FastAPI/PaddleOCR dependencies were not installed successfully in this environment, so a real end-to-end photo scan has not been verified. Scanning returns a clear service-unavailable error until OCR is installed and running.
- Images are stored under local `backend/uploads/` and are not durably or privately hosted for deployment. Configure private object storage before production.
- Classroom seed records are synthetic, explicitly labeled, and contain no OCR or compliance findings. They exist for UI demonstrations only.
- Gemini receives OCR text and compressed image context and validates structured extraction before saving. Its result is not a compliance determination.
- Compliance rule and finding schemas exist, but no deterministic compliance engine or authoritative legal source corpus exists yet.
- Passport, reporting, RAG, admin, manufacturer, and other domain UI pages still primarily use prototype data; QR API scaffolding is not a full passport lifecycle.
- No continuous video scanner is implemented; mobile camera capture and image upload are supported.

## Files to read first

1. `CODEBASE_AUDIT.md` — original repo findings and prototype inventory.
2. `IMPLEMENTATION_PLAN.md` — staged architecture plan.
3. `PROJECT_STATUS.md` — latest validation and known blockers.
4. `README.md` — run commands and setup summary.
5. `backend/src/server.js`, `backend/src/models.js`, `backend/src/middleware.js`, `backend/src/gemini.js`.
6. `src/context/AuthContext.jsx`, `src/lib/api.js`, `src/pages/Scan.jsx`.
7. `ai-service/main.py` and `ai-service/requirements.txt`.

## Start the local stack

Prerequisite: local MongoDB service must be running on port `27017`.

PowerShell terminal 1 — backend:

```powershell
Set-Location 'C:\Users\ashus\OneDrive\Desktop\CAPSTONE PRO2\CAPSTONE PRO2\backend'
npm run dev
```

Seed/reseed the 20 classroom examples from the backend folder:

```powershell
npm run seed:demo
```

Demo account after seeding: `teacher-demo@packpramaan.test` / `DemoPackPramaan123!`. This is a local development-only demo account; seeding is blocked when `NODE_ENV=production`.

PowerShell terminal 2 — frontend:

```powershell
Set-Location 'C:\Users\ashus\OneDrive\Desktop\CAPSTONE PRO2\CAPSTONE PRO2'
npm run dev
```

PowerShell terminal 3 — OCR service (optional; Python dependencies may be large and are not yet verified):

```powershell
Set-Location 'C:\Users\ashus\OneDrive\Desktop\CAPSTONE PRO2\CAPSTONE PRO2\ai-service'
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Frontend URL: `http://localhost:5173`

Backend health: `http://localhost:4000/api/health`

Local-only, ignored environment files:

- `backend\.env` — database URI, JWT secret, Gemini key/model, and service URLs.
- `.env.local` — public frontend backend URL configuration.
- `backend\.env.example`, `.env.example`, `ai-service\.env.example` — templates only; no real credentials.

## Verified checks

- `npm run build` in application root: passed.
- `npm run lint` in application root: passed with one Fast Refresh warning for `AuthContext.jsx`.
- Node `--check` for backend source files: passed.
- `npm test` in `backend`: 2 tests passed (QR decode and invalid barcode input).
- Backend health and local MongoDB connection: passed.
- Registration/login JWT flow: passed.
- Live Gemini structured extraction with test OCR text: passed. This does not verify real-label accuracy or legal correctness.
- Open Food Facts known-barcode lookup: returned a catalog match.
- PaddleOCR/FastAPI runtime and full image scan: not verified. Dependency installation was stopped before the large PaddlePaddle runtime finished downloading; no OCR service is currently available on port 8000.
- Image upload endpoint: validates MIME signatures and clearly returns HTTP 503 when FastAPI is unavailable.
- The Vite development server previously returned 404 when launched with malformed npm arguments. It was stopped and correctly restarted; verify before assuming an old terminal is serving the app.

## TODO — work in this order

### P0 — Make local development reliable

- [ ] Check `http://localhost:4000/api/health` and `http://localhost:5173` before changes.
- [ ] Rotate exposed Gemini and Atlas credentials; configure replacement credentials locally only.
- [ ] Add focused backend tests for configuration, auth validation, role guards, and health.
- [ ] Resolve the `react/only-export-components` lint warning by separating context hook/module exports if appropriate.
- [ ] Ensure health returns actual dependency readiness and has clear liveness/readiness semantics.

### P1 — Fix backend correctness/security gaps

- [ ] Add request validation, rate limiting, body/upload limits, safe upload storage, and explicit error mapping.
- [ ] Audit middleware must not swallow persistence failures silently; ensure audit writes cannot create misleading success responses.
- [ ] Add logout/token revocation strategy or document JWT expiry behavior and secure token storage.
- [ ] Protect every privileged route in the backend; frontend route guards are UX only.
- [ ] Add admin bootstrap procedure that does not permit public admin registration.
- [ ] Add tests for authorization, object ownership, malformed IDs, duplicate users, and upload rejection.

### P2 — Complete the OCR-to-scan flow

- [ ] Install FastAPI/PaddleOCR dependencies and run the OCR service; model assets may download on first OCR request.
- [ ] Add tests for health, image validation, invalid images, size/count limits, and preprocessing.
- [ ] Move uploaded image bytes from local `backend/uploads/` to private durable storage for deployment.
- [ ] Exercise the complete authenticated upload → PaddleOCR → Gemini → MongoDB scan flow using a real package image.
- [ ] Add request IDs and stronger upload/storage cleanup observability.

### P3 — Validate Gemini extraction

- [x] Use OCR text and image context for extraction.
- [x] Validate model output server-side and add a timeout plus bounded transient retry.
- [ ] Add mocked SDK tests for invalid JSON, missing fields, API errors, unavailable key, quota, and timeout.
- [ ] Add safe API usage metrics without logging images, user data, or secrets.
- [ ] Add mocked SDK tests for invalid JSON, missing fields, API errors, unavailable key, quota, and timeout.
- [ ] Do not let Gemini choose compliance status or invent regulatory citations.

### P4 — Product domain and compliance

- [ ] Implement product and scan CRUD with user ownership and appropriate indexes.
- [ ] Obtain verified, authoritative, dated Legal Metrology and FSSAI sources before encoding rule logic.
- [ ] Build deterministic, versioned compliance rules with test fixtures and evidence references.
- [ ] Keep pass/review/fail decisions deterministic; Gemini may explain retrieved evidence only.
- [ ] Integrate nutrition, preferences, product comparison, product versions, and passports with persisted records.

### P5 — Remaining platform features and end-to-end checks

- [ ] Create RAG ingestion/retrieval from verified regulatory sources with citations and document versioning.
- [ ] Add ReportLab PDF reports, QR/passport verification, manufacturer pre-check, admin rule management, and analytics.
- [ ] Replace mock-backed pages only after matching APIs and tests exist; remove mock fallback from production paths.
- [ ] Test register/login/logout, roles, uploads, OCR, Gemini, manual corrections, saving, compliance, nutrition, food fit, compare, passports, versions, manufacturer check, admin rules, reports, and public QR verification.
- [ ] Update `PROJECT_STATUS.md`, `README.md`, and this TODO only with actually verified results.

## Guardrails for the next contributor

- Never commit `.env`, secrets, uploaded user data, or MongoDB credentials.
- Do not repeat credentials from chat or files in tool output.
- Do not invent OCR/model responses, legal rules, or official citations.
- Do not claim features are integrated merely because a UI or schema exists.
- Run the smallest relevant test after each change, then run frontend build/lint.
- Preserve unrelated worktree changes. The Git worktree has existing uncommitted project changes; inspect `git status` before editing or staging.
