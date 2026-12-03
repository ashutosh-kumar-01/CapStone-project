# Evaluation harness

The ground-truth CSV uses the `Annotation Fields` sheet in
`data/PackPramaan_100_Product_Collection_Guide.xlsx`. Include `product_id`
from the collection tracker and any annotated value columns from this list:

`manufacturer_address`, `net_quantity`, `mrp`, `mfg_date`, `consumer_care`,
`fssai_license`, `ingredients`, `nutrition_table`, `expiry`, `veg_mark`.

The evaluator compares normalized text (case-folded, trimmed, and whitespace
collapsed) exactly. Blank annotations are treated as unknown and are not scored.
For each labeled field it reports exact-match rate, precision, and recall.
`nutrition_table` is compared with the scanner's `nutrition` field. Bounding-box
and image-quality annotations are not included in value metrics.

Scanner JSON may be one scan response, a list of scan responses, or an object
with a `scans` list (such as the prototype JSON store). Each scan must include
`product_id`, `fields`, and optionally `findings`; there must be at most one
scan per product in each evaluation run.

Rule outcomes are not part of the workbook's current annotation fields. To
evaluate them, independently annotate optional `rule_<ID>` columns (for
example, `rule_LM-01`) with `PASS` or `FAIL`. Rule-check precision and recall
use `FAIL` as the positive class; `REVIEW`, `NOT_APPLICABLE`, and blank labels
are not scored. Do not derive expected rule outcomes from OCR text alone.

Run from the prototype directory:

```powershell
python eval/evaluate.py --ground-truth eval/ground_truth_annotations.csv --scanner-outputs data/db.json
```

No example annotations are included. If there are no labeled values, the
script prints `no ground truth available` and does not print metric numbers.
