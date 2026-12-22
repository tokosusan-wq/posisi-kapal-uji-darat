/*
 * Penyaring posisi GPS.
 * - Menolak akurasi di atas batas.
 * - Menolak lompatan yang tidak mungkin, tetapi bisa "anchor ulang" setelah
 *   dua posisi baru yang saling konsisten (mis. setelah terowongan/gap sinyal).
 * - Kecepatan yang dipakai navigasi adalah median beberapa sampel agar
 *   getaran GPS saat berhenti tidak dianggap kapal bergerak.
 */

import { distanceMeters, isValidLatLon, median } from './geo.js';

export const REJECT_REASONS = {
  accuracy: 'akurasi',
  jump: 'lompatan',
  time: 'waktu',
  coordinate: 'koordinat',
};

export class FixFilter {
  constructor(options = {}) {
    this.maxAccuracyM = Number.isFinite(options.maxAccuracyM)
      ? options.maxAccuracyM
      : 200;
    this.maxSpeedKmh = Number.isFinite(options.maxSpeedKmh)
      ? options.maxSpeedKmh
      : 180;
    this.jumpConfirmCount = Number.isFinite(options.jumpConfirmCount)
      ? options.jumpConfirmCount
      : 2;
    this.minJumpM = Number.isFinite(options.minJumpM) ? options.minJumpM : 25;
    this.longGapSeconds = Number.isFinite(options.longGapSeconds)
      ? options.longGapSeconds
      : 30;
    this.speedWindow = Number.isFinite(options.speedWindow)
      ? Math.max(1, options.speedWindow)
      : 5;
    this.reset();
  }

  reset() {
    this.lastAccepted = null;
    this.pendingJump = null;
    this.speedSamples = [];
  }

  _accepted(fix, details = {}) {
    const timestampMs = Number(fix.timestampMs) || Date.now();
    const previous = this.lastAccepted;
    let distanceFromLastM = 0;
    let impliedSpeedKmh = 0;
    if (previous) {
      distanceFromLastM = distanceMeters(previous, fix);
      const dt = Math.max(0.001, (timestampMs - previous.timestampMs) / 1000);
      impliedSpeedKmh = (distanceFromLastM / dt) * 3.6;
    }

    const hasReportedSpeed =
      fix.speedKmh !== null &&
      fix.speedKmh !== undefined &&
      Number.isFinite(Number(fix.speedKmh)) &&
      Number(fix.speedKmh) >= 0;
    const reportedSpeed = Number(fix.speedKmh);
    const sampleSpeed = hasReportedSpeed ? reportedSpeed : impliedSpeedKmh;
    this.speedSamples.push(sampleSpeed);
    if (this.speedSamples.length > this.speedWindow) this.speedSamples.shift();
    const speedKmh = median(this.speedSamples);

    this.lastAccepted = {
      lat: Number(fix.lat),
      lon: Number(fix.lon),
      accuracy: Number(fix.accuracy),
      timestampMs,
    };
    this.pendingJump = null;

    return {
      accepted: true,
      reason: null,
      speedKmh: Number.isFinite(speedKmh) ? speedKmh : 0,
      impliedSpeedKmh,
      distanceFromLastM,
      reanchor: Boolean(details.reanchor),
    };
  }

  _rejected(reason, details = {}) {
    return {
      accepted: false,
      reason,
      speedKmh: NaN,
      impliedSpeedKmh: NaN,
      distanceFromLastM: Number.isFinite(details.distanceFromLastM)
        ? details.distanceFromLastM
        : NaN,
      reanchor: false,
    };
  }

  evaluate(fix) {
    const lat = Number(fix.lat);
    const lon = Number(fix.lon);
    const accuracy = Number(fix.accuracy);
    const timestampMs = Number(fix.timestampMs) || Date.now();

    if (!isValidLatLon(lat, lon)) {
      return this._rejected(REJECT_REASONS.coordinate);
    }
    if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > this.maxAccuracyM) {
      return this._rejected(REJECT_REASONS.accuracy);
    }
    if (!this.lastAccepted) {
      return this._accepted({ ...fix, lat, lon, accuracy, timestampMs });
    }

    const dt = (timestampMs - this.lastAccepted.timestampMs) / 1000;
    if (!(dt > 0)) {
      return this._rejected(REJECT_REASONS.time);
    }

    const p = { lat, lon };
    const dist = distanceMeters(this.lastAccepted, p);
    const impliedSpeedKmh = (dist / dt) * 3.6;
    const tolerance = Math.max(
      this.minJumpM,
      accuracy + Number(this.lastAccepted.accuracy || 0) + 10,
    );

    if (
      dist <= tolerance ||
      impliedSpeedKmh <= this.maxSpeedKmh ||
      dt >= this.longGapSeconds
    ) {
      return this._accepted(
        { ...fix, lat, lon, accuracy, timestampMs },
        { reanchor: dt >= this.longGapSeconds },
      );
    }

    const pendingTolerance = Math.max(
      this.minJumpM,
      accuracy + Number(this.pendingJump?.accuracy || 0) + 10,
    );
    const pendingIsConsistent =
      !!this.pendingJump &&
      timestampMs - this.pendingJump.timestampMs <= 15000 &&
      distanceMeters(this.pendingJump, p) <= pendingTolerance;

    if (pendingIsConsistent) {
      this.pendingJump.hits += 1;
      this.pendingJump.lat = lat;
      this.pendingJump.lon = lon;
      this.pendingJump.accuracy = accuracy;
      this.pendingJump.timestampMs = timestampMs;
      if (this.pendingJump.hits >= this.jumpConfirmCount) {
        return this._accepted(
          { ...fix, lat, lon, accuracy, timestampMs },
          { reanchor: true },
        );
      }
    } else {
      this.pendingJump = {
        lat,
        lon,
        accuracy,
        timestampMs,
        hits: 1,
      };
    }

    return this._rejected(REJECT_REASONS.jump, {
      distanceFromLastM: dist,
      impliedSpeedKmh,
    });
  }
}
