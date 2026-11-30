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
  theme: 'light',
  isSimulatedLeak: false,
  leakSimTimer: null,
  simulatedReading: null,
  healthStatus: 'normal',
  refreshTimer: null,
};

// ── DOM References ─────────────────────────────────
const DOM = {
  // Theme toggle (Semana 4 - UI/UX)
  themeToggle: () => document.getElementById('theme-toggle'),

  // Semáforo de salud & alertas de fugas (Semana 4)
  systemHealthBanner: () => document.getElementById('system-health-banner'),
  lightGreen: () => document.getElementById('light-green'),
  lightYellow: () => document.getElementById('light-yellow'),
  lightRed: () => document.getElementById('light-red'),
  healthTag: () => document.getElementById('health-tag'),
  healthDesc: () => document.getElementById('health-description'),
  healthTimestamp: () => document.getElementById('health-timestamp'),
  btnOpenEmergency: () => document.getElementById('btn-open-emergency-modal'),
  btnSimulateLeak: () => document.getElementById('btn-simulate-leak'),

  // Emergency Modal (Semana 4)
  emergencyModal: () => document.getElementById('emergency-modal'),
  emergencyModalClose: () => document.getElementById('emergency-modal-close'),
  btnAckEmergency: () => document.getElementById('btn-ack-emergency'),
  emergencyIncidentType: () => document.getElementById('emergency-incident-type'),
  emergencyDiagnosticMsg: () => document.getElementById('emergency-diagnostic-msg'),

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
    if (json.firebaseConnected === true || json.source === 'firebase') {
      setConnectionStatus('firebase');
    } else {
      setConnectionStatus('mock');
    }
    hideRetryModal();

    // Aplicar filtro actual
    applyCurrentFilter();

    return data;

  } catch (error) {
    console.error('Error al obtener registros:', error);
    state.error = error.message;
    setConnectionStatus('error');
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

function getChartPalette(theme) {
  const isDark = theme === 'dark';
  return {
    nivel: {
      line: isDark ? '#4d94ff' : '#0052cc',
      fill: isDark ? 'rgba(77, 148, 255, 0.04)' : 'rgba(0, 82, 204, 0.04)',
      fillTop: isDark ? 'rgba(77, 148, 255, 0.22)' : 'rgba(0, 82, 204, 0.18)',
      point: isDark ? '#4d94ff' : '#0052cc',
      pointHover: isDark ? '#75adff' : '#003e99',
    },
    presion: {
      line: isDark ? '#fbbf24' : '#b45309',
      fill: isDark ? 'rgba(251, 191, 36, 0.04)' : 'rgba(180, 83, 9, 0.04)',
      fillTop: isDark ? 'rgba(251, 191, 36, 0.2)' : 'rgba(180, 83, 9, 0.16)',
      point: isDark ? '#fbbf24' : '#b45309',
      pointHover: isDark ? '#fcd34d' : '#92400e',
    },
    caudal: {
      line: isDark ? '#34d399' : '#157f3d',
      fill: isDark ? 'rgba(52, 211, 153, 0.04)' : 'rgba(21, 127, 61, 0.04)',
      fillTop: isDark ? 'rgba(52, 211, 153, 0.2)' : 'rgba(21, 127, 61, 0.16)',
      point: isDark ? '#34d399' : '#157f3d',
      pointHover: isDark ? '#6ee7b7' : '#166534',
    },
    temperatura: {
      line: isDark ? '#f87171' : '#c81e1e',
      fill: isDark ? 'rgba(248, 113, 113, 0.04)' : 'rgba(200, 30, 30, 0.04)',
      fillTop: isDark ? 'rgba(248, 113, 113, 0.2)' : 'rgba(200, 30, 30, 0.16)',
      point: isDark ? '#f87171' : '#c81e1e',
      pointHover: isDark ? '#fca5a5' : '#991b1b',
    },
  };
}

/**
 * Create a gradient fill for chart backgrounds.
 */
function createGradient(ctx, canvas, colorTop, colorBottom) {
  const height = canvas.height || 260;
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, colorTop);
  gradient.addColorStop(1, colorBottom);
  return gradient;
}

/**
 * Build common Chart.js options adapted to current theme.
 */
function getChartOptions(titleText) {
  const isDark = state.theme === 'dark';
  const gridColor = isDark ? '#2c323a' : '#e4e2da';
  const tickColor = isDark ? '#9aa3ad' : '#575e66';
  const tooltipBg = isDark ? '#21262c' : '#14171a';
  const tooltipBorder = isDark ? '#2c323a' : '#14171a';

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
        backgroundColor: tooltipBg,
        titleColor: '#f0f2f4',
        bodyColor: '#d4d1c8',
        borderColor: tooltipBorder,
        borderWidth: 1,
        cornerRadius: 4,
        padding: 10,
        titleFont: { family: "'Space Grotesk', sans-serif", weight: '700', size: 12 },
        bodyFont: { family: "'JetBrains Mono', monospace", size: 12 },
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
          color: gridColor,
          drawBorder: false,
        },
        ticks: {
          color: tickColor,
          font: { family: "'JetBrains Mono', monospace", size: 10 },
          maxRotation: 35,
          maxTicksLimit: 10,
        },
        border: { display: false },
      },
      y: {
        grid: {
          color: gridColor,
          drawBorder: false,
        },
        ticks: {
          color: tickColor,
          font: { family: "'JetBrains Mono', monospace", size: 10 },
          padding: 8,
        },
        border: { display: false },
        beginAtZero: true,
      },
    },
    animation: {
      duration: 500,
      easing: 'easeOutQuart',
    },
    elements: {
      point: {
        radius: 2.5,
        hoverRadius: 5,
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
function createChart(canvasEl, metric, schemeKey, data) {
  const ctx = canvasEl.getContext('2d');
  const palette = getChartPalette(state.theme);
  const colorScheme = palette[schemeKey];
  const gradient = createGradient(ctx, canvasEl, colorScheme.fillTop, colorScheme.fill);

  const labels = data.map(r => formatChartLabel(r.createdAt));
  const values = data.map(r => getFieldValue(r, metric));

  const chart = new Chart(ctx, {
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
        pointHoverBorderColor: state.theme === 'dark' ? '#181c20' : '#ffffff',
        pointHoverBorderWidth: 2,
        borderWidth: 2,
        tension: 0.25,
        fill: true,
      }],
    },
    options: getChartOptions(metric),
  });
  chart._schemeKey = schemeKey;
  return chart;
}

/**
 * Update an existing chart with new data.
 */
function updateChart(chart, metric, schemeKey, data) {
  if (!chart) return;

  const canvas = chart.canvas;
  const ctx = canvas.getContext('2d');
  const palette = getChartPalette(state.theme);
  const colorScheme = palette[schemeKey];
  const gradient = createGradient(ctx, canvas, colorScheme.fillTop, colorScheme.fill);

  chart.data.labels = data.map(r => formatChartLabel(r.createdAt));
  chart.data.datasets[0].data = data.map(r => getFieldValue(r, metric));
  chart.data.datasets[0].borderColor = colorScheme.line;
  chart.data.datasets[0].pointBackgroundColor = colorScheme.point;
  chart.data.datasets[0].pointHoverBackgroundColor = colorScheme.pointHover;
  chart.data.datasets[0].backgroundColor = gradient;
  chart.update('none');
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

  if (nivelCanvas) state.charts.nivel = createChart(nivelCanvas, 'Altura', 'nivel', []);
  if (presionCanvas) state.charts.presion = createChart(presionCanvas, 'Presión', 'presion', []);
  if (caudalCanvas) state.charts.caudal = createChart(caudalCanvas, 'Caudal', 'caudal', []);
  if (temperaturaCanvas) state.charts.temperatura = createChart(temperaturaCanvas, 'Temperatura', 'temperatura', []);

  if (nivelHistCanvas) state.charts.nivelHist = createChart(nivelHistCanvas, 'Altura', 'nivel', []);
  if (presionHistCanvas) state.charts.presionHist = createChart(presionHistCanvas, 'Presión', 'presion', []);
  if (caudalHistCanvas) state.charts.caudalHist = createChart(caudalHistCanvas, 'Caudal', 'caudal', []);
  if (temperaturaHistCanvas) state.charts.temperaturaHist = createChart(temperaturaHistCanvas, 'Temperatura', 'temperatura', []);
}

/**
 * Update dashboard charts with all data (real-time view).
 */
function updateDashboardCharts() {
  updateChart(state.charts.nivel, 'Altura', 'nivel', state.allData);
  updateChart(state.charts.presion, 'Presión', 'presion', state.allData);
  updateChart(state.charts.caudal, 'Caudal', 'caudal', state.allData);
  updateChart(state.charts.temperatura, 'Temperatura', 'temperatura', state.allData);
}

/**
 * Update historical charts with filtered data.
 */
function updateHistoricalCharts() {
  updateChart(state.charts.nivelHist, 'Altura', 'nivel', state.filteredData);
  updateChart(state.charts.presionHist, 'Presión', 'presion', state.filteredData);
  updateChart(state.charts.caudalHist, 'Caudal', 'caudal', state.filteredData);
  updateChart(state.charts.temperaturaHist, 'Temperatura', 'temperatura', state.filteredData);
}


// ── Stats Cards ────────────────────────────────────

function updateStats() {
  const data = state.allData;
  const emptyBanner = document.getElementById('dashboard-empty-state');

  if (data.length === 0 && !state.isSimulatedLeak) {
    if (emptyBanner) emptyBanner.style.display = 'block';
    if (DOM.statNivel()) DOM.statNivel().textContent = '--';
    if (DOM.statPresion()) DOM.statPresion().textContent = '--';
    if (DOM.statCaudal()) DOM.statCaudal().textContent = '--';
    if (DOM.statTemperatura()) DOM.statTemperatura().textContent = '--';
    if (DOM.statExtractor()) DOM.statExtractor().innerHTML = '--';
    if (DOM.statTotal()) DOM.statTotal().textContent = '0';
    if (DOM.statUpdate()) DOM.statUpdate().textContent = '--';
    return;
  }

  if (emptyBanner) emptyBanner.style.display = 'none';

  // Si hay simulación activa, renderizar la lectura simulada sin alterar los datos reales
  const latest = (state.isSimulatedLeak && state.simulatedReading)
    ? state.simulatedReading
    : data[data.length - 1];

  if (DOM.statTotal()) DOM.statTotal().textContent = data.length.toLocaleString('es-MX');
  renderTelemetryDisplay(latest);
}

function renderTelemetryDisplay(record) {
  if (!record) return;

  const alturaVal = Number(record.altura ?? record.nivel ?? 0);
  const presionVal = Number(record.presion ?? 0);
  const caudalVal = Number(record.caudal ?? 0);
  const tempVal = Number(record.temperatura ?? 0);
  const estadoExt = Number(record.estadoExtractor ?? 0);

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

  const updateTime = record.createdAt ? new Date(record.createdAt) : new Date();
  if (DOM.statUpdate()) {
    DOM.statUpdate().textContent = state.isSimulatedLeak
      ? 'SIMULACIÓN EN VIVO'
      : updateTime.toLocaleString('es-MX', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
  }

  // Refrescar componentes visuales (Tanque SVG, Manómetros y Extractor)
  updateTelemetryVisuals(record);

  // Evaluar semáforo de salud general y detección de fugas
  evaluateSystemHealth(record);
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
      tankPill.textContent = 'Crítico';
      tankPill.className = 'status-tag status-tag--danger';
    } else if (percent < 50) {
      tankPill.textContent = 'Reserva baja';
      tankPill.className = 'status-tag status-tag--warn';
    } else {
      tankPill.textContent = 'Óptimo';
      tankPill.className = 'status-tag status-tag--ok';
    }
  }

  // 2. Manómetro Radial de Presión (0 a 140 PSI -> rango angular de -90deg a +90deg)
  const maxPresion = 140;
  const pNorm = Math.min(1, Math.max(0, presion / maxPresion));
  const pAngle = -90 + pNorm * 180;
  const pArcAngle = -135 + pNorm * 180;
  const needlePressure = document.getElementById('gauge-needle-pressure');
  const arcPressure = document.querySelector('#gauge-pressure .gauge-arc');
  const numPressure = document.getElementById('gauge-pressure-num');
  const pillPressure = document.getElementById('pressure-status-pill');

  if (needlePressure) needlePressure.style.transform = `rotate(${pAngle}deg)`;
  if (arcPressure) arcPressure.style.setProperty('--gauge-deg', `${pArcAngle}deg`);
  if (numPressure) numPressure.textContent = presion.toFixed(1);
  if (pillPressure) {
    if (presion > 110) {
      pillPressure.textContent = 'Alta';
      pillPressure.className = 'status-tag status-tag--danger';
    } else if (presion < 30 && percent > 20) {
      pillPressure.textContent = 'Baja';
      pillPressure.className = 'status-tag status-tag--warn';
    } else {
      pillPressure.textContent = 'Normal';
      pillPressure.className = 'status-tag status-tag--ok';
    }
  }

  // 3. Manómetro Radial de Caudal (0 a 30 L/min -> rango angular de -90deg a +90deg)
  const maxCaudal = 30;
  const cNorm = Math.min(1, Math.max(0, caudal / maxCaudal));
  const cAngle = -90 + cNorm * 180;
  const cArcAngle = -135 + cNorm * 180;
  const needleCaudal = document.getElementById('gauge-needle-caudal');
  const arcCaudal = document.querySelector('#gauge-caudal .gauge-arc');
  const numCaudal = document.getElementById('gauge-caudal-num');
  const pillFlow = document.getElementById('flow-status-pill');

  if (needleCaudal) needleCaudal.style.transform = `rotate(${cAngle}deg)`;
  if (arcCaudal) arcCaudal.style.setProperty('--gauge-deg', `${cArcAngle}deg`);
  if (numCaudal) numCaudal.textContent = caudal.toFixed(1);
  if (pillFlow) {
    if (caudal > 25) {
      pillFlow.textContent = 'Exceso';
      pillFlow.className = 'status-tag status-tag--danger';
    } else if (caudal > 0) {
      pillFlow.textContent = 'Activo';
      pillFlow.className = 'status-tag status-tag--accent';
    } else {
      pillFlow.textContent = 'Sin flujo';
      pillFlow.className = 'status-tag status-tag--warn';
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

  if (tempProgressFill) {
    const tempPct = Math.min(100, Math.max(0, Math.round((temp / 45) * 100)));
    tempProgressFill.style.width = `${tempPct}%`;
  }

  if (extractorHint) {
    if (temp >= 28.0) {
      extractorHint.innerHTML = '<span style="color:var(--color-danger);font-weight:700;">Umbral &ge; 28.0 °C superado</span>';
    } else {
      extractorHint.textContent = 'Disparo: >= 28.0 °C';
    }
  }

  if (extractor === 1) {
    if (fanFrame) fanFrame.classList.add('fan-active');
    if (fanRotor) fanRotor.classList.add('fan-spinning-fast');
    if (ledPulse) ledPulse.classList.add('led-pulse-active');
    if (airflowInd) airflowInd.classList.add('airflow-active');
    if (extractorText) extractorText.innerHTML = '<span class="badge-online">ENCENDIDO</span>';
    if (extractorPill) {
      extractorPill.textContent = 'Activo';
      extractorPill.className = 'status-tag status-tag--ok';
    }
  } else {
    if (fanFrame) fanFrame.classList.remove('fan-active');
    if (fanRotor) fanRotor.classList.remove('fan-spinning-fast');
    if (ledPulse) ledPulse.classList.remove('led-pulse-active');
    if (airflowInd) airflowInd.classList.remove('airflow-active');
    if (extractorText) extractorText.textContent = 'APAGADO';
    if (extractorPill) {
      extractorPill.textContent = 'En espera';
      extractorPill.className = 'status-tag';
    }
  }
}

// ── Gestión de Temas (Modo Claro / Modo Oscuro — Semana 4) ──

function initTheme() {
  const savedTheme = localStorage.getItem('aquamonitor_theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = savedTheme || (prefersDark ? 'dark' : 'light');

  applyTheme(theme);
}

function toggleTheme() {
  const newTheme = state.theme === 'dark' ? 'light' : 'dark';
  applyTheme(newTheme);
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('aquamonitor_theme', theme);

  const toggleBtn = DOM.themeToggle();
  if (toggleBtn) {
    toggleBtn.setAttribute('title', theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
  }

  updateChartsTheme(theme);
}

function updateChartsTheme(theme) {
  const isDark = theme === 'dark';
  const gridColor = isDark ? '#2c323a' : '#e4e2da';
  const tickColor = isDark ? '#9aa3ad' : '#575e66';
  const tooltipBg = isDark ? '#21262c' : '#14171a';
  const tooltipBorder = isDark ? '#2c323a' : '#14171a';
  const palette = getChartPalette(theme);

  Object.values(state.charts).forEach(chart => {
    if (!chart || !chart.options) return;

    if (chart.options.scales?.x) {
      chart.options.scales.x.grid.color = gridColor;
      chart.options.scales.x.ticks.color = tickColor;
    }
    if (chart.options.scales?.y) {
      chart.options.scales.y.grid.color = gridColor;
      chart.options.scales.y.ticks.color = tickColor;
    }
    if (chart.options.plugins?.tooltip) {
      chart.options.plugins.tooltip.backgroundColor = tooltipBg;
      chart.options.plugins.tooltip.borderColor = tooltipBorder;
    }

    const scheme = palette[chart._schemeKey];
    if (scheme && chart.data.datasets[0]) {
      const ds = chart.data.datasets[0];
      const ctx = chart.canvas.getContext('2d');
      ds.borderColor = scheme.line;
      ds.pointBackgroundColor = scheme.point;
      ds.pointHoverBackgroundColor = scheme.pointHover;
      ds.pointHoverBorderColor = isDark ? '#181c20' : '#ffffff';
      ds.backgroundColor = createGradient(ctx, chart.canvas, scheme.fillTop, scheme.fill);
    }

    chart.update();
  });
}

// ── Semáforo de Salud del Sistema y Detección de Fugas (Semana 4) ──

function evaluateSystemHealth(latest) {
  if (!latest) return;

  const altura = Number(latest.altura ?? latest.nivel ?? 0);
  const presion = Number(latest.presion ?? 0);
  const caudal = Number(latest.caudal ?? 0);
  const temp = Number(latest.temperatura ?? 0);
  const percent = Math.min(100, Math.max(0, Math.round((altura / 100) * 100)));

  const banner = DOM.systemHealthBanner();
  const lightG = DOM.lightGreen();
  const lightY = DOM.lightYellow();
  const lightR = DOM.lightRed();
  const tag = DOM.healthTag();
  const desc = DOM.healthDesc();
  const time = DOM.healthTimestamp();

  if (!banner) return;

  const isLeakDetected = state.isSimulatedLeak || (percent >= 50 && presion < 25 && caudal > 18);

  let status = 'normal';
  let messageTag = 'Operación normal';
  let messageDesc = 'Parámetros de nivel, presión y caudal en rango nominal. Sin anomalías registradas.';

  if (isLeakDetected) {
    status = 'emergency';
    messageTag = 'Alerta: Posible fuga en red';
    messageDesc = `Tanque al ${percent}% con caída de presión (${presion.toFixed(1)} PSI) y caudal en ${caudal.toFixed(1)} L/min.`;
  } else if (percent < 20 || presion > 120) {
    status = 'emergency';
    messageTag = percent < 20 ? 'Alerta: Nivel crítico' : 'Alerta: Sobrepresión en red';
    messageDesc = percent < 20
      ? `Reserva en ${percent}%. Menos de 1,000 L disponibles.`
      : `Presión en ${presion.toFixed(1)} PSI supera el límite operativo.`;
  } else if (percent < 45 || presion < 35 || temp > 28) {
    status = 'warning';
    messageTag = 'Precaución: Parámetros en observación';
    const reasons = [];
    if (percent < 45) reasons.push(`reserva al ${percent}%`);
    if (presion < 35) reasons.push(`presión baja (${presion.toFixed(1)} PSI)`);
    if (temp > 28) reasons.push(`cabina a ${temp.toFixed(1)} °C`);
    messageDesc = 'Revisar: ' + reasons.join(', ') + '.';
  }

  state.healthStatus = status;

  banner.className = `health-strip health-strip--${status}`;

  if (lightG) lightG.classList.toggle('active', status === 'normal');
  if (lightY) lightY.classList.toggle('active', status === 'warning');
  if (lightR) lightR.classList.toggle('active', status === 'emergency');

  if (tag) tag.textContent = messageTag;
  if (desc) desc.textContent = messageDesc;
  if (time) time.textContent = new Date().toLocaleTimeString('es-MX', { hour12: false });

  const diagEl = DOM.emergencyDiagnosticMsg();
  const typeEl = DOM.emergencyIncidentType();
  if (diagEl) {
    diagEl.innerHTML = isLeakDetected
      ? `Tanque con <strong>${(percent * 50).toLocaleString('es-MX')} L (${percent}%)</strong>, presión caída a <strong>${presion.toFixed(1)} PSI</strong> y caudal de <strong>${caudal.toFixed(1)} L/min</strong>. Patrón compatible con rotura o fuga abierta en línea matriz.`
      : `Lectura actual: nivel <strong>${percent}%</strong>, presión <strong>${presion.toFixed(1)} PSI</strong>, caudal <strong>${caudal.toFixed(1)} L/min</strong> y cabina a <strong>${temp.toFixed(1)} °C</strong>.`;
  }
  if (typeEl) {
    typeEl.textContent = isLeakDetected ? 'ALERTA DE FUGA EN LÍNEA MATRIZ' : 'PROTOCOLO DE CONTINGENCIA HÍDRICA';
  }
}

function openEmergencyModal() {
  const modal = DOM.emergencyModal();
  if (modal) {
    modal.style.display = 'flex';
  }
}

function closeEmergencyModal() {
  const modal = DOM.emergencyModal();
  if (modal) {
    modal.style.display = 'none';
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

function setConnectionStatus(mode) {
  const statusEl = DOM.connectionStatus();
  const textEl = DOM.statusText();
  if (!statusEl) return;

  statusEl.classList.remove('is-firebase', 'is-mock', 'error');

  if (mode === 'firebase' || mode === true) {
    statusEl.classList.add('is-firebase');
    if (textEl) textEl.textContent = 'Firebase conectado';
  } else if (mode === 'mock') {
    statusEl.classList.add('is-mock');
    statusEl.setAttribute('title', 'Sin conexión a Firebase — usando datos locales');
    if (textEl) textEl.textContent = 'Local';
  } else {
    statusEl.classList.add('error');
    if (textEl) textEl.textContent = 'Sin conexión API';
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
      closeEmergencyModal();
    }
  });

  // Selector de Modo Claro / Modo Oscuro (Semana 4 - UI/UX)
  const themeBtn = DOM.themeToggle();
  if (themeBtn) {
    themeBtn.addEventListener('click', toggleTheme);
  }

  // Modal de Protocolos de Emergencia & Alertas (Semana 4)
  const btnEmergency = DOM.btnOpenEmergency();
  if (btnEmergency) {
    btnEmergency.addEventListener('click', openEmergencyModal);
  }

  const closeEmergencyBtn = DOM.emergencyModalClose();
  if (closeEmergencyBtn) {
    closeEmergencyBtn.addEventListener('click', closeEmergencyModal);
  }

  const ackEmergencyBtn = DOM.btnAckEmergency();
  if (ackEmergencyBtn) {
    ackEmergencyBtn.addEventListener('click', closeEmergencyModal);
  }

  const emergModal = DOM.emergencyModal();
  if (emergModal) {
    emergModal.addEventListener('click', (e) => {
      if (e.target === emergModal) {
        closeEmergencyModal();
      }
    });
  }

  // Botón interactivo de simulación de fuga (animación visual sin mutar datos reales)
  const btnSimLeak = DOM.btnSimulateLeak();
  if (btnSimLeak) {
    btnSimLeak.addEventListener('click', () => {
      if (state.isSimulatedLeak) {
        stopLeakSimulation();
      } else {
        startLeakSimulation();
      }
    });
  }
}

function startLeakSimulation() {
  stopLeakSimulation();
  state.isSimulatedLeak = true;

  const btn = DOM.btnSimulateLeak();
  if (btn) {
    btn.textContent = 'Restablecer normal';
    btn.classList.add('active');
  }

  const base = state.allData.length > 0
    ? state.allData[state.allData.length - 1]
    : { altura: 74, presion: 65, caudal: 14, temperatura: 23, estadoExtractor: 0 };

  let simAltura = Math.max(55, Number(base.altura ?? base.nivel ?? 74));
  let simPresion = Number(base.presion ?? 65);
  let simCaudal = Number(base.caudal ?? 14);
  const simTemp = Number(base.temperatura ?? 23);

  const stepSimulation = () => {
    // Caída progresiva de presión hacia 14-18 PSI con oscilación realista
    simPresion = simPresion > 18
      ? Math.max(15.5, simPresion - (simPresion - 15.5) * 0.45)
      : 15.5 + (Math.random() - 0.5) * 2.6;

    // Aumento brusco de caudal hacia 26-28.5 L/min
    simCaudal = simCaudal < 25.5
      ? Math.min(27.8, simCaudal + (27.8 - simCaudal) * 0.45)
      : 27.4 + (Math.random() - 0.5) * 1.4;

    // Descenso gradual del nivel del tanque (sin bajar de 20 cm en la demo)
    simAltura = Math.max(20, simAltura - 1.6);

    state.simulatedReading = {
      altura: Number(simAltura.toFixed(2)),
      nivel: Number(simAltura.toFixed(2)),
      presion: Number(simPresion.toFixed(2)),
      caudal: Number(simCaudal.toFixed(2)),
      temperatura: Number((simTemp + 1.2).toFixed(2)),
      estadoExtractor: 1,
      createdAt: new Date().toISOString(),
    };

    renderTelemetryDisplay(state.simulatedReading);
  };

  stepSimulation();
  state.leakSimTimer = setInterval(stepSimulation, 700);
}

function stopLeakSimulation() {
  if (state.leakSimTimer) {
    clearInterval(state.leakSimTimer);
    state.leakSimTimer = null;
  }

  state.isSimulatedLeak = false;
  state.simulatedReading = null;

  const btn = DOM.btnSimulateLeak();
  if (btn) {
    btn.textContent = 'Simular fuga';
    btn.classList.remove('active');
  }

  // Restaurar inmediatamente los datos reales recibidos de Firebase o Local
  updateStats();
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
    // Initialize Theme (Semana 4)
    initTheme();

    // Modo Kiosco (Semana 5)
    initKioskMode();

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


// ── Modo Kiosco / Pantalla Completa (Semana 5 — UI/UX) ───────────────────────
function toggleKioskMode() {
  const isKiosk = document.body.classList.toggle('kiosk-mode');
  const btn = document.getElementById('btn-kiosk');
  if (btn) {
    btn.setAttribute('aria-pressed', isKiosk ? 'true' : 'false');
    btn.title = isKiosk ? 'Salir del modo kiosco (K)' : 'Modo kiosco (K)';
    btn.textContent = isKiosk ? 'x Kiosco' : 'o Kiosco';
  }
  sessionStorage.setItem('kiosk', isKiosk ? '1' : '0');
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => { });
  } else {
    document.exitFullscreen().catch(() => { });
  }
}

function initKioskMode() {
  if (sessionStorage.getItem('kiosk') === '1') {
    document.body.classList.add('kiosk-mode');
  }
  const btn = document.getElementById('btn-kiosk');
  if (btn) btn.addEventListener('click', toggleKioskMode);
  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.key === 'k' || e.key === 'K') toggleKioskMode();
    if (e.key === 'f' || e.key === 'F') toggleFullscreen();
  });
}
