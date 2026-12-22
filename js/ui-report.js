/*
 * Perender HTML untuk riwayat sesi dan ringkasan hasil.
 * Tidak mengikat event; app.js menangani klik lewat atribut data-*.
 */

import { M_PER_NMI } from './geo.js';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function num(value, digits = 1) {
  if (!Number.isFinite(Number(value))) return '—';
  return Number(value).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function dist(m) {
  if (!Number.isFinite(Number(m))) return '—';
  const v = Number(m);
  if (Math.abs(v) < 1000) return `${Math.round(v)} m`;
  return `${num(v / 1000, 2)} km`;
}

function distBoth(m) {
  if (!Number.isFinite(Number(m))) return '—';
  const v = Number(m);
  return `${dist(v)} (${num(v / M_PER_NMI, 2)} nmi)`;
}

function speedBoth(kmh) {
  if (!Number.isFinite(Number(kmh))) return '—';
  return `${num(kmh, 1)} km/jam (${num(kmh / 1.852, 1)} kn)`;
}

function intervalLabel(m) {
  const v = Number(m);
  if (!Number.isFinite(v)) return '—';
  if (v < 1000) return `${Math.round(v)} m`;
  return `${num(v / 1000, 2)} km`;
}

function dateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function duration(seconds) {
  if (!Number.isFinite(Number(seconds))) return '—';
  const s = Math.max(0, Math.round(Number(seconds)));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h} j ${m % 60} m ${r} dtk`;
  }
  return `${m} m ${r} dtk`;
}

function statusLabel(session) {
  if (session.status === 'selesai') return 'Selesai';
  if (session.status === 'dihentikan') return 'Dihentikan';
  if (session.status === 'terputus') return 'Terputus';
  return 'Belum selesai';
}

function statusClass(session) {
  if (session.status === 'selesai') return 'done';
  if (session.status === 'aktif' || session.status === 'terputus') return 'active';
  return '';
}

function modeLabel(mode) {
  if (mode === 'campuran') return 'Campuran';
  if (mode === 'manual') return 'Manual';
  return mode || '—';
}

export function renderHistoryList(container, sessions) {
  if (!sessions.length) {
    container.innerHTML =
      '<div class="history-empty">Belum ada sesi tersimpan di perangkat ini.</div>';
    return;
  }
  container.innerHTML = sessions
    .map((s) => {
      const legs = Array.isArray(s.legs) ? s.legs.length : 0;
      const planned = Number(s.plannedLegs) || 0;
      const source = s.source === 'simulasi' ? 'Simulasi' : 'GPS';
      return `
        <div class="history-item">
          <div class="history-top">
            <div>
              <div class="history-title">Uji Darat · ${esc(dateTime(s.createdAtIso || s.createdAt))}</div>
              <div class="history-meta">${legs}/${planned} Uji · ${esc(source)} · ${esc(modeLabel(s.mode))}</div>
            </div>
            <span class="history-tag ${statusClass(s)}">${esc(statusLabel(s))}</span>
          </div>
          <div class="btn-row">
            <button class="btn btn-primary small" type="button" data-history-action="open" data-id="${esc(s.id)}">Buka ringkasan</button>
            <button class="btn btn-ghost small" type="button" data-history-action="export-json" data-id="${esc(s.id)}">JSON</button>
            <button class="btn btn-ghost small" type="button" data-history-action="export-fixes" data-id="${esc(s.id)}">CSV GPS</button>
            <button class="btn btn-ghost small" type="button" data-history-action="export-events" data-id="${esc(s.id)}">CSV kejadian</button>
            <button class="btn btn-ghost small" type="button" data-history-action="export-gpx" data-id="${esc(s.id)}">GPX</button>
            <button class="btn btn-danger small" type="button" data-history-action="delete" data-id="${esc(s.id)}">Hapus</button>
          </div>
        </div>`;
    })
    .join('');
}

function renderTargets(targets) {
  if (!targets.length) return '';
  const rows = targets
    .map((t) => {
      let status = 'Belum';
      let cls = '';
      if (t.missed) {
        status = 'Terlewat';
        cls = 'bad-text';
      } else if (t.passed) {
        status = 'Terlewati';
        cls = t.completeThreeBeeps ? 'ok-text' : 'warn-text';
      } else if (t.warningTriggered) {
        status = 'Sedang diberi peringatan';
        cls = 'warn-text';
      }
      const trigger = t.warningTriggered
        ? `${dist(t.warningStartRemainingM)} sebelum`
        : '—';
      const beepText = t.warningTriggered
        ? `${t.beepsBeforePass}/${t.beeps}${
            t.beepsAfterPass ? ` (+${t.beepsAfterPass} lewat)` : ''
          }`
        : '0';
      return `<tr>
        <td>${esc(t.label)}</td>
        <td>${esc(dist(t.distanceM))}</td>
        <td>${esc(trigger)}</td>
        <td>${esc(beepText)}</td>
        <td class="${cls}">${esc(status)}</td>
      </tr>`;
    })
    .join('');
  return `<table class="target-table">
    <thead><tr><th>Target</th><th>Jarak</th><th>Peringatan</th><th>Bunyi</th><th>Status</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function renderLegCard(leg) {
  const acc = leg.gps?.accuracy || {};
  const rejected = leg.gps?.rejectionReasons || {};
  const rejectText = Object.entries(rejected)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
  const complete = leg.status === 'selesai';
  return `<div class="leg-card">
    <div class="leg-card-head">
      <div>
        <div class="leg-card-title">Uji ${esc(leg.index)} · ${esc(leg.direction || '')}</div>
        <div class="leg-card-sub">${esc(dateTime(leg.startedAt))} → ${esc(dateTime(leg.endedAt))}</div>
      </div>
      <span class="leg-badge ${complete ? '' : 'partial'}">${complete ? 'Selesai' : 'Sebagian'}</span>
    </div>
    <div class="leg-kv">
      <div>Durasi: <b>${esc(duration(leg.durationS))}</b></div>
      <div>Progres: <b>${esc(num(leg.completionPct, 1))}% (${esc(dist(leg.progressM))})</b></div>
      <div>GPS diterima: <b>${esc(leg.gps.accepted)}</b> / ditolak <b>${esc(leg.gps.rejected)}</b></div>
      <div>Akurasi rata-rata: <b>${esc(acc.count ? `±${num(acc.mean, 1)} m` : '—')}</b></div>
      <div>Median: <b>${esc(acc.count ? `±${num(acc.median, 1)} m` : '—')}</b> · p95: <b>${esc(acc.count ? `±${num(acc.p95, 1)} m` : '—')}</b></div>
      <div>Rentang: <b>${esc(acc.count ? `${num(acc.min, 1)}–${num(acc.max, 1)} m` : '—')}</b></div>
      <div>Pengingat mulai: <b>${esc(leg.warningStarts)}</b></div>
      <div>Bunyi tercatat: <b>${esc(leg.beeps)}</b></div>
      <div>Target terlewati: <b>${esc(leg.targetsPassed)}/${esc(leg.targetsTotal)}</b></div>
      <div>Target terlewat: <b>${esc(leg.targetsMissed)}</b></div>
    </div>
    ${rejectText ? `<div class="hint">GPS ditolak — ${esc(rejectText)}</div>` : ''}
    ${renderTargets(leg.targets || [])}
  </div>`;
}

export function renderSummaryReport(report, session) {
  const legs = report.legs || [];
  const totals = report.totals || {};
  const settings = report.session?.settings || {};
  const acc = totals.accuracy || {};
  const heroSub = `${esc(dateTime(report.session.createdAt))} · ${esc(
    report.session.source === 'simulasi' ? 'Simulasi' : 'GPS asli',
  )} · Mode ${esc(modeLabel(report.session.mode))}`;
  const settingsLine = `Interval aktif ${esc(intervalLabel(settings.intervalM))}; peringatan ${esc(
    num((settings.warningFraction || 0) * 100, 0),
  )}% (${esc(dist(settings.warningM))}); jeda ulang ${esc(
    Number(settings.repeatGapMs) / 1000,
  )} dtk; target ${esc(report.session.plannedLegs)} Uji.`;

  const virtualBlocks = (report.virtualAnalysis || [])
    .map(
      (v) => `<div class="summary-stat">
        <span>Analisis log · Uji ${esc(v.legIndex)} · interval ${esc(intervalLabel(v.intervalM))}</span>
        <strong>${esc(v.warningStarts)}/${esc(v.targets)} target · 3 bunyi muat ${esc(v.threeBeepsFit)} · terlewat ${esc(v.missed)}</strong>
        <div class="hint">${esc(v.note || 'Tidak dibunyikan.')}</div>
      </div>`,
    )
    .join('');

  const comparisons = (report.comparison || [])
    .map(
      (c) => `<div class="summary-stat">
        <span>${esc(c.label)}</span>
        <strong>Median akurasi ${c.accuracyMedianDeltaM == null ? '—' : `${num(c.accuracyMedianDeltaM, 2)} m`} · selisih durasi ${c.durationDeltaS == null ? '—' : `${num(c.durationDeltaS, 0)} dtk`} · terlewat ${c.missedDelta}</strong>
      </div>`,
    )
    .join('');

  const statusNote =
    session.status === 'aktif' || session.status === 'terputus'
      ? `<div class="notice warn">Sesi ini belum selesai atau terputus. Data yang sudah terekam tetap bisa diekspor.</div>`
      : '';

  return `
    <div class="summary-hero">
      <strong>${esc(statusLabel(session))} · ${esc(legs.length)}/${esc(report.session.plannedLegs)} Uji tersimpan</strong>
      <span>${heroSub}</span>
      <span>${settingsLine}</span>
    </div>
    ${statusNote}
    <div class="summary-grid">
      <div class="summary-stat"><span>Total posisi mentah</span><strong>${esc(totals.fixes ?? 0)}</strong>${totals.acceptedWaiting ? `<div class="hint">termasuk ${esc(totals.acceptedWaiting)} posisi diterima saat menunggu di luar Uji</div>` : ''}</div>
      <div class="summary-stat"><span>Diterima / ditolak</span><strong>${esc(totals.accepted ?? 0)} / ${esc(totals.rejected ?? 0)}</strong>${totals.acceptedWaiting ? `<div class="hint">${esc(totals.acceptedInLeg ?? 0)} diterima di dalam Uji</div>` : ''}</div>
      <div class="summary-stat"><span>Akurasi GPS diterima</span><strong>${acc.count ? `±${num(acc.mean, 1)} m (median ${num(acc.median, 1)} m)` : 'Belum ada data'}</strong></div>
      <div class="summary-stat"><span>Rentang akurasi</span><strong>${acc.count ? `${num(acc.min, 1)}–${num(acc.max, 1)} m · p95 ${num(acc.p95, 1)} m` : '—'}</strong></div>
      <div class="summary-stat"><span>Pengingat dimulai</span><strong>${esc(totals.warnings ?? 0)}</strong></div>
      <div class="summary-stat"><span>Bunyi tercatat / target terlewat</span><strong>${esc(totals.beeps ?? 0)} / ${esc(totals.missed ?? 0)}</strong></div>
    </div>
    ${comparisons ? `<div class="summary-section-title">Perbandingan pergi–pulang</div><div class="summary-grid">${comparisons}</div>` : ''}
    ${virtualBlocks ? `<div class="summary-section-title">Analisis interval tambahan (dari log)</div><div class="summary-grid">${virtualBlocks}</div>` : ''}
    <div class="summary-section-title">Rincian tiap Uji</div>
    ${legs.length ? legs.map(renderLegCard).join('') : '<div class="notice info">Belum ada Uji yang dimulai pada sesi ini.</div>'}
    <div class="summary-section-title">Ekspor hasil</div>
    <div class="export-grid">
      <button class="btn btn-primary" type="button" data-export="json" data-id="${esc(session.id)}">JSON lengkap</button>
      <button class="btn btn-ghost" type="button" data-export="gpx" data-id="${esc(session.id)}">Jejak GPX</button>
      <button class="btn btn-ghost" type="button" data-export="csv-fixes" data-id="${esc(session.id)}">CSV posisi GPS</button>
      <button class="btn btn-ghost" type="button" data-export="csv-events" data-id="${esc(session.id)}">CSV kejadian</button>
    </div>
    <p class="export-note">JSON memuat seluruh data mentah, pengaturan, event, dan ringkasan. CSV memakai pemisah titik koma dan koma desimal agar cocok untuk Excel Indonesia. GPX memuat jejak tiap Uji.</p>
  `;
}
