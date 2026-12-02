# PackPramaan AI - Implementation Plan

## Guiding constraints

- Preserve the existing React UI and mock-backed feature surfaces.
- Replace mock functionality incrementally through real API boundaries.
- Keep deterministic compliance decisions separate from Gemini explanations.
- Do not introduce legal conclusions without authoritative dated regulatory documents.
- Block external-service work clearly when credentials or data are missing.
- Update `PROJECT_STATUS.md` after each phase and validate with the narrowest relevant test.

## Phase 2 - Repair and configuration

1. Repair the `Landing.jsx` syntax defect.
2. Add root, frontend, backend, and FastAPI environment examples.
3. Add `VITE_BACKEND_URL` for frontend API calls. Do not expose server-only secrets through `VITE_*`.
4. Define `GEMINI_API_KEY`, `GEMINI_MODEL`, `MONGODB_URI`, `JWT_SECRET`, `FRONTEND_URL`, `BACKEND_URL`, and `FASTAPI_URL`.
5. Add a backend package and scripts only if implementation begins after the audit.

## Phase 3 - Backend foundation

1. Create Express server, health endpoint, CORS, Helmet, rate limiting, JSON limits, request IDs, and centralized errors.
2. Add MongoDB connection with startup validation and graceful shutdown.
3. Implement JWT registration/login/logout/refresh strategy as required.
4. Implement roles and route authorization.
5. Create MongoDB schemas and indexes with Mongoose or a consistent native MongoDB repository layer.
6. Replace demo auth state with API-backed auth and a short-lived browser token strategy.

## Phase 4 - OCR and AI pipeline

1. Create FastAPI service with health and image-processing endpoints.
2. Add Pillow/OpenCV preprocessing and PaddleOCR.
3. Validate MIME type, dimensions, count, and size.
4. Add OCR request timeout and bounded retries.
5. Create Node Gemini service using the official Google Generative AI SDK.
6. Send OCR text and approved image context, then validate output with a strict JSON schema.
7. Implement retry, timeout, quota/rate-limit classification, usage logs, and configuration errors.

## Phase 5 - Domain features

1. Product and scan CRUD APIs.
2. Image metadata and extracted-field persistence.
3. Deterministic Legal Metrology and FSSAI rule-engine framework with versioned rules.
4. Finding records linked to products, scans, evidence regions, and rule versions.
5. Nutrition, ingredient, and allergen models.
6. Food preferences and local deterministic food-fit calculation.
7. Product comparison, history, versions, listings, passports, and verification endpoints.
8. Manufacturer pre-check and role-scoped workflows.
9. Admin rule-management APIs and audit events.
10. PDF report generation and real analytics aggregation.

## Phase 6 - RAG and assistant

1. Add official document ingestion only from verified source PDFs/URLs.
2. Store document metadata, chunks, embeddings, and citations.
3. Retrieve evidence before Gemini explanation.
4. Explicitly prohibit Gemini from selecting compliance status.
5. Return citations and a clear non-legal/compliance disclaimer.

## Phase 7 - Frontend integration

1. Add an API client with typed error handling and auth headers.
2. Replace mock auth with backend responses.
3. Replace scanner simulation with multipart uploads and polling/results.
4. Replace static findings and public records with API data.
5. Retain mock seed data only for explicit development fallback, not silent fallback in production.
6. Make listing comparison, manufacturer, assistant, reports, and version screens data-driven.
7. Complete protected-route behavior and role permissions.

## Phase 8 - Validation

1. Backend unit/integration tests for auth, authorization, uploads, schema validation, compliance, and MongoDB repositories.
2. FastAPI tests for preprocessing/OCR with fixtures; test missing credentials and failures.
3. Gemini tests with mocked SDK responses and no real key.
4. Frontend build/lint tests plus browser flows for registration/login/logout and protected pages.
5. Test PDF, passport, QR, history, reports, and public verification.
6. Run scans against approved fixtures only; never claim OCR or Gemini quality without measured results.

## Required stop conditions

Development pauses or documents limitations for:

- Missing `GEMINI_API_KEY`.
- Missing/invalid `MONGODB_URI`.
- Missing `JWT_SECRET`.
- Missing official regulatory source documents.
- Missing production credentials and storage configuration.
- Missing OCR model assets or runtime dependencies.
