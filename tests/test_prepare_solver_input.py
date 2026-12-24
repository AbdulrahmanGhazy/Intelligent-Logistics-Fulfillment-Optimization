from datetime import date
import unittest

import pandas as pd

from scripts.prepare_solver_input import margin_minor, prepare
from scripts.profile_fleet_data import COLUMNS


class ScenarioTests(unittest.TestCase):
    def setUp(self):
        rows = {
            "product_master": [[p, "B", "C", "20", "-0.07", "2.00"]
                               for p in ["001", "002", "003", "004"]],
            "van_capacity": [["A", "400", "20"], ["B", "500", "15"]],
            "route_assignments": [["R", "A", "X", "2025-01-01"],
                                  ["R", "B", "X", "2025-02-01"],
                                  ["S", "A", "Y", "2025-01-01"],
                                  ["T", "B", "Z", "2025-01-01"]],
            "sales_history": [
                ["2025-01-30", "R", "001", "80", "0"],
                ["2025-01-31", "R", "001", "2", "0"],
                ["2025-01-31", "R", "001", "3", "1"],
                ["2025-02-01", "R", "001", "0", "0"],
                ["2025-02-01", "S", "001", "90", "0"],
                ["2025-02-01", "S", "002", "4", "0"],
                ["2025-02-01", "T", "002", "2", "0"],
                ["2025-02-02", "R", "003", "60", "1"],
                ["2025-02-03", "R", "003", "90", "0"],
                ["2025-02-01", "R", "004", "0", "0"],
                ["2025-02-01", "T", "004", "10", "0"],
            ],
        }
        self.tables = {name: pd.DataFrame(data, columns=COLUMNS[name].split(), dtype="string")
                       for name, data in rows.items()}

    def test_complete_forecast_contract(self):
        result = prepare(self.tables, "R", "B", date(2025, 2, 2), 2)
        self.assertEqual((result["max_items"], result["max_volume_cm3"]), (15, 500))
        self.assertEqual(result["window_start"], "2025-01-31")
        self.assertEqual(result["schema_version"], 1)
        self.assertEqual([(p["product_id"], p["demand_limit"], p["demand_source"],
                           p["observation_count"], p["observed_units"], p["unit_margin_minor"])
                          for p in result["products"]],
                         [("001", 3, "route", 2, "5", -7),
                          ("002", 3, "other_routes", 2, "6", -7),
                          ("003", 0, "no_history", 0, "0", -7),
                          ("004", 0, "route", 1, "0", -7)])

    def test_assignment_changes_and_window(self):
        day = date(2025, 2, 1)
        for route, van, forecast, window in [
            ("R", "A", day, 30), ("R", "B", date(2024, 1, 1), 30),
            ("unknown", "B", day, 30), ("R", "B", day, 0),
        ]:
            with self.subTest(route=route, van=van, date=forecast, window=window):
                with self.assertRaises(ValueError):
                    prepare(self.tables, route, van, forecast, window)
        self.assertEqual(prepare(self.tables, "R", "B", day)["window_days"], 30)
        self.tables["route_assignments"].loc[4] = ["R", "A", "X", "2025-02-01"]
        with self.assertRaisesRegex(ValueError, "unique latest"):
            prepare(self.tables, "R", "B", day)

    def test_exact_money_bounds(self):
        self.assertEqual(margin_minor("92233720368547758.07"), 2**63 - 1)
        self.assertEqual(margin_minor("-92233720368547758.08"), -(2**63))
        with self.assertRaises(ValueError):
            margin_minor("92233720368547758.08")
