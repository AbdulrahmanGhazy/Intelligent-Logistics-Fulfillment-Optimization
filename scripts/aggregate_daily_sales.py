"""Build observed daily product sales for each route."""
import csv
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile

from scripts.profile_fleet_data import ROOT, load_tables
from scripts.validate_fleet_data import validate

KEY_COLUMNS = ["route_id", "product_id", "date"]
MAX_UNITS = 2**63 - 1


def aggregate_daily_sales(sales):
    """Aggregate validated rows, retaining observed zero sales and first-seen order."""
    daily = {}
    source_units = 0
    for route, product, date, units in sales[KEY_COLUMNS + ["units_sold"]].itertuples(
        index=False, name=None
    ):
        quantity = int(units.lstrip("0") or "0")
        key = (route, product, date)
        total = daily.get(key, 0) + quantity
        if total > MAX_UNITS:
            raise OverflowError("Daily product sales exceed the signed 64-bit limit.")
        daily[key] = total
        source_units += quantity
    if sum(daily.values()) != source_units:
        raise RuntimeError("Daily totals do not match source units.")
    return daily


def build_daily_sales(raw_dir, output):
    tables = load_tables(raw_dir)
    result = validate(tables)
    if result["errors"]:
        raise ValueError(f"Input validation failed: {result['errors']}")
    sales = tables["sales_history"]
    daily = aggregate_daily_sales(sales)
    output.parent.mkdir(parents=True, exist_ok=True)
    temp = NamedTemporaryFile(mode="w", encoding="utf-8", newline="",
                              dir=output.parent, delete=False)
    path = Path(temp.name)
    try:
        with temp:
            writer = csv.writer(temp)
            writer.writerow(KEY_COLUMNS + ["units_sold"])
            writer.writerows((*key, units) for key, units in daily.items())
        path.replace(output)
    finally:
        path.unlink(missing_ok=True)
    print(f"{len(sales)} source rows, {len(daily)} daily rows, {sum(daily.values())} units.")


if __name__ == "__main__":
    try:
        build_daily_sales(ROOT / "data/raw", ROOT / "data/processed/daily_sales.csv")
    except (ValueError, OverflowError, OSError) as exc:
        sys.exit(str(exc))
