# Intelligent Logistics & Fulfillment Optimization

OptiFleet is the proposed name for a student-built van-loading planner. Given a route, eligible van and forecast date, it will estimate product demand and recommend integer load quantities that maximize estimated contribution margin within volume and item limits.

## Working locally

Place authorized CH19 inputs under `data/raw/`. Store derived private data under `data/processed/`. Use synthetic fixtures for shared tests and demonstrations. Check ignore rules with `git check-ignore -v data/raw/product_master.csv`.

See [project context](docs/PROJECT_CONTEXT.md) for design decisions and [progress](docs/PROGRESS.md) for verified setup and the next task.
