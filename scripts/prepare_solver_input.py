"""Prepare a validated, versioned loading scenario for the optimization engine."""
import argparse
import json
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from tempfile import NamedTemporaryFile

from scripts.aggregate_daily_sales import MAX_UNITS, aggregate_daily_sales
from scripts.profile_fleet_data import ROOT, load_tables
from scripts.validate_fleet_data import validate


def demand_estimates(daily, route):
    """Estimate bounds from daily totals already restricted to the history window."""
    totals = defaultdict(int)
    counts = defaultdict(int)
    for (sale_route, product, _), units in daily.items():
        key = (product, sale_route == route)
        totals[key] += units
        counts[key] += 1

    estimates = {}
    for product, local in counts:
        if not local and (product, True) in counts:
            continue
        key = (product, local)
        n = counts[key]
        # Nearest whole unit, with exact halves rounded up.
        bound = (2 * totals[key] + n) // (2 * n)
        estimates[product] = (bound, "route" if local else "other_routes", n, totals[key])
    return estimates


def margin_minor(value):
    whole, _, fraction = value.lstrip("-").partition(".")
    digits = (whole + fraction.ljust(2, "0")).lstrip("0") or "0"
    if len(digits) > 19:
        raise ValueError("Unit margin exceeds signed 64-bit storage.")
    amount = int(digits) * (-1 if value.startswith("-") else 1)
    if not -MAX_UNITS - 1 <= amount <= MAX_UNITS:
        raise ValueError("Unit margin exceeds signed 64-bit storage.")
    return amount


def prepare(tables, route, van, forecast, window=30):
    if window < 1 or window >= forecast.toordinal():
        raise ValueError("Window must be positive and fit the calendar.")
    validation = validate(tables)
    if validation["errors"]:
        raise ValueError(f"Input validation failed: {validation['errors']}")
    end = forecast.isoformat()
    start = (forecast - timedelta(days=window)).isoformat()
    assignments = tables["route_assignments"]
    active = assignments[(assignments.route_id == route) & (assignments.start_date <= end)]
    if active.empty:
        raise ValueError("Route has no assignment effective by the forecast date.")
    latest = active[active.start_date == active.start_date.max()]
    if set(latest.van_id) != {van}:
        raise ValueError("Van must match the unique latest effective route assignment.")
    capacity = tables["van_capacity"].set_index("van_id").loc[van]
    sales = tables["sales_history"]
    history = sales[(sales.date >= start) & (sales.date < end)]
    estimates = demand_estimates(aggregate_daily_sales(history), route)
    products = []
    for row in tables["product_master"].itertuples(index=False):
        bound, source, count, units = estimates.get(row.product_id, (0, "no_history", 0, 0))
        products.append(dict(product_id=row.product_id, volume_cm3=int(row.volume_cm3),
                             unit_margin_minor=margin_minor(row.unit_margin),
                             demand_limit=bound, demand_source=source,
                             observation_count=count, observed_units=str(units)))
    return dict(schema_version=1, route_id=route, van_id=van, forecast_date=end,
                window_days=window, window_start=start, assignment_start=str(latest.start_date.iloc[0]),
                max_volume_cm3=int(capacity.max_volume_cm3), max_items=int(capacity.max_items),
                products=products, warnings=validation["warnings"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--route", required=True)
    parser.add_argument("--van", required=True)
    parser.add_argument("--date", type=date.fromisoformat, required=True)
    parser.add_argument("--window", type=int, default=30)
    args = parser.parse_args()
    try:
        scenario = prepare(load_tables(ROOT / "data/raw"), args.route, args.van,
                           args.date, args.window)
        output = ROOT / "data/processed/solver_input.json"
        output.parent.mkdir(parents=True, exist_ok=True)
        temp = NamedTemporaryFile(mode="w", encoding="utf-8", dir=output.parent, delete=False)
        path = Path(temp.name)
        try:
            with temp:
                json.dump(scenario, temp, indent=2, ensure_ascii=False)
                temp.write("\n")
            path.replace(output)
        finally:
            path.unlink(missing_ok=True)
        print(f"Prepared {len(scenario['products'])} products in data/processed/solver_input.json")
    except (OSError, ValueError, OverflowError) as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    main()
