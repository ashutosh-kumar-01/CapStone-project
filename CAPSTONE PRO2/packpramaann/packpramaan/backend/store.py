import json, os, uuid, datetime, threading
F = os.path.join(os.path.dirname(__file__), "..", "data", "db.json"); _l = threading.Lock()
def _load(): return json.load(open(F)) if os.path.exists(F) else {"products": {}, "scans": []}
def _save(d): json.dump(d, open(F, "w"), indent=1, ensure_ascii=False)
def now(): return datetime.datetime.utcnow().isoformat() + "Z"
def add_scan(product_id, fields, findings, images):
    with _l:
        d = _load(); sid = uuid.uuid4().hex[:10]
        d["scans"].append({"id": sid, "product_id": product_id, "at": now(), "fields": fields, "findings": findings, "images": images})
        if product_id and product_id in d["products"]:
            p = d["products"][product_id]; p.setdefault("versions", []).append(sid); p["last_verified"] = now()
        _save(d); return sid
def upsert_products(rows):
    with _l:
        d = _load()
        for r in rows:
            pid = r.get("product_id") or uuid.uuid4().hex[:8]; r["product_id"] = pid
            d["products"][pid] = {**d["products"].get(pid, {}), **r}
        _save(d); return len(rows)
def get(): return _load()
