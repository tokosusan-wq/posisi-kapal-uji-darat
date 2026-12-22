import test from 'node:test';
import assert from 'node:assert/strict';

import {
  distanceMeters,
  formatDistanceBoth,
  formatSpeedBoth,
  kmhToKnots,
  M_PER_NMI,
} from '../js/geo.js';
import {
  buildRoute,
  generateWaypoints,
  pointAtRouteDistance,
  projectPointOnRoute,
  reversedRoute,
} from '../js/route.js';
import { FixFilter, REJECT_REASONS } from '../js/fix-filter.js';
import { LegEngine } from '../js/engine.js';

const Y_RTE = [
  { lat: -4.9349607, lon: 136.7100645 },
  { lat: -5.4175179, lon: 137.5761661 },
  { lat: -6.0080329, lon: 138.0491159 },
  { lat: -6.1433657, lon: 138.2856837 },
];

function syntheticRoute(totalMeters = 4055) {
  const degrees = totalMeters / 111320;
  return buildRoute([
    { lat: 0, lon: 0 },
    { lat: 0, lon: degrees },
  ]);
}

function fixAt(route, distanceM, timestampMs, speedKmh = 40) {
  const p = pointAtRouteDistance(route, distanceM);
  return {
    lat: p.lat,
    lon: p.lon,
    accuracy: 5,
    speedKmh,
    timestampMs,
  };
}

test('konversi jarak dan kecepatan konsisten', () => {
  assert.equal(M_PER_NMI, 1852);
  assert.ok(Math.abs(kmhToKnots(40) - 21.598) < 0.01);
  assert.match(formatDistanceBoth(1000), /1\.00 km \(0\.54 nmi\)/);
  assert.match(formatSpeedBoth(40), /40\.0 km\/jam \(21\.6 kn\)/);
});

test('Y.rte: total 224,04 km / 120,97 nmi dan 16 penanda', () => {
  const route = buildRoute(Y_RTE);
  assert.ok(Math.abs(route.totalDistanceM / 1000 - 224.04255) < 0.001);
  assert.ok(Math.abs(route.totalDistanceM / M_PER_NMI - 120.973) < 0.01);
  const waypoints = generateWaypoints(route, 15000);
  assert.equal(waypoints.length, 16);
  assert.equal(waypoints[0].label, 'Awal');
  assert.equal(waypoints[0].isStart, true);
  assert.equal(waypoints[0].targetNumber, null);
  assert.equal(waypoints[1].label, 'T1');
  assert.equal(waypoints[1].targetNumber, 1);
  assert.equal(waypoints[14].label, 'T14');
  assert.equal(waypoints[14].targetNumber, 14);
  assert.equal(waypoints[15].label, 'Tujuan');
  assert.equal(waypoints[15].targetNumber, 15);
  assert.deepEqual(
    waypoints.map((w) => w.label),
    ['Awal', ...Array.from({ length: 14 }, (_, i) => `T${i + 1}`), 'Tujuan'],
  );
  assert.ok(Math.abs(waypoints[14].distanceM - 210000) < 0.001);
  assert.ok(Math.abs(waypoints[15].distanceM - route.totalDistanceM) < 0.001);
  // Titik T14 pada tabel perhitungan sebelumnya (dulu salah berlabel T15).
  assert.ok(distanceMeters(waypoints[14], { lat: -6.080403, lon: 138.175585 }) < 20);
});

test('aturan ekor rute 4,06 km / 500 m tidak membuat titik 4,0 km', () => {
  const route = syntheticRoute(4055);
  const waypoints = generateWaypoints(route, 500);
  assert.equal(waypoints.length, 9);
  assert.equal(waypoints[0].label, 'Awal');
  assert.deepEqual(
    waypoints.map((w) => w.label),
    ['Awal', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'Tujuan'],
  );
  assert.ok(!waypoints.some((w) => Math.abs(w.distanceM - 4000) < 1));
  assert.ok(Math.abs(waypoints[waypoints.length - 2].distanceM - 3500) < 1);
  assert.ok(
    Math.abs(waypoints[waypoints.length - 1].distanceM - route.totalDistanceM) < 1,
  );
});

test('proyeksi titik ke rute dan jarak menyamping', () => {
  const route = buildRoute([
    { lat: 0, lon: 0 },
    { lat: 0, lon: 0.02 },
  ]);
  const p = projectPointOnRoute(route, { lat: 0.0001, lon: 0.01 });
  assert.ok(Math.abs(p.crossTrackM - 11.13) < 1);
  assert.ok(Math.abs(p.distanceAlongM - route.totalDistanceM / 2) < 1);
});

test('rute terbalik menghitung titik dari titik awal baru', () => {
  const route = syntheticRoute(4055);
  const rev = reversedRoute(route);
  const w = generateWaypoints(rev, 1000);
  assert.equal(w[0].distanceM, 0);
  assert.equal(w[0].label, 'Awal');
  assert.equal(w[1].label, 'T1');
  assert.equal(w.at(-1).label, 'Tujuan');
  assert.ok(Math.abs(w[1].distanceM - 1000) < 1);
  assert.ok(Math.abs(distanceMeters(w[0], w[1]) - 1000) < 1);
});

test('FixFilter menolak akurasi >200 m dan lompatan mustahil', () => {
  const filter = new FixFilter({ maxAccuracyM: 200, maxSpeedKmh: 180 });
  const t = 1_000_000;
  assert.equal(
    filter.evaluate({ lat: 0, lon: 0, accuracy: 250, timestampMs: t }).reason,
    REJECT_REASONS.accuracy,
  );
  assert.equal(
    filter.evaluate({ lat: 0, lon: 0, accuracy: 5, timestampMs: t }).accepted,
    true,
  );
  const jump = filter.evaluate({
    lat: 0,
    lon: 0.01,
    accuracy: 5,
    timestampMs: t + 1000,
  });
  assert.equal(jump.accepted, false);
  assert.equal(jump.reason, REJECT_REASONS.jump);
});

test('FixFilter anchor ulang setelah dua posisi baru konsisten', () => {
  const filter = new FixFilter();
  const t = 2_000_000;
  filter.evaluate({ lat: 0, lon: 0, accuracy: 5, timestampMs: t });
  const a = filter.evaluate({ lat: 0, lon: 0.02, accuracy: 5, timestampMs: t + 1000 });
  const b = filter.evaluate({ lat: 0, lon: 0.0201, accuracy: 5, timestampMs: t + 2000 });
  assert.equal(a.accepted, false);
  assert.equal(b.accepted, true);
  assert.equal(b.reanchor, true);
});

test('engine: pengingat, titik terlewati, dan tiba', () => {
  const route = syntheticRoute(4055);
  const waypoints = generateWaypoints(route, 1000);
  const engine = new LegEngine({
    route,
    waypoints,
    intervalMeters: 1000,
    warningFraction: 0.2,
    offRouteThresholdM: 200,
    arrivalRadiusM: 50,
    stationarySpeedKmh: 2,
  });
  const allEvents = [];
  let t = 3_000_000;
  for (let d = 0; d <= 4150; d += 11.11) {
    allEvents.push(...engine.processFix(fixAt(route, d, (t += 1000), 40)));
  }
  const warningStarts = allEvents.filter((e) => e.type === 'warning-start');
  const passedEvents = allEvents.filter((e) => e.type === 'waypoint-passed');
  assert.equal(warningStarts.length, 4);
  assert.deepEqual(
    warningStarts.map((e) => e.targetLabel),
    ['T1', 'T2', 'T3', 'Tujuan'],
  );
  assert.equal(passedEvents.length, 4);
  assert.deepEqual(
    passedEvents.map((e) => e.targetLabel),
    ['T1', 'T2', 'T3', 'Tujuan'],
  );
  assert.ok(!allEvents.some((e) => e.targetLabel === 'Awal'));
  assert.equal(allEvents.filter((e) => e.type === 'arrival').length, 1);
  assert.equal(engine.getState().arrived, true);
});

test('engine: kendaraan diam tidak memulai pengingat baru', () => {
  const route = syntheticRoute(4055);
  const waypoints = generateWaypoints(route, 1000);
  const engine = new LegEngine({
    route,
    waypoints,
    intervalMeters: 1000,
    warningFraction: 0.2,
    stationarySpeedKmh: 2,
  });
  let t = 4_000_000;
  engine.processFix(fixAt(route, 750, t, 40));
  engine.processFix(fixAt(route, 805, (t += 1000), 0));
  engine.processFix(fixAt(route, 805, (t += 1000), 0));
  assert.equal(engine.getState().currentTarget?.warningActive, false);
  const ev = engine.processFix(fixAt(route, 815, (t += 1000), 20));
  assert.equal(ev.filter((e) => e.type === 'warning-start').length, 1);
  engine.processFix(fixAt(route, 815, (t += 1000), 0));
  assert.equal(engine.getState().currentTarget?.warningStarts, 1);
});

test('engine: tiba dalam radius 50 m menandai target Tujuan tercapai', () => {
  const route = syntheticRoute(4055);
  const waypoints = generateWaypoints(route, 1000);
  const engine = new LegEngine({
    route,
    waypoints,
    intervalMeters: 1000,
    warningFraction: 0.2,
    offRouteThresholdM: 200,
    arrivalRadiusM: 50,
  });
  const allEvents = [];
  let t = 6_000_000;
  for (let d = 0; d <= 4060; d += 20) {
    // Berhenti memproses begitu tiba, seperti aplikasi yang menyimpan Uji otomatis.
    if (engine.arrived) break;
    allEvents.push(...engine.processFix(fixAt(route, d, (t += 1000), 40)));
  }
  assert.equal(allEvents.filter((e) => e.type === 'arrival').length, 1);
  assert.ok(engine.progressM < route.totalDistanceM - 2);
  assert.equal(engine.getState().arrived, true);
  assert.equal(engine.getState().currentTarget, null);
  const endPass = allEvents.find(
    (e) => e.type === 'waypoint-passed' && e.targetId === engine.targets.at(-1).id,
  );
  assert.ok(endPass);
  assert.equal(endPass.reachedOnArrival, true);
  assert.equal(engine.targets.at(-1).passed, true);
  assert.equal(engine.getState().passedTargets, 4);
});

test('engine: keluar rute menghentikan pengingat baru dan menahan progres', () => {
  const route = syntheticRoute(4055);
  const waypoints = generateWaypoints(route, 1000);
  const engine = new LegEngine({
    route,
    waypoints,
    intervalMeters: 1000,
    warningFraction: 0.2,
    offRouteThresholdM: 200,
  });
  let t = 5_000_000;
  engine.processFix(fixAt(route, 500, (t += 1000), 40));
  const p = pointAtRouteDistance(route, 500);
  const off = { ...p, lat: p.lat + 0.003, accuracy: 5, speedKmh: 40, timestampMs: (t += 1000) };
  const ev = engine.processFix(off);
  assert.ok(ev.some((e) => e.type === 'off-route-enter'));
  assert.equal(engine.getState().offRoute, true);
  assert.ok(Math.abs(engine.getState().progressM - 500) < 1);

  // Masih di luar rute menjelang/masuk zona peringatan T2: tidak ada target
  // yang dilewati, tidak ada pengingat baru, dan progres tetap di 500 m.
  const offAhead = { ...pointAtRouteDistance(route, 820), accuracy: 5, speedKmh: 40 };
  offAhead.lat += 0.003;
  offAhead.timestampMs = t += 1000;
  const evAhead = engine.processFix(offAhead);
  assert.equal(evAhead.length, 0);
  assert.ok(Math.abs(engine.getState().progressM - 500) < 1);
  assert.equal(engine.getState().passedTargets, 0);
  assert.equal(engine.getState().currentTarget.label, 'T1');

  // Kembali ke rute di 1050 m: progres lanjut dan target T1 (1000 m) ditandai
  // terlewati tanpa pengingat karena sudah dilewati saat keluar rute.
  const back = engine.processFix(fixAt(route, 1050, (t += 1000), 40));
  assert.ok(back.some((e) => e.type === 'off-route-exit'));
  assert.equal(engine.getState().offRoute, false);
  assert.ok(Math.abs(engine.getState().progressM - 1050) < 1);
  const passT1 = back.find((e) => e.type === 'waypoint-passed');
  assert.equal(passT1?.targetLabel, 'T1');
  assert.equal(passT1?.missed, true);
  assert.equal(engine.getState().currentTarget.label, 'T2');
});
