/*
 * Ekspor hasil uji: JSON lengkap, CSV posisi, CSV kejadian, dan GPX.
 * CSV memakai pemisah titik koma + koma desimal agar nyaman dibuka di
 * Excel berlokal Indonesia. Nilai presisi penuh tetap tersedia di JSON.
 */

import {
  buildSessionReport,
} from './summary.js';
import {
  loadEvents,
  loadFixes,
  loadSession,
} from './storage.js';
import { formatCoord } from './geo.js';

function stampForFile(ms = Date.now()) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(
    d.getHours(),
  )}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function safeName(value) {
  return String(value || 'sesi').replace(/[^a-zA-Z0-9._-]+/g, '-');
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[;"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function csvNumber(value, digits = 6) {
  if (!Number.isFinite(Number(value))) return '';
  return Number(value).toFixed(digits).replace('.', ',');
}

function jsonEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function downloadBlob(filename, content, mime, withBom = false) {
  const prefix = withBom ? '\uFEFF' : '';
  const text = `${prefix}${content}`;
  const bridge = typeof window !== 'undefined' ? window.PosisiKapalAndroid : null;
  if (bridge && typeof bridge.saveTextFile === 'function') {
    try {
      bridge.saveTextFile(filename, mime, text);
      return;
    } catch (err) {
      console.warn('Simpan lewat aplikasi Android gagal; memakai unduhan browser.', err);
    }
  }
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function buildExportPayload(sessionId) {
  const session = loadSession(sessionId);
  if (!session) throw new Error('Sesi tidak ditemukan.');
  const fixes = loadFixes(sessionId);
  const events = loadEvents(sessionId);
  const report = buildSessionReport(session, fixes, events);
  return {
    exportedAt: new Date().toISOString(),
    app: 'Posisi Kapal — Versi Uji Darat',
    schema: 'posisi-kapal/uji-darat/1',
    session,
    fixes,
    events,
    report,
  };
}

export function exportSessionJson(sessionId) {
  const payload = buildExportPayload(sessionId);
  const base = `posisi-kapal_uji_${stampForFile(payload.session.createdAt)}_${safeName(
    sessionId,
  )}`;
  downloadBlob(
    `${base}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8',
  );
  return `${base}.json`;
}

export function exportFixesCsv(sessionId) {
  const session = loadSession(sessionId);
  if (!session) throw new Error('Sesi tidak ditemukan.');
  const fixes = loadFixes(sessionId);
  const headers = [
    'seq',
    'waktu_iso',
    'waktu_ms',
    'uji',
    'fase',
    'sumber',
    'lat',
    'lon',
    'akurasi_m',
    'altitude_m',
    'altitude_akurasi_m',
    'kecepatan_nav_kmh',
    'kecepatan_nav_knot',
    'kecepatan_gps_kmh',
    'heading_deg',
    'diterima',
    'alasan_tolak',
    'anchor_ulang',
    'progres_m',
    'jarak_menyamping_m',
    'di_luar_rute',
    'target_berikut',
    'sisa_ke_target_m',
  ];
  const lines = [headers.join(';')];
  for (const f of fixes) {
    lines.push(
      [
        f.seq,
        f.iso || '',
        f.timestampMs ?? '',
        f.legIndex ?? '',
        f.phase ?? '',
        f.source ?? '',
        csvNumber(f.lat, 7),
        csvNumber(f.lon, 7),
        csvNumber(f.accuracy, 2),
        csvNumber(f.altitude, 2),
        csvNumber(f.altitudeAccuracy, 2),
        csvNumber(f.speedKmh, 2),
        csvNumber(Number(f.speedKmh) / 1.852, 2),
        csvNumber(f.rawSpeedKmh ?? f.deviceSpeedKmh, 2),
        csvNumber(f.heading, 1),
        f.accepted ? 'ya' : 'tidak',
        f.rejectReason || '',
        f.reanchor ? 'ya' : 'tidak',
        csvNumber(f.progressM, 1),
        csvNumber(f.crossTrackM, 1),
        f.offRoute ? 'ya' : 'tidak',
        f.targetLabel || '',
        csvNumber(f.remainingM, 1),
      ].join(';'),
    );
  }
  const base = `posisi-kapal_gps_${stampForFile(session.createdAt)}_${safeName(sessionId)}`;
  downloadBlob(
    `${base}.csv`,
    lines.join('\r\n'),
    'text/csv;charset=utf-8',
    true,
  );
  return `${base}.csv`;
}

export function exportEventsCsv(sessionId) {
  const session = loadSession(sessionId);
  if (!session) throw new Error('Sesi tidak ditemukan.');
  const events = loadEvents(sessionId);
  const headers = [
    'seq',
    'waktu_iso',
    'waktu_ms',
    'uji',
    'tipe',
    'target_id',
    'target',
    'repeat',
    'alasan',
    'sisa_m',
    'peringatan_m',
    'kecepatan_kmh',
    'progres_m',
    'jarak_menyamping_m',
    'jarak_tujuan_m',
    'bunyi_dimainkan',
    'audio_ok',
    'data_json',
  ];
  const lines = [headers.join(';')];
  for (const e of events) {
    const d = e.data || {};
    lines.push(
      [
        e.seq,
        e.iso || '',
        e.timestampMs ?? '',
        e.legIndex ?? '',
        e.type,
        d.targetId || '',
        d.targetLabel || '',
        d.repeat ?? '',
        d.reason || '',
        csvNumber(d.remainingM, 1),
        csvNumber(d.warningM, 1),
        csvNumber(d.speedKmh, 2),
        csvNumber(d.progressM ?? d.legProgressM, 1),
        csvNumber(d.crossTrackM, 1),
        csvNumber(d.endpointOffsetM, 1),
        d.beepsPlayed ?? d.beeps ?? '',
        typeof d.audioOk === 'boolean' ? (d.audioOk ? 'ya' : 'tidak') : '',
        csvEscape(JSON.stringify(d)),
      ].join(';'),
    );
  }
  const base = `posisi-kapal_kejadian_${stampForFile(session.createdAt)}_${safeName(sessionId)}`;
  downloadBlob(
    `${base}.csv`,
    lines.join('\r\n'),
    'text/csv;charset=utf-8',
    true,
  );
  return `${base}.csv`;
}

export function exportGpx(sessionId) {
  const session = loadSession(sessionId);
  if (!session) throw new Error('Sesi tidak ditemukan.');
  const fixes = loadFixes(sessionId);
  const legs = session.legs || [];
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Posisi Kapal Versi Uji Darat" xmlns="http://www.topografix.com/GPX/1/1" xmlns:pk="https://posisi-kapal.local/schema/1">',
    `<metadata><name>${jsonEscape(`Uji Darat ${session.id}`)}</name><time>${new Date(
      session.createdAt,
    ).toISOString()}</time></metadata>`,
  ];

  for (const leg of legs) {
    for (const w of (leg.waypoints || [])) {
      lines.push(
        `<wpt lat="${Number(w.lat).toFixed(7)}" lon="${Number(w.lon).toFixed(7)}"><name>${jsonEscape(
          `U${leg.index} ${w.label}`,
        )}</name><desc>${jsonEscape(
          `jarak ${Math.round(w.distanceM)} m dari awal Uji ${leg.index}`,
        )}</desc></wpt>`,
      );
    }
    const points = fixes.filter(
      (f) => f.legIndex === leg.index && f.phase === 'leg' && f.accepted,
    );
    if (!points.length) continue;
    lines.push(
      `<trk><name>${jsonEscape(`Uji ${leg.index} ${leg.direction || ''}`)}</name><trkseg>`,
    );
    for (const f of points) {
      lines.push(`<trkpt lat="${Number(f.lat).toFixed(7)}" lon="${Number(f.lon).toFixed(7)}">`);
      if (Number.isFinite(Number(f.altitude))) {
        lines.push(`<ele>${Number(f.altitude).toFixed(1)}</ele>`);
      }
      lines.push(`<time>${new Date(f.timestampMs).toISOString()}</time>`);
      lines.push('<extensions>');
      lines.push(`<pk:accuracy>${Number(f.accuracy).toFixed(1)}</pk:accuracy>`);
      if (Number.isFinite(Number(f.speedKmh))) {
        lines.push(`<pk:speedKmh>${Number(f.speedKmh).toFixed(2)}</pk:speedKmh>`);
      }
      if (Number.isFinite(Number(f.progressM))) {
        lines.push(`<pk:progressM>${Number(f.progressM).toFixed(1)}</pk:progressM>`);
      }
      lines.push(`<pk:source>${jsonEscape(f.source || 'gps')}</pk:source>`);
      lines.push('</extensions></trkpt>');
    }
    lines.push('</trkseg></trk>');
  }
  lines.push('</gpx>');
  const base = `posisi-kapal_jejak_${stampForFile(session.createdAt)}_${safeName(sessionId)}`;
  downloadBlob(
    `${base}.gpx`,
    lines.join('\n'),
    'application/gpx+xml;charset=utf-8',
  );
  return `${base}.gpx`;
}

export function exportLabelForSession(session) {
  if (!session) return '';
  const date = new Date(session.createdAt);
  return `${date.toLocaleString('id-ID')} · ${session.legs?.length || 0} uji`;
}

export { formatCoord };
