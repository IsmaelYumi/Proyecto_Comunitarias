/* ============================================
   AquaMonitor — Dashboard Application Logic
   ============================================ */

// ── Configuration ──────────────────────────────────
const CONFIG = {
  API_URL: '/api/registros',
  // Preparado para query params cuando el backend lo soporte:
  // API_URL_FILTERED: (date) => `/api/registros?date=${date}`,
  REFRESH_INTERVAL: 30000, // 30 seconds
};

// ── Application State ──────────────────────────────
const state = {
  allData: [],
  filteredData: [],
  currentFilter: 'all',
  isLoading: true,
  error: null,
  charts: {
    nivel: null,
    presion: null,
    caudal: null,
    temperatura: null,
    nivelHist: null,
    presionHist: null,
    caudalHist: null,
    temperaturaHist: null,
  },
  refreshTimer: null,
};

// ── DOM References ─────────────────────────────────
const DOM = {
  // Loading & errors
  loadingOverlay: () => document.getElementById('loading-overlay'),
  errorBanner: () => document.getElementById('error-banner'),
  errorMessage: () => document.getElementById('error-message'),
  errorClose: () => document.getElementById('error-close'),

  // Navigation
  navDashboard: () => document.getElementById('nav-dashboard'),
  navHistorico: () => document.getElementById('nav-historico'),
  viewDashboard: () => document.getElementById('view-dashboard'),
  viewHistorico: () => document.getElementById('view-historico'),

  // Stats
  statNivel: () => document.getElementById('stat-nivel'),
  statPresion: () => document.getElementById('stat-presion'),
  statCaudal: () => document.getElementById('stat-caudal'),
  statTemperatura: () => document.getElementById('stat-temperatura'),
  statExtractor: () => document.getElementById('stat-extractor'),
  statTotal: () => document.getElementById('stat-total'),
  statUpdate: () => document.getElementById('stat-update'),

  // Connection status
  connectionStatus: () => document.getElementById('connection-status'),
  statusText: () => document.querySelector('.status-text'),

  // Charts
  nivelCanvas: () => document.getElementById('nivelChart'),
  presionCanvas: () => document.getElementById('presionChart'),
  caudalCanvas: () => document.getElementById('caudalChart'),
  temperaturaCanvas: () => document.getElementById('temperaturaChart'),
  nivelHistCanvas: () => document.getElementById('nivelHistChart'),
  presionHistCanvas: () => document.getElementById('presionHistChart'),
  caudalHistCanvas: () => document.getElementById('caudalHistChart'),
  temperaturaHistCanvas: () => document.getElementById('temperaturaHistChart'),

  // Filters
  filterBtns: () => document.querySelectorAll('.filter-presets .filter-btn'),
  dateFrom: () => document.getElementById('date-from'),
  dateTo: () => document.getElementById('date-to'),
  filterApply: () => document.getElementById('filter-apply'),
  filterBadgeNivel: () => document.getElementById('filter-badge-nivel'),
  filterBadgePresion: () => document.getElementById('filter-badge-presion'),
  filterBadgeCaudal: () => document.getElementById('filter-badge-caudal'),
  filterBadgeTemperatura: () => document.getElementById('filter-badge-temperatura'),

  // Table
  tableBody: () => document.getElementById('table-body'),
  tableCount: () => document.getElementById('table-count'),
  emptyState: () => document.getElementById('empty-state'),
  tableWrapper: () => document.querySelector('.table-wrapper'),

  // Export
  exportCsv: () => document.getElementById('export-csv'),

  // Retry Modal
  retryModal: () => document.getElementById('retry-modal'),
  modalMessage: () => document.getElementById('modal-message'),
  modalRetry: () => document.getElementById('modal-retry'),
  modalCancel: () => document.getElementById('modal-cancel'),
};


// ── Data Service ───────────────────────────────────

/**
 * Fetch sensor registros from the API.
 * Structure: { ok: boolean, total: number, data: Array<Registro> }
 */
async function fetchRegistros() {
  try {
    const response = await fetch(CONFIG.API_URL);

    if (!response.ok) {
      throw new Error(`Error HTTP ${response.status}: ${response.statusText}`);
    }

    const json = await response.json();

    if (!json.ok) {
      throw new Error('La API respondió con un estado no exitoso.');
    }

    // Extraer y ordenar data cronológicamente (asc) para los gráficos
    const data = (json.data || []).map(normalizeRegistro);
    data.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    state.allData = data;
    state.error = null;
    setConnectionStatus(true);
    hideRetryModal();

    // Aplicar filtro actual
    applyCurrentFilter();

    return data;

  } catch (error) {
    console.error('Error al obtener registros:', error);
    state.error = error.message;
    setConnectionStatus(false);
    hideLoading();
    showRetryModal(error.message || 'No se pudo conectar con la API. Verifica que el servidor esté encendido.');
    return null;
  }
}

/**
 * Normalize a registro object, ensuring createdAt exists.
 * Handles both the new format (createdAt ISO string) and
 * fallback to fechaHora for backward compatibility.
 */
function normalizeRegistro(registro) {
  const altura = Number(registro.altura ?? registro.nivel ?? 0);
  const presion = Number(registro.presion ?? 0);
  const caudal = Number(registro.caudal ?? 0);
  const temperatura = Number(registro.temperatura ?? 0);
  const estadoExtractor = Number(registro.estadoExtractor ?? 0);

  // If createdAt already exists as ISO, use it directly
  if (registro.createdAt) {
    return {
      id: registro.id,
      altura,
      nivel: altura,
      presion,
      caudal,
      temperatura,
      estadoExtractor,
      createdAt: registro.createdAt,
      fechaHora: registro.fechaHora || formatDateTime(registro.createdAt),
    };
  }

  // Fallback: try to parse fechaHora (DD/MM/YYYY, HH:mm:ss format)
  if (registro.fechaHora) {
    const parsed = parseFechaHora(registro.fechaHora);
    return {
      id: registro.id,
      altura,
      nivel: altura,
      presion,
      caudal,
      temperatura,
      estadoExtractor,
      createdAt: parsed ? parsed.toISOString() : new Date().toISOString(),
      fechaHora: registro.fechaHora,
    };
  }

  // Last resort
  return {
    ...registro,
    altura,
    nivel: altura,
    presion,
    caudal,
    temperatura,
    estadoExtractor,
    createdAt: new Date().toISOString(),
    fechaHora: '--',
  };
}

/**
 * Parse a "DD/MM/YYYY, HH:mm:ss" string into a Date object.
 */
function parseFechaHora(str) {
  try {
    const [datePart, timePart] = str.split(', ');
    const [day, month, year] = datePart.split('/');
    const [hour, minute, second] = timePart.split(':');
    return new Date(year, month - 1, day, hour, minute, second);
  } catch {
    return null;
  }
}


// ── Formatting ─────────────────────────────────────

/**
 * Format an ISO date string to a short date/time label for chart axes.
 */
function formatChartLabel(isoString) {
  const d = new Date(isoString);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month} ${hours}:${minutes}`;
}

/**
 * Format an ISO date string to a full readable date/time for tables.
 */
function formatDateTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

/**
 * Format a Date object to YYYY-MM-DD (for date input values).
 */
function toDateInputValue(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}


// ── Filtering ──────────────────────────────────────

/**
 * Apply the current filter and update all UI components.
 */
function applyCurrentFilter() {
  const filter = state.currentFilter;

  if (filter === 'all') {
    state.filteredData = [...state.allData];
  } else if (filter === 'custom') {
    const from = DOM.dateFrom().value;
    const to = DOM.dateTo().value;
    state.filteredData = filterByDateRange(from, to);
  } else {
    state.filteredData = filterByPreset(filter);
  }

  // Update all UI
  updateStats();
  updateDashboardCharts();
  updateHistoricalCharts();
  renderTable();
  updateFilterBadges();
  hideLoading();
}

/**
 * Filter data by a preset time range.
 */
function filterByPreset(preset) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start, end;

  switch (preset) {
    case 'today':
      start = startOfToday;
      end = new Date(startOfToday.getTime() + 86400000); // +1 day
      break;
    case 'yesterday':
      start = new Date(startOfToday.getTime() - 86400000);
      end = startOfToday;
      break;
    case '7days':
      start = new Date(startOfToday.getTime() - 7 * 86400000);
      end = now;
      break;
    case '30days':
      start = new Date(startOfToday.getTime() - 30 * 86400000);
      end = now;
      break;
    default:
      return [...state.allData];
  }

  return state.allData.filter(r => {
    const d = new Date(r.createdAt);
    return d >= start && d < end;
  });
}

/**
 * Filter data by a custom date range.
 * Prepared for future backend query param support:
 *   GET /api/registros?from=YYYY-MM-DD&to=YYYY-MM-DD
 */
function filterByDateRange(fromStr, toStr) {
  if (!fromStr && !toStr) return [...state.allData];

  return state.allData.filter(r => {
    const d = new Date(r.createdAt);
    if (fromStr) {
      const from = new Date(fromStr + 'T00:00:00');
      if (d < from) return false;
    }
    if (toStr) {
      const to = new Date(toStr + 'T23:59:59.999');
      if (d > to) return false;
    }
    return true;
  });
}

function getFilterLabel(filter) {
  const labels = {
    all: 'Todos',
    today: 'Hoy',
    yesterday: 'Ayer',
    '7days': '7 días',
    '30days': '30 días',
    custom: 'Personalizado',
  };
  return labels[filter] || 'Todos';
}


// ── Chart Management ───────────────────────────────

const CHART_COLORS = {
  nivel: {
    line: '#3b82f6',
    fill: 'rgba(59, 130, 246, 0.08)',
    fillTop: 'rgba(59, 130, 246, 0.25)',
    point: '#3b82f6',
    pointHover: '#60a5fa',
  },
  presion: {
    line: '#f59e0b',
    fill: 'rgba(245, 158, 11, 0.08)',
    fillTop: 'rgba(245, 158, 11, 0.25)',
    point: '#f59e0b',
    pointHover: '#fbbf24',
  },
  caudal: {
    line: '#00a896',
    fill: 'rgba(0, 168, 150, 0.08)',
    fillTop: 'rgba(0, 168, 150, 0.25)',
    point: '#00a896',
    pointHover: '#02c39a',
  },
  temperatura: {
    line: '#e74c3c',
    fill: 'rgba(231, 76, 60, 0.08)',
    fillTop: 'rgba(231, 76, 60, 0.25)',
    point: '#e74c3c',
    pointHover: '#ff6b6b',
  },
};

/**
 * Create a gradient fill for chart backgrounds.
 */
function createGradient(ctx, canvas, colorTop, colorBottom) {
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, colorTop);
  gradient.addColorStop(1, colorBottom);
  return gradient;
}

/**
 * Build common Chart.js options for the dark theme.
 */
function getChartOptions(titleText) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        backgroundColor: 'rgba(15, 23, 42, 0.95)',
        titleColor: '#f1f5f9',
        bodyColor: '#94a3b8',
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderWidth: 1,
        cornerRadius: 10,
        padding: 12,
        titleFont: { family: "'Inter', sans-serif", weight: '600', size: 13 },
        bodyFont: { family: "'Inter', sans-serif", size: 12 },
        displayColors: false,
        callbacks: {
          title: (items) => items[0]?.label || '',
          label: (item) => `${titleText}: ${item.formattedValue}`,
        },
      },
    },
    scales: {
      x: {
        grid: {
          color: 'rgba(0, 0, 0, 0.05)',
          drawBorder: false,
        },
        ticks: {
          color: '#64748b',
          font: { family: "'Inter', sans-serif", size: 10 },
          maxRotation: 45,
          maxTicksLimit: 12,
        },
        border: { display: false },
      },
      y: {
        grid: {
          color: 'rgba(0, 0, 0, 0.05)',
          drawBorder: false,
        },
        ticks: {
          color: '#64748b',
          font: { family: "'Inter', sans-serif", size: 11 },
          padding: 8,
        },
        border: { display: false },
        beginAtZero: true,
      },
    },
    animation: {
      duration: 800,
      easing: 'easeInOutQuart',
    },
    elements: {
      point: {
        radius: 3,
        hoverRadius: 6,
        hitRadius: 8,
      },
    },
  };
}

function getFieldValue(r, metric) {
  switch (metric) {
    case 'Nivel':
    case 'Altura':
      return r.altura ?? r.nivel ?? 0;
    case 'Presión':
      return r.presion ?? 0;
    case 'Caudal':
      return r.caudal ?? 0;
    case 'Temperatura':
      return r.temperatura ?? 0;
    default:
      return 0;
  }
}

/**
 * Create a new Chart.js line chart instance.
 */
function createChart(canvasEl, metric, colorScheme, data) {
  const ctx = canvasEl.getContext('2d');
  const gradient = createGradient(ctx, canvasEl, colorScheme.fillTop, colorScheme.fill);

  const labels = data.map(r => formatChartLabel(r.createdAt));
  const values = data.map(r => getFieldValue(r, metric));

  return new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: metric,
        data: values,
        borderColor: colorScheme.line,
        backgroundColor: gradient,
        pointBackgroundColor: colorScheme.point,
        pointBorderColor: 'transparent',
        pointHoverBackgroundColor: colorScheme.pointHover,
        pointHoverBorderColor: '#fff',
        pointHoverBorderWidth: 2,
        borderWidth: 2.5,
        tension: 0.4,
        fill: true,
      }],
    },
    options: getChartOptions(metric),
  });
}

/**
 * Update an existing chart with new data.
 */
function updateChart(chart, metric, colorScheme, data) {
  if (!chart) return;

  const canvas = chart.canvas;
  const ctx = canvas.getContext('2d');
  const gradient = createGradient(ctx, canvas, colorScheme.fillTop, colorScheme.fill);

  chart.data.labels = data.map(r => formatChartLabel(r.createdAt));
  chart.data.datasets[0].data = data.map(r => getFieldValue(r, metric));
  chart.data.datasets[0].backgroundColor = gradient;
  chart.update('none'); // Skip animation on data update for performance
}

/**
 * Initialize all chart instances.
 */
function initCharts() {
  const nivelCanvas = DOM.nivelCanvas();
  const presionCanvas = DOM.presionCanvas();
  const caudalCanvas = DOM.caudalCanvas();
  const temperaturaCanvas = DOM.temperaturaCanvas();

  const nivelHistCanvas = DOM.nivelHistCanvas();
  const presionHistCanvas = DOM.presionHistCanvas();
  const caudalHistCanvas = DOM.caudalHistCanvas();
  const temperaturaHistCanvas = DOM.temperaturaHistCanvas();

  if (nivelCanvas) {
    state.charts.nivel = createChart(nivelCanvas, 'Altura', CHART_COLORS.nivel, []);
  }
  if (presionCanvas) {
    state.charts.presion = createChart(presionCanvas, 'Presión', CHART_COLORS.presion, []);
  }
  if (caudalCanvas) {
    state.charts.caudal = createChart(caudalCanvas, 'Caudal', CHART_COLORS.caudal, []);
  }
  if (temperaturaCanvas) {
    state.charts.temperatura = createChart(temperaturaCanvas, 'Temperatura', CHART_COLORS.temperatura, []);
  }

  if (nivelHistCanvas) {
    state.charts.nivelHist = createChart(nivelHistCanvas, 'Altura', CHART_COLORS.nivel, []);
  }
  if (presionHistCanvas) {
    state.charts.presionHist = createChart(presionHistCanvas, 'Presión', CHART_COLORS.presion, []);
  }
  if (caudalHistCanvas) {
    state.charts.caudalHist = createChart(caudalHistCanvas, 'Caudal', CHART_COLORS.caudal, []);
  }
  if (temperaturaHistCanvas) {
    state.charts.temperaturaHist = createChart(temperaturaHistCanvas, 'Temperatura', CHART_COLORS.temperatura, []);
  }
}

/**
 * Update dashboard charts with all data (real-time view).
 */
function updateDashboardCharts() {
  updateChart(state.charts.nivel, 'Altura', CHART_COLORS.nivel, state.allData);
  updateChart(state.charts.presion, 'Presión', CHART_COLORS.presion, state.allData);
  updateChart(state.charts.caudal, 'Caudal', CHART_COLORS.caudal, state.allData);
  updateChart(state.charts.temperatura, 'Temperatura', CHART_COLORS.temperatura, state.allData);
}

/**
 * Update historical charts with filtered data.
 */
function updateHistoricalCharts() {
  updateChart(state.charts.nivelHist, 'Altura', CHART_COLORS.nivel, state.filteredData);
  updateChart(state.charts.presionHist, 'Presión', CHART_COLORS.presion, state.filteredData);
  updateChart(state.charts.caudalHist, 'Caudal', CHART_COLORS.caudal, state.filteredData);
  updateChart(state.charts.temperaturaHist, 'Temperatura', CHART_COLORS.temperatura, state.filteredData);
}


// ── Stats Cards ────────────────────────────────────

function updateStats() {
  const data = state.allData;

  if (data.length === 0) {
    if (DOM.statNivel()) DOM.statNivel().textContent = '--';
    if (DOM.statPresion()) DOM.statPresion().textContent = '--';
    if (DOM.statCaudal()) DOM.statCaudal().textContent = '--';
    if (DOM.statTemperatura()) DOM.statTemperatura().textContent = '--';
    if (DOM.statExtractor()) DOM.statExtractor().innerHTML = '--';
    if (DOM.statTotal()) DOM.statTotal().textContent = '0';
    if (DOM.statUpdate()) DOM.statUpdate().textContent = '--';
    return;
  }

  // Latest record (data is sorted asc, so last element is newest)
  const latest = data[data.length - 1];

  const alturaVal = Number(latest.altura ?? latest.nivel ?? 0);
  const presionVal = Number(latest.presion ?? 0);
  const caudalVal = Number(latest.caudal ?? 0);
  const tempVal = Number(latest.temperatura ?? 0);
  const estadoExt = Number(latest.estadoExtractor ?? 0);

  if (DOM.statNivel()) DOM.statNivel().textContent = alturaVal.toFixed(2);
  if (DOM.statPresion()) DOM.statPresion().textContent = presionVal.toFixed(2);
  if (DOM.statCaudal()) DOM.statCaudal().textContent = caudalVal.toFixed(2);
  if (DOM.statTemperatura()) DOM.statTemperatura().textContent = tempVal.toFixed(2);

  if (DOM.statExtractor()) {
    const isEncendido = estadoExt === 1;
    DOM.statExtractor().innerHTML = `
      <span class="badge-extractor ${isEncendido ? 'badge-extractor--on' : 'badge-extractor--off'}">
        ${isEncendido ? 'PRENDIDO' : 'APAGADO'}
      </span>
    `;
  }

  if (DOM.statTotal()) DOM.statTotal().textContent = data.length.toLocaleString('es-MX');

  // Format the latest update time
  const updateTime = new Date(latest.createdAt);
  if (DOM.statUpdate()) {
    DOM.statUpdate().textContent = updateTime.toLocaleString('es-MX', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  }

  // Refrescar componentes de telemetría visual dinámica (Semana 2 - UI/UX)
  updateTelemetryVisuals(latest);
}

// ── Telemetría Dinámica Visual (Semana 3 — Tanque SVG, Litros/m³ & Extractor) ──

function updateTelemetryVisuals(latest) {
  if (!latest) return;

  const altura = Number(latest.altura ?? latest.nivel ?? 0);
  const presion = Number(latest.presion ?? 0);
  const caudal = Number(latest.caudal ?? 0);
  const temp = Number(latest.temperatura ?? 0);
  const extractor = Number(latest.estadoExtractor ?? 0);

  // 1. Tanque vertical dinámico SVG (Capacidad nominal calibrada: 100 cm = 5,000 Litros = 5.0 m³)
  const maxAltura = 100;
  const percent = Math.min(100, Math.max(0, Math.round((altura / maxAltura) * 100)));
  const litros = Math.round((percent / 100) * 5000);
  const m3 = ((percent / 100) * 5.0).toFixed(2);
  const disponibleL = Math.max(0, 5000 - litros);
  const autonomiaH = litros > 0 ? (litros / 220).toFixed(1) : '0.0'; // consumo comunitario promedio ~220 L/h

  const waterWrapper = document.getElementById('tank-water-wrapper');
  const levelCursor = document.getElementById('tank-level-cursor');
  const percentEl = document.getElementById('tank-percent-value');
  const volLitrosEl = document.getElementById('tank-vol-litros');
  const volM3El = document.getElementById('tank-vol-m3');
  const heightValEl = document.getElementById('tank-height-val');
  const remainingValEl = document.getElementById('tank-remaining-val');
  const autonomyValEl = document.getElementById('tank-autonomy-val');
  const tankPill = document.getElementById('tank-status-pill');

  if (waterWrapper) waterWrapper.style.height = `${percent}%`;
  if (levelCursor) levelCursor.style.bottom = `${percent}%`;
  if (percentEl) percentEl.textContent = `${percent} %`;
  if (volLitrosEl) volLitrosEl.textContent = `${litros.toLocaleString('es-MX')} L`;
  if (volM3El) volM3El.textContent = `${m3} m³`;
  if (heightValEl) heightValEl.textContent = `${altura.toFixed(1)} cm / ${maxAltura} cm`;
  if (remainingValEl) remainingValEl.textContent = `${disponibleL.toLocaleString('es-MX')} L`;
  if (autonomyValEl) autonomyValEl.textContent = `~${autonomiaH} h`;

  if (tankPill) {
    if (percent < 25) {
      tankPill.textContent = 'Nivel Crítico';
      tankPill.className = 'card-status-pill card-status-pill--danger';
    } else if (percent < 50) {
      tankPill.textContent = 'Reserva Moderada';
      tankPill.className = 'card-status-pill card-status-pill--warn';
    } else {
      tankPill.textContent = 'Nivel Óptimo';
      tankPill.className = 'card-status-pill card-status-pill--optimal';
    }
  }

  // 2. Manómetro Radial de Presión (0 a 140 PSI -> rango angular de -90deg a +90deg)
  const maxPresion = 140;
  const pNorm = Math.min(1, Math.max(0, presion / maxPresion));
  const pAngle = -90 + pNorm * 180;
  const needlePressure = document.getElementById('gauge-needle-pressure');
  const numPressure = document.getElementById('gauge-pressure-num');
  const pillPressure = document.getElementById('pressure-status-pill');

  if (needlePressure) needlePressure.style.transform = `rotate(${pAngle}deg)`;
  if (numPressure) numPressure.textContent = presion.toFixed(1);
  if (pillPressure) {
    if (presion > 110) {
      pillPressure.textContent = 'Alta Presión';
      pillPressure.className = 'card-status-pill card-status-pill--danger';
    } else if (presion < 30 && percent > 20) {
      pillPressure.textContent = 'Baja Presión';
      pillPressure.className = 'card-status-pill card-status-pill--warn';
    } else {
      pillPressure.textContent = 'Presión Normal';
      pillPressure.className = 'card-status-pill card-status-pill--safe';
    }
  }

  // 3. Manómetro Radial de Caudal (0 a 30 L/min -> rango angular de -90deg a +90deg)
  const maxCaudal = 30;
  const cNorm = Math.min(1, Math.max(0, caudal / maxCaudal));
  const cAngle = -90 + cNorm * 180;
  const needleCaudal = document.getElementById('gauge-needle-caudal');
  const numCaudal = document.getElementById('gauge-caudal-num');
  const pillFlow = document.getElementById('flow-status-pill');

  if (needleCaudal) needleCaudal.style.transform = `rotate(${cAngle}deg)`;
  if (numCaudal) numCaudal.textContent = caudal.toFixed(1);
  if (pillFlow) {
    if (caudal > 25) {
      pillFlow.textContent = 'Flujo Excesivo';
      pillFlow.className = 'card-status-pill card-status-pill--danger';
    } else if (caudal > 0) {
      pillFlow.textContent = 'Flujo Normal';
      pillFlow.className = 'card-status-pill card-status-pill--flow';
    } else {
      pillFlow.textContent = 'Sin Suministro';
      pillFlow.className = 'card-status-pill card-status-pill--warn';
    }
  }

  // 4. Extractor Interactivo, Termostato y Sensor de Temperatura (Semana 3)
  const fanFrame = document.getElementById('extractor-turbine-frame');
  const fanRotor = document.getElementById('fan-rotor-blades');
  const ledPulse = document.getElementById('extractor-led-pulse');
  const airflowInd = document.getElementById('airflow-indicator');
  const extractorText = document.getElementById('extractor-state-text');
  const extractorPill = document.getElementById('extractor-status-pill');
  const extractorTemp = document.getElementById('extractor-temp-val');
  const tempProgressFill = document.getElementById('temp-progress-fill');
  const extractorHint = document.getElementById('extractor-hint');

  if (extractorTemp) extractorTemp.textContent = `${temp.toFixed(1)} °C`;

  // Barra de progreso de temperatura ambiental (0 a 45 °C)
  if (tempProgressFill) {
    const tempPct = Math.min(100, Math.max(0, Math.round((temp / 45) * 100)));
    tempProgressFill.style.width = `${tempPct}%`;
  }

  if (extractorHint) {
    if (temp >= 28.0) {
      extractorHint.innerHTML = '<span style="color:var(--accent-danger);font-weight:700;">⚠️ Umbral superado (&gt; 28.0 °C)</span>: Ventilación forzada activa.';
    } else {
      extractorHint.innerHTML = 'Umbral: Dispara automáticamente a partir de <strong>28.0 °C</strong>';
    }
  }

  if (extractor === 1) {
    if (fanFrame) fanFrame.classList.add('fan-active');
    if (fanRotor) fanRotor.classList.add('fan-spinning-fast');
    if (ledPulse) ledPulse.classList.add('led-pulse-active');
    if (airflowInd) airflowInd.classList.add('airflow-active');
    if (extractorText) extractorText.innerHTML = 'Extractor: <span class="badge-online">ACTIVO — EXTRACCIÓN</span>';
    if (extractorPill) {
      extractorPill.textContent = 'Activo (Forzado)';
      extractorPill.className = 'card-status-pill card-status-pill--safe';
    }
  } else {
    if (fanFrame) fanFrame.classList.remove('fan-active');
    if (fanRotor) fanRotor.classList.remove('fan-spinning-fast');
    if (ledPulse) ledPulse.classList.remove('led-pulse-active');
    if (airflowInd) airflowInd.classList.remove('airflow-active');
    if (extractorText) extractorText.innerHTML = 'Extractor: <span style="color:var(--text-muted);font-weight:600;">APAGADO (En reposo)</span>';
    if (extractorPill) {
      extractorPill.textContent = 'En Espera';
      extractorPill.className = 'card-status-pill';
    }
  }
}


// ── Data Table ─────────────────────────────────────

function renderTable() {
  const tbody = DOM.tableBody();
  const emptyState = DOM.emptyState();
  const tableWrapper = DOM.tableWrapper();
  const tableCount = DOM.tableCount();

  if (!tbody) return;

  // Show most recent first in the table
  const data = [...state.filteredData].reverse();

  if (tableCount) {
    tableCount.textContent = `${data.length} registro${data.length !== 1 ? 's' : ''}`;
  }

  if (data.length === 0) {
    tbody.innerHTML = '';
    if (tableWrapper) tableWrapper.style.display = 'none';
    if (emptyState) emptyState.style.display = 'flex';
    return;
  }

  if (tableWrapper) tableWrapper.style.display = 'block';
  if (emptyState) emptyState.style.display = 'none';

  // Build table rows efficiently
  const fragment = document.createDocumentFragment();
  data.forEach((registro, index) => {
    const tr = document.createElement('tr');
    const altura = Number(registro.altura ?? registro.nivel ?? 0);
    const presion = Number(registro.presion ?? 0);
    const caudal = Number(registro.caudal ?? 0);
    const temperatura = Number(registro.temperatura ?? 0);
    const isEncendido = Number(registro.estadoExtractor ?? 0) === 1;

    tr.innerHTML = `
      <td>${index + 1}</td>
      <td>${altura.toFixed(2)}</td>
      <td>${presion.toFixed(2)}</td>
      <td>${caudal.toFixed(2)}</td>
      <td>${temperatura.toFixed(2)} °C</td>
      <td>
        <span class="badge-extractor ${isEncendido ? 'badge-extractor--on' : 'badge-extractor--off'}">
          ${isEncendido ? 'PRENDIDO' : 'APAGADO'}
        </span>
      </td>
      <td>${registro.fechaHora || formatDateTime(registro.createdAt)}</td>
    `;
    fragment.appendChild(tr);
  });

  tbody.innerHTML = '';
  tbody.appendChild(fragment);
}


// ── Filter Badges ──────────────────────────────────

function updateFilterBadges() {
  const label = getFilterLabel(state.currentFilter);
  const badgeNivel = DOM.filterBadgeNivel();
  const badgePresion = DOM.filterBadgePresion();
  const badgeCaudal = DOM.filterBadgeCaudal();
  const badgeTemp = DOM.filterBadgeTemperatura();

  if (badgeNivel) badgeNivel.textContent = label;
  if (badgePresion) badgePresion.textContent = label;
  if (badgeCaudal) badgeCaudal.textContent = label;
  if (badgeTemp) badgeTemp.textContent = label;
}


// ── CSV Export ─────────────────────────────────────

function exportCSV() {
  const data = state.filteredData;
  if (data.length === 0) {
    showError('No hay datos para exportar con el filtro actual.');
    return;
  }

  const headers = ['#', 'Altura', 'Presión', 'Caudal', 'Temperatura', 'Estado Extractor', 'Fecha y Hora', 'ID'];
  const rows = data.map((r, i) => [
    i + 1,
    r.altura ?? r.nivel ?? 0,
    r.presion ?? 0,
    r.caudal ?? 0,
    r.temperatura ?? 0,
    Number(r.estadoExtractor) === 1 ? 'PRENDIDO' : 'APAGADO',
    r.fechaHora || formatDateTime(r.createdAt),
    r.id,
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
  ].join('\n');

  const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `aquamonitor_datos_${toDateInputValue(new Date())}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}


// ── UI State Management ────────────────────────────

function showLoading() {
  const overlay = DOM.loadingOverlay();
  if (overlay) overlay.classList.remove('hidden');
}

function hideLoading() {
  const overlay = DOM.loadingOverlay();
  if (overlay) overlay.classList.add('hidden');
}

function showError(message) {
  const banner = DOM.errorBanner();
  const msgEl = DOM.errorMessage();
  if (banner && msgEl) {
    msgEl.textContent = message;
    banner.style.display = 'flex';
  }
}

function hideError() {
  const banner = DOM.errorBanner();
  if (banner) banner.style.display = 'none';
}

function setConnectionStatus(connected) {
  const statusEl = DOM.connectionStatus();
  const textEl = DOM.statusText();
  if (statusEl) {
    if (connected) {
      statusEl.classList.remove('error');
      if (textEl) textEl.textContent = 'Conectado';
    } else {
      statusEl.classList.add('error');
      if (textEl) textEl.textContent = 'Sin conexión';
    }
  }
}


// ── Retry Modal ─────────────────────────────────────

function showRetryModal(message) {
  const modal = DOM.retryModal();
  const msgEl = DOM.modalMessage();
  if (modal) {
    if (msgEl) msgEl.textContent = message;
    modal.style.display = 'flex';
  }
}

function hideRetryModal() {
  const modal = DOM.retryModal();
  if (modal) modal.style.display = 'none';
}


// ── Navigation ─────────────────────────────────────

function switchView(viewName) {
  // Update nav buttons
  document.querySelectorAll('.nav-link').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  // Update views
  document.querySelectorAll('.view').forEach(view => {
    view.classList.toggle('active', view.id === `view-${viewName}`);
  });

  // If switching to historical, update filtered charts
  if (viewName === 'historico') {
    updateHistoricalCharts();
  }
}


// ── Event Listeners ────────────────────────────────

function setupEventListeners() {
  // Navigation
  DOM.navDashboard().addEventListener('click', () => switchView('dashboard'));
  DOM.navHistorico().addEventListener('click', () => switchView('historico'));

  // Error close
  DOM.errorClose().addEventListener('click', hideError);

  // Filter preset buttons
  DOM.filterBtns().forEach(btn => {
    btn.addEventListener('click', () => {
      // Update active state
      DOM.filterBtns().forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // Clear custom date inputs
      DOM.dateFrom().value = '';
      DOM.dateTo().value = '';

      // Apply filter
      state.currentFilter = btn.dataset.filter;
      applyCurrentFilter();
    });
  });

  // Custom date range
  DOM.filterApply().addEventListener('click', () => {
    const from = DOM.dateFrom().value;
    const to = DOM.dateTo().value;

    if (!from && !to) {
      showError('Selecciona al menos una fecha para filtrar.');
      return;
    }

    // Clear preset active state
    DOM.filterBtns().forEach(b => b.classList.remove('active'));

    state.currentFilter = 'custom';
    applyCurrentFilter();
  });

  // CSV Export
  DOM.exportCsv().addEventListener('click', exportCSV);

  // Retry Modal buttons
  DOM.modalRetry().addEventListener('click', async () => {
    hideRetryModal();
    showLoading();
    await fetchRegistros();
  });

  DOM.modalCancel().addEventListener('click', () => {
    hideRetryModal();
    hideLoading();
    showError('Carga cancelada. Los datos no están disponibles.');
  });

  // Keyboard navigation (optional accessibility)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideError();
      hideRetryModal();
    }
  });
}


// ── Auto Refresh ───────────────────────────────────

function startAutoRefresh() {
  stopAutoRefresh();
  state.refreshTimer = setInterval(async () => {
    await fetchRegistros();
  }, CONFIG.REFRESH_INTERVAL);
}

function stopAutoRefresh() {
  if (state.refreshTimer) {
    clearInterval(state.refreshTimer);
    state.refreshTimer = null;
  }
}


// ── Initialize ─────────────────────────────────────

async function init() {
  try {
    // Initialize charts first (with empty data)
    initCharts();

    // Setup event listeners
    setupEventListeners();

    // Fetch initial data
    showLoading();
    await fetchRegistros();

    // Start auto-refresh
    startAutoRefresh();

  } catch (error) {
    console.error('Error durante la inicialización:', error);
    hideLoading();
    showError('Error al inicializar el dashboard. Verifica que el servidor esté corriendo.');
  }
}

// ── Start Application ──────────────────────────────
document.addEventListener('DOMContentLoaded', init);
