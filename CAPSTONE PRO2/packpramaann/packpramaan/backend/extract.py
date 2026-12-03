import re

DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

MRP_LABEL = re.compile(
    r"(?:\bM\s*\.?\s*R\s*\.?\s*P\.?|maximum\s+retail\s+price|अधिकतम\s*खुदरा\s*मूल्य)",
    re.I,
)
PRICE = re.compile(r"(?<![\d,])(?P<value>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?![\d,])")
NET_LABEL = re.compile(
    r"(?:\bNet\s*(?:Qty|Quantity|Wt|Weight|Content)\b|शुद्ध\s*मात्रा)", re.I
)
QUANTITY = re.compile(
    r"(?P<value>\d+(?:\.\d+)?\s*(?:kg|gm?|mg|ml|l|ltr|litres?|liters?|ग्राम|किग्रा|मिलीलीटर|लीटर))\b",
    re.I,
)
MFG_LABEL = re.compile(
    r"(?:\bMfg\.?|\bMfd\.?|\bManufacturing\s*Date\b|\bDate\s*of\s*Manufacture\b|"
    r"\bPacked\s*on\b|\bPkd\.?|निर्माण\s*(?:तिथि|दिनांक)|पैकिंग\s*(?:तिथि|दिनांक))",
    re.I,
)
DATE = re.compile(
    r"(?<!\d)(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}[/-]\d{2,4}|"
    r"[A-Za-z]{3,9}\s+\d{2,4})(?!\d)",
    re.I,
)
EXPIRY_LABEL = re.compile(
    r"(?:\bBest\s*Before\b|\bUse\s*By\b|\bExp(?:iry|iration)?\.?\b|"
    r"उत्तम\s*उपयोग(?:\s*की)?\s*(?:अवधि|तिथि)|उपयोग\s*करने\s*से\s*पहले)",
    re.I,
)
DURATION = re.compile(r"\d+\s*(?:days?|months?|years?|दिन|महीने|माह|वर्ष)\b", re.I)
FSSAI_LICENSE = re.compile(r"\bFSSAI\b[^\d]{0,40}(?P<value>\d{14})", re.I)
INGREDIENTS_LABEL = re.compile(r"\bIngredients?\b|सामग्री|अवयव", re.I)
ADDRESS_LABEL = re.compile(
    r"(?:\b(?:Manufactured|Marketed|Packed|Imported)\s*"
    r"(?:(?:&|and)\s*)?(?:(?:Marketed|Packed)\s*)?by\b|"
    r"निर्माता(?:\s*/\s*पैकर)?(?:\s*(?:का)?\s*(?:नाम|पता))?|"
    r"निर्मित\s*(?:द्वारा|एवं\s*विपणित))",
    re.I,
)
CONSUMER_LABEL = re.compile(
    r"(?:\bConsumer\s*(?:Care|Complaint)\b|\bCustomer\s*Care\b|"
    r"\bToll\s*Free\b|\bEmail\b|उपभोक्ता\s*(?:सहायता|सेवा))",
    re.I,
)
NUTRITION_LABEL = re.compile(
    r"(?:\bNutrition(?:al)?\s*(?:Information|Facts)?\b|"
    r"\bEnergy\s*\(?\s*kcal\b|\bProtein\s*\(?\s*g\b|"
    r"पोषण\s*(?:संबंधी\s*)?(?:जानकारी|तथ्य))",
    re.I,
)
NON_VEG = re.compile(r"\bnon[\s-]?veg(?:etarian)?\b|मांसाहारी", re.I)
VEG = re.compile(r"\bveg(?:etarian)?\b|शाकाहारी", re.I)

STOP_LINE = re.compile(
    r"^\s*(?:"
    r"M\s*\.?\s*R\s*\.?\s*P\b|maximum\s+retail\s+price|"
    r"net\s*(?:qty|quantity|wt|weight|content)\b|शुद्ध\s*मात्रा|"
    r"mfg\.?|mfd\.?|manufacturing\s*date|date\s*of\s*manufacture|"
    r"best\s*before|use\s*by|exp(?:iry|iration)?\.?|"
    r"fssai\b|ingredients?\b|सामग्री|अवयव|"
    r"nutrition|energy\s*\(?\s*kcal|protein\s*\(?\s*g|पोषण|"
    r"allergens?\b|allergen\s+information|contains\b|may\s+contain\b|"
    r"consumer\s*(?:care|complaint)|customer\s*care|toll\s*free|email\b|"
    r"veg\b|non[\s-]?veg\b|"
    r"उत्तम\s*उपयोग|उपयोग\s*करने\s*से\s*पहले|"
    r"निर्माण\s*(?:तिथि|दिनांक)|पैकिंग\s*(?:तिथि|दिनांक)|"
    r"उपभोक्ता\s*(?:सहायता|सेवा)"
    r")",
    re.I,
)
INLINE_STOP = re.compile(
    r"(?:\b(?:Allergens?|Allergen\s+Information|Contains|May\s+Contain|"
    r"Nutrition(?:al)?\s+(?:Information|Facts)|FSSAI|Best\s+Before|Use\s+By|"
    r"Consumer\s+Care|Customer\s+Care)\b|"
    r"अधिकतम\s*खुदरा\s*मूल्य|शुद्ध\s*मात्रा|पोषण\s*(?:संबंधी\s*)?(?:जानकारी|तथ्य))\s*[:\-]",
    re.I,
)


def _confidence(line):
    try:
        return max(0.0, min(1.0, float(line.get("conf", 0.5))))
    except (TypeError, ValueError):
        return 0.5


def _field(value, indexes, lines):
    selected = []
    seen = set()
    for index in indexes:
        if index in seen or index < 0 or index >= len(lines):
            continue
        seen.add(index)
        line = lines[index]
        selected.append({
            "text": str(line.get("text", "")),
            "confidence": round(_confidence(line), 3),
            "bbox": line.get("bbox"),
            "source_image": line.get("image"),
        })
    if not selected or not str(value).strip():
        return None

    images = list(dict.fromkeys(item["source_image"] for item in selected if item["source_image"]))
    return {
        "value": str(value).strip(),
        "confidence": min(item["confidence"] for item in selected),
        "bbox": selected[0]["bbox"],
        "source_image": images[0] if len(images) == 1 else None,
        "source_images": images,
        "evidence_text": "\n".join(item["text"] for item in selected),
        "evidence_lines": selected,
    }


def _with_value(out, name, value, indexes, lines):
    result = _field(value, indexes, lines)
    if result:
        out[name] = result


def _trim_inline_heading(text):
    match = INLINE_STOP.search(text)
    return text[:match.start()].strip(" \t,;:-") if match else text.strip()


def _collect_section(lines, normalized, start_index, first_text, stop_after_postal=False):
    first = _trim_inline_heading(first_text)
    parts = [first] if first else []
    indexes = [start_index]
    for index in range(start_index + 1, len(lines)):
        text = normalized[index].strip()
        if not text:
            break
        if STOP_LINE.search(text):
            break
        parts.append(text)
        indexes.append(index)
        if stop_after_postal and re.search(r"(?<!\d)\d{6}(?!\d)", text):
            break
    return " ".join(parts).strip(), indexes


def _extract_section(lines, normalized, label, stop_after_postal=False):
    for index, text in enumerate(normalized):
        match = label.search(text)
        if not match:
            continue
        value, indexes = _collect_section(
            lines, normalized, index, text[match.end():].lstrip(" \t:,-"), stop_after_postal
        )
        result = _field(value, indexes, lines)
        if result:
            return result
    return None


def extract_fields(lines):
    """Extract label fields and retain OCR text, confidence, box, and image provenance."""
    lines = [line if isinstance(line, dict) else {"text": str(line)} for line in lines]
    normalized = [str(line.get("text", "")).translate(DIGITS) for line in lines]
    out = {}

    for index, text in enumerate(normalized):
        label = MRP_LABEL.search(text)
        if label:
            match = PRICE.search(text[label.end():])
            indexes = [index]
            if not match and index + 1 < len(normalized) and not STOP_LINE.search(normalized[index + 1]):
                match = PRICE.search(normalized[index + 1])
                if match:
                    indexes.append(index + 1)
            if match:
                _with_value(out, "mrp", match.group("value"), indexes, lines)
                break

    for index, text in enumerate(normalized):
        label = NET_LABEL.search(text)
        if label:
            match = QUANTITY.search(text[label.end():])
            indexes = [index]
            if not match and index + 1 < len(normalized) and not STOP_LINE.search(normalized[index + 1]):
                match = QUANTITY.search(normalized[index + 1])
                if match:
                    indexes.append(index + 1)
            if match:
                _with_value(out, "net_quantity", match.group("value"), indexes, lines)
                break

    for index, text in enumerate(normalized):
        label = MFG_LABEL.search(text)
        if label:
            match = DATE.search(text[label.end():])
            if match:
                _with_value(out, "mfg_date", match.group(), [index], lines)
                break

    for index, text in enumerate(normalized):
        label = EXPIRY_LABEL.search(text)
        if not label:
            continue
        tail = text[label.end():].strip(" \t:,-")
        tail = _trim_inline_heading(tail)
        duration = DURATION.search(tail)
        date = DATE.search(tail)
        value = tail[duration.start():].strip() if duration else date.group() if date else ""
        indexes = [index]
        if not value and index + 1 < len(normalized) and not STOP_LINE.search(normalized[index + 1]):
            next_text = normalized[index + 1].strip()
            duration = DURATION.search(next_text)
            date = DATE.search(next_text)
            value = next_text[duration.start():].strip() if duration else date.group() if date else ""
            if value:
                indexes.append(index + 1)
        if value:
            _with_value(out, "expiry", value, indexes, lines)
            break

    match = FSSAI_LICENSE.search("\n".join(normalized))
    if match:
        spans = []
        cursor = 0
        for index, text in enumerate(normalized):
            spans.append((cursor, cursor + len(text) + 1, index))
            cursor += len(text) + 1
        indexes = [index for start, end, index in spans if start < match.end() and end > match.start()]
        _with_value(out, "fssai_license", match.group("value"), indexes, lines)

    for name, label, stop_after_postal in (
        ("manufacturer_address", ADDRESS_LABEL, True),
        ("consumer_care", CONSUMER_LABEL, False),
        ("ingredients", INGREDIENTS_LABEL, False),
    ):
        result = _extract_section(lines, normalized, label, stop_after_postal)
        if result:
            out[name] = result

    for index, text in enumerate(normalized):
        match = NUTRITION_LABEL.search(text)
        if match:
            _with_value(out, "nutrition", match.group(), [index], lines)
            break

    for index, text in enumerate(normalized):
        match = NON_VEG.search(text)
        if match:
            _with_value(out, "veg_mark", match.group(), [index], lines)
            break
    else:
        for index, text in enumerate(normalized):
            match = VEG.search(text)
            if match:
                _with_value(out, "veg_mark", match.group(), [index], lines)
                break

    return out
