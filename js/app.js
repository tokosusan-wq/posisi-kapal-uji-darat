/*
 * Posisi Kapal — Versi Uji Darat (Tahap 1)
 * Pengendali aplikasi: peta, pengaturan, sesi, GPS, perekam, dan UI.
 */

import {
  distanceMeters,
  formatCoord,
  formatDistanceBoth,
  formatSpeedBoth,
  initialBearingDeg,
  isValidLatLon,
  M_PER_NMI,
  parseNumberLocal,
} from './geo.js';
import {
  buildRoute,
  generateWaypoints,
  reversedRoute,
} from './route.js';
import { FixFilter } from './fix-filter.js';
import { LegEngine } from './engine.js';
import { AudioAlarm } from './audio.js';
import { ReminderController } from './reminders.js';
import { buildSessionReport } from './summary.js';
import * as store from './storage.js';
import {
  exportEventsCsv,
  exportFixesCsv,
  exportGpx,
  exportSessionJson,
} from './export.js';
import {
  renderHistoryList,
  renderSummaryReport,
} from './ui-report.js';

const $ = (id) => document.getElementById(id);
const iso = (ms = Date.now()) => new Date(ms).toISOString();

// Aplikasi Android (WebView) memasang jembatan ini untuk menyimpan ekspor ke
// folder Unduhan dan menahan layar tetap menyala secara native.
function androidShell() {
  return typeof window !== 'undefined' && window.PosisiKapalAndroid
    ? window.PosisiKapalAndroid
    : null;
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtId(value, digits = 1) {
  if (!Number.isFinite(Number(value))) return '—';
  return Number(value).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtDistanceShort(m) {
  if (!Number.isFinite(Number(m))) return '—';
  const v = Number(m);
  if (Math.abs(v) < 1000) return `${Math.round(v)} m`;
  return `${fmtId(v / 1000, 2)} km`;
}

function fmtDistanceBoth(m) {
  if (!Number.isFinite(Number(m))) return '—';
  const v = Number(m);
  return `${fmtDistanceShort(v)} (${fmtId(v / M_PER_NMI, 2)} nmi)`;
}

function fmtSpeedId(kmh) {
  if (!Number.isFinite(Number(kmh))) return '—';
  return `${fmtId(kmh, 1)} km/jam (${fmtId(Number(kmh) / 1.852, 1)} kn)`;
}

function fmtInterval(m) {
  if (!Number.isFinite(Number(m))) return '—';
  const v = Number(m);
  if (v < 1000) return `${fmtId(v, 0)} m`;
  return `${fmtId(v / 1000, 2)} km`;
}

const state = {
  map: null,
  routeGroup: null,
  tileErrorShown: false,
  targetMarkers: new Map(),
  setupStartMarker: null,
  setupEndMarker: null,
  legStartMarker: null,
  legEndMarker: null,
  shipMarker: null,
  accuracyCircle: null,
  lastHeading: null,
  lastLiveFix: null,
  followStartGps: false,
  didCenterOnLive: false,
  mapTouched: false,

  watchId: null,
  watchStarting: false,
  centerOnNextFix: false,
  lastGeo: null,
  lastRawAt: 0,
  lastAcceptedFix: null,
  lastAcceptedAt: 0,
  lastAcceptedHeading: null,
  storageErrorAt: 0,
  toastTimer: null,

  pickMode: null,
  previewDebounce: null,
  previewRoute: null,
  previewWaypoints: [],
  startMeta: null,
  endMeta: null,

  audio: new AudioAlarm(),
  reminders: null,
  filter: new FixFilter(),

  session: null,
  leg: null,
  engine: null,
  phase: 'setup', // setup | running | armed | complete | summary
  plannedLegs: 4,
  settings: null,
  baseRoute: null,
  forwardRoute: null,
  backwardRoute: null,
  arrivalPending: false,
  viewSessionId: null,

  wakeLock: null,
  wakeWanted: true,
};

// ---------------------------------------------------------------------------
// Pesan, panel, dan peta
// ---------------------------------------------------------------------------

function showToast(message, duration = 3200) {
  const el = $('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
}

function setSetupError(message) {
  const el = $('setupError');
  if (!el) return;
  if (!message) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = message;
    el.classList.remove('hidden');
  }
}

function setGpsPill(kind, text) {
  const el = $('gpsPill');
  if (!el) return;
  el.className = `pill${kind ? ` ${kind}` : ''}`;
  el.textContent = text;
}

function setNetPill(online) {
  const el = $('netPill');
  if (!el) return;
  el.className = `pill${online ? ' ok' : ' warn'}`;
  el.textContent = online ? 'Online' : 'Offline';
}

function setSheetCollapsed(collapsed) {
  const sheet = $('sheet');
  if (!sheet) return;
  sheet.classList.toggle('collapsed', collapsed);
  $('btnSheetToggle').textContent = collapsed ? '▴' : '▾';
  $('btnSheetToggle').setAttribute('aria-label', collapsed ? 'Buka panel' : 'Lipat panel');
}

function showPane(name) {
  for (const pane of ['setupPane', 'runPane', 'summaryPane']) {
    $(pane).classList.toggle('hidden', pane !== `${name}Pane`);
  }
  const titles = {
    setup: ['PENGATURAN', 'Rencana uji darat'],
    run: ['PEREKAMAN', 'Uji berjalan'],
    summary: ['HASIL UJI', 'Ringkasan sesi'],
  };
  const [eyebrow, title] = titles[name] || titles.setup;
  $('sheetEyebrow').textContent = eyebrow;
  $('sheetTitle').textContent = title;
  $('sheetBody').scrollTop = 0;
  setSheetCollapsed(false);
}

function initMap() {
  if (!window.L) {
    setSetupError('Pustaka peta Leaflet gagal dimuat. Periksa koneksi internet lalu muat ulang halaman.');
    return;
  }
  state.map = window.L.map('map', {
    zoomControl: false,
    attributionControl: false,
    minZoom: 7,
    maxZoom: 19,
  }).setView([-2.5, 118], 5);

  const tiles = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    crossOrigin: true,
  });
  tiles.on('tileerror', () => {
    if (state.tileErrorShown) return;
    state.tileErrorShown = true;
    showToast('Tile peta OSM gagal dimuat. Garis rute dan posisi tetap ditampilkan.', 4500);
  });
  tiles.addTo(state.map);
  state.routeGroup = window.L.layerGroup().addTo(state.map);
  state.map.on('click', onMapClick);
}

function pinIcon(kind, label) {
  return window.L.divIcon({
    className: kind === 'start' ? 'wp-start-pin' : 'wp-end-pin',
    html: `<div class="wp-pin-bubble">${esc(label)}</div>`,
    iconSize: [62, 38],
    iconAnchor: [31, 34],
  });
}

function targetIcon(label) {
  const short = String(label || '').replace(/^T(?=\d)/, '');
  return window.L.divIcon({
    className: 'wp-target-marker',
    html: `<div class="wp-dot">${esc(short)}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function shipIcon() {
  const svg = `
    <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill="#ffffff" fill-opacity="0.94" stroke="#0f766e" stroke-width="2"/>
      <path d="M20 5.5l8.5 24.5-8.5-5.2-8.5 5.2L20 5.5z" fill="#0b5f74"/>
      <path d="M20 10.5l5.4 15.6-5.4-3.3-5.4 3.3L20 10.5z" fill="#7fe3d4"/>
    </svg>`;
  return window.L.divIcon({
    className: 'ship-marker',
    html: `<div class="ship-glyph">${svg}</div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });
}

function clearRouteGroup() {
  if (state.routeGroup) state.routeGroup.clearLayers();
  state.targetMarkers.clear();
  state.setupStartMarker = null;
  state.setupEndMarker = null;
  state.legStartMarker = null;
  state.legEndMarker = null;
}

function addRouteLines(route) {
  const latlngs = route.vertices.map((p) => [p.lat, p.lon]);
  state.routeGroup.addLayer(
    window.L.polyline(latlngs, {
      color: '#ffffff',
      weight: 8,
      opacity: 0.92,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    }),
  );
  state.routeGroup.addLayer(
    window.L.polyline(latlngs, {
      color: '#0f766e',
      weight: 4.5,
      opacity: 0.95,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    }),
  );
}

function addTargetMarkers(waypoints) {
  for (const w of waypoints || []) {
    if (w.isStart || w.isEnd) continue;
    const marker = window.L.marker([w.lat, w.lon], {
      icon: targetIcon(w.label),
      interactive: false,
      keyboard: false,
      zIndexOffset: 300,
    });
    marker.addTo(state.routeGroup);
    state.targetMarkers.set(w.id, marker);
  }
}

function addEndpointPin(which, point, label, draggable) {
  const marker = window.L.marker([point.lat, point.lon], {
    icon: pinIcon(which, label),
    draggable,
    keyboard: false,
    zIndexOffset: 500,
  });
  marker.addTo(state.routeGroup);
  if (draggable) {
    marker.on('dragend', () => {
      const ll = marker.getLatLng();
      setCoordFields(which, { lat: ll.lat, lon: ll.lng });
      if (which === 'start') {
        state.startMeta = { source: 'peta' };
        if (state.followStartGps) {
          state.followStartGps = false;
          updateStartFollowHint();
        }
      } else {
        state.endMeta = { source: 'peta' };
      }
      updateSetupPreview({ fit: false });
    });
  }
  return marker;
}

function fitRoute(route) {
  if (!state.map || !route) return;
  const sheet = $('sheet');
  const sheetHeight = sheet?.getBoundingClientRect().height || window.innerHeight * 0.5;
  const bottomPad = Math.min(sheetHeight, window.innerHeight * 0.62) + 18;
  const bounds = window.L.latLngBounds(route.vertices.map((p) => [p.lat, p.lon]));
  state.map.fitBounds(bounds, {
    paddingTopLeft: [26, 84],
    paddingBottomRight: [26, bottomPad],
    maxZoom: 16,
    animate: false,
  });
}

function renderSetupMap(start, end, route, waypoints) {
  if (!state.map) return;
  clearRouteGroup();
  if (start) {
    state.setupStartMarker = addEndpointPin('start', start, 'Awal', true);
  }
  if (end) {
    state.setupEndMarker = addEndpointPin('end', end, 'Tujuan', true);
  }
  if (route) {
    addRouteLines(route);
    addTargetMarkers(waypoints || []);
  }
}

function renderLegMap(leg) {
  if (!state.map) return;
  clearRouteGroup();
  addRouteLines(leg.route);
  addTargetMarkers(leg.waypoints);
  state.legStartMarker = addEndpointPin('start', leg.from, 'Mulai', false);
  state.legEndMarker = addEndpointPin('end', leg.to, 'Tujuan', false);
  fitRoute(leg.route);
}

function updateShipMarker(point, headingDeg = null, forceHeading = false) {
  if (!state.map || !point) return;
  if (!state.shipMarker) {
    state.shipMarker = window.L.marker([point.lat, point.lon], {
      icon: shipIcon(),
      interactive: false,
      keyboard: false,
      zIndexOffset: 1000,
    }).addTo(state.map);
  } else {
    state.shipMarker.setLatLng([point.lat, point.lon]);
  }
  if (Number.isFinite(headingDeg)) state.lastHeading = headingDeg;
  if (Number.isFinite(state.lastHeading) && (forceHeading || Number.isFinite(headingDeg))) {
    const el = state.shipMarker.getElement();
    const glyph = el?.querySelector('.ship-glyph');
    if (glyph) glyph.style.transform = `rotate(${state.lastHeading}deg)`;
  }
}

function onMapClick(e) {
  if (state.phase !== 'setup' || !state.pickMode) return;
  const kind = state.pickMode;
  const point = { lat: e.latlng.lat, lon: e.latlng.lng };
  setCoordFields(kind, point);
  if (kind === 'start') {
    state.startMeta = { source: 'peta' };
    if (state.followStartGps) {
      state.followStartGps = false;
      updateStartFollowHint();
    }
  } else {
    state.endMeta = { source: 'peta' };
  }
  endPickMode();
  setSetupError('');
  updateSetupPreview({ fit: true });
  showToast(kind === 'start' ? 'Titik awal diambil dari peta.' : 'Titik akhir diambil dari peta.');
}

function togglePickMode(kind) {
  if (state.phase !== 'setup') return;
  if (state.pickMode === kind) {
    endPickMode();
    return;
  }
  state.pickMode = kind;
  document.querySelectorAll('[data-pick]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.pick === kind);
  });
  $('mapHint').textContent = kind === 'start' ? 'Ketuk peta untuk titik awal' : 'Ketuk peta untuk titik akhir';
  $('mapHint').classList.remove('hidden');
  if (state.map) {
    state.map.getContainer().style.cursor = 'crosshair';
    state.map.dragging.disable();
  }
}

function endPickMode() {
  state.pickMode = null;
  document.querySelectorAll('[data-pick]').forEach((btn) => btn.classList.remove('active'));
  $('mapHint').classList.add('hidden');
  if (state.map) {
    state.map.getContainer().style.cursor = '';
    state.map.dragging.enable();
  }
}

// ---------------------------------------------------------------------------
// Koordinat dan pengaturan
// ---------------------------------------------------------------------------

function setCoordFields(prefix, point) {
  $(`${prefix}Lat`).value = formatCoord(point.lat);
  $(`${prefix}Lon`).value = formatCoord(point.lon);
}

function parsePointFromInputs(prefix) {
  const latText = $(`${prefix}Lat`).value.trim();
  const lonText = $(`${prefix}Lon`).value.trim();
  if (!latText && !lonText) return { point: null, empty: true, error: null };
  if (!latText || !lonText) {
    return { point: null, empty: false, error: 'Isi lintang dan bujur sekaligus.' };
  }
  const lat = parseNumberLocal(latText);
  const lon = parseNumberLocal(lonText);
  if (!isValidLatLon(lat, lon)) {
    const swapped = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) > 90 && Math.abs(lon) <= 90;
    return {
      point: null,
      empty: false,
      error: swapped
        ? 'Lintang di luar -90…90. Kemungkinan lintang dan bujur tertukar.'
        : 'Koordinat tidak valid (lintang -90…90, bujur -180…180).',
    };
  }
  return { point: { lat, lon }, empty: false, error: null };
}

function readSettings() {
  const errors = [];
  const rawValue = parseNumberLocal($('intervalValue').value);
  const unit = $('intervalUnit').value;
  const factor = unit === 'km' ? 1000 : unit === 'nmi' ? M_PER_NMI : 1;
  let intervalM = NaN;
  if (!Number.isFinite(rawValue) || rawValue <= 0) {
    errors.push('Nilai interval harus berupa angka lebih dari 0.');
  } else {
    intervalM = rawValue * factor;
    if (intervalM < 200 || intervalM > 15000) {
      errors.push(
        `Interval uji harus antara 200 m dan 15 km (saat ini ${fmtDistanceShort(intervalM)}).`,
      );
    }
  }
  const warningFraction = [0.2, 0.5].includes(Number($('warningFraction').value))
    ? Number($('warningFraction').value)
    : 0.2;
  const repeatGapMs = [1000, 2000, 5000].includes(Number($('repeatGap').value))
    ? Number($('repeatGap').value)
    : 2000;
  const maxLegs = [2, 3, 4].includes(Number($('maxLegs').value))
    ? Number($('maxLegs').value)
    : 4;
  const mode = $('sessionMode').value === 'manual' ? 'manual' : 'campuran';
  const analysisIntervals = [...document.querySelectorAll('#analysisIntervals input:checked')]
    .map((el) => Number(el.value))
    .filter((n) => Number.isFinite(n) && n !== intervalM);

  const settings = {
    intervalValue: rawValue,
    intervalUnit: unit,
    intervalM: Number.isFinite(intervalM) ? Number(intervalM.toFixed(3)) : NaN,
    warningFraction,
    warningM: Number.isFinite(intervalM) ? Number((intervalM * warningFraction).toFixed(3)) : NaN,
    warningPct: Math.round(warningFraction * 100),
    repeatGapMs,
    maxLegs,
    mode,
    analysisIntervals,
    offRouteThresholdM: 200,
    arrivalRadiusM: 50,
    stationarySpeedKmh: 2,
    maxAccuracyM: 200,
    maxSpeedKmh: 180,
  };
  return { settings, errors };
}

function getSetupModel() {
  const startInfo = parsePointFromInputs('start');
  const endInfo = parsePointFromInputs('end');
  const { settings, errors: settingErrors } = readSettings();
  const errors = [];

  if (startInfo.error) errors.push(`Titik awal: ${startInfo.error}`);
  else if (!startInfo.point) errors.push('Titik awal belum ditentukan.');
  if (endInfo.error) errors.push(`Titik akhir: ${endInfo.error}`);
  else if (!endInfo.point) errors.push('Titik akhir belum ditentukan.');
  errors.push(...settingErrors);

  let route = null;
  let routeError = null;
  let waypoints = [];
  if (startInfo.point && endInfo.point) {
    if (distanceMeters(startInfo.point, endInfo.point) < 50) {
      routeError = 'Titik awal dan akhir terlalu dekat (minimal 50 m).';
    } else {
      try {
        route = buildRoute([startInfo.point, endInfo.point]);
        if (!settingErrors.length) {
          waypoints = generateWaypoints(route, settings.intervalM);
        }
      } catch (err) {
        routeError = err?.message || 'Rute tidak dapat dibuat.';
      }
    }
    if (routeError) errors.push(routeError);
  }

  return {
    startInfo,
    endInfo,
    start: startInfo.point,
    end: endInfo.point,
    route,
    waypoints,
    settings,
    settingErrors,
    routeError,
    errors,
  };
}

function updatePresetButtons(intervalM) {
  document.querySelectorAll('#intervalPresets button').forEach((btn) => {
    const preset = Number(btn.dataset.intervalM);
    btn.classList.toggle('active', Number.isFinite(intervalM) && Math.abs(intervalM - preset) < 0.5);
  });
}

function updateSettingsVisuals(settings, settingErrors) {
  const hint = $('intervalHint');
  const summary = $('settingsSummary');
  updatePresetButtons(settings.intervalM);

  if (settingErrors.length) {
    hint.textContent = settingErrors[0];
    hint.style.color = 'var(--danger)';
  } else {
    hint.style.color = '';
    let text = `Interval aktif: ${fmtDistanceBoth(settings.intervalM)} per titik. Peringatan ${fmtDistanceBoth(settings.warningM)} (${settings.warningPct}%) sebelum titik.`;
    if (settings.intervalM <= 500) {
      text += ' Interval ≤500 m dekat dengan noise GPS; disarankan peringatan 50% dan jeda 1–2 detik.';
    }
    hint.textContent = text;
  }

  if (settingErrors?.length) {
    summary.innerHTML = `<span class="bad-text">${esc(settingErrors[0])}</span>`;
    return;
  }
  const modeDesc =
    settings.mode === 'campuran'
      ? 'Uji 1 otomatis; Uji 2+ mulai manual, simpan otomatis saat tiba.'
      : 'Setiap Uji mulai dan simpan lewat tombol.';
  const analysis =
    settings.analysisIntervals.length > 0
      ? `Analisis log tambahan: ${settings.analysisIntervals.map(fmtInterval).join(', ')} (tidak dibunyikan).`
      : 'Tidak ada interval analisis tambahan.';
  const pctWarning = settings.intervalM <= 500 ? '· 50% & jeda 1–2 dtk disarankan untuk 40–80 km/jam' : '· jeda 2 dtk cocok untuk 40–80 km/jam';
  summary.innerHTML = `
    <div><strong>Interval aktif:</strong> ${esc(fmtDistanceBoth(settings.intervalM))} ${esc(pctWarning)}</div>
    <div><strong>Peringatan:</strong> ${esc(fmtDistanceBoth(settings.warningM))} (${esc(settings.warningPct)}%) · ulangi 3× tiap ${esc(settings.repeatGapMs / 1000)} dtk</div>
    <div><strong>Mode:</strong> ${esc(modeDesc)} · maks. ${esc(settings.maxLegs)} Uji</div>
    <div><strong>Filter:</strong> akurasi ≤200 m; lompatan ditolak; keluar rute &gt;200 m; tiba ≤50 m (2 posisi).</div>
    <div>${esc(analysis)}</div>`;
}

function updateSetupPreview({ fit = false } = {}) {
  if (state.phase !== 'setup') return;
  const model = getSetupModel();
  state.previewRoute = model.route;
  state.previewWaypoints = model.waypoints;
  state.previewSettings = model.settings;
  updateSettingsVisuals(model.settings, model.settingErrors);
  renderSetupMap(model.start, model.end, model.route, model.waypoints);

  const emptyEl = $('previewEmpty');
  const contentEl = $('previewContent');
  if (model.route && !model.settingErrors.length) {
    const targets = model.waypoints.filter((w) => !w.isStart).length;
    $('previewDistance').textContent = fmtDistanceBoth(model.route.totalDistanceM);
    $('previewPoints').textContent = `${targets} target pengingat · ${model.waypoints.length} penanda`;
    let meta = `Titik tiap ${fmtInterval(model.settings.intervalM)} · peringatan ${fmtDistanceShort(model.settings.warningM)} (${model.settings.warningPct}%) · mode ${model.settings.mode === 'campuran' ? 'Campuran' : 'Manual'}.`;
    if (model.route.totalDistanceM < model.settings.intervalM) {
      meta += ' Rute lebih pendek dari interval; hanya titik tujuan yang dipantau.';
    } else if (model.waypoints.length === 2) {
      meta += ' Hanya titik awal dan tujuan yang terbentuk.';
    }
    $('previewMeta').textContent = meta;
    emptyEl.classList.add('hidden');
    contentEl.classList.remove('hidden');
    if (fit) fitRoute(model.route);
  } else {
    contentEl.classList.add('hidden');
    emptyEl.classList.remove('hidden');
    const problems = [];
    if (model.startInfo.error) problems.push(`Titik awal: ${model.startInfo.error}`);
    if (model.endInfo.error) problems.push(`Titik akhir: ${model.endInfo.error}`);
    if (model.settingErrors.length) problems.push(model.settingErrors[0]);
    if (model.routeError) problems.push(model.routeError);
    if (problems.length) {
      emptyEl.textContent = problems[0];
    } else if (!model.start && !model.end) {
      emptyEl.textContent = 'Tentukan titik awal dan akhir untuk melihat rute.';
    } else if (!model.start) {
      emptyEl.textContent = 'Titik awal belum ditentukan. Tekan “Pakai lokasi GPS” atau isi koordinat.';
    } else if (!model.end) {
      emptyEl.textContent = 'Titik akhir belum ditentukan. Isi koordinat atau tekan “Pilih titik akhir di peta”.';
    } else {
      emptyEl.textContent = 'Rute belum dapat dibuat.';
    }
  }
}

function onCoordsInput(prefix) {
  if (prefix === 'start') {
    state.startMeta = { source: 'manual' };
    if (state.followStartGps) {
      state.followStartGps = false;
      updateStartFollowHint();
    }
  } else {
    state.endMeta = { source: 'manual' };
  }
  setSetupError('');
  if (state.previewDebounce) clearTimeout(state.previewDebounce);
  state.previewDebounce = setTimeout(() => updateSetupPreview({ fit: false }), 260);
}

function updateStartFollowHint() {
  const el = $('startHint');
  if (!el) return;
  el.textContent = state.followStartGps
    ? 'Titik awal mengikuti lokasi GPS Anda secara langsung. Ketik koordinat atau pilih titik di peta untuk mengunci manual; rute otomatis terkunci saat Uji dimulai.'
    : '“Pakai lokasi GPS” mengisi titik awal dari posisi terkini lalu mengikuti lokasi Anda sampai Uji dimulai. Anda juga bisa mengetik koordinat atau memilih titik di peta.';
}

function onCoordsCommit() {
  if (state.previewDebounce) clearTimeout(state.previewDebounce);
  updateSetupPreview({ fit: true });
}

function applyIntervalPreset(intervalM) {
  if (intervalM >= 1000 && intervalM % 1000 === 0) {
    $('intervalUnit').value = 'km';
    $('intervalValue').value = String(intervalM / 1000);
  } else {
    $('intervalUnit').value = 'm';
    $('intervalValue').value = String(intervalM);
  }
  setSetupError('');
  updateSetupPreview({ fit: false });
}

// ---------------------------------------------------------------------------
// Penyimpanan aman dan pengingat
// ---------------------------------------------------------------------------

function markStorageProblem(err) {
  if (!state.storageBlocked) {
    state.storageBlocked = true;
    state.storageBlockedAt = Date.now();
  }
  console.error('Penyimpanan lokal bermasalah:', err);
  const now = Date.now();
  if (!state.storageWarnedAt || now - state.storageWarnedAt > 15000) {
    state.storageWarnedAt = now;
    showToast(
      'Penyimpanan perangkat penuh atau tidak tersedia. Data baru tidak dapat disimpan; segera ekspor hasil.',
      6000,
    );
  }
  updateRunHint();
}

function persistSession() {
  if (!state.session) return false;
  if (state.storageBlocked) return false;
  try {
    store.saveSession(state.session);
    return true;
  } catch (err) {
    markStorageProblem(err);
    return false;
  }
}

function safeAppendFix(record) {
  if (!state.session) return null;
  if (state.storageBlocked) return null;
  try {
    return store.appendFix(state.session, record);
  } catch (err) {
    markStorageProblem(err);
    return null;
  }
}

function safeAppendEvent(type, legIndex, data = {}) {
  if (!state.session || state.storageBlocked) return null;
  const payload = {
    timestampMs: Number(data.timestampMs) || Date.now(),
    ...data,
  };
  try {
    return store.appendEvent(state.session, type, legIndex, payload);
  } catch (err) {
    markStorageProblem(err);
    return null;
  }
}

function cancelActiveReminder(reason, { legIndex = null, log = true } = {}) {
  if (!state.reminders) return null;
  const cancelled = state.reminders.cancelAll(reason);
  if (cancelled && log && state.session) {
    safeAppendEvent('warning-cancel', legIndex ?? state.leg?.index ?? null, {
      timestampMs: Date.now(),
      targetId: cancelled.targetId,
      targetLabel: cancelled.label,
      reason,
      beepsPlayed: cancelled.beepsPlayed,
      reminderActive: true,
      manualCancel: true,
    });
  }
  return cancelled;
}

function handleReminderBeep(info) {
  if (!state.session) return;
  const ctx = info.context || {};
  safeAppendEvent('warning-beep', info.legIndex, {
    timestampMs: info.at,
    targetId: info.targetId,
    targetLabel: info.targetLabel,
    repeat: info.repeat,
    totalRepeats: 3,
    gapMs: state.settings?.repeatGapMs ?? null,
    audioOk: Boolean(info.audioOk),
    audioState: info.audioState || 'tidak_diketahui',
    vibrated: Boolean(info.vibrated),
    remainingM: ctx.remainingM ?? null,
    warningM: ctx.warningM ?? null,
    speedKmh: ctx.speedKmh ?? null,
    targetDistanceM: ctx.targetDistanceM ?? null,
  });
}

function handleReminderComplete(episode) {
  if (!state.session || !episode) return;
  const now = Date.now();
  safeAppendEvent('warning-complete', episode.legIndex, {
    timestampMs: now,
    targetId: episode.targetId,
    targetLabel: episode.label,
    beeps: episode.beeps,
    totalRepeats: 3,
    gapMs: episode.gapMs,
    episodeStartedAtMs: episode.startedAt,
    episodeCompletedAtMs: now,
  });
}

// ---------------------------------------------------------------------------
// Leg, HUD, dan alur sesi
// ---------------------------------------------------------------------------

function routeForLeg(legNumber) {
  const isForward = legNumber % 2 === 1;
  const route = isForward ? state.forwardRoute : state.backwardRoute;
  if (!route) throw new Error('Rute sesi tidak tersedia.');
  const waypoints = generateWaypoints(route, state.settings.intervalM);
  return {
    route,
    waypoints,
    direction: isForward ? 'A → B' : 'B → A',
    from: { ...route.start },
    to: { ...route.end },
  };
}

function wakeLockNote() {
  if (androidShell()) return '';
  if (!navigator.wakeLock) {
    return ' Layar otomatis tidak didukung browser ini; atur layar tetap menyala secara manual.';
  }
  if (state.wakeLockStatus === 'gagal') {
    return ' Layar otomatis gagal dikunci; atur layar tetap menyala secara manual.';
  }
  return '';
}

function updateRunHint() {
  const el = $('runHint');
  if (!el) return;
  if (state.phase === 'setup' || state.phase === 'summary') return;
  if (state.storageBlocked) {
    el.innerHTML =
      '<strong class="bad-text">Penyimpanan perangkat penuh/tidak tersedia — data baru tidak tersimpan.</strong> Segera ekspor data yang ada lalu akhiri sesi.';
    return;
  }
  if (state.phase === 'armed') {
    el.textContent =
      'Perekam GPS tetap berjalan dan mencatat posisi fase menunggu. Tekan tombol mulai di bawah saat kendaraan siap di titik awal.' +
      wakeLockNote();
    return;
  }
  if (state.phase === 'running' && state.leg) {
    const acc = state.leg.acceptedFixes || 0;
    const rej = state.leg.rejectedFixes || 0;
    let extra = '';
    if (
      state.lastRejectReason &&
      state.lastRejectAt &&
      Date.now() - state.lastRejectAt < 15000
    ) {
      extra = ` · terakhir ditolak: ${rejectReasonLabel(state.lastRejectReason)}`;
    }
    el.textContent = `Perekam aktif · ${acc} posisi diterima, ${rej} ditolak${extra}. Jangan menutup atau mematikan layar.${wakeLockNote()}`;
    return;
  }
  el.textContent = `Perekam berjalan otomatis. Jangan menutup atau mematikan layar.${wakeLockNote()}`;
}

function rejectReasonLabel(reason) {
  const map = {
    akurasi: 'akurasi >200 m',
    lompatan: 'lompatan tidak wajar',
    waktu: 'urutan waktu tidak valid',
    koordinat: 'koordinat tidak valid',
  };
  return map[reason] || String(reason || 'tidak diketahui');
}

function refreshTargetMarkers() {
  const targets = state.engine?.targets;
  const current = targets?.find((t) => !t.passed) || null;
  for (const [id, marker] of state.targetMarkers) {
    const el = marker.getElement?.();
    if (!el) continue;
    const t = targets?.find((x) => x.id === id);
    const passed = Boolean(t?.passed);
    el.classList.toggle('passed', passed);
    el.classList.toggle('next', Boolean(current && current.id === id));
  }
  const endEl = state.legEndMarker?.getElement?.();
  if (endEl) endEl.classList.toggle('next', Boolean(current?.isEnd));
}

function updateHud() {
  const legTitle = $('runLegTitle');
  const btnSave = $('btnSaveLeg');
  const btnEnd = $('btnEndSession');
  const offBanner = $('offRouteBanner');
  const manualBanner = $('manualArrivalBanner');
  const armedPanel = $('armedPanel');
  const completePanel = $('completePanel');

  if (state.phase === 'running' && state.engine && state.leg) {
    const st = state.engine.getState();
    const leg = state.leg;
    legTitle.textContent = `Uji ${leg.index}/${state.plannedLegs} · ${leg.direction}`;
    btnSave.classList.remove('hidden');
    btnEnd.classList.remove('hidden');
    btnSave.disabled = false;
    btnSave.textContent = state.arrivalPending
      ? 'Simpan Uji & Selesai'
      : 'Simpan Uji Sekarang';
    armedPanel.classList.add('hidden');
    completePanel.classList.add('hidden');

    const cur = st.currentTarget;
    if (cur) {
      $('hudTarget').textContent = `${cur.label} · target ${fmtDistanceBoth(cur.distanceM)}`;
      $('hudRemaining').textContent = fmtDistanceBoth(st.remainingToNextM);
    } else if (st.arrived) {
      $('hudTarget').textContent = 'Tiba di tujuan';
      $('hudRemaining').textContent = 'Tiba';
    } else {
      $('hudTarget').textContent = 'Semua target terlewati';
      $('hudRemaining').textContent = '—';
    }
    $('hudSpeed').textContent = leg.acceptedFixes ? fmtSpeedId(st.speedKmh) : '—';
    $('hudAccuracy').textContent = Number.isFinite(st.accuracyM)
      ? `±${fmtId(st.accuracyM, 1)} m`
      : '—';
    const total = st.totalDistanceM || leg.route.totalDistanceM || 0;
    const pct = total > 0 ? Math.max(0, Math.min(100, (st.progressM / total) * 100)) : 0;
    $('hudProgress').textContent = `${fmtId(st.progressM / 1000, 2)} / ${fmtId(total / 1000, 2)} km · ${fmtId(pct, 1)}%`;
    $('hudProgress').title = `${fmtDistanceBoth(st.progressM)} dari ${fmtDistanceBoth(total)}`;
    $('progressBar').style.width = `${pct.toFixed(1)}%`;

    if (st.offRoute) {
      offBanner.textContent = `Di luar rute: ${fmtDistanceShort(st.crossTrackM)} dari garis rute (batas ${state.settings.offRouteThresholdM} m). Progres ditahan dan pengingat baru ditunda sampai kembali ke rute.`;
      offBanner.classList.remove('hidden');
    } else {
      offBanner.classList.add('hidden');
    }

    const showManual = state.arrivalPending && state.settings.mode === 'manual';
    if (showManual) {
      manualBanner.textContent =
        'Tiba di tujuan terdeteksi (2 posisi valid dalam 50 m). Uji belum disimpan; tekan “Simpan Uji & Selesai” untuk menyimpan Uji ini.';
      manualBanner.classList.remove('hidden');
    } else {
      manualBanner.classList.add('hidden');
    }
    refreshTargetMarkers();
    updateRunHint();
    return;
  }

  if (state.phase === 'armed' && state.session) {
    const nextNumber = (state.session.legs.length || 0) + 1;
    const preview = state.nextLegPreview;
    legTitle.textContent = `Uji ${nextNumber}/${state.plannedLegs} · ${preview?.direction || '—'}`;
    btnSave.classList.add('hidden');
    btnEnd.classList.remove('hidden');
    armedPanel.classList.remove('hidden');
    completePanel.classList.add('hidden');
    offBanner.classList.add('hidden');
    manualBanner.classList.add('hidden');
    $('hudTarget').textContent = 'Menunggu dimulai';
    $('hudRemaining').textContent = '—';
    $('hudSpeed').textContent = '—';
    $('hudAccuracy').textContent = state.lastAcceptedFix
      ? `±${fmtId(state.lastAcceptedFix.accuracy, 1)} m`
      : '—';
    const total = preview?.route?.totalDistanceM || 0;
    $('hudProgress').textContent = `0 / ${fmtId(total / 1000, 2)} km`;
    $('hudProgress').title = fmtDistanceBoth(total);
    $('progressBar').style.width = '0%';
    updateRunHint();
    return;
  }

  if (state.phase === 'complete') {
    legTitle.textContent = 'Sesi selesai';
    btnSave.classList.add('hidden');
    btnEnd.classList.add('hidden');
    armedPanel.classList.add('hidden');
    completePanel.classList.remove('hidden');
    offBanner.classList.add('hidden');
    manualBanner.classList.add('hidden');
    $('hudTarget').textContent = 'Selesai';
    $('hudRemaining').textContent = '—';
    $('hudSpeed').textContent = '—';
    $('hudAccuracy').textContent = '—';
    $('hudProgress').textContent = '100%';
    $('hudProgress').title = '';
    $('progressBar').style.width = '100%';
    const hintEl = $('runHint');
    if (hintEl) {
      hintEl.textContent =
        'Sesi selesai. Semua Uji telah tersimpan; buka ringkasan untuk mengekspor JSON/CSV/GPX.';
    }
    return;
  }
}

function beginLeg(legNumber, options = {}) {
  if (!state.session || state.session.status !== 'aktif') return null;
  if (legNumber !== (state.session.legs.length || 0) + 1) return null;
  if (legNumber > state.plannedLegs) return null;
  const model = routeForLeg(legNumber);
  const settings = state.settings;
  const engine = new LegEngine({
    route: model.route,
    waypoints: model.waypoints,
    intervalMeters: settings.intervalM,
    warningFraction: settings.warningFraction,
    warningMeters: settings.warningM,
    offRouteThresholdM: settings.offRouteThresholdM,
    arrivalRadiusM: settings.arrivalRadiusM,
    stationarySpeedKmh: settings.stationarySpeedKmh,
  });
  const now = Date.now();
  const leg = {
    index: legNumber,
    direction: model.direction,
    from: model.from,
    to: model.to,
    startedAtMs: now,
    startedAt: iso(now),
    endedAtMs: null,
    endedAt: null,
    status: 'berjalan',
    endReason: null,
    arrivalDetected: false,
    arrivedAtMs: null,
    trigger: options.trigger || 'tombol_mulai',
    startFixSeq: (state.session.fixCount || 0) + 1,
    acceptedFixes: 0,
    rejectedFixes: 0,
    progressAtSaveM: 0,
    furthestProgressM: 0,
    route: {
      vertices: model.route.vertices.map((p) => ({ ...p })),
      totalDistanceM: model.route.totalDistanceM,
    },
    waypoints: model.waypoints.map((w) => ({ ...w })),
    settings: {
      intervalM: settings.intervalM,
      warningM: settings.warningM,
      warningFraction: settings.warningFraction,
      warningPct: settings.warningPct,
      repeatGapMs: settings.repeatGapMs,
      offRouteThresholdM: settings.offRouteThresholdM,
      arrivalRadiusM: settings.arrivalRadiusM,
      stationarySpeedKmh: settings.stationarySpeedKmh,
    },
  };
  state.leg = leg;
  state.engine = engine;
  state.phase = 'running';
  state.arrivalPending = false;
  state.nextLegPreview = null;
  state.lastRejectReason = null;
  state.session.legs.push(leg);
  state.session.activeLegIndex = legNumber;
  state.session.nextLegIndex = null;
  state.session.legPhase = 'berjalan';
  persistSession();

  safeAppendEvent('uji_dimulai', legNumber, {
    timestampMs: now,
    trigger: leg.trigger,
    direction: leg.direction,
    from: leg.from,
    to: leg.to,
    totalDistanceM: model.route.totalDistanceM,
    intervalM: settings.intervalM,
    warningM: settings.warningM,
    warningFraction: settings.warningFraction,
    repeatGapMs: settings.repeatGapMs,
    waypointCount: model.waypoints.length,
    targets: model.waypoints
      .filter((w) => !w.isStart)
      .map((w) => ({
        id: w.id,
        label: w.label,
        targetNumber: w.targetNumber,
        distanceM: w.distanceM,
        lat: w.lat,
        lon: w.lon,
      })),
    startFixSeq: leg.startFixSeq,
  });

  renderLegMap(leg);
  state.followMap = true;
  if (state.lastAcceptedFix && state.map) {
    state.map.setView(
      [state.lastAcceptedFix.lat, state.lastAcceptedFix.lon],
      Math.max(state.map.getZoom(), 15),
      { animate: false },
    );
  }
  showPane('run');
  updateHud();
  updateStatusUi();
  return leg;
}

function armNextLeg(nextNumber) {
  if (!state.session || state.session.legs.length >= state.plannedLegs) return false;
  const model = routeForLeg(nextNumber);
  const savedCount = state.session.legs.length;
  state.nextLegPreview = {
    route: model.route,
    waypoints: model.waypoints,
    direction: model.direction,
    from: model.from,
    to: model.to,
  };
  state.leg = null;
  state.engine = null;
  state.phase = 'armed';
  state.arrivalPending = false;
  state.session.nextLegIndex = nextNumber;
  state.session.activeLegIndex = null;
  state.session.legPhase = 'menunggu_mulai';
  persistSession();

  safeAppendEvent('uji_menunggu', nextNumber, {
    timestampMs: Date.now(),
    nextLegIndex: nextNumber,
    direction: model.direction,
    from: model.from,
    to: model.to,
    firstLeg: savedCount === 0,
    savedLegs: savedCount,
    note:
      savedCount === 0
        ? 'Menunggu tombol mulai untuk Uji 1 (mode Manual).'
        : 'Menunggu tombol Mulai Uji berikutnya; kendaraan harus berbalik arah.',
  });

  renderLegMap(state.nextLegPreview);
  showPane('run');

  $('armedTitle').textContent = savedCount ? `Uji ${savedCount} tersimpan` : 'Sesi siap';
  $('armedDesc').textContent =
    savedCount === 0
      ? `Uji 1 siap: ${model.direction}. Tekan tombol saat kendaraan siap di titik awal A.`
      : `Uji ${nextNumber} siap: ${model.direction} (${savedCount} dari ${state.plannedLegs} Uji tersimpan). Tekan tombol saat kendaraan siap di titik awal.`;
  $('btnStartNextLeg').textContent = `Mulai Uji ${nextNumber}`;
  updateHud();
  updateStatusUi();
  return true;
}

function afterLegSaved(leg) {
  if (!state.session) return;
  const savedCount = state.session.legs.length;
  if (savedCount >= state.plannedLegs) {
    finishSession('semua_uji_selesai');
    return;
  }
  armNextLeg(savedCount + 1);
  if (leg) {
    showToast(
      `Uji ${leg.index} tersimpan${leg.status === 'selesai' ? '' : ' (sebagian)'}. Uji ${savedCount + 1} menunggu tombol mulai.`,
      3200,
    );
  }
}

function finalizeLeg(reason = 'simpan_manual', options = {}) {
  if (!state.session || !state.leg || !state.engine) return null;
  if (state.phase !== 'running' || state.leg.status !== 'berjalan') return null;
  const leg = state.leg;
  const engine = state.engine;
  const trigger = options.trigger || 'tombol_simpan';

  cancelActiveReminder('uji_disimpan', { legIndex: leg.index, log: true });

  const engState = engine.getState();
  const snapshot = engine.snapshot();
  const now = Date.now();
  const arrived = Boolean(engState.arrived) || reason === 'tiba_tujuan';

  leg.endedAtMs = now;
  leg.endedAt = iso(now);
  leg.status = arrived ? 'selesai' : 'sebagian';
  leg.endReason = arrived ? 'tiba_tujuan' : options.endReason || reason;
  leg.savedTrigger = trigger;
  leg.arrivalDetected = arrived;
  leg.arrivedAtMs = engState.arrivedAt || null;
  leg.progressAtSaveM = engState.progressM;
  leg.furthestProgressM = engine.furthestProgressM;
  leg.completionPct =
    leg.route?.totalDistanceM > 0
      ? Number(((engState.progressM / leg.route.totalDistanceM) * 100).toFixed(1))
      : null;
  leg.offRouteAtSave = Boolean(engState.offRoute);
  leg.engineFinalState = {
    progressM: engState.progressM,
    totalDistanceM: engState.totalDistanceM,
    offRoute: engState.offRoute,
    arrived: engState.arrived,
    arrivedAt: engState.arrivedAt,
    fixCount: engState.fixCount,
    passedTargets: engState.passedTargets,
    totalTargets: engState.totalTargets,
  };
  leg.targetsFinal = snapshot.targets.map((t) => ({
    id: t.id,
    label: t.label,
    distanceM: t.distanceM,
    passed: t.passed,
    passedAt: t.passedAt,
    warningTriggered: t.warningTriggered,
    warningStarts: t.warningStarts,
  }));

  state.session.activeLegIndex = null;
  state.session.legPhase = 'menunggu_uji_berikutnya';
  persistSession();

  safeAppendEvent('uji_disimpan', leg.index, {
    timestampMs: now,
    reason: leg.endReason,
    requestedReason: reason,
    storedAs: leg.status,
    savedTrigger: trigger,
    progressM: leg.progressAtSaveM,
    totalDistanceM: leg.route?.totalDistanceM ?? null,
    completionPct: leg.completionPct,
    arrived,
    arrivedAtMs: leg.arrivedAtMs,
    durationS: Number(((now - leg.startedAtMs) / 1000).toFixed(1)),
    acceptedFixes: leg.acceptedFixes || 0,
    rejectedFixes: leg.rejectedFixes || 0,
  });

  // Kunci reentrancy: setelah titik ini leg tidak lagi berstatus berjalan.
  state.phase = 'armed';
  state.arrivalPending = false;

  if (options.closing) {
    state.leg = null;
    state.engine = null;
    return leg;
  }
  afterLegSaved(leg);
  return leg;
}

function handleArrivalDetected() {
  if (state.phase !== 'running' || !state.leg) return;
  const leg = state.leg;
  const mode = state.settings?.mode;
  if (mode === 'campuran') {
    const saved = finalizeLeg('tiba_tujuan', { trigger: 'otomatis' });
    if (saved) {
      showToast(`Tiba di tujuan — Uji ${leg.index} tersimpan otomatis.`, 3200);
    }
    return;
  }
  state.arrivalPending = true;
  showToast(
    `Tiba di tujuan — Uji ${leg.index} menunggu tombol “Simpan Uji & Selesai”.`,
    4200,
  );
  updateHud();
}

function processEngineEvents(events) {
  if (!Array.isArray(events) || !events.length || !state.leg) return;
  const legIndex = state.leg.index;
  let arrivedNow = false;

  for (const ev of events) {
    if (!ev || !ev.type) continue;
    const { type, ...rest } = ev;
    const timestampMs = Number.isFinite(Number(ev.at)) ? Number(ev.at) : Date.now();
    const data = { ...rest, timestampMs };

    switch (type) {
      case 'warning-start': {
        safeAppendEvent('warning-start', legIndex, data);
        state.reminders.start({
          targetId: ev.targetId,
          label: ev.targetLabel,
          gapMs: state.settings?.repeatGapMs ?? 2000,
          legIndex,
          context: {
            legIndex,
            targetId: ev.targetId,
            targetLabel: ev.targetLabel,
            targetDistanceM: ev.targetDistanceM,
            remainingM: ev.remainingM,
            warningM: ev.warningM,
            speedKmh: ev.speedKmh,
          },
        });
        break;
      }
      case 'warning-cancel': {
        const cancelled = state.reminders.cancel(ev.targetId, ev.reason);
        data.beepsPlayed = cancelled ? cancelled.beepsPlayed : 0;
        data.reminderActive = Boolean(cancelled);
        safeAppendEvent('warning-cancel', legIndex, data);
        break;
      }
      case 'waypoint-passed': {
        state.reminders.cancel(ev.targetId, 'terlewati');
        safeAppendEvent('waypoint-passed', legIndex, data);
        if (ev.missed) {
          showToast(
            `Target ${ev.targetLabel} terlewat tanpa pengingat (mis. diam atau keluar rute).`,
            2200,
          );
        } else {
          showToast(`Target ${ev.targetLabel} terlewati.`, 1500);
        }
        break;
      }
      case 'off-route-enter':
        safeAppendEvent('off-route-enter', legIndex, data);
        break;
      case 'off-route-exit':
        safeAppendEvent('off-route-exit', legIndex, data);
        break;
      case 'arrival':
        arrivedNow = true;
        safeAppendEvent('arrival', legIndex, data);
        break;
      default:
        safeAppendEvent(type, legIndex, data);
    }
  }

  if (arrivedNow) handleArrivalDetected();
}

function finishSession(reason = 'semua_uji_selesai') {
  if (!state.session || state.session.status !== 'aktif') return;
  if (state.phase === 'running' && state.leg && state.leg.status === 'berjalan') {
    finalizeLeg('sesi_diakhiri', {
      closing: true,
      trigger: 'sistem',
      endReason: 'sesi_diakhiri',
    });
  }
  cancelActiveReminder('sesi_selesai', { log: true });
  stopWatch();
  releaseWakeLock();

  const session = state.session;
  const now = Date.now();
  const completed = reason === 'semua_uji_selesai';
  session.status = completed ? 'selesai' : 'dihentikan';
  session.phase = completed ? 'selesai' : 'dihentikan';
  session.endedAtMs = now;
  session.endedAtIso = iso(now);
  session.endReason = reason;
  session.activeLegIndex = null;
  session.nextLegIndex = null;
  session.legPhase = completed ? 'selesai' : 'dihentikan';
  persistSession();

  safeAppendEvent('sesi_selesai', null, {
    timestampMs: now,
    reason,
    status: session.status,
    legsSaved: session.legs.length,
    plannedLegs: state.plannedLegs,
    fixesLogged: session.fixCount || 0,
    eventsLogged: session.eventCount || 0,
    durationS: Number(((now - (session.createdAtMs || session.createdAt || now)) / 1000).toFixed(1)),
  });

  try {
    store.setActiveSessionId(null);
  } catch (err) {
    console.error(err);
  }

  state.engine = null;
  state.leg = null;
  state.nextLegPreview = null;
  state.arrivalPending = false;
  state.phase = completed ? 'complete' : 'summary';

  refreshHistory();

  if (completed) {
    const legs = session.legs || [];
    $('completeDesc').textContent = `${legs.length} dari ${state.plannedLegs} Uji tersimpan · ${session.fixCount || 0} posisi mentah tercatat. Tekan tombol di bawah untuk melihat ringkasan dan mengekspor JSON/CSV/GPX.`;
    updateHud();
    updateStatusUi();
    showToast('Sesi selesai. Semua Uji telah tersimpan.', 3200);
  } else {
    showToast('Sesi dihentikan. Data yang sudah terekam tetap dapat diekspor.', 3200);
    openSummary(session.id);
  }
}

// ---------------------------------------------------------------------------
// GPS, penyaring posisi, dan pemrosesan posisi masuk
// ---------------------------------------------------------------------------

function finiteOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function rawFixFromPosition(position) {
  const c = position?.coords || {};
  const timestampMs =
    Number.isFinite(position?.timestamp) && position.timestamp > 0
      ? position.timestamp
      : Date.now();
  const speedMps = finiteOrNull(c.speed);
  return {
    timestampMs,
    lat: finiteOrNull(c.latitude),
    lon: finiteOrNull(c.longitude),
    accuracy: finiteOrNull(c.accuracy),
    altitude: finiteOrNull(c.altitude),
    altitudeAccuracy: finiteOrNull(c.altitudeAccuracy),
    heading: finiteOrNull(c.heading),
    speedMps,
    deviceSpeedKmh: speedMps != null ? speedMps * 3.6 : null,
  };
}

function startWatch() {
  if (state.watchId != null) return true;
  if (!navigator.geolocation) {
    onWatchError({ code: 0, message: 'Geolocation API tidak didukung browser.' });
    return false;
  }
  state.watchStartedAt = Date.now();
  state.lastGeoError = null;
  try {
    state.watchId = navigator.geolocation.watchPosition(onWatchPosition, onWatchError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 15000,
    });
    return true;
  } catch (err) {
    state.watchId = null;
    onWatchError({ code: 0, message: err?.message || String(err) });
    return false;
  }
}

function stopWatch() {
  if (state.watchId != null && navigator.geolocation) {
    try {
      navigator.geolocation.clearWatch(state.watchId);
    } catch (err) {
      console.error(err);
    }
  }
  state.watchId = null;
}

function onWatchPosition(position) {
  const raw = rawFixFromPosition(position);
  if (!Number.isFinite(raw.lat) || !Number.isFinite(raw.lon)) return;
  state.lastGeo = raw;
  state.lastGeoError = null;
  if (!state.session || state.session.status !== 'aktif') {
    if (state.phase === 'setup') applyLiveSetupFix(raw);
    return;
  }
  if (!['running', 'armed'].includes(state.phase)) return;
  try {
    handleIncomingFix(raw);
  } catch (err) {
    console.error('Gagal memproses posisi GPS:', err);
    const now = Date.now();
    if (!state.lastRuntimeErrorAt || now - state.lastRuntimeErrorAt > 10000) {
      state.lastRuntimeErrorAt = now;
      showToast('Terjadi galat saat memproses posisi GPS. Perekam tetap berjalan.', 3600);
    }
    safeAppendEvent('galat_aplikasi', state.leg?.index ?? null, {
      timestampMs: now,
      message: err?.message || String(err),
      where: 'onWatchPosition',
    });
  }
}

function updateAccuracyCircle(point, accuracyM) {
  if (!state.map || !point) return;
  const acc = Number(accuracyM);
  const usable = Number.isFinite(acc) && acc > 0 && acc <= 500;
  if (!usable) {
    if (state.accuracyCircle) {
      state.map.removeLayer(state.accuracyCircle);
      state.accuracyCircle = null;
    }
    return;
  }
  if (!state.accuracyCircle) {
    state.accuracyCircle = window.L.circle([point.lat, point.lon], {
      radius: acc,
      color: '#0f766e',
      weight: 1,
      opacity: 0.6,
      fillColor: '#0f766e',
      fillOpacity: 0.12,
      interactive: false,
    }).addTo(state.map);
  } else {
    state.accuracyCircle.setLatLng([point.lat, point.lon]);
    state.accuracyCircle.setRadius(acc);
  }
}

function liveHeading(raw) {
  if (Number.isFinite(raw.heading)) return raw.heading;
  const prev = state.lastLiveFix;
  if (prev && Number.isFinite(prev.lat) && Number.isFinite(prev.lon)) {
    const next = { lat: raw.lat, lon: raw.lon };
    if (distanceMeters(prev, next) >= 3) return initialBearingDeg(prev, next);
  }
  return null;
}

function scheduleSetupPreview(delay = 350) {
  if (state.previewDebounce) clearTimeout(state.previewDebounce);
  state.previewDebounce = setTimeout(() => updateSetupPreview({ fit: false }), delay);
}

function applyLiveSetupFix(raw) {
  const now = Date.now();
  const point = { lat: raw.lat, lon: raw.lon };
  const heading = liveHeading(raw);
  state.lastLiveFix = point;
  state.previewGps = {
    lat: raw.lat,
    lon: raw.lon,
    accuracy: raw.accuracy,
    at: now,
  };
  updateShipMarker(point, heading);
  updateAccuracyCircle(point, raw.accuracy);
  if (!state.didCenterOnLive && !state.mapTouched) {
    state.didCenterOnLive = true;
    if (state.map) state.map.setView([point.lat, point.lon], 16);
  }
  if (state.followStartGps) {
    setCoordFields('start', point);
    state.startMeta = {
      source: 'gps-live',
      accuracy: finiteOrNull(raw.accuracy),
      capturedAtMs: now,
      capturedAtIso: iso(now),
    };
    scheduleSetupPreview();
  }
  updateStatusUi();
}

function onWatchError(err) {
  const code = Number(err?.code) || 0;
  const message = err?.message || geoErrorMessage({ code });
  const now = Date.now();
  state.lastGeoError = { code, message, at: now };
  const inSession = Boolean(state.session && state.session.status === 'aktif');
  if (!inSession) {
    if (state.phase === 'setup') {
      if (code === 1) {
        if (!state.lastPermissionToastAt || now - state.lastPermissionToastAt > 12000) {
          state.lastPermissionToastAt = now;
          showToast(geoErrorMessage({ code: 1 }), 5200);
        }
      }
      updateStatusUi();
    }
    return;
  }
  safeAppendEvent('gps_error', state.leg?.index ?? null, {
    timestampMs: now,
    code,
    message,
    source: 'watchPosition',
  });
  if (code === 1) {
    if (!state.lastPermissionToastAt || now - state.lastPermissionToastAt > 12000) {
      state.lastPermissionToastAt = now;
      showToast(geoErrorMessage({ code: 1 }), 4800);
    }
  }
  updateStatusUi();
  updateRunHint();
}

function handleIncomingFix(raw) {
  const session = state.session;
  if (!session || session.status !== 'aktif') return;
  const now = Date.now();
  const inLeg =
    state.phase === 'running' &&
    Boolean(state.leg) &&
    Boolean(state.engine) &&
    state.leg.status === 'berjalan';
  const phase = inLeg ? 'leg' : 'menunggu';
  const legIndex = inLeg ? state.leg.index : null;

  const filterResult = state.filter.evaluate({
    lat: raw.lat,
    lon: raw.lon,
    accuracy: raw.accuracy,
    timestampMs: raw.timestampMs,
    speedKmh: raw.deviceSpeedKmh,
  });

  // Data mentah disimpan apa adanya; hasil saringan dan progres ada di field terpisah.
  const record = {
    timestampMs: raw.timestampMs,
    iso: iso(raw.timestampMs),
    source: 'gps',
    phase,
    legIndex,
    lat: raw.lat,
    lon: raw.lon,
    accuracy: raw.accuracy,
    altitude: raw.altitude,
    altitudeAccuracy: raw.altitudeAccuracy,
    heading: raw.heading,
    speedMps: raw.speedMps,
    rawSpeedKmh: raw.deviceSpeedKmh,
    deviceSpeedKmh: raw.deviceSpeedKmh,
    raw: {
      latitude: raw.lat,
      longitude: raw.lon,
      accuracy: raw.accuracy,
      altitude: raw.altitude,
      altitudeAccuracy: raw.altitudeAccuracy,
      heading: raw.heading,
      speedMps: raw.speedMps,
      speedKmh: raw.deviceSpeedKmh,
      timestampMs: raw.timestampMs,
    },
    receivedAtMs: now,
    accepted: Boolean(filterResult.accepted),
    rejectReason: filterResult.reason || null,
    rejectDetail: filterResult.accepted
      ? null
      : {
          reason: filterResult.reason,
          distanceFromLastM: finiteOrNull(filterResult.distanceFromLastM),
          impliedSpeedKmh: finiteOrNull(filterResult.impliedSpeedKmh),
        },
    reanchor: Boolean(filterResult.reanchor),
    impliedSpeedKmh: finiteOrNull(filterResult.impliedSpeedKmh),
    distanceFromLastM: finiteOrNull(filterResult.distanceFromLastM),
    // Kecepatan navigasi = median sampel penyaring; kecepatan perangkat mentah ada di rawSpeedKmh.
    speedKmh: filterResult.accepted ? finiteOrNull(filterResult.speedKmh) : null,
    progressM: null,
    furthestProgressM: null,
    crossTrackM: null,
    offRoute: null,
    targetId: null,
    targetLabel: null,
    remainingM: null,
    arrived: null,
  };

  state.lastRawAt = now;

  if (!filterResult.accepted) {
    state.lastRejectReason = filterResult.reason;
    state.lastRejectAt = now;
    if (inLeg) state.leg.rejectedFixes = (state.leg.rejectedFixes || 0) + 1;
    safeAppendFix(record);
    if (inLeg) {
      updateHud();
    }
    updateStatusUi();
    return;
  }

  const navFix = {
    lat: raw.lat,
    lon: raw.lon,
    accuracy: raw.accuracy,
    speedKmh: filterResult.speedKmh,
    timestampMs: raw.timestampMs,
    source: 'gps',
  };
  let headingDeg = Number.isFinite(raw.heading) ? raw.heading : null;
  const prev = state.lastAcceptedFix;
  if (!Number.isFinite(headingDeg) && prev) {
    const moved = distanceMeters(prev, navFix);
    if (moved >= 3) headingDeg = initialBearingDeg(prev, navFix);
  }
  state.lastAcceptedFix = {
    lat: raw.lat,
    lon: raw.lon,
    accuracy: raw.accuracy,
    speedKmh: filterResult.speedKmh,
    timestampMs: raw.timestampMs,
  };
  state.lastAcceptedAt = now;

  let events = [];
  if (inLeg) {
    try {
      events = state.engine.processFix(navFix) || [];
    } catch (err) {
      console.error('Mesin navigasi gagal memproses posisi:', err);
      events = [];
      safeAppendEvent('galat_aplikasi', legIndex, {
        timestampMs: now,
        message: err?.message || String(err),
        where: 'engine.processFix',
      });
    }
    const engState = state.engine.getState();
    record.progressM = finiteOrNull(engState.progressM);
    record.furthestProgressM = finiteOrNull(state.engine.furthestProgressM);
    record.crossTrackM = finiteOrNull(engState.crossTrackM);
    record.offRoute = Boolean(engState.offRoute);
    record.targetId = engState.currentTarget?.id ?? null;
    record.targetLabel = engState.currentTarget?.label ?? null;
    record.remainingM = engState.currentTarget
      ? finiteOrNull(engState.remainingToNextM)
      : null;
    record.arrived = Boolean(engState.arrived);
    record.arrivalHitCount = state.engine.arrivalHits;
    state.leg.acceptedFixes = (state.leg.acceptedFixes || 0) + 1;

    updateShipMarker({ lat: raw.lat, lon: raw.lon }, headingDeg, false);
    if (state.followMap && state.map) {
      state.map.panTo([raw.lat, raw.lon], { animate: true, duration: 0.35 });
    }

    safeAppendFix(record);
    processEngineEvents(events);
    // finalizeLeg dapat sudah mengubah fase; hanya gambar HUD jika masih berjalan.
    if (state.phase === 'running') {
      updateHud();
    }
    updateStatusUi();
    return;
  }

  // Fase menunggu (armed): posisi tetap dicatat untuk kesinambungan penyaring.
  updateShipMarker({ lat: raw.lat, lon: raw.lon }, headingDeg, false);
  safeAppendFix(record);
  updateHud();
  updateStatusUi();
}

function geoErrorMessage(err) {
  const code = Number(err?.code);
  if (code === 1) {
    return 'Izin lokasi ditolak. Aktifkan izin lokasi untuk situs ini di pengaturan browser (wajib HTTPS/localhost), lalu coba lagi.';
  }
  if (code === 2) {
    return 'Lokasi GPS tidak tersedia. Pastikan GPS aktif dan perangkat berada di luar ruangan.';
  }
  if (code === 3) {
    return 'GPS tidak memberikan posisi dalam batas waktu. Coba lagi di area terbuka.';
  }
  return err?.message ? `GPS gagal: ${err.message}` : 'GPS gagal memberikan posisi.';
}

function updateStatusUi() {
  const now = Date.now();
  const inSession = Boolean(state.session && state.session.status === 'aktif');
  if (state.storageBlocked) {
    setGpsPill('bad', 'Penyimpanan penuh');
  } else if (state.watchId != null && inSession) {
    if (state.lastAcceptedAt) {
      const ageS = (now - state.lastAcceptedAt) / 1000;
      const acc = state.lastAcceptedFix?.accuracy;
      if (ageS <= 5) {
        setGpsPill(
          'ok',
          `GPS aktif${Number.isFinite(acc) ? ` · ±${fmtId(acc, 0)} m` : ''}`,
        );
      } else if (ageS <= 15) {
        setGpsPill('warn', `GPS tertunda ${Math.floor(ageS)} dtk`);
      } else {
        setGpsPill('bad', `GPS hilang ${Math.floor(ageS)} dtk`);
      }
    } else {
      const waitS = (now - (state.watchStartedAt || now)) / 1000;
      if (waitS > 12) setGpsPill('bad', 'GPS belum dapat posisi');
      else setGpsPill('warn', 'Mencari GPS…');
    }
  } else if (state.watchId != null) {
    // Fase pengaturan: posisi live hanya ditampilkan, tidak dicatat ke sesi.
    if (state.previewGps) {
      const ageS = (now - state.previewGps.at) / 1000;
      const acc = state.previewGps.accuracy;
      if (ageS <= 8) {
        setGpsPill('ok', `GPS live${Number.isFinite(acc) ? ` · ±${fmtId(acc, 0)} m` : ''}`);
      } else if (ageS <= 20) {
        setGpsPill('warn', `GPS tertunda ${Math.floor(ageS)} dtk`);
      } else {
        setGpsPill('bad', `GPS hilang ${Math.floor(ageS)} dtk`);
      }
    } else if (state.lastGeoError?.code === 1) {
      setGpsPill('bad', 'Izin lokasi ditolak');
    } else {
      const waitS = (now - (state.watchStartedAt || now)) / 1000;
      if (waitS > 12) setGpsPill('bad', 'GPS belum dapat posisi');
      else setGpsPill('warn', 'Mencari GPS…');
    }
  } else if (state.previewGps) {
    const acc = state.previewGps.accuracy;
    setGpsPill('ok', `GPS siap${Number.isFinite(acc) ? ` · ±${fmtId(acc, 0)} m` : ''}`);
  } else if (!navigator.geolocation) {
    setGpsPill('bad', 'GPS tidak didukung');
  } else if (!window.isSecureContext) {
    setGpsPill('warn', 'GPS butuh HTTPS');
  } else {
    setGpsPill('', 'GPS belum aktif');
  }

  const banner = $('gpsLostBanner');
  if (!banner) return;
  const active = Boolean(
    state.session && state.session.status === 'aktif' && ['running', 'armed'].includes(state.phase),
  );
  let message = '';
  if (active) {
    if (state.lastGeoError) {
      const errAge = now - state.lastGeoError.at;
      if (state.lastGeoError.code === 1) {
        message = geoErrorMessage({ code: 1 });
      } else if (errAge < 12000 || !state.lastAcceptedAt) {
        message = `GPS bermasalah: ${state.lastGeoError.message}. Perekam tetap menunggu posisi valid.`;
      }
    }
    if (!message) {
      const refAt = state.lastAcceptedAt || state.watchStartedAt || now;
      const ageS = (now - refAt) / 1000;
      const limit = state.lastAcceptedAt ? 10 : 12;
      if (ageS > limit) {
        const lastRej =
          state.lastRejectReason &&
          state.lastRejectAt &&
          now - state.lastRejectAt < 20000
            ? ` Posisi terakhir ditolak: ${rejectReasonLabel(state.lastRejectReason)}.`
            : '';
        message = state.lastAcceptedAt
          ? `Sinyal GPS belum diperbarui selama ${Math.floor(ageS)} dtk. Posisi terakhir tetap ditampilkan; pengingat tidak dimulai tanpa posisi baru.${lastRej}`
          : `Belum ada posisi GPS valid setelah ${Math.floor(ageS)} dtk. Pastikan izin lokasi aktif, GPS menyala, dan berada di luar ruangan.${lastRej}`;
      }
    }
  }
  if (message) {
    banner.textContent = message;
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

function onFreshnessTick() {
  updateStatusUi();
  if (state.phase === 'running') updateRunHint();
}

// ---------------------------------------------------------------------------
// Audio, wake lock, lingkungan, dan visibilitas
// ---------------------------------------------------------------------------

function bindAudioStateListener() {
  const ctx = state.audio.ctx;
  if (!ctx || ctx.__pkAudioBound) return;
  ctx.__pkAudioBound = true;
  try {
    ctx.addEventListener('statechange', () => {
      if (
        state.session &&
        state.session.status === 'aktif' &&
        ['running', 'armed'].includes(state.phase)
      ) {
        safeAppendEvent('audio_berubah', state.leg?.index ?? null, {
          timestampMs: Date.now(),
          trigger: 'statechange',
          state: ctx.state,
          ok: ctx.state === 'running',
        });
      }
    });
  } catch (err) {
    console.error(err);
  }
}

async function requestWakeLock() {
  if (androidShell()) {
    // Layar ditahan menyala oleh flag native FLAG_KEEP_SCREEN_ON.
    state.wakeLockStatus = 'aplikasi';
    return true;
  }
  if (!navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') {
    state.wakeLockStatus = 'tidak_didukung';
    return false;
  }
  if (document.visibilityState !== 'visible') return false;
  if (state.wakeLock) return true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    state.wakeLock = lock;
    state.wakeLockStatus = 'aktif';
    lock.addEventListener('release', () => {
      if (state.wakeLock === lock) {
        state.wakeLock = null;
        if (state.wakeLockStatus === 'aktif') state.wakeLockStatus = 'terlepas';
      }
    });
    if (state.session && state.session.status === 'aktif') {
      safeAppendEvent('wake_lock', state.leg?.index ?? null, {
        timestampMs: Date.now(),
        status: 'aktif',
        trigger: 'permintaan',
      });
    }
    return true;
  } catch (err) {
    state.wakeLockStatus = 'gagal';
    if (state.session && state.session.status === 'aktif') {
      safeAppendEvent('wake_lock', state.leg?.index ?? null, {
        timestampMs: Date.now(),
        status: 'gagal',
        message: err?.message || String(err),
      });
      updateRunHint();
    }
    return false;
  }
}

function releaseWakeLock() {
  const lock = state.wakeLock;
  state.wakeLock = null;
  if (lock) {
    try {
      lock.release();
    } catch (err) {
      console.error(err);
    }
  }
}

function describeNetwork() {
  const c =
    typeof navigator !== 'undefined'
      ? navigator.connection || navigator.mozConnection || navigator.webkitConnection
      : null;
  return {
    online: Boolean(navigator.onLine),
    effectiveType: c?.effectiveType ?? null,
    downlinkMbps: finiteOrNull(c?.downlink),
    rttMs: finiteOrNull(c?.rtt),
    saveData: typeof c?.saveData === 'boolean' ? c.saveData : null,
  };
}

function captureEnvironment() {
  return {
    userAgent: navigator.userAgent,
    language: navigator.language || null,
    platform: navigator.platform || null,
    timeZone:
      typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || null
        : null,
    secureContext: Boolean(window.isSecureContext),
    online: Boolean(navigator.onLine),
    network: describeNetwork(),
    visibility: document.visibilityState,
    screen: {
      width: window.screen?.width ?? null,
      height: window.screen?.height ?? null,
      dpr: window.devicePixelRatio || 1,
    },
    standalone:
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)').matches
        : false,
    geolocation: Boolean(navigator.geolocation),
    wakeLock: Boolean(navigator.wakeLock),
    androidShell: Boolean(androidShell()),
    audioState: state.audio.state,
    reducedMotion:
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false,
  };
}

function onNetworkChange(online) {
  setNetPill(online);
  if (state.session && state.session.status === 'aktif') {
    safeAppendEvent('jaringan_berubah', state.leg?.index ?? null, {
      timestampMs: Date.now(),
      online: Boolean(online),
      trigger: online ? 'online' : 'offline',
      ...describeNetwork(),
    });
  }
  if (!online) {
    showToast(
      'Koneksi internet terputus. Peta mungkin tidak termuat; GPS dan perekam tetap berjalan.',
      3600,
    );
  }
}

function onVisibilityChange() {
  const hidden = document.visibilityState === 'hidden';
  const active = Boolean(
    state.session && state.session.status === 'aktif' && ['running', 'armed'].includes(state.phase),
  );
  if (active) {
    safeAppendEvent('visibilitas_berubah', state.leg?.index ?? null, {
      timestampMs: Date.now(),
      state: document.visibilityState,
      hidden,
    });
  }
  if (!hidden && active) {
    const legIndex = state.leg?.index ?? null;
    if (state.audio.ctx) {
      state.audio
        .resume()
        .then((res) => {
          if (state.session && state.session.status === 'aktif') {
            safeAppendEvent('audio_berubah', state.leg?.index ?? legIndex, {
              timestampMs: Date.now(),
              trigger: 'kembali_foreground',
              ok: Boolean(res?.ok),
              state: res?.state || 'tidak_diketahui',
            });
          }
        })
        .catch(() => {});
    }
    requestWakeLock();
    updateStatusUi();
  }
  if (!hidden && state.phase === 'setup' && state.watchId == null) {
    if (window.isSecureContext && navigator.geolocation) startWatch();
    updateStatusUi();
  }
}

// ---------------------------------------------------------------------------
// Mulai / lanjut / simpan / akhiri sesi (handler tombol)
// ---------------------------------------------------------------------------

function startSessionFromModel(model, audioResult) {
  const now = Date.now();
  const settings = { ...model.settings };
  const forwardRoute = model.route;
  const backwardRoute = reversedRoute(forwardRoute);

  state.settings = settings;
  state.plannedLegs = settings.maxLegs;
  state.forwardRoute = forwardRoute;
  state.backwardRoute = backwardRoute;
  state.baseRoute = forwardRoute;
  state.filter = new FixFilter({
    maxAccuracyM: settings.maxAccuracyM,
    maxSpeedKmh: settings.maxSpeedKmh,
  });
  state.lastAcceptedFix = null;
  state.lastAcceptedAt = 0;
  state.lastAcceptedHeading = null;
  state.lastRawAt = 0;
  state.lastHeading = null;
  state.lastRejectReason = null;
  state.lastRejectAt = 0;
  state.lastGeoError = null;
  state.lastGeo = null;
  state.storageBlocked = false;
  state.storageWarnedAt = 0;
  state.arrivalPending = false;
  state.followMap = true;
  state.nextLegPreview = null;
  state.arrivalPending = false;
  state.reminders.cancelAll('sesi_baru');

  const env = captureEnvironment();
  const session = store.createSession({
    source: 'gps',
    mode: settings.mode,
    plannedLegs: settings.maxLegs,
    settings,
    startPoint: { ...model.start },
    endPoint: { ...model.end },
    startMeta: state.startMeta ? { ...state.startMeta } : { source: 'manual' },
    endMeta: state.endMeta ? { ...state.endMeta } : { source: 'manual' },
    baseRoute: {
      vertices: forwardRoute.vertices.map((p) => ({ ...p })),
      totalDistanceM: forwardRoute.totalDistanceM,
    },
    legs: [],
    activeLegIndex: null,
    nextLegIndex: 1,
    legPhase: 'menunggu_mulai',
    environment: env,
    audioUnlockAtStart: audioResult || null,
    storageAtStart: { usageBytes: store.storageUsageBytes() },
  });
  state.session = session;

  safeAppendEvent('sesi_dimulai', null, {
    timestampMs: now,
    mode: settings.mode,
    plannedLegs: settings.maxLegs,
    settings,
    startPoint: session.startPoint,
    endPoint: session.endPoint,
    startMeta: session.startMeta,
    endMeta: session.endMeta,
    environment: env,
    audioUnlock: audioResult || null,
    routeDistanceM:
      settings.mode === 'campuran' ? forwardRoute.totalDistanceM : forwardRoute.totalDistanceM,
    waypointCount: model.waypoints.length,
  });

  state.watchStartedAt = Date.now();
  startWatch();
  requestWakeLock();
  if (settings.mode === 'campuran') {
    beginLeg(1, { trigger: 'otomatis' });
  } else {
    armNextLeg(1);
  }
  refreshHistory();
  return true;
}

async function onStartClick() {
  if (state.phase !== 'setup') return;
  setSetupError('');
  // Kunci titik awal pada posisi terakhir tepat sebelum Uji dimulai.
  if (state.followStartGps && state.previewGps) {
    setCoordFields('start', {
      lat: state.previewGps.lat,
      lon: state.previewGps.lon,
    });
    state.startMeta = {
      source: 'gps-live',
      accuracy: state.previewGps.accuracy,
      capturedAtMs: Date.now(),
      capturedAtIso: iso(),
    };
  }
  const model = getSetupModel();
  if (model.errors.length) {
    setSetupError(model.errors.join(' '));
    updateSetupPreview({ fit: false });
    return;
  }
  if (!window.isSecureContext) {
    setSetupError(
      'Aplikasi dibuka tanpa HTTPS/localhost. GPS di HP diblokir browser; buka lewat hosting HTTPS.',
    );
    return;
  }
  if (!navigator.geolocation) {
    setSetupError('Browser ini tidak menyediakan GPS (Geolocation API).');
    return;
  }
  let storageOk = false;
  try {
    storageOk = store.storageAvailable();
  } catch (err) {
    console.error(err);
    storageOk = false;
  }
  if (!storageOk) {
    setSetupError(
      'Penyimpanan lokal (localStorage) tidak tersedia atau diblokir browser. Nonaktifkan mode privat lalu muat ulang halaman.',
    );
    return;
  }

  const btn = $('btnStart');
  const oldText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Menyiapkan…';
  try {
    const audioResult = await state.audio.unlock();
    bindAudioStateListener();
    if (!window.isSecureContext || !navigator.geolocation) {
      setSetupError('GPS tidak lagi tersedia. Muat ulang halaman lalu coba lagi.');
      return;
    }
    const ok = startSessionFromModel(model, audioResult);
    if (ok) {
      state.followStartGps = false;
      updateStartFollowHint();
    }
    if (ok && audioResult && !audioResult.ok) {
      showToast(
        `Sesi dimulai, tetapi audio belum dapat diaktifkan (${audioResult.state}). Naikkan volume media lalu uji bunyi.`,
        4600,
      );
    }
  } catch (err) {
    console.error('Gagal memulai sesi:', err);
    setSetupError(`Gagal memulai sesi: ${err?.message || 'kesalahan tidak diketahui'}`);
    if (!state.session) {
      try {
        store.setActiveSessionId(null);
      } catch (e) {
        console.error(e);
      }
    }
  } finally {
    btn.disabled = false;
    btn.textContent = oldText;
  }
}

async function onStartNextLegClick() {
  if (state.phase !== 'armed' || !state.session || state.session.status !== 'aktif') return;
  const nextNumber = (state.session.legs.length || 0) + 1;
  if (nextNumber > state.plannedLegs) {
    finishSession('semua_uji_selesai');
    return;
  }
  try {
    await state.audio.resume();
  } catch (err) {
    console.error(err);
  }
  bindAudioStateListener();
  if (state.phase !== 'armed' || !state.session) return;
  if (state.watchId == null) startWatch();
  requestWakeLock();
  beginLeg(nextNumber, {
    trigger:
      (state.session.legs.length || 0) === 0 ? 'tombol_mulai_awal' : 'tombol_mulai_berikutnya',
  });
}

function onSaveLegClick() {
  if (state.phase !== 'running' || !state.leg) return;
  const legIndex = state.leg.index;
  const saved = finalizeLeg('simpan_manual', { trigger: 'tombol_simpan' });
  if (!saved) return;
  if (state.phase !== 'complete') {
    // Toast rinci ditampilkan oleh afterLegSaved; ini hanya penanda tambahan bila perlu.
    if (saved.status === 'sebagian') {
      showToast(`Uji ${legIndex} disimpan sebagian.`, 2400);
    }
  }
}

function onEndSessionClick() {
  if (!state.session || state.session.status !== 'aktif') return;
  const running = state.phase === 'running' && state.leg;
  const message = running
    ? `Akhiri sesi sekarang? Uji ${state.leg.index} yang sedang berjalan akan disimpan sebagai sebagian dan sesi ditandai dihentikan. Data tetap dapat diekspor.`
    : 'Akhiri sesi sekarang? Sesi ditandai dihentikan; data yang sudah terekam tetap dapat diekspor.';
  if (!window.confirm(message)) return;
  endSession('akhiri_sesi');
}

function endSession(reason = 'akhiri_sesi') {
  if (!state.session || state.session.status !== 'aktif') return;
  if (state.phase === 'running' && state.leg) {
    finalizeLeg('sesi_diakhiri', {
      closing: true,
      trigger: 'tombol_akhiri',
      endReason: 'sesi_diakhiri',
    });
  }
  finishSession(reason);
}

async function onStartNextLegClickGuard() {
  // Cadangan jika tombol ditekan dua kali sangat cepat.
  if (state.phase !== 'armed') return;
  await onStartNextLegClick();
}

async function captureGpsForStart() {
  if (state.phase !== 'setup') return;
  if (!window.isSecureContext) {
    setSetupError(
      'Fitur GPS membutuhkan HTTPS atau localhost. Halaman ini tidak aman untuk geolocation di HP.',
    );
    return;
  }
  if (!navigator.geolocation) {
    setSetupError('Browser ini tidak mendukung GPS (Geolocation API).');
    return;
  }
  const btn = $('btnUseGps');
  const oldText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Mengambil lokasi…';
  setSetupError('');
  try {
    let fix = null;
    if (state.previewGps && Date.now() - state.previewGps.at <= 10000) {
      fix = {
        lat: state.previewGps.lat,
        lon: state.previewGps.lon,
        accuracy: state.previewGps.accuracy,
      };
    }
    if (!fix) {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 20000,
          maximumAge: 0,
        });
      });
      const c = position.coords || {};
      const lat = Number(c.latitude);
      const lon = Number(c.longitude);
      if (!isValidLatLon(lat, lon)) {
        setSetupError('GPS mengembalikan koordinat yang tidak valid. Coba lagi.');
        return;
      }
      fix = { lat, lon, accuracy: finiteOrNull(c.accuracy) };
      state.previewGps = { ...fix, at: Date.now() };
    }

    setCoordFields('start', fix);
    state.followStartGps = true;
    state.startMeta = {
      source: 'gps-live',
      accuracy: fix.accuracy,
      capturedAtMs: Date.now(),
      capturedAtIso: iso(),
    };
    state.lastLiveFix = { lat: fix.lat, lon: fix.lon };
    state.didCenterOnLive = true;
    updateShipMarker(fix);
    updateAccuracyCircle(fix, fix.accuracy);
    updateStartFollowHint();
    updateSetupPreview({ fit: false });
    updateStatusUi();
    if (state.map) {
      state.map.setView([fix.lat, fix.lon], Math.max(state.map.getZoom(), 16));
    }
    if (state.watchId == null) startWatch();
    showToast(
      `Titik awal mengikuti lokasi Anda${Number.isFinite(fix.accuracy) ? ` (±${fmtId(fix.accuracy, 0)} m)` : ''}. Rute dikunci saat Uji dimulai.`,
      4600,
    );
  } catch (err) {
    setSetupError(geoErrorMessage(err));
  } finally {
    btn.disabled = false;
    btn.textContent = oldText;
  }
}

async function onLocateClick() {
  if (state.phase !== 'setup' && state.lastAcceptedFix && state.map) {
    state.followMap = true;
    updateShipMarker(state.lastAcceptedFix);
    updateAccuracyCircle(state.lastAcceptedFix, state.lastAcceptedFix.accuracy);
    state.map.setView(
      [state.lastAcceptedFix.lat, state.lastAcceptedFix.lon],
      Math.max(state.map.getZoom(), 15),
      { animate: true },
    );
    return;
  }
  if (!navigator.geolocation) {
    showToast('Browser ini tidak mendukung GPS.', 2800);
    return;
  }
  if (!window.isSecureContext) {
    showToast('GPS membutuhkan HTTPS atau localhost.', 3200);
    return;
  }
  try {
    let point = null;
    if (state.previewGps && Date.now() - state.previewGps.at <= 8000) {
      point = {
        lat: state.previewGps.lat,
        lon: state.previewGps.lon,
        accuracy: state.previewGps.accuracy,
      };
    }
    if (!point) {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
      });
      const lat = Number(position.coords?.latitude);
      const lon = Number(position.coords?.longitude);
      const accuracy = finiteOrNull(position.coords?.accuracy);
      if (!isValidLatLon(lat, lon)) {
        showToast('Lokasi GPS tidak valid.', 2800);
        return;
      }
      point = { lat, lon, accuracy };
    }
    if (state.phase === 'setup') {
      state.previewGps = { ...point, at: Date.now() };
      state.lastLiveFix = { lat: point.lat, lon: point.lon };
      state.didCenterOnLive = true;
    }
    updateShipMarker(point);
    updateAccuracyCircle(point, point.accuracy);
    if (state.map) {
      state.map.setView([point.lat, point.lon], Math.max(state.map.getZoom(), 16), {
        animate: true,
      });
    }
    if (state.watchId == null) startWatch();
    updateStatusUi();
    showToast(
      `Lokasi Anda ditampilkan${Number.isFinite(point.accuracy) ? ` (±${fmtId(point.accuracy, 0)} m)` : ''}. Posisi terus diperbarui.`,
      3200,
    );
  } catch (err) {
    showToast(geoErrorMessage(err), 4200);
  }
}

function currentRouteForFit() {
  if (state.phase === 'setup') return state.previewRoute;
  if (state.leg?.route) return state.leg.route;
  if (state.nextLegPreview?.route) return state.nextLegPreview.route;
  if (state.session?.baseRoute?.vertices?.length) {
    const verts = state.session.baseRoute.vertices;
    const last = state.session.legs?.[state.session.legs.length - 1];
    const reversed = last && last.index % 2 === 1;
    return { vertices: reversed ? verts.slice().reverse() : verts };
  }
  return null;
}

function onFitClick() {
  const route = currentRouteForFit();
  if (!route?.vertices?.length) {
    showToast('Belum ada rute untuk ditampilkan.', 2400);
    return;
  }
  fitRoute(route);
}

// ---------------------------------------------------------------------------
// Riwayat, ringkasan, ekspor, dan reset
// ---------------------------------------------------------------------------

function summaryTitleFor(session) {
  const ms = Number(session?.createdAtMs || session?.createdAt);
  if (!Number.isFinite(ms)) return 'Ringkasan sesi';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return 'Ringkasan sesi';
  const day = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
  const time = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  return `Sesi ${day} · ${time}`;
}

function refreshHistory() {
  const container = $('historyList');
  if (!container) return;
  let sessions = [];
  try {
    sessions = store.listSessions();
  } catch (err) {
    console.error('Gagal membaca riwayat sesi:', err);
    container.innerHTML =
      '<div class="history-empty">Riwayat tidak dapat dibaca dari penyimpanan lokal perangkat.</div>';
    return;
  }
  renderHistoryList(container, sessions);
}

function runExport(kind, sessionId) {
  if (!sessionId) return;
  try {
    let filename = '';
    if (kind === 'json') filename = exportSessionJson(sessionId);
    else if (kind === 'gpx') filename = exportGpx(sessionId);
    else if (kind === 'csv-fixes') filename = exportFixesCsv(sessionId);
    else if (kind === 'csv-events') filename = exportEventsCsv(sessionId);
    else throw new Error('Jenis ekspor tidak dikenal.');
    showToast(`Ekspor dibuat: ${filename}`, 4000);
  } catch (err) {
    console.error('Ekspor gagal:', err);
    showToast(`Ekspor gagal: ${err?.message || 'kesalahan tidak diketahui'}`, 4400);
  }
}

function openSummary(sessionId) {
  let session = null;
  let fixes = [];
  let events = [];
  let report = null;
  try {
    session = store.loadSession(sessionId);
    if (!session) {
      showToast('Sesi tidak ditemukan di penyimpanan perangkat.', 3000);
      refreshHistory();
      return;
    }
    fixes = store.loadFixes(sessionId);
    events = store.loadEvents(sessionId);
    report = buildSessionReport(session, fixes, events);
  } catch (err) {
    console.error('Gagal membangun ringkasan:', err);
    showToast('Gagal membuka ringkasan sesi.', 3200);
    return;
  }

  const liveRecording = Boolean(
    state.session &&
      state.session.id === sessionId &&
      state.session.status === 'aktif' &&
      ['running', 'armed'].includes(state.phase),
  );
  state.viewSessionId = sessionId;
  $('summaryContent').innerHTML = renderSummaryReport(report, session);
  $('summaryTitle').textContent = summaryTitleFor(session);
  $('btnNewSessionFromSummary').textContent = liveRecording ? 'Kembali ke Uji' : 'Sesi baru';
  showPane('summary');
  if (!liveRecording) {
    state.phase = 'summary';
  }
}

function resetToSetup() {
  if (state.phase === 'running' || (state.session && state.session.status === 'aktif')) {
    return;
  }
  stopWatch();
  releaseWakeLock();
  state.reminders.cancelAll('reset');
  state.leg = null;
  state.engine = null;
  state.session = null;
  state.nextLegPreview = null;
  state.viewSessionId = null;
  state.arrivalPending = false;
  state.storageBlocked = false;
  state.storageWarnedAt = 0;
  state.lastAcceptedFix = null;
  state.lastAcceptedAt = 0;
  state.lastAcceptedHeading = null;
  state.lastRawAt = 0;
  state.lastHeading = null;
  state.followMap = true;
  state.lastRejectReason = null;
  state.lastRejectAt = 0;
  state.lastGeoError = null;
  state.lastGeo = null;
  state.lastPermissionToastAt = 0;
  state.lastLiveFix = null;
  state.followStartGps = false;
  state.didCenterOnLive = false;
  state.mapTouched = false;

  if (state.accuracyCircle && state.map) {
    state.map.removeLayer(state.accuracyCircle);
  }
  state.accuracyCircle = null;
  if (state.shipMarker && state.map) {
    state.map.removeLayer(state.shipMarker);
  }
  state.shipMarker = null;

  for (const id of ['offRouteBanner', 'gpsLostBanner', 'manualArrivalBanner', 'armedPanel', 'completePanel']) {
    $(id)?.classList.add('hidden');
  }
  const btnSave = $('btnSaveLeg');
  if (btnSave) {
    btnSave.classList.remove('hidden');
    btnSave.disabled = false;
    btnSave.textContent = 'Simpan Uji Sekarang';
  }
  $('btnEndSession')?.classList.remove('hidden');

  state.phase = 'setup';
  endPickMode();
  showPane('setup');
  updateStartFollowHint();
  updateSetupPreview({ fit: true });
  refreshHistory();
  if (window.isSecureContext && navigator.geolocation) startWatch();
  updateStatusUi();
}

function onNewSessionClick() {
  if (
    state.session &&
    state.session.status === 'aktif' &&
    ['running', 'armed'].includes(state.phase)
  ) {
    showPane('run');
    updateHud();
    return;
  }
  resetToSetup();
}

function handleHistoryAction(action, id) {
  if (!id || !action) return;
  if (action === 'open') {
    openSummary(id);
    return;
  }
  if (action === 'export-json') {
    runExport('json', id);
    return;
  }
  if (action === 'export-fixes') {
    runExport('csv-fixes', id);
    return;
  }
  if (action === 'export-events') {
    runExport('csv-events', id);
    return;
  }
  if (action === 'export-gpx') {
    runExport('gpx', id);
    return;
  }
  if (action === 'delete') {
    if (state.session && state.session.id === id && state.session.status === 'aktif') {
      showToast('Sesi sedang berjalan. Akhiri sesi terlebih dahulu sebelum menghapus.', 3400);
      return;
    }
    let s = null;
    try {
      s = store.loadSession(id);
    } catch (err) {
      console.error(err);
    }
    const label = s ? summaryTitleFor(s) : 'sesi ini';
    if (
      !window.confirm(
        `Hapus ${label}? Seluruh posisi GPS mentah dan kejadian pada sesi ini akan dihapus permanen dari perangkat ini.`,
      )
    ) {
      return;
    }
    try {
      store.deleteSession(id);
    } catch (err) {
      console.error('Gagal menghapus sesi:', err);
      showToast('Gagal menghapus sesi dari penyimpanan.', 3200);
      return;
    }
    if (state.session && state.session.id === id && state.session.status !== 'aktif') {
      state.session = null;
    }
    if (state.viewSessionId === id) {
      state.viewSessionId = null;
      if (state.phase === 'summary') {
        resetToSetup();
        showToast('Sesi dihapus dari perangkat.', 2500);
        return;
      }
    }
    refreshHistory();
    showToast('Sesi dihapus dari perangkat.', 2500);
    return;
  }
}

function recoverInterruptedSession() {
  let activeId = null;
  try {
    activeId = store.getActiveSessionId();
  } catch (err) {
    console.error(err);
    return false;
  }
  if (!activeId) return false;

  let session = null;
  try {
    session = store.loadSession(activeId);
  } catch (err) {
    console.error(err);
  }
  if (!session) {
    try {
      store.setActiveSessionId(null);
    } catch (err) {
      console.error(err);
    }
    return false;
  }
  if (session.status !== 'aktif') {
    try {
      store.setActiveSessionId(null);
    } catch (err) {
      console.error(err);
    }
    return false;
  }

  const now = Date.now();
  session.status = 'terputus';
  session.phase = 'terputus';
  session.endedAtMs = now;
  session.endedAtIso = iso(now);
  session.endReason = 'aplikasi_ditutup_sebelum_selesai';
  session.activeLegIndex = null;
  session.nextLegIndex = null;
  session.legPhase = 'terputus';

  let activeLeg = null;
  for (const leg of session.legs || []) {
    if (leg.status === 'berjalan') {
      leg.status = 'sebagian';
      leg.endReason = 'terputus';
      leg.endedAtMs = now;
      leg.endedAt = iso(now);
      activeLeg = leg;
    } else if (!leg.endedAtMs) {
      leg.endedAtMs = now;
      leg.endedAt = iso(now);
    }
  }

  try {
    store.saveSession(session);
    store.appendEvent(session, 'sesi_terputus', activeLeg ? activeLeg.index : null, {
      timestampMs: now,
      reason: 'aplikasi_ditutup_sebelum_selesai',
      lastLegIndex: activeLeg?.index ?? null,
      fixesLogged: session.fixCount || 0,
      note: 'Sesi aktif ditemukan saat aplikasi dibuka kembali; status diubah menjadi terputus dan data tetap dapat diekspor.',
    });
    store.setActiveSessionId(null);
  } catch (err) {
    console.error('Gagal menandai sesi terputus:', err);
  }

  refreshHistory();
  openSummary(session.id);
  showToast(
    'Sesi sebelumnya terputus saat aplikasi ditutup. Data yang terekam tetap tersimpan dan dapat diekspor.',
    5200,
  );
  return true;
}

// ---------------------------------------------------------------------------
// Pengikatan UI dan inisialisasi
// ---------------------------------------------------------------------------

function bindUi() {
  const onClick = (id, handler) => {
    const el = $(id);
    if (el) el.addEventListener('click', handler);
  };

  const toggleSheet = () => {
    const sheet = $('sheet');
    if (!sheet) return;
    setSheetCollapsed(!sheet.classList.contains('collapsed'));
  };
  onClick('sheetHandle', toggleSheet);
  onClick('btnSheetToggle', toggleSheet);

  onClick('btnLocate', () => {
    onLocateClick();
  });
  onClick('btnZoomIn', () => state.map?.zoomIn());
  onClick('btnZoomOut', () => state.map?.zoomOut());
  onClick('btnFit', onFitClick);

  for (const prefix of ['start', 'end']) {
    for (const suffix of ['Lat', 'Lon']) {
      const el = $(`${prefix}${suffix}`);
      if (!el) continue;
      el.addEventListener('input', () => onCoordsInput(prefix));
      el.addEventListener('change', () => onCoordsCommit());
    }
  }

  onClick('btnUseGps', () => {
    captureGpsForStart();
  });
  document.querySelectorAll('[data-pick]').forEach((btn) => {
    btn.addEventListener('click', () => togglePickMode(btn.dataset.pick));
  });

  const presetWrap = $('intervalPresets');
  if (presetWrap) {
    presetWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-interval-m]');
      if (!btn) return;
      applyIntervalPreset(Number(btn.dataset.intervalM));
    });
  }

  for (const id of [
    'intervalValue',
    'intervalUnit',
    'warningFraction',
    'repeatGap',
    'maxLegs',
    'sessionMode',
  ]) {
    const el = $(id);
    if (!el) continue;
    const handler = () => {
      setSetupError('');
      updateSetupPreview({ fit: false });
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  }

  const analysisWrap = $('analysisIntervals');
  if (analysisWrap) {
    analysisWrap.addEventListener('change', (e) => {
      if (e.target && e.target.matches && e.target.matches('input[type="checkbox"]')) {
        setSetupError('');
        updateSetupPreview({ fit: false });
      }
    });
  }

  onClick('btnTestSound', async () => {
    try {
      const res = await state.audio.test();
      bindAudioStateListener();
      if (res?.ok) {
        showToast('Tes bunyi dan getar dijalankan. Pastikan volume media terdengar.', 3000);
      } else {
        showToast(
          `Audio belum dapat dibunyikan (${res?.state || 'tidak diketahui'}). Periksa izin audio browser.`,
          4000,
        );
      }
    } catch (err) {
      console.error(err);
      showToast('Tes bunyi gagal dijalankan.', 3000);
    }
  });

  onClick('btnStart', () => {
    onStartClick();
  });
  onClick('btnSaveLeg', onSaveLegClick);
  onClick('btnEndSession', onEndSessionClick);
  onClick('btnStartNextLeg', () => {
    onStartNextLegClickGuard();
  });
  onClick('btnShowSummary', () => {
    if (state.session) openSummary(state.session.id);
    else if (state.viewSessionId) openSummary(state.viewSessionId);
  });
  onClick('btnNewSessionFromSummary', onNewSessionClick);

  const historyList = $('historyList');
  if (historyList) {
    historyList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-history-action]');
      if (!btn) return;
      handleHistoryAction(btn.dataset.historyAction, btn.dataset.id);
    });
  }

  const summaryContent = $('summaryContent');
  if (summaryContent) {
    summaryContent.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-export]');
      if (!btn) return;
      const id = btn.dataset.id || state.viewSessionId;
      if (!id) return;
      runExport(btn.dataset.export, id);
    });
  }
}

function init() {
  state.reminders = new ReminderController({
    alarm: state.audio,
    onBeep: handleReminderBeep,
    onComplete: handleReminderComplete,
  });
  state.storageBlocked = false;
  state.storageWarnedAt = 0;
  state.followMap = true;
  state.lastRejectReason = null;
  state.lastRejectAt = 0;
  state.lastGeoError = null;
  state.lastPermissionToastAt = 0;
  state.lastRuntimeErrorAt = 0;
  state.previewGps = null;
  state.previewSettings = null;
  state.nextLegPreview = null;
  state.lastLiveFix = null;
  state.followStartGps = false;
  state.didCenterOnLive = false;
  state.mapTouched = false;
  state.accuracyCircle = null;

  initMap();
  if (state.map) {
    state.map.on('dragstart', () => {
      state.followMap = false;
      state.mapTouched = true;
    });
  }
  bindUi();
  updateStartFollowHint();

  const insecure = !window.isSecureContext || !navigator.geolocation;
  const notice = $('insecureNotice');
  if (notice) {
    notice.classList.toggle('hidden', !insecure);
    if (!window.isSecureContext) {
      notice.textContent =
        'Halaman ini tidak berada di HTTPS/localhost. Fitur GPS di HP biasanya diblokir; buka lewat hosting HTTPS.';
    } else if (!navigator.geolocation) {
      notice.textContent =
        'Browser ini tidak menyediakan GPS (Geolocation API). Gunakan browser lain yang mendukung lokasi.';
    }
  }
  setNetPill(navigator.onLine);

  window.addEventListener('online', () => onNetworkChange(true));
  window.addEventListener('offline', () => onNetworkChange(false));
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', () => {
    releaseWakeLock();
  });

  updateSetupPreview({ fit: false });
  refreshHistory();
  updateStatusUi();
  state.freshnessTimer = setInterval(onFreshnessTick, 1000);

  const recovered = recoverInterruptedSession();
  if (!recovered) showPane('setup');
  if (!recovered && window.isSecureContext && navigator.geolocation) {
    startWatch();
    updateStatusUi();
  }
}

init();
