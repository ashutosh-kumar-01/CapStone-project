"""Synthetic rule-engine inputs only; no real pack claims are made."""

from rules import RULESET, evaluate


def test_unverified_rules_never_emit_pass_or_fail():
    findings = evaluate({})

    assert findings
    assert all(not rule["verified"] for rule in RULESET["rules"])
    assert all(finding["status"] == "REVIEW" for finding in findings)
    assert all(finding["source_reference"]["clause"] is None for finding in findings)


def test_low_confidence_evidence_is_review_and_stays_linked():
    synthetic_evidence = {
        "value": "[SYNTHETIC OCR TEXT]",
        "confidence": 0.25,
        "bbox": [1, 2, 3, 4],
        "source_image": "synthetic-front.png",
    }

    finding = next(
        item for item in evaluate({"mrp": synthetic_evidence})
        if item["rule_id"] == "LM-03"
    )

    assert finding["status"] == "REVIEW"
    assert "low OCR confidence" in finding["reason"]
    assert finding["evidence"] == synthetic_evidence
    assert finding["source_reference"]["source_document"] == (
        "Legal Metrology (Packaged Commodities) Rules, 2011"
    )
