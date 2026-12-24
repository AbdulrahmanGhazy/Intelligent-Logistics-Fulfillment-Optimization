"""Bridge the ASP.NET Core API to the Python forecaster and C++ solver."""
import json
import os
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.prepare_solver_input import prepare
from scripts.profile_fleet_data import ROOT, load_tables

DEFAULT_ENGINE_NAME = "fleet_engine.exe" if os.name == "nt" else "fleet_engine"


def build_catalog(tables):
    """Return routes, van capacities, product metadata, and the next forecast date."""
    latest_sale = date.fromisoformat(tables["sales_history"].date.max())
    product_columns = ["product_id", "brand", "category", "volume_cm3", "unit_margin", "price"]

    return {
        "assignments": tables["route_assignments"].to_dict("records"),
        "vans": tables["van_capacity"].to_dict("records"),
        "products": tables["product_master"][product_columns].to_dict("records"),
        "suggestedDate": (latest_sale + timedelta(days=1)).isoformat(),
    }


def apply_capacity_limits(scenario, request):
    """Apply optional simulated volume/item limits within the selected van's bounds."""
    for scenario_key, request_key in (("max_volume_cm3", "volume"), ("max_items", "items")):
        limit = request.get(request_key)
        if limit is None:
            continue
        if limit < 0 or limit > scenario[scenario_key]:
            raise ValueError("Simulated capacity must be within the selected van's limits.")
        scenario[scenario_key] = limit


def run_solver(scenario):
    """Write the scenario JSON to a temp directory and invoke the C++ engine."""
    engine_path = os.environ.get("FLEET_ENGINE", ROOT / "engine/build" / DEFAULT_ENGINE_NAME)

    with TemporaryDirectory() as directory:
        input_path = Path(directory) / "scenario.json"
        input_path.write_text(json.dumps(scenario), encoding="utf-8")
        result = subprocess.run(
            [engine_path, input_path],
            capture_output=True,
            text=True,
            timeout=45,
        )

    if result.returncode == 2:
        raise ValueError("The exact search reached its resource budget. Try a smaller scenario.")
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip() or "The engine could not complete this scenario.")

    return json.loads(result.stdout)


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ("catalog", "plan"):
        raise ValueError("Usage: python -m scripts.planner_worker <catalog|plan>")

    data_dir = Path(os.environ.get("FLEET_DATA_DIR", ROOT / "data/raw"))
    tables = load_tables(data_dir)

    if sys.argv[1] == "catalog":
        return build_catalog(tables)

    request = json.load(sys.stdin)
    scenario = prepare(
        tables,
        request["route"],
        request["van"],
        date.fromisoformat(request["date"]),
        request["window"],
    )
    apply_capacity_limits(scenario, request)

    return {"scenario": scenario, "plan": run_solver(scenario)}


if __name__ == "__main__":
    try:
        print(json.dumps(main(), allow_nan=False))
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(2)
