"""Draft deterministic rules; each remains unverified pending official source review."""

RULESET = {
    "version": "draft-1",
    "effective_from": None,
    "rules": [
        {
            "id": "LM-01",
            "field": "manufacturer_address",
            "source_document": "Legal Metrology (Packaged Commodities) Rules, 2011",
            "clause": None,
            "effective_from": None,
            "verified": False,
            "title": "Name and address of manufacturer, packer, or importer",
        },
        {
            "id": "LM-02",
            "field": "net_quantity",
            "source_document": "Legal Metrology (Packaged Commodities) Rules, 2011",
            "clause": None,
            "effective_from": None,
            "verified": False,
            "title": "Net quantity declaration",
        },
        {
            "id": "LM-03",
            "field": "mrp",
            "source_document": "Legal Metrology (Packaged Commodities) Rules, 2011",
            "clause": None,
            "effective_from": None,
            "verified": False,
            "title": "Maximum retail price declaration",
        },
        {
            "id": "LM-04",
            "field": "mfg_date",
            "source_document": "Legal Metrology (Packaged Commodities) Rules, 2011",
            "clause": None,
            "effective_from": None,
            "verified": False,
            "title": "Manufacture or packing date declaration",
        },
        {
            "id": "LM-05",
            "field": "consumer_care",
            "source_document": "Legal Metrology (Packaged Commodities) Rules, 2011",
            "clause": None,
            "effective_from": None,
            "verified": False,
            "title": "Consumer care details",
        },
        {
            "id": "FS-01",
            "field": "fssai_license",
            "source_document": "Food Safety and Standards (Labelling and Display) Regulations, 2020",
            "clause": None,
            "effective_from": None,
            "verified": False,
            "title": "FSSAI licence or registration declaration",
        },
        {
            "id": "FS-02",
            "field": "ingredients",
            "source_document": "Food Safety and Standards (Labelling and Display) Regulations, 2020",
            "clause": None,
            "effective_from": None,
            "verified": False,
            "title": "Ingredients declaration",
        },
        {
            "id": "FS-03",
            "field": "nutrition",
            "source_document": "Food Safety and Standards (Labelling and Display) Regulations, 2020",
            "clause": None,
            "effective_from": None,
            "verified": False,
            "title": "Nutrition information declaration",
        },
        {
            "id": "FS-04",
            "field": "expiry",
            "source_document": "Food Safety and Standards (Labelling and Display) Regulations, 2020",
            "clause": None,
            "effective_from": None,
            "verified": False,
            "title": "Best-before or use-by declaration",
        },
        {
            "id": "FS-05",
            "field": "veg_mark",
            "source_document": "Food Safety and Standards (Labelling and Display) Regulations, 2020",
            "clause": None,
            "effective_from": None,
            "verified": False,
            "title": "Vegetarian or non-vegetarian symbol",
        },
    ],
}

LOW_CONF = 0.60


def evaluate(fields: dict):
    """Return review-only findings until their rule text is officially verified."""
    findings = []
    for rule in RULESET["rules"]:
        evidence = fields.get(rule["field"])
        confidence = 1.0
        if evidence:
            try:
                confidence = float(evidence.get("confidence", 1.0))
            except (TypeError, ValueError):
                confidence = 0.0

        if evidence and confidence < LOW_CONF:
            status = "REVIEW"
            reason = "Detected with low OCR confidence; manual review is required."
        elif not rule["verified"]:
            status = "REVIEW"
            reason = "Rule text has not been verified against official sources; no compliance decision is made."
        elif not evidence or not evidence.get("value"):
            status = "FAIL"
            reason = "No evidence of this declaration was found in the scanned images."
        else:
            status = "PASS"
            reason = "Declaration detected."

        source_reference = {
            "source_document": rule["source_document"],
            "clause": rule["clause"],
            "effective_from": rule["effective_from"],
            "verified": rule["verified"],
        }
        findings.append({
            "rule_id": rule["id"],
            "title": rule["title"],
            "status": status,
            "reason": reason,
            "evidence": evidence,
            "source": rule["source_document"],
            "source_reference": source_reference,
            "ruleset_version": RULESET["version"],
            "rule_verified": rule["verified"],
        })
    return findings
