import unittest

import pandas as pd

from scripts.aggregate_daily_sales import KEY_COLUMNS, MAX_UNITS, aggregate_daily_sales


class DailySalesTests(unittest.TestCase):
    def aggregate(self, rows):
        return aggregate_daily_sales(pd.DataFrame(rows, columns=KEY_COLUMNS + ["units_sold"]))

    def test_only_equal_keys_merge_and_observed_zero_survives(self):
        day = "2025-01-01"
        rows = [("R", "01", day, "2"), ("S", "01", day, "3"),
                ("R", "1", day, "0"), ("R", "01", "2025-01-03", "4"),
                ("R", "01", day, "005")]
        self.assertEqual(self.aggregate(rows), {
            ("R", "01", day): 7, ("S", "01", day): 3,
            ("R", "1", day): 0, ("R", "01", "2025-01-03"): 4,
        })

    def test_limit_applies_to_each_daily_key(self):
        row = ("R", "P", "2025-01-01", str(MAX_UNITS))
        other = ("S", "P", "2025-01-01", "1")
        self.assertEqual(sum(self.aggregate([row, other]).values()), MAX_UNITS + 1)
        with self.assertRaises(OverflowError):
            self.aggregate([row, row])
