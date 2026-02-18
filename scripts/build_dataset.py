#!/usr/bin/env python3
"""Build /data.js from the MSCI + WRC workbook using stdlib only.

Usage:
  python3 scripts/build_dataset.py \
    --input "/Users/shchoi/Downloads/MSCI+WRC DB.xlsx" \
    --output "/Users/shchoi/Documents/Global-City-Portfolio/data.js"
"""

from __future__ import annotations

import argparse
import json
import math
import statistics
import zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Dict, List, Tuple

NS = {
    "main": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "rel": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "pkgrel": "http://schemas.openxmlformats.org/package/2006/relationships",
}

HEADER_TO_KEY = {
    "수익률(%)": "return_rate",
    "GDP(백만달러)": "gdp_million_usd",
    "CPI(2010=100)": "cpi_index",
    "기준금리(연%)": "policy_rate",
    "실업률(%)": "unemployment_rate",
    "인구(명)": "national_population",
    "가구수(million)": "households_million",
    "도시화율(%)": "urbanization_rate",
    "면적(10km2)": "area_ten_km2",
    "인구(명)_1": "city_population",
    "인구밀도(명/km2)": "city_population_density",
    "가구수(가구)": "households_count",
    "GRDP(billion $)": "grdp_billion_usd",
    "면적(km2)": "area_km2",
    "리테일 종사자 수(1000명)": "retail_employment_k",
    "리테일 매출($ billion)": "retail_sales_billion_usd",
    "CPPI(comercial property price index)": "cppi",
    "CPRI(Commercial property return index)": "cpri",
    "공급(million)": "supply_million",
    "임대료($/sqft)": "rent_usd_sqft",
    "공실률": "vacancy_rate",
    "거래금액(billion)": "transaction_billion",
    "Asset Value Growth": "asset_value_growth",
    "Capital Growth": "capital_growth",
    "Income Return": "income_return",
    "Net Operating Income Growth (y-o-y)": "noi_growth_yoy",
    "Total Return": "total_return",
}

CITY_META = {
    "SEOUL": {
        "label": "Seoul",
        "label_ko": "서울",
        "color": "#2a9d8f",
        "lat": 37.5665,
        "lng": 126.9780,
    },
    "NEW_YORK": {
        "label": "New York",
        "label_ko": "뉴욕",
        "color": "#f4a261",
        "lat": 40.7128,
        "lng": -74.0060,
    },
    "LONDON": {
        "label": "London",
        "label_ko": "런던",
        "color": "#264653",
        "lat": 51.5072,
        "lng": -0.1276,
    },
    "PARIS": {
        "label": "Paris",
        "label_ko": "파리",
        "color": "#e76f51",
        "lat": 48.8566,
        "lng": 2.3522,
    },
    "TOKYO": {
        "label": "Tokyo",
        "label_ko": "도쿄",
        "color": "#457b9d",
        "lat": 35.6762,
        "lng": 139.6503,
    },
}

SECTOR_META = {
    "OFFICE": {
        "label": "Office",
        "label_ko": "오피스",
    },
    "RETAIL": {
        "label": "Retail",
        "label_ko": "리테일",
    },
    "HOTEL": {
        "label": "Hotel",
        "label_ko": "호텔",
    },
    "LOGISTICS": {
        "label": "Logistics",
        "label_ko": "물류",
    },
    "RESIDENTIAL": {
        "label": "Residential",
        "label_ko": "주거",
    },
}

CITY_ALIASES = {
    "서울": "SEOUL",
    "뉴욕": "NEW_YORK",
    "런던": "LONDON",
    "파리": "PARIS",
    "도쿄": "TOKYO",
}

SECTOR_ALIASES = {
    "오피스": "OFFICE",
    "리테일": "RETAIL",
    "호텔": "HOTEL",
    "물류": "LOGISTICS",
    "물류센터": "LOGISTICS",
    "주거": "RESIDENTIAL",
}

THESIS_CITY_SECTOR_WEIGHTS = [
    {"city": "SEOUL", "sector": "OFFICE", "weight": 5.00},
    {"city": "SEOUL", "sector": "RETAIL", "weight": 4.50},
    {"city": "SEOUL", "sector": "HOTEL", "weight": 2.17},
    {"city": "SEOUL", "sector": "LOGISTICS", "weight": 4.50},
    {"city": "SEOUL", "sector": "RESIDENTIAL", "weight": 6.00},
    {"city": "NEW_YORK", "sector": "OFFICE", "weight": 6.06},
    {"city": "NEW_YORK", "sector": "RETAIL", "weight": 8.26},
    {"city": "NEW_YORK", "sector": "HOTEL", "weight": 5.00},
    {"city": "NEW_YORK", "sector": "LOGISTICS", "weight": 5.64},
    {"city": "NEW_YORK", "sector": "RESIDENTIAL", "weight": 4.93},
    {"city": "TOKYO", "sector": "OFFICE", "weight": 5.27},
    {"city": "TOKYO", "sector": "RETAIL", "weight": 5.01},
    {"city": "TOKYO", "sector": "HOTEL", "weight": 5.00},
    {"city": "TOKYO", "sector": "LOGISTICS", "weight": 6.39},
    {"city": "TOKYO", "sector": "RESIDENTIAL", "weight": 8.82},
    {"city": "LONDON", "sector": "OFFICE", "weight": 6.07},
    {"city": "LONDON", "sector": "RETAIL", "weight": 5.11},
    {"city": "LONDON", "sector": "HOTEL", "weight": 5.17},
    {"city": "LONDON", "sector": "LOGISTICS", "weight": 5.34},
    {"city": "LONDON", "sector": "RESIDENTIAL", "weight": 4.90},
    {"city": "PARIS", "sector": "OFFICE", "weight": 4.32},
    {"city": "PARIS", "sector": "RETAIL", "weight": 5.77},
    {"city": "PARIS", "sector": "HOTEL", "weight": 7.39},
    {"city": "PARIS", "sector": "LOGISTICS", "weight": 6.39},
    {"city": "PARIS", "sector": "RESIDENTIAL", "weight": 5.54},
]

THESIS_SECTOR_TOTALS = [
    {"sector": "OFFICE", "weight": 21.73},
    {"sector": "RETAIL", "weight": 24.15},
    {"sector": "HOTEL", "weight": 12.57},
    {"sector": "LOGISTICS", "weight": 17.37},
    {"sector": "RESIDENTIAL", "weight": 24.19},
]

THESIS_CITY_TOTALS = [
    {"city": "SEOUL", "weight": 20.00},
    {"city": "NEW_YORK", "weight": 24.89},
    {"city": "TOKYO", "weight": 19.09},
    {"city": "LONDON", "weight": 26.60},
    {"city": "PARIS", "weight": 29.43},
]

THESIS_PERFORMANCE = {
    "model": {"return_pct": 4.68, "volatility_pct": 0.44, "sharpe": 6.07},
    "equal_weight": {"return_pct": 5.03, "volatility_pct": 0.93, "sharpe": 4.33},
    "rf_assumption": 1.0,
}

TIME_SPLIT_SCENARIOS = [
    {
        "period": "기간 1",
        "train": "2005-2015",
        "test": 2016,
        "predicted": {"return_pct": 4.85, "volatility_pct": 1.05, "sharpe": 3.67},
        "actual": {"return_pct": 4.33, "volatility_pct": 0.98, "sharpe": 3.39},
    },
    {
        "period": "기간 2",
        "train": "2009-2019",
        "test": 2020,
        "predicted": {"return_pct": 4.10, "volatility_pct": 0.85, "sharpe": 3.65},
        "actual": {"return_pct": 3.96, "volatility_pct": 0.88, "sharpe": 3.37},
    },
    {
        "period": "기간 3",
        "train": "2005-2020",
        "test": 2021,
        "predicted": {"return_pct": 3.89, "volatility_pct": 0.80, "sharpe": 3.61},
        "actual": {"return_pct": 3.76, "volatility_pct": 0.83, "sharpe": 3.33},
    },
    {
        "period": "기간 4",
        "train": "2011-2021",
        "test": 2022,
        "predicted": {"return_pct": 4.15, "volatility_pct": 0.90, "sharpe": 3.50},
        "actual": {"return_pct": 4.00, "volatility_pct": 0.93, "sharpe": 3.23},
    },
]


def col_to_index(cell_ref: str) -> int:
    """Convert A1-style column letters into 0-based index."""
    letters = ""
    for ch in cell_ref:
        if ch.isalpha():
            letters += ch
        else:
            break
    result = 0
    for ch in letters:
        result = result * 26 + (ord(ch.upper()) - ord("A") + 1)
    return result - 1


def parse_numeric(value: str | None) -> float | None:
    if value in (None, ""):
        return None
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(parsed) or math.isinf(parsed):
        return None
    return parsed


def parse_source(source_name: str) -> Tuple[str, str]:
    base = source_name.replace("data_", "").replace(".xlsx", "")
    parts = [p.strip() for p in base.split("_") if p.strip()]
    city_code = CITY_ALIASES.get(parts[0], "UNKNOWN") if parts else "UNKNOWN"

    sector_code = "UNKNOWN"
    for part in parts[1:]:
        if part in SECTOR_ALIASES:
            sector_code = SECTOR_ALIASES[part]
            break

    return city_code, sector_code


def read_rows(path: Path) -> Tuple[List[str], List[List[str]]]:
    with zipfile.ZipFile(path) as zipped:
        shared_strings: List[str] = []
        if "xl/sharedStrings.xml" in zipped.namelist():
            sst_root = ET.fromstring(zipped.read("xl/sharedStrings.xml"))
            for item in sst_root.findall("main:si", NS):
                text = "".join(node.text or "" for node in item.findall(".//main:t", NS))
                shared_strings.append(text)

        workbook_root = ET.fromstring(zipped.read("xl/workbook.xml"))
        rels_root = ET.fromstring(zipped.read("xl/_rels/workbook.xml.rels"))
        rel_map = {
            rel.attrib["Id"]: rel.attrib["Target"]
            for rel in rels_root.findall("pkgrel:Relationship", NS)
        }

        first_sheet = workbook_root.find("main:sheets/main:sheet", NS)
        if first_sheet is None:
            raise RuntimeError("No sheet found in workbook")

        relation_id = first_sheet.attrib[
            "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
        ]
        sheet_path = "xl/" + rel_map[relation_id].lstrip("/")
        sheet_root = ET.fromstring(zipped.read(sheet_path))
        sheet_data = sheet_root.find("main:sheetData", NS)
        if sheet_data is None:
            raise RuntimeError("No sheetData found")

        rows: List[List[str]] = []
        max_cols = 0
        for row in sheet_data.findall("main:row", NS):
            row_values: Dict[int, str] = {}
            for cell in row.findall("main:c", NS):
                ref = cell.attrib.get("r")
                if not ref:
                    continue
                col_index = col_to_index(ref)
                cell_type = cell.attrib.get("t")
                value_node = cell.find("main:v", NS)

                if value_node is None:
                    inline_node = cell.find("main:is/main:t", NS)
                    text_value = inline_node.text if inline_node is not None else ""
                else:
                    text_value = value_node.text or ""
                    if cell_type == "s" and text_value:
                        try:
                            text_value = shared_strings[int(text_value)]
                        except (ValueError, IndexError):
                            pass

                row_values[col_index] = text_value
                max_cols = max(max_cols, col_index + 1)

            if not row_values:
                continue

            materialized = [""] * max_cols
            for col_index, value in row_values.items():
                materialized[col_index] = value
            rows.append(materialized)

        if not rows:
            raise RuntimeError("No rows parsed from workbook")

        header = rows[0]
        data_rows = rows[1:]
        return header, data_rows


def aggregate_records(header: List[str], rows: List[List[str]]) -> Tuple[List[dict], List[dict]]:
    idx = {name: i for i, name in enumerate(header)}

    required = ["Source.Name", "year", "수익률(%)"]
    for key in required:
        if key not in idx:
            raise RuntimeError(f"Workbook is missing required column: {key}")

    grouped: Dict[Tuple[str, int], dict] = {}
    for row in rows:
        source = row[idx["Source.Name"]] if idx["Source.Name"] < len(row) else ""
        year_value = row[idx["year"]] if idx["year"] < len(row) else ""

        if not source:
            continue

        year_num = parse_numeric(year_value)
        if year_num is None:
            continue

        year = int(year_num)
        key = (source, year)

        city_code, sector_code = parse_source(source)
        if city_code == "UNKNOWN" or sector_code == "UNKNOWN":
            continue

        base = grouped.setdefault(
            key,
            {
                "source": source,
                "city": city_code,
                "sector": sector_code,
                "year": year,
            },
        )

        for col_name, target_key in HEADER_TO_KEY.items():
            col_index = idx.get(col_name)
            if col_index is None or col_index >= len(row):
                continue
            value = parse_numeric(row[col_index])
            if value is None:
                continue
            if target_key not in base:
                base[target_key] = value

    records = sorted(
        grouped.values(), key=lambda item: (item["city"], item["sector"], item["year"])
    )

    if not records:
        raise RuntimeError("No valid records found after aggregation")

    # Outlier correction for extreme values in return_rate.
    returns_by_group: Dict[Tuple[str, str], List[float]] = defaultdict(list)
    for record in records:
        r = record.get("return_rate")
        if r is None:
            continue
        if -1.0 <= r <= 1.0:
            returns_by_group[(record["city"], record["sector"])].append(r)

    anomalies: List[dict] = []
    for record in records:
        r = record.get("return_rate")
        if r is None:
            continue
        if -1.0 <= r <= 1.0:
            continue

        group_key = (record["city"], record["sector"])
        baseline = returns_by_group.get(group_key, [])
        if baseline:
            replacement = statistics.median(baseline)
        else:
            replacement = 0.0

        anomalies.append(
            {
                "source": record["source"],
                "year": record["year"],
                "from": r,
                "to": replacement,
            }
        )
        record["return_rate"] = replacement

    # Round to concise payload without losing practical precision.
    for record in records:
        for key, value in list(record.items()):
            if isinstance(value, float):
                record[key] = round(value, 8)

    return records, anomalies


def build_payload(records: List[dict], anomalies: List[dict]) -> dict:
    years = sorted({item["year"] for item in records})

    coverage = defaultdict(int)
    for item in records:
        coverage[f"{item['city']}::{item['sector']}"] += 1

    payload = {
        "build": {
            "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
            "record_count": len(records),
            "year_min": min(years),
            "year_max": max(years),
        },
        "cityMeta": CITY_META,
        "sectorMeta": SECTOR_META,
        "thesis": {
            "citySectorWeights": THESIS_CITY_SECTOR_WEIGHTS,
            "cityTotals": THESIS_CITY_TOTALS,
            "sectorTotals": THESIS_SECTOR_TOTALS,
            "performance": THESIS_PERFORMANCE,
            "timeSplitValidation": TIME_SPLIT_SCENARIOS,
            "notes": {
                "dataset": "MSCI + WRC 통합 데이터 (2005-2022)",
                "paper": "Heaton Model을 이용한 글로벌 부동산 투자 포트폴리오 구축에 대한 연구 (이지수, 2025)",
            },
        },
        "featurePolicy": {
            "free": {
                "maxRows": 120,
                "historyWindowYears": 5,
                "columns": [
                    "year",
                    "city",
                    "sector",
                    "return_rate",
                    "gdp_million_usd",
                    "cpi_index",
                    "policy_rate",
                ],
            },
            "pro": {
                "columns": sorted(list(HEADER_TO_KEY.values())),
                "advanced": [
                    "full_history",
                    "stress_test",
                    "allocation_download",
                    "full_factor_breakdown",
                ],
            },
        },
        "dataQuality": {
            "anomalyFixes": anomalies,
            "coverage": dict(sorted(coverage.items())),
        },
        "records": records,
    }
    return payload


def write_js(payload: dict, output_path: Path) -> None:
    js = "// Auto-generated by scripts/build_dataset.py\n"
    js += "window.AppData = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    output_path.write_text(js, encoding="utf-8")


def write_summary(payload: dict, summary_path: Path) -> None:
    summary = {
        "build": payload["build"],
        "dataQuality": payload["dataQuality"],
    }
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument(
        "--summary",
        default=Path("docs/dataset-summary.json"),
        type=Path,
        help="Where to save a compact data quality summary",
    )
    args = parser.parse_args()

    if not args.input.exists():
        raise SystemExit(f"Input workbook not found: {args.input}")

    header, rows = read_rows(args.input)
    records, anomalies = aggregate_records(header, rows)
    payload = build_payload(records, anomalies)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.summary.parent.mkdir(parents=True, exist_ok=True)
    write_js(payload, args.output)
    write_summary(payload, args.summary)

    print(f"Generated {args.output} with {len(records)} records")
    print(f"Anomaly fixes: {len(anomalies)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
