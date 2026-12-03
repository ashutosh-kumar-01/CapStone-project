# PackPramaan AI - scanner prototype (Sem-7 MVP slice)
Run: pip install -r requirements.txt && cd backend && uvicorn main:app --reload  -> http://localhost:8000
Flow: upload images -> OCR (PaddleOCR / tesseract fallback) -> regex field extraction -> versioned rule engine -> findings with OCR text, confidence, bounding box, and source-image evidence.
Synthetic extractor tests: from `backend`, run `python -m pip install pytest` and `python -m pytest -q test_extract.py`. Test fixtures are synthetic only and are not real package labels or product evidence.
Import: POST /api/import with a CSV/JSON file (blank rows skipped; imported rows are marked as suggestions pending physical-pack confirmation).
Status: all rules in backend/rules.py remain unverified, with no clause or effective date asserted. Findings stay in REVIEW until official source text is checked. List outstanding rules with `cd backend` then `python list_unverified_rules.py`.
Extraction is regex-first; add the schema-validated LLM extraction step next.
Not built yet: auth/roles, MongoDB (uses data/db.json), RAG, passport/QR, version diff, PDF reports (Sem-8 items).
