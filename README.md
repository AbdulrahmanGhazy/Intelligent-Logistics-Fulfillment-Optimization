# Intelligent Logistics & Fulfillment Optimization

Choose a delivery route, assigned van, and forecast date to generate an optimal loading plan and inspect it inside a 3D cargo bay. The dashboard supports lower-capacity simulations, saved runs, per-product demand evidence, category breakdowns, and CSV export. Every saved run stores its original forecast, capacity limits, and allocated quantities.

## Quick start (existing Windows build)

If the project is already built on this machine, start the API and dashboard from the repository root:

```powershell
dotnet run --no-build --no-restore --project backend --urls http://127.0.0.1:5080
```

Then open:
- **Dashboard:** http://127.0.0.1:5080
- **API docs (Swagger):** http://127.0.0.1:5080/swagger

> If LocalDB isn't running yet, start it with `sqllocaldb start MSSQLLocalDB`.

## Run locally from scratch (Windows)

**Prerequisites:**
- Python 3.13 (available via `py -3.13`)
- C++20 compiler (`g++`), CMake 3.24+, and Ninja
- Node.js 24+ and npm
- .NET 10 SDK
- SQL Server LocalDB (defaults to database `FleetLoadingPlanner`; override via `ConnectionStrings__Fleet`)

From the repository root:

```powershell
# 1. Python dependencies
py -3.13 -m pip install pandas==3.0.0

# 2. Build the C++20 optimization engine
cmake -S engine -B engine/build -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Release
cmake --build engine/build

# 3. Install and build the React 3D frontend
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build

# 4. Run the ASP.NET Core API (serves the built React app from frontend/dist)
dotnet run --project backend --urls http://127.0.0.1:5080
```

### Frontend development mode

With the backend running on port `5080`, run Vite dev server with live reload:

```powershell
npm.cmd --prefix frontend run dev
```

Vite proxies `/api` requests to `http://localhost:5080`.

### Using a different dataset

Set `FLEET_DATA_DIR` to an absolute folder containing `product_master.csv`, `route_assignments.csv`, `sales_history.csv`, and `van_capacity.csv`.

## Run with Docker Compose

Set `FLEET_DB_PASSWORD` to a strong SQL Server password (letters, digits, and punctuation without semicolons), then run:

```powershell
$env:FLEET_DB_PASSWORD = "YourStrong!Password123"
docker compose up --build
```

- Dashboard & API bind to `http://127.0.0.1:5080`.
- SQL Server data persists in the `fleet-sql` Docker volume.
- `./data/raw` is mounted read-only (override with `FLEET_DATA_DIR`).
- Stop services while keeping saved runs with `docker compose stop`.

## Project structure

```text
backend/                 ASP.NET Core 10 Minimal API + EF Core (SQL Server)
  Contracts/             Request/response DTOs and validation
  Data/                  FleetDbContext and database initializer
  Domain/                SavedRun entity
  Endpoints/             Catalog and Runs HTTP endpoints
  Extensions/            DI registration (AddFleetServices)
  Middleware/            ProblemDetails exception handling
  Services/              Python/engine runner and CSV exporter
engine/                  C++20 exact bounded-knapsack solver
  include/               Problem types
  src/                   input.cpp, solve.cpp, main.cpp
frontend/                React 19 + Vite + Tailwind + Three.js 3D planner
  src/load-planner/      3D cargo scene, packer, route display names, main app
scripts/                 Python validation, daily aggregation, forecasting & API bridge
data/                    Local CSV inputs (raw) and generated outputs (processed)
docs/                    Solver input JSON schema specification
```

## How a run works

1. The React UI fetches routes, vans, product metadata, and the suggested forecast date from `GET /api/catalog`.
2. Submitting a scenario sends `POST /api/runs` to the ASP.NET Core API.
3. `PlannerService` runs `scripts/planner_worker.py`, which validates inputs, sums duplicate daily sales per `(route, product, date)`, and estimates demand using the rounded mean of observed days in the preceding window (falling back to other routes when needed).
4. The worker writes a version 1 JSON scenario to a temp directory and runs `fleet_engine`. `go()` computes optimal margin using top-down memoized bounded knapsack with suffix bounds, and `build()` reconstructs the exact product quantities.
5. The engine checks capacity/demand constraints and returns allocations, margin, utilization, and solver time. EF Core saves the full snapshot to SQL Server.
6. `GET /api/runs` lists the latest 50 saved runs, `GET /api/runs/{id}` reopens any snapshot in 3D, and `GET /api/runs/{id}/export` downloads the allocation CSV.

## Run the solver CLI directly

```powershell
py -3.13 -m scripts.prepare_solver_input --route R001 --van VAN015 --date 2025-12-30
.\engine\build\fleet_engine.exe data/processed/solver_input.json
```

See the [solver input specification](docs/SOLVER_INPUT.md) for the version 1 JSON schema.
