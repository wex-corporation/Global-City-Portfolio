# Handoff - Global City Portfolio Lab

## Goal
Build a deployable web service that:
1. Demonstrates thesis-backed portfolio evidence
2. Lets users build/simulate portfolios from MSCI+WRC data
3. Includes free vs paid UX gates for expensive proprietary data

## Data pipeline
- Input workbook: `/Users/shchoi/Downloads/MSCI+WRC DB.xlsx`
- Build script: `/Users/shchoi/Documents/Global-City-Portfolio/scripts/build_dataset.py`
- Output:
  - `/Users/shchoi/Documents/Global-City-Portfolio/data.js`
  - `/Users/shchoi/Documents/Global-City-Portfolio/docs/dataset-summary.json`

### Transform rules
- Keep rows with valid `Source.Name` + `year`
- Parse source naming convention into `city` + `sector`
- Aggregate by `source + year` into 1 record per city-sector-year
- Result: `450` records (5 cities x 5 sectors x 18 years)

## Product behavior
- Evidence tab
  - Thesis metrics and validation snapshots
- Explorer tab
  - Filtered history + trend chart + table
  - Free plan: recent 5 years and capped rows
  - Pro plan: full history and premium columns
- Simulator tab
  - Strategy selector + train window + budget/horizon
  - Monte Carlo outputs + allocation table
  - Stress test and higher run-count gated by Pro
  - Thesis weights are normalized at runtime before simulation math
- Pricing tab
  - Explicit free/pro feature split and rights notice

## Tech notes
- Stack: pure static (`index.html`, `styles.css`, `app.js`, `data.js`)
- No build system required
- State persistence: localStorage (`gcp-paid-v1`)
- CSV export available in Pro mode

## Known constraints
- Payment/auth is mock UX only (no real billing integration)
- Simulator uses historical moments and covariance; no deep model inference runtime
- Telemetry hooks are placeholder-only (`config.js`)
