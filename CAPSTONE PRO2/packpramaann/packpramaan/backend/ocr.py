"""OCR: PaddleOCR if installed, else pytesseract fallback. Returns [{text, conf, bbox}]."""
_p = None
def run_ocr(path):
    global _p
    try:
        from paddleocr import PaddleOCR
    except ImportError:
        PaddleOCR = None
    if PaddleOCR:
        _p = _p or PaddleOCR(use_angle_cls=True, lang="en")
        res = _p.ocr(path, cls=True)[0] or []
        return [{"text": t, "conf": float(c), "bbox": [int(min(p[0] for p in box)), int(min(p[1] for p in box)),
                 int(max(p[0] for p in box) - min(p[0] for p in box)), int(max(p[1] for p in box) - min(p[1] for p in box))]}
                for box, (t, c) in res]
    import pytesseract
    from PIL import Image
    d = pytesseract.image_to_data(Image.open(path), output_type=pytesseract.Output.DICT)
    rows = {}
    for i, t in enumerate(d["text"]):
        if t.strip() and float(d["conf"][i]) >= 0:
            k = (d["block_num"][i], d["par_num"][i], d["line_num"][i])
            rows.setdefault(k, []).append((t, float(d["conf"][i]) / 100, d["left"][i], d["top"][i], d["width"][i], d["height"][i]))
    return [{"text": " ".join(w[0] for w in v), "conf": sum(w[1] for w in v) / len(v),
             "bbox": [min(w[2] for w in v), min(w[3] for w in v), max(w[2] + w[4] for w in v) - min(w[2] for w in v), max(w[5] for w in v)]}
            for v in rows.values()]
