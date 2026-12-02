# PackPramaan AI - Project Status

Last updated: 2026-12-01

## Current state

Phase 1 complete: repository and architecture audit.

Phase 2 complete: build blocker repaired and secret-safe environment templates added.

Local integration verified for MongoDB and Gemini: local MongoDB is running on port 27017, Express reports `database: connected`, registration/login issued a JWT, and Gemini extraction returned a structured response. Atlas was attempted but rejected the supplied credentials; local MongoDB remains configured.

Backend foundation, database schemas, JWT endpoints, Gemini extraction, barcode lookup, and the scanner upload pipeline have been added. Full module integration is not complete.

The application still contains many mock-backed UI modules. The scanner code connects uploads to FastAPI/PaddleOCR, Gemini, and MongoDB, but the OCR runtime was not installed and a full real-photo scan has not been verified. Compliance is not implemented.

Classroom demo data is seeded in local MongoDB: 20 synthetic products, 20 explicitly labeled sample scan records, and 20 sample passports. Dashboard, history, comparison, passport list, and public passport pages now read those records from the backend API.

## Phase 1 results

| Area | Status |
|---|---|
| React/Vite frontend | Present |
| Tailwind UI | Present |
| Routing and role-oriented screens | Present |
| Authentication | Express/JWT endpoints present; local registration/login verified |
| Mock product and scan data | Present |
| Node/Express backend | Present and running locally |
| MongoDB implementation | Mongoose schemas and local connection verified |
| JWT authorization | Present; route-level checks need broader tests |
| Real image scanner | Upload/mobile camera, processing endpoint, and live result view implemented; full OCR scan not verified |
| Barcode lookup | ZXing QR decoder and Open Food Facts lookup implemented; generated QR and catalog lookup verified |
| FastAPI OCR service | Express proxy and FastAPI endpoint implemented; runtime dependencies not installed and service not running |
| PaddleOCR/OpenCV | Source and pinned requirements present; runtime not verified |
| Gemini API | Server-side multimodal SDK integration, JSON schema, and test extraction verified |
| Deterministic compliance engine | Missing; scan result clearly says not assessed |
| Regulatory document/RAG corpus | Missing |
| ReportLab reports | Missing |
| QR generation | API exists for passport records; not part of live scan flow |
| Tests | Two backend barcode tests; broader integration tests missing |

## Baseline verification

- Frontend build: passing after repair of `src/pages/Landing.jsx`.
- Frontend lint: passing with one Fast Refresh warning in `src/context/AuthContext.jsx`.
- Frontend development server: verified at `http://localhost:5173`.
- Backend JavaScript syntax checks: passing.
- Backend `npm test`: 2 tests passed for QR barcode decoding and unsupported barcode input.
- Backend health: verified at `http://localhost:4000/api/health`; database reports `connected`.
- Backend registration/login: verified with a temporary test account and JWT issuance.
- Demo seed: verified 20 products, 20 sample scans, and corresponding public passport records.
- Demo account login and authenticated catalog API: verified.
- Public sample passport endpoint: verified; seeded scans have zero findings and display demo-only warnings.
- Backend tests: two barcode tests pass; auth, scan pipeline, and model-error tests remain to be added.
- FastAPI test: scaffolded `test_main.py`; dependency download was stopped before the PaddlePaddle runtime finished, so tests and OCR runtime were not run.
- Local database connection: verified against `mongodb://localhost:27017/packpramaan`.
- Gemini extraction: verified with the official `@google/genai` SDK and a live extraction request.
- Gemini structured extraction using sample OCR text: verified. No claim is made about real-label accuracy or compliance.
- Open Food Facts lookup using a known product barcode: returned a catalog match.
- Scanner UI production build and lint: passed, with the existing Fast Refresh warning in `AuthContext.jsx`.
- Full photo scan through PaddleOCR → Gemini → MongoDB: not verified because the OCR service is unavailable on port 8000.
- Uploaded image originals are stored in local `backend/uploads/`; this is not durable production storage.
- Atlas connection: failed authentication; restored local MongoDB.

## Added implementation files

- `backend/package.json`
- `backend/src/config.js`
- `backend/src/db.js`
- `backend/src/models.js`
- `backend/src/middleware.js`
- `backend/src/gemini.js`
- `backend/src/server.js`
- `backend/src/barcode.js`
- `backend/test/barcode.test.js`
- `backend/.env.example`
- `ai-service/main.py`
- `ai-service/requirements.txt`
- `ai-service/test_main.py`
- `ai-service/.env.example`
- `src/lib/api.js`
- `backend/scripts/seedDemo.js`
- `src/hooks/useDemoCatalog.js`
- `src/lib/demoData.js`

## Blockers

- The Gemini API key was shared in chat and must be rotated before production use.
- MongoDB Atlas authentication needs a verified database-user password; do not expose credentials in chat.
- The local JWT secret is configured but must be replaced with a secure production secret in deployment.
- No official PackPramaan proposal is present in the repository.
- The only supplied PDF is an unrelated payment receipt.
- No authoritative regulatory document corpus is present.
- OCR model/runtime assets are not present.

## Next task

1. Rotate exposed Gemini and Atlas credentials.
2. Verify Atlas credentials in Compass before switching the backend from local MongoDB.
3. Install OCR service dependencies, start FastAPI on port 8000, and verify a real package image end-to-end.
4. Move local image uploads to private durable storage before deployment.
5. Implement deterministic rule-engine fixtures only after authoritative regulatory sources are supplied.
6. Integrate remaining mock pages through `/api` endpoints.
