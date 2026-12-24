# Progress

## Initial setup

The repository started on main tracking origin/main with a clean working tree. LICENSE was the only tracked file. All planned directories existed. Added tracking placeholders, ignore rules, the README and project documentation.

The four operational CSV files were subsequently supplied locally. Milestone 1 loading and exploratory profiling are complete.

## Local tools checked

Python 3.14.0 is the default. Its Pandas installation reports 2.2.2 in package metadata, but the import probe produced NumPy warnings and failed to print the Pandas version. The installed Python 3.13 interpreter successfully imported Pandas 3.0.0 using `py -3.13`.

Version probes found GCC g++ 15.1.0, CMake 4.0.1, .NET SDKs 9.0.321, 10.0.116 and 10.0.401, Node.js 24.14.1, npm 11.12.1 and Git 2.48.1.windows.1. These are environment checks. Application builds and solver tests belong to later milestones.

## Next task

Verified scripts/profile_fleet_data.py with Python 3.13 against all four local tables. The ignored data/processed/fleet_data_profile.json records row counts, columns, blank fields, sales date coverage, repeated daily keys and margin anomalies. Next implement Milestone 2 field and relationship validation with synthetic fixtures before aggregation and demand estimation.

## Milestone 2 input validation

Ran the field and relationship validator on the four local tables. The aggregate validation report is in ignored local storage. Two synthetic unit tests passed, covering accepted daily repeats, warning handling, invalid fields and broken references. Next aggregate units by route, product and day with quantity conservation and overflow checks. Dated dispatch eligibility and demand estimation remain pending.

## Daily sales aggregation

Built the daily sales CSV from validated inputs and independently compared all output keys and quantities with a grouped sum of the raw file. All four validation and aggregation tests passed. Next implement the configurable historical demand window, route fallback and explicit handling of missing observations.

## Milestone 2 complete

Prepared and parsed a version 1 scenario from the local CSV files. Verified both route and cross-route forecasts in the example run. Synthetic tests cover observed zeros, missing history, cutoff boundaries, duplicate records, exact rounding, fallback weighting, assignment changes, conflicting assignments and minor-unit bounds. Next milestone starts with C++ domain models and reading the documented input contract.

## Milestone 3 starter

Built the C++20 CLI with GCC and Ninja. Read both the synthetic example and the generated scenario, and checked rejection of an unrelated JSON document. The optimization entry point is ready for implementation. Its placeholder returns no allocation.

## Full-stack MVP

The engine now uses recursive go/build with sparse memoization and a fast path when profitable demand fits. The ASP.NET Core API runs the forecast and solver, stores completed scenarios and plans in SQL Server, and serves the React dashboard.

Previously verified on Windows:

- The engine passed 250 seeded exhaustive comparisons. Seven Python pipeline tests passed.
- The API and frontend built. The native application served the dashboard and used its dedicated LocalDB database.
- A real-data run was saved, listed, reopened by ID and exported with 70 product rows. An ineligible van was rejected.
- The browser test reported a pass for generating a reduced-capacity plan, opening its saved run and downloading the CSV.

Docker packaging and GitHub Actions configuration are present. Local Docker Desktop returned an engine error. Container startup and hosted CI remain unverified. The README includes a lightweight startup command for the existing build.
