"""Bridge the web API to the existing forecast and C++ CLI using private per-run files."""
import json
import os
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts.prepare_solver_input import prepare
from scripts.profile_fleet_data import ROOT, load_tables


def main():
    tables = load_tables(Path(os.environ.get("FLEET_DATA_DIR", ROOT / "data/raw")))
    if sys.argv[1] == "catalog":
        assignments = tables["route_assignments"]
        latest_sale = date.fromisoformat(tables["sales_history"].date.max())
        products = tables["product_master"][
            ["product_id", "brand", "category", "volume_cm3", "unit_margin", "price"]
        ]
        return {
            "assignments": assignments.to_dict("records"),
            "vans": tables["van_capacity"].to_dict("records"),
            "products": products.to_dict("records"),
            "suggestedDate": (latest_sale + timedelta(days=1)).isoformat(),
        }

    request = json.load(sys.stdin)
    scenario = prepare(tables, request["route"], request["van"], date.fromisoformat(request["date"]),
                       request["window"])
    for field, option in [("max_volume_cm3", "volume"), ("max_items", "items")]:
        value = request.get(option)
        if value is not None:
            if value < 0 or value > scenario[field]:
                raise ValueError("Simulated capacity must be within the selected van's limits.")
            scenario[field] = value

    executable = os.environ.get("FLEET_ENGINE", ROOT / "engine/build" /
                                ("fleet_engine.exe" if os.name == "nt" else "fleet_engine"))
    with TemporaryDirectory() as directory:
        path = Path(directory) / "scenario.json"
        path.write_text(json.dumps(scenario), encoding="utf-8")
        result = subprocess.run([executable, path], capture_output=True, text=True, timeout=45)
    if result.returncode == 2:
        raise ValueError("The exact search reached its resource budget. Try a smaller scenario.")
    if result.returncode:
        raise RuntimeError("The engine could not complete this scenario.")
    return {"scenario": scenario, "plan": json.loads(result.stdout)}


if __name__ == "__main__":
    try:
        print(json.dumps(main(), allow_nan=False))
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(2)
