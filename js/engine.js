/*
 * Mesin navigasi satu Uji (satu arah).
 *
 * Tanggung jawab:
 * - menghitung progres sepanjang rute,
 * - mendeteksi keluar/masuk rute,
 * - memulai/membatalkan episode pengingat,
 * - mendeteksi titik terlewati dan tiba di tujuan.
 *
 * Bunyi/getar tidak dijalankan di sini; mesin hanya mengeluarkan event agar
 * mudah diuji dan agar satu sumber kebenaran tetap jelas.
 */

import { distanceMeters } from './geo.js';
import { projectPointOnRoute } from './route.js';

const PASS_TOLERANCE_M = 2;

function rounded(value, digits = 1) {
  return Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
}

export class LegEngine {
  constructor(options) {
    if (!options?.route) throw new Error('LegEngine membutuhkan route.');
    if (!Array.isArray(options.waypoints) || !options.waypoints.length) {
      throw new Error('LegEngine membutuhkan waypoints.');
    }

    this.route = options.route;
    this.waypoints = options.waypoints.map((w) => ({ ...w }));
    this.intervalMeters = Number(options.intervalMeters);
    this.warningFraction = Number.isFinite(options.warningFraction)
      ? Math.min(0.9, Math.max(0.01, options.warningFraction))
      : 0.2;
    this.warningMeters = Number.isFinite(options.warningMeters)
      ? options.warningMeters
      : this.intervalMeters * this.warningFraction;
    this.offRouteThresholdM = Number.isFinite(options.offRouteThresholdM)
      ? options.offRouteThresholdM
      : 200;
    this.arrivalRadiusM = Number.isFinite(options.arrivalRadiusM)
      ? options.arrivalRadiusM
      : 50;
    this.stationarySpeedKmh = Number.isFinite(options.stationarySpeedKmh)
      ? options.stationarySpeedKmh
      : 2;

    this.targets = this.waypoints
      .filter((w) => !w.isStart)
      .map((w) => ({
        ...w,
        passed: false,
        warningTriggered: false,
        warningActive: false,
        warningStarts: 0,
        warningRemainingM: null,
        warningStartedAt: null,
        passedAt: null,
      }));

    this.progressM = 0;
    this.furthestProgressM = 0;
    this.lastProgressM = 0;
    this.lastProjection = null;
    this.lastFix = null;
    this.offRoute = false;
    this.arrived = false;
    this.arrivalHits = 0;
    this.arrivedAt = null;
    this.startedAt = null;
    this.fixCount = 0;
    this.events = [];
  }

  _push(events, type, data = {}) {
    const event = {
      type,
      at: this.lastFix?.timestampMs ?? Date.now(),
      legProgressM: rounded(this.progressM, 1),
      ...data,
    };
    events.push(event);
    this.events.push(event);
    return event;
  }

  _currentTarget() {
    return this.targets.find((t) => !t.passed) || null;
  }

  _cancelWarning(events, target, reason) {
    if (!target || !target.warningActive) return;
    target.warningActive = false;
    this._push(events, 'warning-cancel', {
      targetId: target.id,
      targetLabel: target.label,
      targetDistanceM: rounded(target.distanceM, 1),
      reason,
    });
  }

  processFix(fix) {
    if (!fix || !Number.isFinite(fix.lat) || !Number.isFinite(fix.lon)) {
      return [];
    }
    const events = [];
    this.lastFix = fix;
    this.fixCount += 1;

    const projection = projectPointOnRoute(this.route, fix);
    this.lastProjection = projection;
    const distanceAlong = Math.max(
      0,
      Math.min(this.route.totalDistanceM, projection.distanceAlongM),
    );
    const isOffRoute = projection.crossTrackM > this.offRouteThresholdM;

    if (isOffRoute && !this.offRoute) {
      this.offRoute = true;
      this.arrivalHits = 0;
      this._push(events, 'off-route-enter', {
        crossTrackM: rounded(projection.crossTrackM, 1),
        thresholdM: this.offRouteThresholdM,
      });
      const current = this._currentTarget();
      if (current?.warningActive) this._cancelWarning(events, current, 'keluar_rute');
    } else if (!isOffRoute && this.offRoute) {
      this.offRoute = false;
      this._push(events, 'off-route-exit', {
        crossTrackM: rounded(projection.crossTrackM, 1),
      });
    }

    if (!isOffRoute) {
      this.progressM = distanceAlong;
      if (distanceAlong > this.furthestProgressM) {
        this.furthestProgressM = distanceAlong;
      }

      // Titik yang sudah dilampaui (termasuk bila GPS melompati beberapa titik).
      for (const target of this.targets) {
        if (!target.passed && this.furthestProgressM >= target.distanceM - PASS_TOLERANCE_M) {
          target.passed = true;
          target.passedAt = fix.timestampMs;
          const wasWarningActive = target.warningActive;
          if (wasWarningActive) this._cancelWarning(events, target, 'terlewati');
          target.warningActive = false;
          this._push(events, 'waypoint-passed', {
            targetId: target.id,
            targetLabel: target.label,
            targetDistanceM: rounded(target.distanceM, 1),
            targetNumber: target.targetNumber,
            warningTriggered: target.warningTriggered,
            warningStarts: target.warningStarts,
            missed: !target.warningTriggered,
            progressM: rounded(distanceAlong, 1),
          });
        }
      }

      const current = this._currentTarget();
      if (current && !this.arrived) {
        const remaining = Math.max(0, current.distanceM - distanceAlong);
        const speed = Number.isFinite(fix.speedKmh) ? fix.speedKmh : 0;
        const movingForward = distanceAlong >= this.lastProgressM - 1;

        // Pengingat baru hanya dimulai saat bergerak maju. Episode yang sudah
        // berjalan tidak diulang hanya karena GPS bergoyang.
        if (
          !current.warningActive &&
          remaining <= this.warningMeters &&
          remaining > 0 &&
          speed >= this.stationarySpeedKmh &&
          movingForward
        ) {
          current.warningActive = true;
          current.warningTriggered = true;
          current.warningStarts += 1;
          current.warningRemainingM = remaining;
          current.warningStartedAt = fix.timestampMs;
          this._push(events, 'warning-start', {
            targetId: current.id,
            targetLabel: current.label,
            targetDistanceM: rounded(current.distanceM, 1),
            targetNumber: current.targetNumber,
            remainingM: rounded(remaining, 1),
            warningM: rounded(this.warningMeters, 1),
            speedKmh: rounded(speed, 1),
            warningStartNumber: current.warningStarts,
          });
        }
      }

      // Tiba di tujuan: dua posisi valid berturut-turut di dalam radius.
      const endDistance = distanceMeters(fix, this.route.end);
      const inArrivalZone =
        distanceAlong >= this.route.totalDistanceM - this.arrivalRadiusM &&
        endDistance <= this.arrivalRadiusM;
      if (!this.arrived) {
        this.arrivalHits = inArrivalZone ? this.arrivalHits + 1 : 0;
        if (this.arrivalHits >= 2) {
          this.arrived = true;
          this.arrivedAt = fix.timestampMs;
          const target = this._currentTarget();
          if (target?.warningActive) this._cancelWarning(events, target, 'tiba_tujuan');
          // Tiba di dalam radius 50 m bisa terjadi sebelum progres menyentuh
          // ujung rute. Tandai target tujuan tetap tercapai agar ringkasan
          // tidak menampilkan "sedang diberi peringatan" setelah Uji selesai.
          if (target && !target.passed) {
            target.passed = true;
            target.passedAt = fix.timestampMs;
            target.warningActive = false;
            this._push(events, 'waypoint-passed', {
              targetId: target.id,
              targetLabel: target.label,
              targetDistanceM: rounded(target.distanceM, 1),
              targetNumber: target.targetNumber,
              warningTriggered: target.warningTriggered,
              warningStarts: target.warningStarts,
              missed: !target.warningTriggered,
              progressM: rounded(distanceAlong, 1),
              reachedOnArrival: true,
            });
          }
          this._push(events, 'arrival', {
            endpointOffsetM: rounded(endDistance, 1),
            progressM: rounded(distanceAlong, 1),
            totalDistanceM: rounded(this.route.totalDistanceM, 1),
          });
        }
      }
    } else {
      // Di luar rute: progres ditahan pada posisi terakhir yang valid di rute.
      // Target tidak dilewati dan pengingat baru ditunda sampai kembali ke rute.
      this.arrivalHits = 0;
    }

    this.lastProgressM = distanceAlong;
    return events;
  }

  getState() {
    const current = this._currentTarget();
    const remaining = current
      ? Math.max(0, current.distanceM - this.progressM)
      : 0;
    const projection = this.lastProjection;
    return {
      progressM: rounded(this.progressM, 1),
      totalDistanceM: rounded(this.route.totalDistanceM, 1),
      remainingToNextM: rounded(remaining, 1),
      currentTarget: current
        ? {
            id: current.id,
            label: current.label,
            targetNumber: current.targetNumber,
            distanceM: current.distanceM,
            warningActive: current.warningActive,
            warningTriggered: current.warningTriggered,
            warningStarts: current.warningStarts,
          }
        : null,
      nextTarget: current ? { ...current } : null,
      passedTargets: this.targets.filter((t) => t.passed).length,
      totalTargets: this.targets.length,
      offRoute: this.offRoute,
      crossTrackM: rounded(projection?.crossTrackM ?? 0, 1),
      arrived: this.arrived,
      arrivedAt: this.arrivedAt,
      warningMeters: rounded(this.warningMeters, 1),
      speedKmh: rounded(this.lastFix?.speedKmh, 1),
      accuracyM: rounded(this.lastFix?.accuracy, 1),
      fixCount: this.fixCount,
    };
  }

  snapshot() {
    return {
      state: this.getState(),
      targets: this.targets.map((t) => ({
        id: t.id,
        label: t.label,
        targetNumber: t.targetNumber,
        distanceM: t.distanceM,
        passed: t.passed,
        passedAt: t.passedAt,
        warningTriggered: t.warningTriggered,
        warningStarts: t.warningStarts,
        warningRemainingM: t.warningRemainingM,
        warningStartedAt: t.warningStartedAt,
      })),
    };
  }
}
