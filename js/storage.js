/*
 * Penyimpanan sesi uji di perangkat.
 *
 * Setiap posisi dan kejadian ditulis sebagai kunci localStorage terpisah.
 * Dengan begitu refresh/crash tidak menghapus seluruh rekaman, dan penulisan
 * tidak perlu menyerialkan ulang seluruh jejak setiap detik.
 */

const NS = 'pk_uji_darat_v1';
const ACTIVE_KEY = `${NS}_active`;
const SESSION_PREFIX = `${NS}_session_`;
const FIX_PREFIX = `${NS}_fix_`;
const EVENT_PREFIX = `${NS}_evt_`;

const pad = (value, width = 7) => String(value).padStart(width, '0');
const iso = (ms) => new Date(ms || Date.now()).toISOString();

function randomId() {
  const random = Math.random().toString(36).slice(2, 8);
  return `${Date.now().toString(36)}-${random}`;
}

function sessionKey(id) {
  return `${SESSION_PREFIX}${id}`;
}
function fixKey(id, seq) {
  return `${FIX_PREFIX}${id}_${pad(seq)}`;
}
function eventKey(id, seq) {
  return `${EVENT_PREFIX}${id}_${pad(seq)}`;
}

function parseJson(value, fallback = null) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function keysWithPrefix(prefix) {
  const out = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith(prefix)) out.push(key);
  }
  return out;
}

export function storageAvailable() {
  try {
    const k = `${NS}_probe`;
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function getActiveSessionId() {
  return localStorage.getItem(ACTIVE_KEY) || null;
}

export function setActiveSessionId(id) {
  if (id) localStorage.setItem(ACTIVE_KEY, id);
  else localStorage.removeItem(ACTIVE_KEY);
}

export function createSession(initial = {}) {
  const now = Date.now();
  const id = randomId();
  const session = {
    schema: 'posisi-kapal/uji-darat/1',
    appVersion: '1.0.0',
    id,
    createdAt: now,
    createdAtIso: iso(now),
    updatedAt: now,
    status: 'aktif',
    phase: 'berjalan',
    fixCount: 0,
    eventCount: 0,
    legs: [],
    ...initial,
  };
  localStorage.setItem(sessionKey(id), JSON.stringify(session));
  setActiveSessionId(id);
  return session;
}

export function loadSession(id) {
  const raw = localStorage.getItem(sessionKey(id));
  return raw ? parseJson(raw, null) : null;
}

export function saveSession(session) {
  if (!session?.id) throw new Error('Sesi tidak memiliki id.');
  session.updatedAt = Date.now();
  localStorage.setItem(sessionKey(session.id), JSON.stringify(session));
  return session;
}

export function appendFix(session, fix) {
  const seq = Number(session.fixCount || 0) + 1;
  const record = {
    seq,
    timestampMs: Number(fix.timestampMs) || Date.now(),
    ...fix,
  };
  record.iso = record.iso || iso(record.timestampMs);
  localStorage.setItem(fixKey(session.id, seq), JSON.stringify(record));
  session.fixCount = seq;
  session.updatedAt = Date.now();
  saveSession(session);
  return record;
}

export function appendEvent(session, type, legIndex, data = {}) {
  const seq = Number(session.eventCount || 0) + 1;
  const timestampMs = Number(data.timestampMs) || Date.now();
  const record = {
    seq,
    timestampMs,
    iso: iso(timestampMs),
    type,
    legIndex: legIndex ?? null,
    data,
  };
  localStorage.setItem(eventKey(session.id, seq), JSON.stringify(record));
  session.eventCount = seq;
  session.updatedAt = Date.now();
  saveSession(session);
  return record;
}

export function loadFixes(id) {
  const rows = keysWithPrefix(`${FIX_PREFIX}${id}_`).map((k) =>
    parseJson(localStorage.getItem(k), null),
  );
  return rows
    .filter(Boolean)
    .sort((a, b) => Number(a.seq) - Number(b.seq));
}

export function loadEvents(id) {
  const rows = keysWithPrefix(`${EVENT_PREFIX}${id}_`).map((k) =>
    parseJson(localStorage.getItem(k), null),
  );
  return rows
    .filter(Boolean)
    .sort((a, b) => Number(a.seq) - Number(b.seq));
}

export function listSessions() {
  const rows = keysWithPrefix(SESSION_PREFIX).map((k) =>
    parseJson(localStorage.getItem(k), null),
  );
  return rows
    .filter(Boolean)
    .sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
}

export function deleteSession(id) {
  for (const key of keysWithPrefix(`${FIX_PREFIX}${id}_`)) {
    localStorage.removeItem(key);
  }
  for (const key of keysWithPrefix(`${EVENT_PREFIX}${id}_`)) {
    localStorage.removeItem(key);
  }
  localStorage.removeItem(sessionKey(id));
  if (getActiveSessionId() === id) setActiveSessionId(null);
}

export function storageUsageBytes() {
  let bytes = 0;
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i) || '';
    const value = localStorage.getItem(key) || '';
    bytes += key.length * 2 + value.length * 2;
  }
  return bytes;
}

export function formatStorageBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
