import unittest

import pandas as pd

from scripts.profile_fleet_data import COLUMNS
from scripts.validate_fleet_data import validate


class ValidationTests(unittest.TestCase):
    def setUp(self):
        rows = {
            "product_master": [["001", "Brand", "Food", "2", "1.05", "1.00"]],
            "sales_history": [["2025-02-28", "R", "001", "2", "0"]] * 2,
            "route_assignments": [["R", "V", "Area", "2025-01-01"]],
            "van_capacity": [["V", "120", "40"]],
        }
        self.tables = {
            name: pd.DataFrame(data, columns=COLUMNS[name].split(), dtype="string")
            for name, data in rows.items()
        }

    def test_daily_repeats_allowed_and_margin_reported(self):
        result = validate(self.tables)
        self.assertEqual(result["errors"], {})
        self.assertEqual(result["warnings"], {"product_master.margin_above_price": 1})

    def test_invalid_fields_and_references(self):
        sales = self.tables["sales_history"]
        sales.loc[0] = ["2025-02-30", "unknown", "1", "1.5", "2"]
        sales.loc[1, "units_sold"] = "9223372036854775808"
        self.tables["route_assignments"].loc[0, "van_id"] = "missing"
        self.tables["product_master"].loc[0, "price"] = "NaN"
        self.tables["van_capacity"].loc[0, "max_items"] = pd.NA
        result = validate(self.tables)
        self.assertEqual(result["status"], "failed")
        self.assertEqual(result["errors"], {
            "sales_history.date.invalid": 1, "sales_history.route_id.unknown": 1,
            "sales_history.product_id.unknown": 1, "sales_history.units_sold.invalid": 2,
            "sales_history.promo_flag.invalid": 1, "route_assignments.van_id.unknown": 1,
            "product_master.price.invalid": 1, "van_capacity.max_items.missing": 1,
        })
        self.assertEqual(result["warnings"], {})
