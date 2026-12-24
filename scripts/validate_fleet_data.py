"""Validate fleet data before aggregation. Run as python -m scripts.validate_fleet_data."""
import json
import sys
from decimal import Decimal

import pandas as pd

from scripts.profile_fleet_data import COLUMNS, ROOT, load_tables


def invalid_integer(values, minimum):
    """Compare normalized digit strings to avoid floating-point rounding."""
    digits = values.str.lstrip("0").replace("", "0")
    limit = str(2**63 - 1)
    too_large = (digits.str.len() > len(limit)) | (
        (digits.str.len() == len(limit)) & (digits > limit)
    )
    return values.notna() & (
        ~values.str.fullmatch(r"[0-9]+") | too_large | ((minimum == 1) & (digits == "0"))
    )


def validate(tables):
    errors = {}
    warnings = {}

    def record(target, rule, mask):
        count = int(mask.sum())
        if count:
            target[rule] = count

    for name, frame in tables.items():
        if frame.empty:
            errors[f"{name}.empty_table"] = 1
        for field in COLUMNS[name].split():
            record(errors, f"{name}.{field}.missing", frame[field].isna())

    products = tables["product_master"]
    vans = tables["van_capacity"]
    sales = tables["sales_history"]
    assignments = tables["route_assignments"]
    for name, field in (("product_master", "product_id"), ("van_capacity", "van_id")):
        keys = tables[name][field].dropna()
        record(errors, f"{name}.{field}.duplicate", keys.duplicated(keep=False))

    for name, field, minimum in (
        ("sales_history", "units_sold", 0),
        ("product_master", "volume_cm3", 1),
        ("van_capacity", "max_volume_cm3", 0),
        ("van_capacity", "max_items", 0),
    ):
        record(errors, f"{name}.{field}.invalid", invalid_integer(tables[name][field], minimum))

    for name, field in (("sales_history", "date"), ("route_assignments", "start_date")):
        values = tables[name][field]
        dates = pd.to_datetime(values, format="%Y-%m-%d", errors="coerce")
        invalid = dates.isna() | ~values.str.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
        record(errors, f"{name}.{field}.invalid", values.notna() & invalid)

    record(errors, "sales_history.promo_flag.invalid",
           sales.promo_flag.notna() & ~sales.promo_flag.isin(["0", "1"]))
    for name, values, known in (
        ("sales_history.product_id", sales.product_id, products.product_id),
        ("sales_history.route_id", sales.route_id, assignments.route_id),
        ("route_assignments.van_id", assignments.van_id, vans.van_id),
    ):
        record(errors, f"{name}.unknown", values.notna() & ~values.isin(known))

    money = {}
    for field in ("price", "unit_margin"):
        values = products[field]
        pattern = r"[0-9]+(?:\.[0-9]{1,2})?"
        if field == "unit_margin":
            pattern = "-?" + pattern
        valid = values.str.fullmatch(pattern, na=False)
        record(errors, f"product_master.{field}.invalid", values.notna() & ~valid)
        money[field] = values[valid].map(Decimal)

    comparable = money["price"].index.intersection(money["unit_margin"].index)
    record(warnings, "product_master.margin_above_price",
           money["unit_margin"].loc[comparable] > money["price"].loc[comparable])
    return {"status": "failed" if errors else "passed", "errors": errors, "warnings": warnings}


def main():
    try:
        result = validate(load_tables(ROOT / "data/raw"))
    except (OSError, ValueError) as exc:
        print(f"Input loading failed: {exc}", file=sys.stderr)
        return 1
    output = ROOT / "data/processed/fleet_data_validation.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Validation {result['status']}. See data/processed/fleet_data_validation.json")
    return int(bool(result["errors"]))


if __name__ == "__main__":
    sys.exit(main())
