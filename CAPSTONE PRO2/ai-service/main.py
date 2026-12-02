import io
import os

import cv2
import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps

app = FastAPI(title="PackPramaan OCR Service")
origins = [item.strip() for item in os.getenv("CORS_ORIGINS", "").split(",") if item.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

_ocr = None


def get_ocr():
    global _ocr
    if _ocr is None:
        from paddleocr import PaddleOCR
        _ocr = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
    return _ocr


def preprocess(image_bytes: bytes) -> np.ndarray:
    image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    image = ImageOps.exif_transpose(image)
    if image.width * image.height > 12_000_000:
        image.thumbnail((4000, 4000), Image.Resampling.LANCZOS)
    array = np.asarray(image)
    gray = cv2.cvtColor(array, cv2.COLOR_RGB2GRAY)
    gray = cv2.fastNlMeansDenoising(gray, h=8)
    _, binary = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return cv2.cvtColor(binary, cv2.COLOR_GRAY2RGB)


@app.get("/api/health")
def health():
    return {"ok": True, "ocr": "PaddleOCR lazy-loaded"}


@app.post("/api/ocr")
async def ocr(files: list[UploadFile] = File(...)):
    if len(files) > 4:
        raise HTTPException(400, "A maximum of four images is allowed")

    results = []
    for file in files:
        if file.content_type not in {"image/jpeg", "image/png", "image/webp"}:
            raise HTTPException(400, f"Unsupported image type: {file.content_type}")
        data = await file.read()
        if len(data) > 10 * 1024 * 1024:
            raise HTTPException(400, "Each image must be 10 MB or smaller")
        try:
            image = preprocess(data)
        except Exception as error:
            raise HTTPException(400, f"Invalid image: {error}") from error

        output = get_ocr().ocr(image, cls=True)
        lines = []
        confidence = []
        if output:
            for block in output:
                if not block:
                    continue
                for position, payload in block:
                    text = payload[0]
                    score = float(payload[1])
                    points = np.asarray(position, dtype=float)
                    x1 = int(max(0, points[:, 0].min()))
                    y1 = int(max(0, points[:, 1].min()))
                    x2 = int(min(image.shape[1], points[:, 0].max()))
                    y2 = int(min(image.shape[0], points[:, 1].max()))
                    width = max(1, image.shape[1])
                    height = max(1, image.shape[0])
                    lines.append({
                        "text": text,
                        "confidence": score,
                        "region1000": [
                            round(x1 * 1000 / width),
                            round(y1 * 1000 / height),
                            round(max(0, x2 - x1) * 1000 / width),
                            round(max(0, y2 - y1) * 1000 / height),
                        ],
                    })
                    confidence.append(score)

        results.append({
            "name": file.filename,
            "text": "\n".join(line["text"] for line in lines),
            "lines": lines,
            "confidence": sum(confidence) / len(confidence) if confidence else 0,
        })

    return {
        "images": results,
        "ocrConfidence": sum(item["confidence"] for item in results) / len(results) if results else 0,
    }
