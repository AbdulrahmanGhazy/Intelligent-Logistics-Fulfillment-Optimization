# Intelligent Logistics & Fulfillment Optimization

Choose a route, van and forecast date, generate a loading plan and review the tradeoff between expected margin and van capacity. The dashboard supports lower-capacity simulations, saved runs, per-product demand evidence and CSV export. Each saved run contains its original forecast, capacities and quantities.

## Reopen the existing Windows build

From the repository root, start the already-built API and dashboard with LocalDB:

```powershell
dotnet run --no-build --no-restore --project backend --urls http://127.0.0.1:5080
```

Open http://127.0.0.1:5080. Docker, Vite and the test suites are separate workflows.

## Run locally on Windows

Prerequisites: Python 3.13 with Pandas, a C++20 compiler, CMake 3.24+, Ninja, Node.js 24, .NET 10 SDK and SQL Server LocalDB. The application defaults to a dedicated LocalDB database named FleetLoadingPlanner. For another SQL Server, set ConnectionStrings__Fleet to its connection string.

From the repository root:

```powershell
py -3.13 -m pip install pandas==3.0.0
cmake -S engine -B engine/build -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Release
cmake --build engine/build
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
dotnet run --project backend --urls http://127.0.0.1:5080
```

Open http://127.0.0.1:5080 for the dashboard or /swagger for the API. The backend serves the built React files. During UI development, use `npm.cmd --prefix frontend run dev` with the backend running on port 5080. Set FLEET_DATA_DIR to an absolute CSV directory to use another dataset. The synthetic demo lives in tests/fixtures/fleet and works for route DEMO, van V1 and 2025-02-01.

## Run with Docker Compose

Set FLEET_DB_PASSWORD to a strong local-development SQL password (use letters, digits and punctuation other than semicolons). From the repository root run `docker compose up --build`. The web service binds to loopback port 5080 and SQL data persists in a named volume. The CSV directory is mounted read-only. Use `docker compose stop` to stop the services while keeping the database. Choose another host port if a native server is already using 5080. This configuration is intended for a trusted local user.

## How a run works

1. React loads effective assignments from GET /api/catalog. Selecting a forecast date determines the eligible van. Generating a plan submits POST /api/runs.
2. ASP.NET Core passes the scenario to scripts/planner_worker.py. The worker calls the existing Python validator and forecaster. Duplicate sales are summed by route, product and day. Demand uses the rounded mean of observed days in the preceding window, with a cross-route fallback. Missing dates are not imputed.
3. The worker writes version 1 JSON in a unique temporary directory and runs the C++ executable. go computes the best margin for the remaining volume and items; build reconstructs quantities. A hash map per product memoizes visited capacity pairs. Suffix bounds merge capacities beyond what the remaining profitable demand could consume.
4. The engine validates the allocation and returns quantities, margin and utilization. EF Core saves the scenario and result together in SQL Server. GET /api/runs lists the newest 50 records, with optional offset. GET /api/runs/{id} reopens a snapshot and GET /api/runs/{id}/export downloads its CSV.

The recursive solver uses signed 64-bit arithmetic for suffix bounds, packed keys and margins. Inputs must keep these intermediate calculations in range. The API additionally bounds concurrent workers and their runtime. A larger deployment would require authentication, shared job scheduling and schema migrations.

## Verify

```powershell
py -3.13 -m unittest discover -s tests
py -3.13 engine/tests/check_solver.py engine/build/fleet_engine.exe
py -3.13 -m scripts.prepare_solver_input --route R001 --van VAN015 --date 2025-12-30
.\engine\build\fleet_engine.exe data/processed/solver_input.json
```

The engine check compares reconstructed quantities and margins against exhaustive enumeration on 250 seeded small cases. For browser tests, start the application, enter frontend, then run `npx playwright install chromium` and `npx playwright test`. Alternatively set FLEET_BROWSER to an installed Chrome executable. FLEET_URL overrides the browser test address. CI builds and exercises the application using synthetic data.

See [scenario contract](docs/SOLVER_INPUT.md), [architecture decisions](docs/PROJECT_CONTEXT.md) and [verified progress](docs/PROGRESS.md).
