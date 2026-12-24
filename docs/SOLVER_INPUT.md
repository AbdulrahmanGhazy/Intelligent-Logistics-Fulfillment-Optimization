# Solver input v1

The preparation CLI validates the four source tables and rebuilds daily totals for the selected window from the same loaded data. Blank required values, malformed domain values and broken references block export. Duplicate sales contribute their quantities to the same daily total. No imputation or source edits are performed.

## Scenario fields

The UTF-8 JSON object contains the integer schema_version (1), text route_id and van_id, forecast_date, window_start, window_days, assignment_start, max_volume_cm3, max_items, products and warnings. Dates use YYYY-MM-DD. Both capacities are nonnegative signed 64-bit integers. The warnings object maps input validation warning codes to row counts.

Eligibility assumes an assignment stays effective until a newer start date for the same route. The latest start date on or before the forecast must identify one distinct van and it must match the selected van. This establishes scenario eligibility only. The source has no daily dispatch confirmation.

## Product fields

Each master product appears once. The solver consumes its text product_id, positive integer volume_cm3, signed integer unit_margin_minor (100 minor units per major unit) and nonnegative integer demand_limit. These numeric fields fit signed 64-bit storage. Multiply and accumulate with overflow checks in the future engine.

Each entry also carries demand_source, observation_count and observed_units. The last field is a base-10 string because the sum across many days can exceed signed 64-bit storage. Historical sales are a proxy for demand.

- route uses observed daily quantities for the selected product and route.
- other_routes pools observed route-product days for that product across other routes when the selected route has no observations.
- no_history carries count zero, observed units "0" and a conservative loading bound of zero. The forecast is unavailable in this case. An observed zero retains its actual source and positive observation count.

Include the first day of the window and exclude the forecast date. The default window is 30 calendar days. Count observed zero quantities and skip absent days. Round the exact arithmetic mean to the nearest integer, with halves rounded up. A route-specific zero takes precedence over fallback estimates.
