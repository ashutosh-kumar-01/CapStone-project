"""Synthetic OCR fixtures only; none of these represent real package labels."""

from extract import extract_fields
from rules import evaluate


def _line(text, confidence, bbox, image):
    return {"text": text, "conf": confidence, "bbox": bbox, "image": image}


def test_synthetic_price_dates_and_evidence_provenance():
    fields = extract_fields([
        _line("M.R.P. Rs. 45/-", 0.97, [1, 2, 30, 8], "synthetic-front.png"),
        _line("MFG 03/26", 0.92, [1, 20, 40, 8], "synthetic-side.png"),
        _line("BEST BEFORE 9 MONTHS", 0.90, [1, 40, 50, 8], "synthetic-back.png"),
    ])

    assert fields["mrp"]["value"] == "45"
    assert fields["mfg_date"]["value"] == "03/26"
    assert fields["expiry"]["value"] == "9 MONTHS"
    assert fields["mrp"]["evidence_text"] == "M.R.P. Rs. 45/-"
    assert fields["mrp"]["confidence"] == 0.97
    assert fields["mrp"]["bbox"] == [1, 2, 30, 8]
    assert fields["mrp"]["source_image"] == "synthetic-front.png"
    assert fields["expiry"]["evidence_lines"][0]["source_image"] == "synthetic-back.png"
    mrp_finding = next(finding for finding in evaluate(fields) if finding["rule_id"] == "LM-03")
    assert mrp_finding["evidence"]["evidence_lines"][0]["text"] == "M.R.P. Rs. 45/-"


def test_synthetic_multiline_ingredients_stop_before_allergen_section():
    fields = extract_fields([
        _line("Ingredients: [SYNTHETIC INGREDIENT LINE A],", 0.94, [0, 0, 90, 8], "synthetic-back.png"),
        _line("[SYNTHETIC INGREDIENT LINE B]", 0.89, [0, 10, 70, 8], "synthetic-back.png"),
        _line("Allergen information: [SYNTHETIC ALLERGEN TEXT]", 0.95, [0, 20, 80, 8], "synthetic-back.png"),
        _line("Nutrition Information", 0.96, [0, 30, 60, 8], "synthetic-back.png"),
    ])

    ingredients = fields["ingredients"]
    assert "[SYNTHETIC INGREDIENT LINE A]" in ingredients["value"]
    assert "[SYNTHETIC INGREDIENT LINE B]" in ingredients["value"]
    assert "Allergen" not in ingredients["value"]
    assert len(ingredients["evidence_lines"]) == 2
    assert all(line["source_image"] == "synthetic-back.png" for line in ingredients["evidence_lines"])


def test_synthetic_multiline_address_stops_at_next_label():
    fields = extract_fields([
        _line("Manufactured & Marketed by: [SYNTHETIC COMPANY]", 0.91, [0, 0, 100, 8], "synthetic-side.png"),
        _line("[SYNTHETIC STREET ADDRESS]", 0.86, [0, 10, 90, 8], "synthetic-side.png"),
        _line("MRP Rs. 45/-", 0.98, [0, 20, 60, 8], "synthetic-side.png"),
    ])

    address = fields["manufacturer_address"]
    assert "[SYNTHETIC COMPANY]" in address["value"]
    assert "[SYNTHETIC STREET ADDRESS]" in address["value"]
    assert "MRP" not in address["value"]
    assert len(address["evidence_lines"]) == 2


def test_synthetic_hindi_english_mix_normalizes_digits_and_keeps_source_text():
    fields = extract_fields([
        _line("अधिकतम खुदरा मूल्य ₹ ४५", 0.93, [0, 0, 90, 8], "synthetic-front.png"),
        _line("निर्माण तिथि ०३/२६", 0.88, [0, 10, 70, 8], "synthetic-side.png"),
        _line("Ingredients: [SYNTHETIC INGREDIENT TEXT]", 0.91, [0, 20, 80, 8], "synthetic-back.png"),
    ])

    assert fields["mrp"]["value"] == "45"
    assert fields["mfg_date"]["value"] == "03/26"
    assert fields["mrp"]["evidence_lines"][0]["text"] == "अधिकतम खुदरा मूल्य ₹ ४५"
    assert fields["mrp"]["source_image"] == "synthetic-front.png"


def test_synthetic_grouped_price_and_non_veg_are_not_truncated_or_misclassified():
    fields = extract_fields([
        _line("MRP ₹ 1,299/-", 0.95, [0, 0, 80, 8], "synthetic-front.png"),
        _line("Non-Veg", 0.92, [0, 10, 30, 8], "synthetic-front.png"),
    ])

    assert fields["mrp"]["value"] == "1,299"
    assert fields["veg_mark"]["value"].lower() == "non-veg"
