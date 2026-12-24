"""Check the built CLI against exhaustive enumeration on small loading problems."""
import itertools
import json
import random
import subprocess
import sys
import tempfile
from pathlib import Path

engine = Path(sys.argv[1]).resolve()
rng = random.Random(2027)
with tempfile.TemporaryDirectory() as directory:
    path = Path(directory) / "scenario.json"
    for trial in range(250):
        max_items, max_volume = rng.randrange(14), rng.randrange(36)
        products = [dict(product_id=str(i), volume_cm3=rng.randint(1, 8),
                         demand_limit=rng.randrange(6), unit_margin_minor=rng.randint(-3, 14))
                    for i in range(rng.randrange(7))]
        path.write_text(json.dumps(dict(schema_version=1, max_items=max_items,
                                        max_volume_cm3=max_volume, products=products)))
        plan = json.loads(subprocess.check_output([engine, path], stderr=subprocess.PIPE))

        def total(quantities, field):
            return sum(q * p[field] for q, p in zip(quantities, products))

        bounds = [range(p["demand_limit"] + 1) for p in products]
        optimum = max(total(q, "unit_margin_minor") for q in itertools.product(*bounds)
                      if sum(q) <= max_items and total(q, "volume_cm3") <= max_volume)
        chosen = plan["quantities"]
        assert len(chosen) == len(bounds) and all(q in b for q, b in zip(chosen, bounds)), trial
        assert sum(chosen) <= max_items and total(chosen, "volume_cm3") <= max_volume, trial
        assert total(chosen, "unit_margin_minor") == plan["estimated_margin_minor"] == optimum, trial
print("250 oracle comparisons passed")
