# PackPramaan AI

PackPramaan AI is an evidence-oriented React/Vite prototype for reviewing packaged-food labels. The existing mock-backed UI is being integrated with Express, MongoDB Atlas, FastAPI/PaddleOCR/OpenCV, Gemini, and ReportLab.

## Repository layout

- `src/` - React/Vite frontend
- `backend/` - Express, MongoDB, JWT, Gemini, and QR APIs
- `ai-service/` - FastAPI OCR preprocessing and PaddleOCR service
- `database/` - database documentation
- `models/` - legacy user model scaffold

## Frontend

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
npm run build
npm run lint
```

Set `VITE_BACKEND_URL` to the Express backend URL. Do not put Gemini or MongoDB credentials in Vite environment variables.

## Backend

```powershell
Set-Location backend
Copy-Item .env.example .env
npm install
npm run dev
npm test
npm run seed:demo
```

Required credentials: `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, and `GEMINI_MODEL`. The backend refuses to start without a MongoDB URI.

`npm run seed:demo` inserts 20 clearly synthetic products, sample scans, passports, and a classroom demo account into the configured database. It is disabled when `NODE_ENV=production` and replaces the previous `classroom-v1` demo set when rerun. Use the demo login shown in `backend/scripts/seedDemo.js` or click **Fill demo login** on the login screen. Demo seed data is for display only: it is not OCR output or a compliance decision.

## OCR service

```powershell
Set-Location ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
.\.venv\Scripts\python.exe -m pytest test_main.py
```

The scanner accepts up to four JPEG/PNG/WebP package photos, calls this OCR service, checks images for UPC/EAN/QR codes, sends OCR text and compressed image context to Gemini, and saves an extraction record in MongoDB. Recognized product barcodes are optionally looked up in the public Open Food Facts community catalog.

Run all three services (frontend, backend, OCR) for image scanning. The OCR dependencies have not yet been installed and exercised in this environment. Uploaded originals are stored in the backend's local `uploads/` folder; use private durable object storage before production deployment. Image uploads are sent to the configured backend, OCR service, and Gemini. Extracted data is not a compliance determination.

## Status and safety

- The frontend production build passes; lint reports one existing Fast Refresh warning in `AuthContext.jsx`.
- Authentication uses the Express API rather than embedded demo passwords when configured.
- The dashboard, sample history, comparison, and sample passports can load seeded demo records from the backend API.
- Image upload/capture, barcode decode, barcode catalog lookup, and server-side structured Gemini extraction are implemented. OCR runtime installation and an end-to-end photo scan still need verification.
- The deterministic compliance engine is not implemented because legal rules require an authoritative dated regulatory corpus.
- ReportLab reports and regulatory RAG remain pending; passport APIs remain partial.
- See `CODEBASE_AUDIT.md`, `IMPLEMENTATION_PLAN.md`, and `PROJECT_STATUS.md`.
