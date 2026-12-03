import csv, io, json, os, shutil, tempfile
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.staticfiles import StaticFiles
from typing import List
from ocr import run_ocr
from extract import extract_fields
from rules import evaluate, RULESET
import store
app = FastAPI(title="PackPramaan AI")
FE = os.path.join(os.path.dirname(__file__), "..", "frontend")

@app.post("/api/scan")
async def scan(files: List[UploadFile] = File(...), product_id: str = Form("")):
    lines, names = [], []
    for f in files:                                  # multi-image scan -> one product record
        with tempfile.NamedTemporaryFile(delete=False, suffix=os.path.splitext(f.filename)[1]) as t:
            shutil.copyfileobj(f.file, t)
        for l in run_ocr(t.name): l["image"] = f.filename; lines.append(l)
        names.append(f.filename); os.unlink(t.name)
    fields = extract_fields(lines); findings = evaluate(fields)
    sid = store.add_scan(product_id or None, fields, findings, names)
    return {"scan_id": sid, "product_id": product_id or None, "fields": fields, "findings": findings, "ruleset": RULESET["version"],
            "disclaimer": "Decision-support only; not a legal certification."}

@app.post("/api/import")
async def import_products(file: UploadFile = File(...)):
    raw = (await file.read()).decode("utf-8-sig")
    rows = json.loads(raw) if file.filename.endswith(".json") else list(csv.DictReader(io.StringIO(raw)))
    rows = [r for r in rows if any(str(v).strip() for v in r.values())]   # skip blank template rows
    for row in rows:
        row["collection_status"] = "suggested"
        row["verification_status"] = "pending_confirmation"
        row["confirmation_note"] = "To be confirmed from the physical pack."
    return {"imported": store.upsert_products(rows)}

@app.get("/api/products")
def products(): return store.get()["products"]
@app.get("/api/rules")
def rules(): return RULESET
app.mount("/", StaticFiles(directory=FE, html=True), name="fe")
