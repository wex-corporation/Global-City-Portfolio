(function () {
  const appData = window.AppData;
  if (!appData) {
    return;
  }

  const {
    cityMeta,
    sectorMeta,
    thesis,
    featurePolicy,
    records
  } = appData;

  const STORAGE_KEYS = {
    paid: 'gcp-paid-v1'
  };

  const RETURN_RF = (thesis.performance?.rf_assumption || 1) / 100;

  const state = {
    activeTab: 'evidence',
    isPaid: false,
    filters: {
      city: 'ALL',
      sector: 'ALL',
      startYear: appData.build.year_min,
      endYear: appData.build.year_max
    },
    simulation: {
      budget: 300000000,
      strategy: 'thesis',
      trainStart: appData.build.year_min,
      trainEnd: appData.build.year_max,
      horizon: 3,
      runs: 1000,
      shockPct: 0
    }
  };

  const el = {};
  let toastTimer = null;

  const allYears = makeYearList(appData.build.year_min, appData.build.year_max);
  const freeYearStart = Math.max(
    appData.build.year_min,
    appData.build.year_max - featurePolicy.free.historyWindowYears + 1
  );

  document.addEventListener('DOMContentLoaded', () => {
    cacheDom();
    loadPersistedPlan();
    initializeSelectOptions();
    bindEvents();
    renderAll();
  });

  function cacheDom() {
    el.tabButtons = Array.from(document.querySelectorAll('.tab-btn'));
    el.tabPages = Array.from(document.querySelectorAll('.tab-page'));

    el.headerPlanBtn = document.getElementById('header-plan-btn');

    el.evidenceMetrics = document.getElementById('evidence-metrics');
    el.cityAllocationList = document.getElementById('city-allocation-list');
    el.sectorAllocationList = document.getElementById('sector-allocation-list');
    el.performanceCards = document.getElementById('performance-cards');
    el.validationTable = document.getElementById('validation-table');

    el.explorerMetaCopy = document.getElementById('explorer-meta-copy');
    el.explorerCityFilter = document.getElementById('explorer-city-filter');
    el.explorerSectorFilter = document.getElementById('explorer-sector-filter');
    el.explorerYearStart = document.getElementById('explorer-year-start');
    el.explorerYearEnd = document.getElementById('explorer-year-end');
    el.explorerResetFilters = document.getElementById('explorer-reset-filters');
    el.explorerExportBtn = document.getElementById('explorer-export-btn');

    el.explorerCount = document.getElementById('explorer-count');
    el.explorerAvgReturn = document.getElementById('explorer-avg-return');
    el.explorerAvgVol = document.getElementById('explorer-avg-vol');
    el.explorerTrend = document.getElementById('explorer-trend');
    el.explorerTable = document.getElementById('explorer-table');
    el.explorerTableNote = document.getElementById('explorer-table-note');

    el.simBudget = document.getElementById('sim-budget');
    el.simStrategy = document.getElementById('sim-strategy');
    el.simTrainStart = document.getElementById('sim-train-start');
    el.simTrainEnd = document.getElementById('sim-train-end');
    el.simHorizon = document.getElementById('sim-horizon');
    el.simRuns = document.getElementById('sim-runs');
    el.simRunBtn = document.getElementById('sim-run-btn');
    el.simShockRange = document.getElementById('sim-shock-range');
    el.simShockValue = document.getElementById('sim-shock-value');
    el.simOpenPaywall = document.getElementById('sim-open-paywall');
    el.simMetrics = document.getElementById('sim-metrics');
    el.simAllocationTable = document.getElementById('sim-allocation-table');
    el.simAllocationNote = document.getElementById('sim-allocation-note');
    el.simStressPanel = document.getElementById('sim-stress-panel');

    el.pricingUpgrade = document.getElementById('pricing-upgrade');
    el.pricingDowngrade = document.getElementById('pricing-downgrade');

    el.modalBackdrop = document.getElementById('modal-backdrop');
    el.paywallModal = document.getElementById('paywall-modal');
    el.paywallClose = document.getElementById('paywall-close');
    el.paywallCancel = document.getElementById('paywall-cancel');
    el.paywallUpgrade = document.getElementById('paywall-upgrade');
    el.paywallContext = document.getElementById('paywall-context');

    el.toast = document.getElementById('toast');
  }

  function loadPersistedPlan() {
    state.isPaid = localStorage.getItem(STORAGE_KEYS.paid) === 'true';
  }

  function initializeSelectOptions() {
    populateSelect(
      el.explorerCityFilter,
      [{ value: 'ALL', label: 'All Cities' }].concat(
        Object.keys(cityMeta).map((cityCode) => ({
          value: cityCode,
          label: cityMeta[cityCode].label_ko
        }))
      ),
      state.filters.city
    );

    populateSelect(
      el.explorerSectorFilter,
      [{ value: 'ALL', label: 'All Sectors' }].concat(
        Object.keys(sectorMeta).map((sectorCode) => ({
          value: sectorCode,
          label: sectorMeta[sectorCode].label_ko
        }))
      ),
      state.filters.sector
    );

    populateYearSelect(el.explorerYearStart, state.filters.startYear);
    populateYearSelect(el.explorerYearEnd, state.filters.endYear);

    populateYearSelect(el.simTrainStart, state.simulation.trainStart);
    populateYearSelect(el.simTrainEnd, state.simulation.trainEnd);

    el.simBudget.value = String(state.simulation.budget);
    el.simStrategy.value = state.simulation.strategy;
    el.simHorizon.value = String(state.simulation.horizon);
    el.simRuns.value = String(state.simulation.runs);
    el.simShockRange.value = String(state.simulation.shockPct);
    el.simShockValue.textContent = `${state.simulation.shockPct}%`;
  }

  function populateSelect(select, options, selectedValue) {
    select.innerHTML = options
      .map((option) => {
        const selected = option.value === selectedValue ? 'selected' : '';
        return `<option value="${option.value}" ${selected}>${option.label}</option>`;
      })
      .join('');
  }

  function populateYearSelect(select, selectedYear) {
    select.innerHTML = allYears
      .map((year) => {
        const selected = year === selectedYear ? 'selected' : '';
        return `<option value="${year}" ${selected}>${year}</option>`;
      })
      .join('');
  }

  function bindEvents() {
    el.tabButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const target = button.dataset.tabTarget;
        if (!target) return;
        setActiveTab(target);
      });
    });

    el.headerPlanBtn.addEventListener('click', () => {
      if (state.isPaid) {
        setActiveTab('pricing');
        showToast('현재 Pro 모드입니다.');
        return;
      }
      openPaywall('상세 데이터와 고급 시뮬레이션은 Pro에서 열립니다.');
    });

    el.explorerCityFilter.addEventListener('change', () => {
      state.filters.city = el.explorerCityFilter.value;
      renderExplorer();
    });

    el.explorerSectorFilter.addEventListener('change', () => {
      state.filters.sector = el.explorerSectorFilter.value;
      renderExplorer();
    });

    el.explorerYearStart.addEventListener('change', () => {
      state.filters.startYear = Number(el.explorerYearStart.value);
      clampFilterYears();
      renderExplorer();
    });

    el.explorerYearEnd.addEventListener('change', () => {
      state.filters.endYear = Number(el.explorerYearEnd.value);
      clampFilterYears();
      renderExplorer();
    });

    el.explorerResetFilters.addEventListener('click', () => {
      state.filters.city = 'ALL';
      state.filters.sector = 'ALL';
      state.filters.startYear = appData.build.year_min;
      state.filters.endYear = appData.build.year_max;
      initializeSelectOptions();
      renderExplorer();
    });

    el.explorerExportBtn.addEventListener('click', () => {
      if (!state.isPaid) {
        openPaywall('CSV 다운로드는 Pro 기능입니다.');
        return;
      }
      exportExplorerCsv();
    });

    el.simBudget.addEventListener('change', () => {
      state.simulation.budget = normalizeBudget(Number(el.simBudget.value));
      el.simBudget.value = String(state.simulation.budget);
    });

    el.simStrategy.addEventListener('change', () => {
      state.simulation.strategy = el.simStrategy.value;
      runAndRenderSimulation();
    });

    el.simTrainStart.addEventListener('change', () => {
      state.simulation.trainStart = Number(el.simTrainStart.value);
      clampSimulationYears();
      runAndRenderSimulation();
    });

    el.simTrainEnd.addEventListener('change', () => {
      state.simulation.trainEnd = Number(el.simTrainEnd.value);
      clampSimulationYears();
      runAndRenderSimulation();
    });

    el.simHorizon.addEventListener('change', () => {
      state.simulation.horizon = Number(el.simHorizon.value);
      runAndRenderSimulation();
    });

    el.simRuns.addEventListener('change', () => {
      const requested = Number(el.simRuns.value);
      if (!state.isPaid && requested > 1000) {
        el.simRuns.value = '1000';
        state.simulation.runs = 1000;
        openPaywall('5,000회 이상 시뮬레이션은 Pro에서 사용 가능합니다.');
        return;
      }
      state.simulation.runs = requested;
      runAndRenderSimulation();
    });

    el.simShockRange.addEventListener('input', () => {
      const requested = Number(el.simShockRange.value);
      if (!state.isPaid) {
        el.simShockRange.value = '0';
        state.simulation.shockPct = 0;
        el.simShockValue.textContent = '0%';
        return;
      }
      state.simulation.shockPct = requested;
      el.simShockValue.textContent = `${requested}%`;
      runAndRenderSimulation();
    });

    el.simRunBtn.addEventListener('click', () => {
      runAndRenderSimulation();
      showToast('시뮬레이션을 새로 계산했습니다.');
    });

    el.simOpenPaywall.addEventListener('click', () => {
      openPaywall('Stress Test는 Pro 기능입니다.');
    });

    el.pricingUpgrade.addEventListener('click', () => {
      setPlan(true, 'pricing');
    });

    el.pricingDowngrade.addEventListener('click', () => {
      setPlan(false, 'pricing');
    });

    el.paywallClose.addEventListener('click', closePaywall);
    el.paywallCancel.addEventListener('click', closePaywall);
    el.modalBackdrop.addEventListener('click', closePaywall);

    el.paywallUpgrade.addEventListener('click', () => {
      setPlan(true, 'paywall');
      closePaywall();
    });
  }

  function clampFilterYears() {
    if (state.filters.startYear > state.filters.endYear) {
      state.filters.endYear = state.filters.startYear;
      el.explorerYearEnd.value = String(state.filters.endYear);
    }
  }

  function clampSimulationYears() {
    if (state.simulation.trainStart > state.simulation.trainEnd) {
      state.simulation.trainEnd = state.simulation.trainStart;
      el.simTrainEnd.value = String(state.simulation.trainEnd);
    }
  }

  function normalizeBudget(raw) {
    if (!Number.isFinite(raw)) return 300000000;
    return Math.max(10000000, Math.round(raw / 1000000) * 1000000);
  }

  function setPlan(nextPaid, source) {
    state.isPaid = Boolean(nextPaid);
    localStorage.setItem(STORAGE_KEYS.paid, String(state.isPaid));

    if (!state.isPaid) {
      state.simulation.shockPct = 0;
      state.simulation.runs = 1000;
      el.simShockRange.value = '0';
      el.simRuns.value = '1000';
      el.simShockValue.textContent = '0%';
    }

    renderPlanState();
    renderExplorer();
    runAndRenderSimulation();

    showToast(
      state.isPaid
        ? `Pro 모드가 활성화되었습니다 (${source}).`
        : 'Free 모드로 전환되었습니다.'
    );
  }

  function setActiveTab(tabId) {
    state.activeTab = tabId;
    el.tabButtons.forEach((button) => {
      button.classList.toggle('is-active', button.dataset.tabTarget === tabId);
    });

    el.tabPages.forEach((page) => {
      page.classList.toggle('is-active', page.id === `tab-${tabId}`);
    });
  }

  function renderAll() {
    renderPlanState();
    renderEvidence();
    renderExplorer();
    runAndRenderSimulation();
  }

  function renderPlanState() {
    el.headerPlanBtn.textContent = state.isPaid ? 'Pro' : 'Free';
    el.explorerMetaCopy.textContent = state.isPaid
      ? 'Pro 플랜: 2005-2022 전체 기간 데이터 열람'
      : `Free 플랜: ${freeYearStart}-${appData.build.year_max} 최근 5개년만 제공`;

    el.explorerTableNote.textContent = state.isPaid
      ? '모든 열이 열려 있습니다.'
      : '유료 열은 잠금 처리';

    if (state.isPaid) {
      el.simStressPanel.classList.remove('is-locked');
    } else {
      el.simStressPanel.classList.add('is-locked');
    }
  }

  function renderEvidence() {
    renderEvidenceMetrics();
    renderAllocationLists();
    renderPerformanceCards();
    renderValidationTable();
  }

  function renderEvidenceMetrics() {
    const sharpeDelta =
      thesis.performance.model.sharpe - thesis.performance.equal_weight.sharpe;

    const cards = [
      {
        label: '데이터 범위',
        value: `${appData.build.year_min}-${appData.build.year_max}`,
        sub: '5도시 x 5섹터 x 18년'
      },
      {
        label: '원천 레코드',
        value: formatInteger(appData.build.record_count),
        sub: 'MSCI + WRC 통합'
      },
      {
        label: '논문 샤프 개선',
        value: `+${sharpeDelta.toFixed(2)}`,
        sub: '6.07 vs 4.33'
      },
      {
        label: '무위험수익률 가정',
        value: `${thesis.performance.rf_assumption.toFixed(1)}%`,
        sub: '표 4-1/4-2 기준'
      }
    ];

    el.evidenceMetrics.innerHTML = cards
      .map(
        (card) =>
          `<article class="metric-card"><p class="metric-label">${card.label}</p><p class="metric-value">${card.value}</p><p class="meta-note">${card.sub}</p></article>`
      )
      .join('');
  }

  function renderAllocationLists() {
    const cityMax = Math.max(...thesis.cityTotals.map((row) => row.weight));
    el.cityAllocationList.innerHTML = thesis.cityTotals
      .map((row) => {
        const width = Math.max(6, (row.weight / cityMax) * 100);
        return `<article class="allocation-item">
          <div class="row">
            <strong>${cityLabel(row.city)}</strong>
            <span>${row.weight.toFixed(2)}%</span>
          </div>
          <div class="bar" style="width:${width}%;"></div>
        </article>`;
      })
      .join('');

    const sectorMax = Math.max(...thesis.sectorTotals.map((row) => row.weight));
    el.sectorAllocationList.innerHTML = thesis.sectorTotals
      .map((row) => {
        const width = Math.max(6, (row.weight / sectorMax) * 100);
        return `<article class="allocation-item">
          <div class="row">
            <strong>${sectorLabel(row.sector)}</strong>
            <span>${row.weight.toFixed(2)}%</span>
          </div>
          <div class="bar" style="width:${width}%;"></div>
        </article>`;
      })
      .join('');
  }

  function renderPerformanceCards() {
    const model = thesis.performance.model;
    const benchmark = thesis.performance.equal_weight;

    const cards = [
      {
        title: '연 수익률',
        model: `${model.return_pct.toFixed(2)}%`,
        benchmark: `${benchmark.return_pct.toFixed(2)}%`,
        delta: `${(model.return_pct - benchmark.return_pct).toFixed(2)}%p`
      },
      {
        title: '연 변동성',
        model: `${model.volatility_pct.toFixed(2)}%`,
        benchmark: `${benchmark.volatility_pct.toFixed(2)}%`,
        delta: `${(model.volatility_pct - benchmark.volatility_pct).toFixed(2)}%p`
      },
      {
        title: '샤프 지수',
        model: model.sharpe.toFixed(2),
        benchmark: benchmark.sharpe.toFixed(2),
        delta: `${(model.sharpe - benchmark.sharpe).toFixed(2)}`
      }
    ];

    el.performanceCards.innerHTML = cards
      .map(
        (card) => `<article class="compare-card">
          <h3>${card.title}</h3>
          <p class="compare-value">${card.model}</p>
          <p class="compare-sub">균등: ${card.benchmark}</p>
          <p class="compare-sub">차이: ${card.delta}</p>
        </article>`
      )
      .join('');
  }

  function renderValidationTable() {
    const rows = thesis.timeSplitValidation;

    const header = `
      <thead>
        <tr>
          <th>기간</th>
          <th>훈련</th>
          <th>테스트</th>
          <th>예측 수익률</th>
          <th>실제 수익률</th>
          <th>예측 샤프</th>
          <th>실제 샤프</th>
        </tr>
      </thead>`;

    const body = rows
      .map(
        (row) => `<tr>
          <td>${row.period}</td>
          <td>${row.train}</td>
          <td>${row.test}</td>
          <td>${row.predicted.return_pct.toFixed(2)}%</td>
          <td>${row.actual.return_pct.toFixed(2)}%</td>
          <td>${row.predicted.sharpe.toFixed(2)}</td>
          <td>${row.actual.sharpe.toFixed(2)}</td>
        </tr>`
      )
      .join('');

    el.validationTable.innerHTML = `${header}<tbody>${body}</tbody>`;
  }

  function getFilteredRecords() {
    const output = records.filter((record) => {
      if (state.filters.city !== 'ALL' && record.city !== state.filters.city) return false;
      if (state.filters.sector !== 'ALL' && record.sector !== state.filters.sector) return false;
      if (record.year < state.filters.startYear || record.year > state.filters.endYear) return false;
      if (!state.isPaid && record.year < freeYearStart) return false;
      return true;
    });

    return output;
  }

  function renderExplorer() {
    const filtered = getFilteredRecords();

    const returns = filtered
      .map((record) => record.return_rate)
      .filter((value) => Number.isFinite(value));

    const averageReturn = returns.length ? average(returns) : 0;
    const volatility = returns.length ? sampleStd(returns) : 0;

    el.explorerCount.textContent = formatInteger(filtered.length);
    el.explorerAvgReturn.textContent = `${(averageReturn * 100).toFixed(2)}%`;
    el.explorerAvgVol.textContent = `${(volatility * 100).toFixed(2)}%`;

    renderTrendChart(filtered);
    renderExplorerTable(filtered);
  }

  function renderTrendChart(filtered) {
    if (!filtered.length) {
      el.explorerTrend.innerHTML = '<p class="meta-note">표시할 데이터가 없습니다.</p>';
      return;
    }

    const grouped = groupBy(filtered, (record) => record.year);
    const points = Object.keys(grouped)
      .map((year) => {
        const y = Number(year);
        const values = grouped[year]
          .map((record) => record.return_rate)
          .filter((value) => Number.isFinite(value));
        return {
          year: y,
          value: values.length ? average(values) * 100 : 0
        };
      })
      .sort((a, b) => a.year - b.year);

    const width = 900;
    const height = 210;
    const paddingX = 52;
    const paddingY = 24;

    const minX = points[0].year;
    const maxX = points[points.length - 1].year;

    const allY = points.map((point) => point.value);
    const minY = Math.min(...allY);
    const maxY = Math.max(...allY);
    const yRange = maxY - minY || 1;

    const coordinates = points.map((point) => {
      const xRatio = maxX === minX ? 0 : (point.year - minX) / (maxX - minX);
      const yRatio = (point.value - minY) / yRange;
      const x = paddingX + xRatio * (width - paddingX * 2);
      const y = height - paddingY - yRatio * (height - paddingY * 2);
      return { x, y, year: point.year, value: point.value };
    });

    const path = coordinates
      .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)},${point.y.toFixed(2)}`)
      .join(' ');

    const gridLines = [0, 0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const y = height - paddingY - ratio * (height - paddingY * 2);
        const value = minY + ratio * yRange;
        return `<g>
          <line x1="${paddingX}" y1="${y}" x2="${width - paddingX}" y2="${y}" stroke="rgba(16,33,30,0.1)" stroke-width="1" />
          <text x="8" y="${y + 4}" font-size="10" fill="#4d5f5b">${value.toFixed(2)}%</text>
        </g>`;
      })
      .join('');

    const labels = coordinates
      .filter((point, index) => index === 0 || index === coordinates.length - 1 || index % 3 === 0)
      .map(
        (point) =>
          `<text x="${point.x}" y="${height - 6}" text-anchor="middle" font-size="10" fill="#4d5f5b">${point.year}</text>`
      )
      .join('');

    const dots = coordinates
      .map(
        (point) =>
          `<circle cx="${point.x}" cy="${point.y}" r="3.4" fill="#ef8354"><title>${point.year}: ${point.value.toFixed(2)}%</title></circle>`
      )
      .join('');

    el.explorerTrend.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="연도별 평균 수익률 추이">
        ${gridLines}
        <path d="${path}" fill="none" stroke="#2a9d8f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        ${dots}
        ${labels}
      </svg>`;
  }

  function renderExplorerTable(filtered) {
    const freeColumns = featurePolicy.free.columns;
    const premiumColumns = ['cppi', 'cpri', 'vacancy_rate', 'rent_usd_sqft', 'transaction_billion'];

    const rowsLimit = state.isPaid ? 320 : featurePolicy.free.maxRows;
    const visibleRows = filtered.slice(0, rowsLimit);

    const headerColumns = state.isPaid ? freeColumns.concat(premiumColumns) : freeColumns.concat(premiumColumns);

    const head = `<thead><tr>${headerColumns
      .map((column) => `<th>${columnLabel(column)}</th>`)
      .join('')}</tr></thead>`;

    const bodyRows = visibleRows
      .map((record) => {
        const cells = headerColumns
          .map((column) => {
            const value = record[column];
            const isPremiumColumn = premiumColumns.includes(column);
            if (isPremiumColumn && !state.isPaid) {
              return '<td class="locked-cell">premium</td>';
            }
            return `<td>${formatRecordValue(column, value, record)}</td>`;
          })
          .join('');
        return `<tr>${cells}</tr>`;
      })
      .join('');

    const footer =
      !state.isPaid && filtered.length > rowsLimit
        ? `<tfoot><tr><td colspan="${headerColumns.length}">Free 플랜은 ${rowsLimit}행만 표시됩니다. <span class="badge-lock">Pro</span></td></tr></tfoot>`
        : '';

    el.explorerTable.innerHTML = `${head}<tbody>${bodyRows}</tbody>${footer}`;
  }

  function runAndRenderSimulation() {
    const trainRecords = records.filter(
      (record) =>
        record.year >= state.simulation.trainStart && record.year <= state.simulation.trainEnd
    );

    const weights = buildWeights(state.simulation.strategy, trainRecords);
    const stats = calculatePortfolioStats(weights, trainRecords, {
      budget: state.simulation.budget,
      horizon: state.simulation.horizon,
      shockPct: state.isPaid ? state.simulation.shockPct : 0,
      runs: state.simulation.runs
    });

    renderSimulationMetrics(stats);
    renderAllocationTable(weights, stats.comboMeans);
  }

  function buildWeights(strategy, trainRecords) {
    const combos = thesis.citySectorWeights.map((item) => ({
      city: item.city,
      sector: item.sector,
      key: `${item.city}::${item.sector}`
    }));

    if (strategy === 'thesis') {
      const raw = thesis.citySectorWeights.map((item) => ({
        city: item.city,
        sector: item.sector,
        key: `${item.city}::${item.sector}`,
        weight: item.weight
      }));

      const total = raw.reduce((sum, item) => sum + item.weight, 0);
      return raw.map((item) => ({
        ...item,
        weight: total ? item.weight / total : 0
      }));
    }

    if (strategy === 'equal') {
      const equalWeight = 1 / combos.length;
      return combos.map((combo) => ({ ...combo, weight: equalWeight }));
    }

    const grouped = groupBy(trainRecords, (record) => `${record.city}::${record.sector}`);
    const inverseVols = combos.map((combo) => {
      const series = (grouped[combo.key] || [])
        .map((record) => record.return_rate)
        .filter((value) => Number.isFinite(value));
      const vol = sampleStd(series);
      const effectiveVol = vol > 0 ? vol : 0.0001;
      return {
        ...combo,
        inverseVol: 1 / effectiveVol
      };
    });

    const total = inverseVols.reduce((sum, item) => sum + item.inverseVol, 0);

    return inverseVols.map((item) => ({
      city: item.city,
      sector: item.sector,
      key: item.key,
      weight: total ? item.inverseVol / total : 0
    }));
  }

  function calculatePortfolioStats(weights, trainRecords, options) {
    const groupedByCombo = groupBy(trainRecords, (record) => `${record.city}::${record.sector}`);

    const years = Array.from(new Set(trainRecords.map((record) => record.year))).sort((a, b) => a - b);

    const comboSeries = new Map();
    const comboMeans = new Map();

    weights.forEach((weightRow) => {
      const rows = groupedByCombo[weightRow.key] || [];
      const values = rows
        .map((record) => record.return_rate)
        .filter((value) => Number.isFinite(value));
      comboMeans.set(weightRow.key, values.length ? average(values) : 0);

      const byYear = {};
      rows.forEach((row) => {
        byYear[row.year] = row.return_rate;
      });

      const sequence = years
        .map((year) => byYear[year])
        .map((value) => (Number.isFinite(value) ? value : comboMeans.get(weightRow.key)));

      comboSeries.set(weightRow.key, sequence);
    });

    let expectedReturn = 0;
    weights.forEach((row) => {
      expectedReturn += row.weight * (comboMeans.get(row.key) || 0);
    });

    const covariance = buildCovarianceMatrix(weights, comboSeries);
    const annualVariance = quadraticForm(weights, covariance);
    const annualVol = Math.sqrt(Math.max(0, annualVariance));

    const shock = options.shockPct / 100;
    const shockedReturn = expectedReturn + shock;
    const sharpe = annualVol > 0 ? (shockedReturn - RETURN_RF) / annualVol : 0;

    const simulations = [];
    const runCount = Math.max(100, options.runs);
    for (let run = 0; run < runCount; run += 1) {
      let value = options.budget;
      for (let yearIndex = 0; yearIndex < options.horizon; yearIndex += 1) {
        const sampledReturn = randomNormal(shockedReturn, annualVol);
        value *= 1 + Math.max(sampledReturn, -0.95);
      }
      simulations.push(value);
    }

    simulations.sort((a, b) => a - b);

    return {
      annualReturn: shockedReturn,
      annualVolatility: annualVol,
      sharpe,
      expectedFinal: options.budget * Math.pow(1 + shockedReturn, options.horizon),
      p5: percentile(simulations, 0.05),
      p50: percentile(simulations, 0.5),
      p95: percentile(simulations, 0.95),
      comboMeans
    };
  }

  function buildCovarianceMatrix(weights, comboSeries) {
    const matrix = [];
    for (let i = 0; i < weights.length; i += 1) {
      matrix[i] = [];
      for (let j = 0; j < weights.length; j += 1) {
        const seriesA = comboSeries.get(weights[i].key) || [];
        const seriesB = comboSeries.get(weights[j].key) || [];
        matrix[i][j] = covariance(seriesA, seriesB);
      }
    }
    return matrix;
  }

  function quadraticForm(weights, covarianceMatrix) {
    let total = 0;
    for (let i = 0; i < weights.length; i += 1) {
      for (let j = 0; j < weights.length; j += 1) {
        total += weights[i].weight * covarianceMatrix[i][j] * weights[j].weight;
      }
    }
    return total;
  }

  function renderSimulationMetrics(stats) {
    const cards = [
      {
        label: '예상 연 수익률',
        value: `${(stats.annualReturn * 100).toFixed(2)}%`,
        sub: '학습 기간 평균 기준'
      },
      {
        label: '예상 연 변동성',
        value: `${(stats.annualVolatility * 100).toFixed(2)}%`,
        sub: '공분산 기반 계산'
      },
      {
        label: '샤프 지수',
        value: stats.sharpe.toFixed(2),
        sub: `Rf ${thesis.performance.rf_assumption.toFixed(1)}%`
      },
      {
        label: `${state.simulation.horizon}년 후 기대가치`,
        value: formatCurrency(stats.expectedFinal),
        sub: `초기 ${formatCurrency(state.simulation.budget)}`
      },
      {
        label: 'P5',
        value: formatCurrency(stats.p5),
        sub: '하위 5% 시나리오'
      },
      {
        label: '중앙값(P50)',
        value: formatCurrency(stats.p50),
        sub: '중위 시나리오'
      },
      {
        label: 'P95',
        value: formatCurrency(stats.p95),
        sub: '상위 5% 시나리오'
      },
      {
        label: '전략',
        value: strategyLabel(state.simulation.strategy),
        sub: `${state.simulation.trainStart}-${state.simulation.trainEnd} 학습`
      }
    ];

    el.simMetrics.innerHTML = cards
      .map(
        (card) =>
          `<article class="metric-card"><p class="metric-label">${card.label}</p><p class="metric-value">${card.value}</p><p class="meta-note">${card.sub}</p></article>`
      )
      .join('');
  }

  function renderAllocationTable(weights, comboMeans) {
    const rows = weights
      .map((row) => {
        const mean = comboMeans.get(row.key) || 0;
        return {
          ...row,
          mean,
          amount: state.simulation.budget * row.weight
        };
      })
      .sort((a, b) => b.weight - a.weight);

    const visibleRows = state.isPaid ? rows : rows.slice(0, 5);

    const header = `<thead><tr>
      <th>City</th>
      <th>Sector</th>
      <th>Weight</th>
      <th>Amount (KRW)</th>
      <th>Mean Return</th>
    </tr></thead>`;

    const body = visibleRows
      .map(
        (row) => `<tr>
          <td>${cityLabel(row.city)}</td>
          <td>${sectorLabel(row.sector)}</td>
          <td>${(row.weight * 100).toFixed(2)}%</td>
          <td>${formatCurrency(row.amount)}</td>
          <td>${(row.mean * 100).toFixed(2)}%</td>
        </tr>`
      )
      .join('');

    const footer =
      !state.isPaid
        ? `<tfoot><tr><td colspan="5">나머지 20개 배분은 Pro에서 열람 가능합니다. <span class="badge-lock">Pro</span></td></tr></tfoot>`
        : '';

    el.simAllocationTable.innerHTML = `${header}<tbody>${body}</tbody>${footer}`;
    el.simAllocationNote.textContent = state.isPaid
      ? '전체 25개 조합 공개'
      : '상위 5개 조합만 공개';
  }

  function exportExplorerCsv() {
    const filtered = getFilteredRecords();
    const columns = featurePolicy.free.columns.concat([
      'cppi',
      'cpri',
      'vacancy_rate',
      'rent_usd_sqft',
      'transaction_billion'
    ]);

    const header = columns.map(columnLabel).join(',');
    const lines = filtered.map((record) =>
      columns
        .map((column) => csvSafe(formatRecordValue(column, record[column], record, true)))
        .join(',')
    );

    const csv = ['\ufeff' + header].concat(lines).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `gcp-explorer-${Date.now()}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(url);
    showToast('CSV를 다운로드했습니다.');
  }

  function openPaywall(contextText) {
    el.paywallContext.textContent = contextText;
    el.modalBackdrop.classList.remove('hidden');
    el.paywallModal.classList.remove('hidden');
  }

  function closePaywall() {
    el.modalBackdrop.classList.add('hidden');
    el.paywallModal.classList.add('hidden');
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.classList.remove('hidden');
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 1800);
  }

  function cityLabel(cityCode) {
    return cityMeta[cityCode]?.label_ko || cityCode;
  }

  function sectorLabel(sectorCode) {
    return sectorMeta[sectorCode]?.label_ko || sectorCode;
  }

  function strategyLabel(strategy) {
    if (strategy === 'thesis') return '논문 Heaton';
    if (strategy === 'equal') return '균등 배분';
    return '저변동 가중';
  }

  function columnLabel(column) {
    const labels = {
      year: '연도',
      city: '도시',
      sector: '섹터',
      return_rate: '수익률(%)',
      gdp_million_usd: 'GDP($m)',
      cpi_index: 'CPI',
      policy_rate: '기준금리(%)',
      cppi: 'CPPI',
      cpri: 'CPRI',
      vacancy_rate: '공실률',
      rent_usd_sqft: '임대료($/sqft)',
      transaction_billion: '거래금액($b)'
    };
    return labels[column] || column;
  }

  function formatRecordValue(column, value, record, plainOutput) {
    if (column === 'city') return cityLabel(record.city);
    if (column === 'sector') return sectorLabel(record.sector);
    if (column === 'year') return String(record.year);

    if (!Number.isFinite(value)) {
      return plainOutput ? '' : '-';
    }

    if (column === 'return_rate') {
      return plainOutput ? `${(value * 100).toFixed(2)}` : `${(value * 100).toFixed(2)}%`;
    }

    if (column === 'policy_rate' || column === 'vacancy_rate') {
      return value.toFixed(2);
    }

    if (Math.abs(value) >= 1000) {
      return formatInteger(value);
    }

    return value.toFixed(3);
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat('ko-KR', {
      style: 'currency',
      currency: 'KRW',
      maximumFractionDigits: 0
    }).format(value);
  }

  function formatInteger(value) {
    return new Intl.NumberFormat('ko-KR', {
      maximumFractionDigits: 0
    }).format(value);
  }

  function csvSafe(raw) {
    const text = String(raw ?? '');
    if (text.includes(',') || text.includes('"') || text.includes('\n')) {
      return `"${text.replaceAll('"', '""')}"`;
    }
    return text;
  }

  function makeYearList(min, max) {
    const years = [];
    for (let year = min; year <= max; year += 1) {
      years.push(year);
    }
    return years;
  }

  function average(values) {
    if (!values.length) return 0;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  function sampleStd(values) {
    if (values.length < 2) return 0;
    const mean = average(values);
    const variance =
      values.reduce((sum, value) => sum + Math.pow(value - mean, 2), 0) /
      (values.length - 1);
    return Math.sqrt(Math.max(variance, 0));
  }

  function covariance(seriesA, seriesB) {
    const length = Math.min(seriesA.length, seriesB.length);
    if (length < 2) return 0;

    const dataA = seriesA.slice(0, length);
    const dataB = seriesB.slice(0, length);

    const meanA = average(dataA);
    const meanB = average(dataB);

    let sum = 0;
    for (let i = 0; i < length; i += 1) {
      sum += (dataA[i] - meanA) * (dataB[i] - meanB);
    }

    return sum / (length - 1);
  }

  function groupBy(list, makeKey) {
    return list.reduce((acc, item) => {
      const key = makeKey(item);
      if (!acc[key]) acc[key] = [];
      acc[key].push(item);
      return acc;
    }, {});
  }

  function randomNormal(mean, std) {
    if (std <= 0) return mean;
    let u = 0;
    let v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    return mean + z * std;
  }

  function percentile(sortedValues, p) {
    if (!sortedValues.length) return 0;
    if (sortedValues.length === 1) return sortedValues[0];

    const index = (sortedValues.length - 1) * p;
    const low = Math.floor(index);
    const high = Math.ceil(index);
    if (low === high) return sortedValues[low];

    const ratio = index - low;
    return sortedValues[low] * (1 - ratio) + sortedValues[high] * ratio;
  }
})();
