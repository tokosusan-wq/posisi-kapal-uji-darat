/*
 * Rute, jarak kumulatif, proyeksi posisi, dan pembuatan titik interval.
 * Mesin ini sudah mendukung polyline agar rute berkelok bisa ditambahkan
 * pada tahap berikutnya tanpa mengganti rumus navigasi.
 */

import {
  distanceMeters,
  interpolateGreatCircle,
  isValidLatLon,
} from './geo.js';

function cleanVertices(vertices) {
  if (!Array.isArray(vertices) || vertices.length < 2) {
    throw new Error('Rute membutuhkan minimal dua titik.');
  }
  const out = [];
  for (const v of vertices) {
    const lat = Number(v.lat);
    const lon = Number(v.lon);
    if (!isValidLatLon(lat, lon)) {
      throw new Error('Koordinat rute tidak valid.');
    }
    const last = out[out.length - 1];
    if (!last || last.lat !== lat || last.lon !== lon) {
      out.push({ lat, lon });
    }
  }
  if (out.length < 2) {
    throw new Error('Titik rute saling berhimpitan.');
  }
  return out;
}

export function buildRoute(vertices) {
  const points = cleanVertices(vertices);
  const segmentLengthsM = [];
  const cumulativeM = [0];
  let totalDistanceM = 0;

  for (let i = 0; i < points.length - 1; i += 1) {
    const d = distanceMeters(points[i], points[i + 1]);
    if (!Number.isFinite(d) || d <= 0) {
      throw new Error('Panjang segmen rute tidak valid.');
    }
    segmentLengthsM.push(d);
    totalDistanceM += d;
    cumulativeM.push(totalDistanceM);
  }

  return {
    vertices: points,
    segmentLengthsM,
    cumulativeM,
    totalDistanceM,
    start: points[0],
    end: points[points.length - 1],
  };
}

export function pointAtRouteDistance(route, distance) {
  const d = Math.max(0, Math.min(route.totalDistanceM, Number(distance)));
  if (d === 0) return { ...route.vertices[0], segmentIndex: 0, fraction: 0 };
  if (d === route.totalDistanceM) {
    return {
      ...route.vertices[route.vertices.length - 1],
      segmentIndex: route.vertices.length - 2,
      fraction: 1,
    };
  }

  for (let i = 0; i < route.segmentLengthsM.length; i += 1) {
    const startD = route.cumulativeM[i];
    const endD = route.cumulativeM[i + 1];
    if (d <= endD) {
      const f = (d - startD) / (endD - startD);
      const p = interpolateGreatCircle(route.vertices[i], route.vertices[i + 1], f);
      return { ...p, segmentIndex: i, fraction: f };
    }
  }
  const last = route.vertices[route.vertices.length - 1];
  return { ...last, segmentIndex: route.segmentLengthsM.length - 1, fraction: 1 };
}

/**
 * Proyeksikan posisi ke rute. Perhitungan lokal per segmen memakai skala
 * equirectangular; cukup akurat untuk segmen rute pendek maupun 224 km.
 * Hasil distanceAlongM selalu dihitung dari panjang geodesik kumulatif.
 */
export function projectPointOnRoute(route, point) {
  let best = null;

  for (let i = 0; i < route.segmentLengthsM.length; i += 1) {
    const a = route.vertices[i];
    const b = route.vertices[i + 1];
    const midLatRad = ((a.lat + b.lat) / 2) * (Math.PI / 180);
    const mPerDegLat = 111320;
    const mPerDegLon = Math.max(1, 111320 * Math.cos(midLatRad));

    const ax = (a.lon - point.lon) * mPerDegLon;
    const ay = (a.lat - point.lat) * mPerDegLat;
    const bx = (b.lon - point.lon) * mPerDegLon;
    const by = (b.lat - point.lat) * mPerDegLat;
    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy;
    let t = len2 > 0 ? -(ax * vx + ay * vy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));

    const px = ax + t * vx;
    const py = ay + t * vy;
    const crossTrackM = Math.hypot(px, py);
    const distanceAlongM =
      route.cumulativeM[i] + t * route.segmentLengthsM[i];

    if (!best || crossTrackM < best.crossTrackM) {
      const nearestPoint = interpolateGreatCircle(a, b, t);
      best = {
        distanceAlongM,
        crossTrackM,
        segmentIndex: i,
        segmentFraction: t,
        nearestPoint,
      };
    }
  }

  return best;
}

/**
 * Titik awal + titik interval + tujuan.
 * Aturan ekor: titik reguler yang jaraknya ke tujuan kurang dari setengah
 * interval tidak dibuat, supaya tidak ada dua pengingat yang berimpitan.
 */
export function generateWaypoints(route, intervalMeters, options = {}) {
  const interval = Number(intervalMeters);
  if (!Number.isFinite(interval) || interval <= 0) {
    throw new Error('Interval titik harus lebih besar dari 0.');
  }
  const tailGuardFraction = Number.isFinite(options.tailGuardFraction)
    ? options.tailGuardFraction
    : 0.5;
  const eps = 1e-6;
  const raw = [];

  raw.push({
    distanceM: 0,
    isStart: true,
    isEnd: false,
    label: 'Awal',
  });

  // Nomor target dihitung terpisah dari indeks array: titik awal bukan target,
  // sehingga checkpoint pertama adalah T1 dan endpoint tetap Tujuan.
  let targetNo = 0;
  for (let d = interval; d < route.totalDistanceM - eps; d += interval) {
    const remainingToEnd = route.totalDistanceM - d;
    if (remainingToEnd < interval * tailGuardFraction) continue;
    targetNo += 1;
    raw.push({
      distanceM: d,
      isStart: false,
      isEnd: false,
      label: `T${targetNo}`,
    });
  }

  raw.push({
    distanceM: route.totalDistanceM,
    isStart: false,
    isEnd: true,
    label: 'Tujuan',
  });

  return raw.map((w, index) => {
    const p = pointAtRouteDistance(route, w.distanceM);
    const targetNumber = w.isStart ? null : raw.slice(1, index + 1).length;
    return {
      id: `wp-${index}`,
      index,
      targetNumber,
      distanceM: w.distanceM,
      isStart: w.isStart,
      isEnd: w.isEnd,
      label: w.label,
      lat: p.lat,
      lon: p.lon,
    };
  });
}

export function reversedRoute(route) {
  return buildRoute(route.vertices.slice().reverse());
}

/** Jarak titik ke titik akhir rute, meter. */
export function distanceToRouteEnd(route, point) {
  return distanceMeters(point, route.end);
}
