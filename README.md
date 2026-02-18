Global City Portfolio Lab is a mobile-first static web app that reproduces and operationalizes the thesis:

- `Heaton Model을 이용한 글로벌 부동산 투자 포트폴리오 구축에 대한 연구` (이지수, 2025)
- Data source: `MSCI+WRC DB.xlsx` (5 cities x 5 sectors x 2005-2022)

## What is implemented
- Thesis evidence dashboard (표 3-7, 3-8, 4-2, 4-3, 4-4 핵심 수치 반영)
- Data explorer with City/Sector/Year filters
- Portfolio simulator (기본 3억원, 전략 3종)
  - 논문 Heaton 배분
  - 균등 배분
  - 저변동 가중(inverse volatility)
- Monte Carlo simulation and scenario metrics (P5/P50/P95)
- Free vs Pro monetization UX
  - Free: 최근 5개년, 기본 시뮬레이션, 제한 공개
  - Pro: 전체 히스토리, 상세 지표, CSV, stress test
- Static deployment setup for Vercel

## Project files
- `/Users/shchoi/Documents/Global-City-Portfolio/index.html`
- `/Users/shchoi/Documents/Global-City-Portfolio/styles.css`
- `/Users/shchoi/Documents/Global-City-Portfolio/app.js`
- `/Users/shchoi/Documents/Global-City-Portfolio/data.js` (auto-generated)
- `/Users/shchoi/Documents/Global-City-Portfolio/scripts/build_dataset.py`
- `/Users/shchoi/Documents/Global-City-Portfolio/docs/dataset-summary.json`
- `/Users/shchoi/Documents/Global-City-Portfolio/vercel.json`

## Run locally
```bash
cd /Users/shchoi/Documents/Global-City-Portfolio
python3 -m http.server 4173
```

Open: `http://localhost:4173`

## Rebuild data.js from workbook
```bash
cd /Users/shchoi/Documents/Global-City-Portfolio
python3 scripts/build_dataset.py \
  --input "/Users/shchoi/Downloads/MSCI+WRC DB.xlsx" \
  --output "/Users/shchoi/Documents/Global-City-Portfolio/data.js" \
  --summary "/Users/shchoi/Documents/Global-City-Portfolio/docs/dataset-summary.json"
```

Notes:
- Parser uses Python stdlib only (`zipfile` + XML parser), no pandas/openpyxl required.
- Generated record count should be `450` (25 city-sector combos x 18 years).
- Simulator normalizes thesis table weights to sum 100% for portfolio math.

## Deploy (Vercel)
1. Import `/Users/shchoi/Documents/Global-City-Portfolio` to Vercel
2. Framework preset: `Other`
3. Build command: none
4. Output directory: `.`

Included config:
- `/Users/shchoi/Documents/Global-City-Portfolio/vercel.json`

## Data rights policy guidance
- Free plan should expose sample-level analytical utility only.
- Pro plan unlocks full historical and factor-level fields.
- Raw data redistribution/API resale requires a separate B2B license workflow.
