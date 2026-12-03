import argparse
import csv
import json
import re
import sys
from pathlib import Path


FIELD_COLUMNS = {
    "manufacturer_address": "manufacturer_address",
    "net_quantity": "net_quantity",
    "mrp": "mrp",
    "mfg_date": "mfg_date",
    "consumer_care": "consumer_care",
    "fssai_license": "fssai_license",
    "ingredients": "ingredients",
    "nutrition_table": "nutrition",
    "expiry": "expiry",
    "veg_mark": "veg_mark",
}


def _text(value):
    if value is None:
        return ""
    if isinstance(value, dict):
        value = value.get("value")
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value).strip()).casefold()


def _ratio(numerator, denominator):
    return round(numerator / denominator, 4) if denominator else None


def _load_annotations(path):
    if not path.is_file():
        return [], [], []
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if not reader.fieldnames or "product_id" not in reader.fieldnames:
            raise ValueError("Ground-truth CSV must include the product_id column.")
        rows = list(reader)
        field_columns = [name for name in FIELD_COLUMNS if name in reader.fieldnames]
        rule_columns = {
            column[5:]: column
            for column in reader.fieldnames
            if column.startswith("rule_") and column[5:]
        }

    has_labels = any(
        any((row.get(column) or "").strip() for column in field_columns)
        or any((row.get(column) or "").strip().upper() in {"PASS", "FAIL"} for column in rule_columns.values())
        for row in rows
    )
    return (rows, field_columns, rule_columns) if has_labels else ([], [], [])


def _load_scans(path):
    if not path.is_file():
        return {}
    with path.open(encoding="utf-8-sig") as stream:
        payload = json.load(stream)

    if isinstance(payload, list):
        scans = payload
    elif isinstance(payload, dict) and isinstance(payload.get("fields"), dict):
        scans = [payload]
    elif isinstance(payload, dict):
        scans = payload.get("scans", payload.get("outputs", []))
    else:
        raise ValueError("Scanner output must be a scan object, list, or object containing scans.")

    if not isinstance(scans, list):
        raise ValueError("Scanner output 'scans' must be a list.")
    if not scans:
        return {}

    indexed = {}
    for scan in scans:
        if not isinstance(scan, dict) or not scan.get("product_id"):
            raise ValueError("Each scanner output must include a product_id.")
        product_id = str(scan["product_id"]).strip()
        if product_id in indexed:
            raise ValueError(f"More than one scanner output exists for product_id {product_id}.")
        indexed[product_id] = scan
    return indexed


def _rule_findings(scan):
    findings = scan.get("findings", []) if scan else []
    if not isinstance(findings, list):
        return {}
    return {
        str(item.get("rule_id")): str(item.get("status", "")).upper()
        for item in findings
        if isinstance(item, dict) and item.get("rule_id")
    }


def evaluate(rows, field_columns, rule_columns, scans):
    ids = [str(row.get("product_id", "")).strip() for row in rows]
    if any(not product_id for product_id in ids):
        raise ValueError("Every annotated row must include a product_id.")
    if len(set(ids)) != len(ids):
        raise ValueError("Ground-truth CSV must have one row per product_id.")

    field_counts = {
        field: {"annotated": 0, "correct": 0, "fp": 0, "fn": 0}
        for field in field_columns
    }
    rule_counts = {"annotated": 0, "tp": 0, "fp": 0, "fn": 0}

    for row, product_id in zip(rows, ids):
        scan = scans.get(product_id)
        predictions = scan.get("fields", {}) if scan else {}
        findings = _rule_findings(scan)

        for column in field_columns:
            expected = _text(row.get(column))
            if not expected:
                continue
            field_counts[column]["annotated"] += 1
            predicted = _text(predictions.get(FIELD_COLUMNS[column]))
            if predicted == expected:
                field_counts[column]["correct"] += 1
            else:
                field_counts[column]["fn"] += 1
                if predicted:
                    field_counts[column]["fp"] += 1

        for rule_id, column in rule_columns.items():
            expected = (row.get(column) or "").strip().upper()
            if expected not in {"PASS", "FAIL"}:
                continue
            rule_counts["annotated"] += 1
            predicted = findings.get(rule_id, "")
            if expected == "FAIL" and predicted == "FAIL":
                rule_counts["tp"] += 1
            elif expected == "PASS" and predicted == "FAIL":
                rule_counts["fp"] += 1
            elif expected == "FAIL":
                rule_counts["fn"] += 1

    field_metrics = {}
    for field, counts in field_counts.items():
        if not counts["annotated"]:
            continue
        field_metrics[field] = {
            "annotated": counts["annotated"],
            "exact_match": _ratio(counts["correct"], counts["annotated"]),
            "precision": _ratio(counts["correct"], counts["correct"] + counts["fp"]),
            "recall": _ratio(counts["correct"], counts["correct"] + counts["fn"]),
        }

    rule_metrics = None
    if rule_counts["annotated"]:
        rule_metrics = {
            "positive_status": "FAIL",
            "annotated": rule_counts["annotated"],
            "precision": _ratio(rule_counts["tp"], rule_counts["tp"] + rule_counts["fp"]),
            "recall": _ratio(rule_counts["tp"], rule_counts["tp"] + rule_counts["fn"]),
        }
    return {"field_metrics": field_metrics, "rule_metrics": rule_metrics}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Evaluate scanner outputs against annotated package labels.")
    parser.add_argument("--ground-truth", required=True, type=Path)
    parser.add_argument("--scanner-outputs", required=True, type=Path)
    args = parser.parse_args(argv)

    try:
        rows, fields, rule_columns = _load_annotations(args.ground_truth)
        if not rows:
            print("no ground truth available")
            return 0
        scans = _load_scans(args.scanner_outputs)
        if not scans:
            print("no scanner outputs available")
            return 0
        results = evaluate(rows, fields, rule_columns, scans)
    except (OSError, json.JSONDecodeError, ValueError) as error:
        print(f"evaluation error: {error}", file=sys.stderr)
        return 2

    if results["field_metrics"]:
        print(json.dumps(results["field_metrics"], indent=2, ensure_ascii=False))
    else:
        print("no annotated field values available")
    if results["rule_metrics"]:
        print("Rule-check metrics (FAIL is the positive class):")
        print(json.dumps(results["rule_metrics"], indent=2, ensure_ascii=False))
    else:
        print("no rule-check ground truth available")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
