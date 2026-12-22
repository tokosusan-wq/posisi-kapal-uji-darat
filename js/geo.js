/*
 * Posisi Kapal - utilitas geografi dan format.
 * Dibuat bersih untuk Versi Uji Darat. Tidak memakai kode/aset aplikasi lain.
 */

export const EARTH_RADIUS_M = 6371008.8;
export const M_PER_NMI = 1852;
export const KMH_PER_KNOT = 1.852;

const toRad = (deg) => (deg * Math.PI) / 180;
const toDeg = (rad) => (rad * 180) / Math.PI;

export function isValidLatLon(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/** Jarak great-circle dalam meter. */
export function distanceMeters(a, b) {
  if (!a || !b) return NaN;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Arah awal dari a ke b, derajat 0..360 (0 = utara). */
export function initialBearingDeg(a, b) {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLon = toRad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Interpolasi great-circle antara dua titik, f=0..1. */
export function interpolateGreatCircle(a, b, f) {
  if (!isValidLatLon(a.lat, a.lon) || !isValidLatLon(b.lat, b.lon)) {
    return { lat: NaN, lon: NaN };
  }
  const t = Math.max(0, Math.min(1, f));
  if (t === 0) return { lat: a.lat, lon: a.lon };
  if (t === 1) return { lat: b.lat, lon: b.lon };

  const lat1 = toRad(a.lat);
  const lon1 = toRad(a.lon);
  const lat2 = toRad(b.lat);
  const lon2 = toRad(b.lon);
  const dLat = lat2 - lat1;
  const dLon = lon2 - lon1;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const delta = 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  if (delta < 1e-12) return { lat: a.lat, lon: a.lon };

  const A = Math.sin((1 - t) * delta) / Math.sin(delta);
  const B = Math.sin(t * delta) / Math.sin(delta);
  const x =
    A * Math.cos(lat1) * Math.cos(lon1) +
    B * Math.cos(lat2) * Math.cos(lon2);
  const y =
    A * Math.cos(lat1) * Math.sin(lon1) +
    B * Math.cos(lat2) * Math.sin(lon2);
  const z = A * Math.sin(lat1) + B * Math.sin(lat2);
  return {
    lat: toDeg(Math.atan2(z, Math.hypot(x, y))),
    lon: toDeg(Math.atan2(y, x)),
  };
}

export function normalizeHeadingDeg(value) {
  if (!Number.isFinite(value)) return null;
  return ((value % 360) + 360) % 360;
}

export function kmhToKnots(kmh) {
  return Number.isFinite(kmh) ? kmh / KMH_PER_KNOT : NaN;
}

export function formatDistance(meters, digits = 0) {
  if (!Number.isFinite(meters)) return '—';
  if (Math.abs(meters) < 1000) return `${meters.toFixed(digits)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatDistanceBoth(meters) {
  if (!Number.isFinite(meters)) return '—';
  if (Math.abs(meters) < 1000) {
    return `${Math.round(meters)} m (${(meters / M_PER_NMI).toFixed(2)} nmi)`;
  }
  return `${(meters / 1000).toFixed(2)} km (${(meters / M_PER_NMI).toFixed(2)} nmi)`;
}

export function formatSpeedBoth(kmh) {
  if (!Number.isFinite(kmh)) return '—';
  return `${kmh.toFixed(1)} km/jam (${(kmh / KMH_PER_KNOT).toFixed(1)} kn)`;
}

export function formatCoord(value) {
  return Number.isFinite(value) ? Number(value).toFixed(6) : '';
}

/** Menerima titik desimal maupun koma desimal. */
export function parseNumberLocal(text) {
  if (text === null || text === undefined) return NaN;
  let s = String(text).trim().replace(/\s+/g, '');
  if (!s) return NaN;
  if (s.includes('.') && s.includes(',')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  return Number(s);
}

export function pointFromInput(latText, lonText) {
  const lat = parseNumberLocal(latText);
  const lon = parseNumberLocal(lonText);
  if (!isValidLatLon(lat, lon)) return null;
  return { lat, lon };
}

export function median(values) {
  const arr = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
  if (!arr.length) return NaN;
  const mid = Math.floor(arr.length / 2);
  return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
}

export function percentile(values, p) {
  const arr = values.filter(Number.isFinite).slice().sort((a, b) => a - b);
  if (!arr.length) return NaN;
  const pos = (arr.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return arr[lo];
  return arr[lo] + (arr[hi] - arr[lo]) * (pos - lo);
}
