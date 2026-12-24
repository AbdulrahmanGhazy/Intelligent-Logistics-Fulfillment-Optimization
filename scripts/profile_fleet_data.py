"""Profile local fleet data and save aggregate findings in ignored storage."""
import json
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
COLUMNS = {
    "product_master": "product_id brand category volume_cm3 unit_margin price",
    "sales_history": "date route_id product_id units_sold promo_flag",
    "route_assignments": "route_id van_id area start_date",
    "van_capacity": "van_id max_volume_cm3 max_items",
}


def load_tables(directory):
    tables = {}
    for name, schema in COLUMNS.items():
        frame = pd.read_csv(directory / f"{name}.csv", dtype="string",
                            keep_default_na=False, skip_blank_lines=False)
        missing = set(schema.split()) - set(frame.columns)
        if missing:
            raise ValueError(f"{name}: missing columns {sorted(missing)}")
        tables[name] = frame.replace(r"^\s*$", pd.NA, regex=True)
    return tables


def profile(tables):
    report = {}
    for name, frame in tables.items():
        report[name] = {
            "rows": len(frame),
            "columns": list(frame.columns),
            "missing_by_column": frame.isna().sum().astype(int).to_dict(),
        }
    sales = tables["sales_history"]
    dates = pd.to_datetime(sales.date, format="%Y-%m-%d", errors="coerce")
    keys = pd.DataFrame({"date": dates, "route_id": sales.route_id,
                         "product_id": sales.product_id}).dropna()
    report["sales_history"].update({
        "observed_routes": sales.route_id.nunique(),
        "observed_days": dates.nunique(),
        "first_day": str(dates.min().date()) if dates.notna().any() else None,
        "last_day": str(dates.max().date()) if dates.notna().any() else None,
        "unusable_dates": int(dates.isna().sum()),
        "extra_rows_on_repeated_daily_keys": int(keys.duplicated().sum()),
    })
    products = tables["product_master"]
    margin = pd.to_numeric(products.unit_margin, errors="coerce")
    price = pd.to_numeric(products.price, errors="coerce")
    report["product_master"]["margin_above_price_rows"] = int((margin > price).sum())
    report["product_master"]["unusable_price_or_margin_rows"] = int(
        (margin.isna() | price.isna()).sum()
    )
    return report


if __name__ == "__main__":
    report = profile(load_tables(ROOT / "data/raw"))
    output = ROOT / "data/processed/fleet_data_profile.json"
    output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print("Profile saved to data/processed/fleet_data_profile.json")
