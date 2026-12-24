# Intelligent-Logistics-Fulfillment-Optimization

Given a route, eligible van and forecast date, the planner will estimate product demand and recommend integer load quantities that maximize estimated contribution margin within volume and item limits.

## Working locally

The operational CSV files live in `data/raw/`. Profiling and validation write their reports to `data/processed/`. Tests use synthetic fixtures.

See [project context](docs/PROJECT_CONTEXT.md) for design decisions and [progress](docs/PROGRESS.md) for verified setup and the next task.

Run the local exploratory profile with `py -3.13 scripts/profile_fleet_data.py` from the repository root. The aggregate report is written to `data/processed/fleet_data_profile.json`.

Run field and relationship validation with `py -3.13 -m scripts.validate_fleet_data` and the synthetic tests with `py -3.13 -m unittest discover -s tests`. Validation writes aggregate issue counts to `data/processed/fleet_data_validation.json` after successful loading and exits nonzero on blocking errors.

Build observed daily sales with `py -3.13 -m scripts.aggregate_daily_sales`. The command validates the source tables and writes one row per observed route, product and date to `data/processed/daily_sales.csv`.

## Prepare a loading scenario

From the repository root, run the following example using Python 3.13 and Pandas.

```powershell
py -3.13 -m scripts.prepare_solver_input --route R001 --van VAN015 --date 2025-12-30 --window 30
```

A successful run replaces `data/processed/solver_input.json`. Failed runs return a nonzero exit code and preserve the previous output. See [solver input v1](docs/SOLVER_INPUT.md) for field types, demand estimation and assignment assumptions.
