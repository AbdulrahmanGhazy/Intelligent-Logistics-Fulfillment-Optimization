# Project context

## Product and ownership

Two student developers share responsibility for the algorithms, implementation, testing and review. The project and its GitHub repository share the name Intelligent-Logistics-Fulfillment-Optimization. This independent portfolio project focuses on delivery van loading. Road routing, warehouse allocation and fleet assignment are outside the MVP.

## Data and forecast

The supplied operational CSV files are approved for sharing in this repository. Keep automated tests deterministic with synthetic fixtures. Verify statistics against local inputs. The four expected tables cover product attributes, historical sales, route assignments and van capacities. Validate route, van and date eligibility because assignment start dates alone do not establish a daily dispatch schedule. Report margins above price and preserve original values.

Aggregate duplicate quantities by route, product and day with a hash map. Estimate route-specific product demand using mean observed daily quantities in the configurable 30-day window immediately before the forecast date. Missing days have unknown demand. Fall back to observed route-day totals for the same product on other routes, then explicitly flag insufficient history. Historical sales are a demand proxy. Round to the nearest whole unit, with halves rounded up. See [solver input v1](SOLVER_INPUT.md) for scenario and eligibility rules.

## Exact optimization

Choose integer quantities between zero and estimated demand to maximize the sum of quantity times unit margin. Limit total volume and total item count. Use integer minor currency units and checked arithmetic with 64-bit totals where appropriate.

Build one bounded-knapsack engine. Binary grouping converts each demand bound to 0/1 groups. Estimate resource costs before selecting dense two-capacity DP with descending updates or sparse reachable states with safe dominance pruning. Use a one-capacity path only with proof of redundancy. Preserve reconstruction and report resource-limit termination accurately. Independently validate allocations, bounds and totals. Compare feasibility and objective against exhaustive enumeration on deterministic small synthetic cases. A separate greedy solver is outside scope.

## Architecture and delivery

1. Establish repository, environment, local loading and exploratory analysis.
2. Implement validation, aggregation, forecasting and the solver input contract in Python and Pandas.
3. Build the independent C++20 engine with CMake, a CLI contract, reconstruction and validation.
4. Test sparse state handling, resource limits, correctness and performance.
5. Integrate the proven engine with an ASP.NET Core modular monolith, REST/OpenAPI, EF Core and SQL Server. Decide integration details at this stage.
6. Build the React/TypeScript dashboard for route, van, date and window selection, scenarios, plan details, run history and export.
7. Add integration tests, Docker, GitHub Actions and deployment documentation. Paid AWS resources require approval.

Plans should expose estimated demand, allocated and unallocated units, volume and estimated margin per product, plus item and volume totals and utilization, total margin, execution time, solver status and validation outcome.

Advance after each milestone works and both developers understand it. Use English in code and technical documents and Egyptian Arabic for mentoring. Use focused branches and review. Commits and pushes require explicit instruction.

## Input validation decisions

Treat identifiers as text. Require unique product and van master keys. Accept repeated sales for one route, product and day. Validate route membership separately from dated dispatch eligibility. Quantities and capacities use nonnegative signed 64-bit whole numbers, and product volume must be positive. The initial currency format allows up to two fractional digits, nonnegative prices and signed margins. Margin above price is a reportable warning.

## Daily sales contract

Daily sales contain route_id, product_id, date and units_sold. Sum all observations for a key across promotion flags. Preserve observed zero totals and omit unobserved keys. Each daily quantity must fit signed 64-bit storage. Check conservation with an arbitrary-precision grand total before replacing the output.
## Full-stack MVP

The web application uses a React/TypeScript dashboard, a single ASP.NET Core API, EF Core and SQL Server. Local development uses LocalDB. The Python worker reuses the existing forecasting contract, validates the effective assignment and runs the C++ executable in a per-request temporary directory. Stored results include the exact scenario for later review. Simulations can reduce physical capacities. The engine uses the team's recursive go/build pattern with sparse memoization over hash maps with packed keys for suffix-capped capacity pairs. Capacity and demand are checked before optimal results are published. Local Docker Compose and an automated CI workflow cover packaging.
