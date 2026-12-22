/*
 * Ringkasan hasil uji untuk layar dan ekspor.
 * Semua angka dihitung dari rekaman mentah; tidak mengubah posisi GPS.
 */

import { median, percentile } from './geo.js';
import { buildRoute, generateWaypoints } from './route.js';

const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);

function dataOf(event) {
  return event?.data && typeof event.data === 'object' ? event.data : {};
}

function stats(values) {
  const arr = values.filter(Number.isFinite);
  if (!arr.length) {
    return {
      count: 0,
      mean: null,
      median: null,
      min: null,
      max: null,
      p95: null,
    };
  }
  const sum = arr.reduce((a, b) => a + b, 0);
  return {
    count: arr.length,
    mean: sum / arr.length,
    median: median(arr),
    min: Math.min(...arr),
    max: Math.max(...arr),
    p95: percentile(arr, 0.95),
  };
}

function round(value, digits = 1) {
  return Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
}

function legFixes(fixes, legIndex) {
  return fixes.filter((f) => f.legIndex === legIndex && f.phase === 'leg');
}

function legEvents(events, legIndex) {
  return events.filter((e) => e.legIndex === legIndex);
}

function summarizeTargets(leg, events) {
  const targets = (leg.waypoints || []).filter((w) => !w.isStart);
  return targets.map((target) => {
    const starts = events.filter(
      (e) => e.type === 'warning-start' && dataOf(e).targetId === target.id,
    );
    const beeps = events.filter(
      (e) => e.type === 'warning-beep' && dataOf(e).targetId === target.id,
    );
    const passes = events.filter(
      (e) => e.type === 'waypoint-passed' && dataOf(e).targetId === target.id,
    );
    const pass = passes[0] || null;
    const passTime = pass?.timestampMs ?? null;
    const beepsBeforePass = passTime
      ? beeps.filter((b) => b.timestampMs <= passTime).length
      : beeps.length;
    const beepsAfterPass = passTime
      ? beeps.filter((b) => b.timestampMs > passTime).length
      : 0;
    return {
      id: target.id,
      label: target.label,
      targetNumber: target.targetNumber,
      distanceM: round(target.distanceM, 1),
      warningTriggered: starts.length > 0,
      warningStarts: starts.length,
      warningStartRemainingM: starts.length
        ? round(dataOf(starts[0]).remainingM, 1)
        : null,
      beeps: beeps.length,
      beepsBeforePass,
      beepsAfterPass,
      passed: passes.length > 0,
      passProgressM: pass ? round(dataOf(pass).progressM, 1) : null,
      missed: passes.length > 0 && starts.length === 0,
      completeThreeBeeps: beeps.filter((b) => dataOf(b).repeat === 3).length > 0,
    };
  });
}

export function summarizeLeg(leg, fixes, events) {
  const fixesThisLeg = legFixes(fixes, leg.index);
  const eventsThisLeg = legEvents(events, leg.index);
  const accepted = fixesThisLeg.filter((f) => f.accepted);
  const rejected = fixesThisLeg.filter((f) => !f.accepted);
  const accuracy = stats(accepted.map((f) => Number(f.accuracy)));
  const rejectionReasons = rejected.reduce((acc, f) => {
    const key = f.rejectReason || 'lain';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const timestamps = accepted.map((f) => Number(f.timestampMs)).filter(Number.isFinite);
  const gaps = [];
  for (let i = 1; i < timestamps.length; i += 1) {
    gaps.push((timestamps[i] - timestamps[i - 1]) / 1000);
  }
  const longGaps = gaps.filter((g) => g > 5).length;

  const targets = summarizeTargets(leg, eventsThisLeg);
  const warnings = targets.reduce((sum, t) => sum + t.warningStarts, 0);
  const beeps = targets.reduce((sum, t) => sum + t.beeps, 0);
  const passed = targets.filter((t) => t.passed).length;
  const missed = targets.filter((t) => t.missed).length;
  const arrivalEvent = eventsThisLeg.find((e) => e.type === 'arrival');

  const startMs = Number(leg.startedAtMs) || Number(leg.startedAt) || null;
  const endMs = Number(leg.endedAtMs) || Number(leg.endedAt) || null;

  return {
    index: leg.index,
    direction: leg.direction,
    from: leg.from,
    to: leg.to,
    status: leg.status,
    endReason: leg.endReason || null,
    startedAt: iso(startMs),
    endedAt: iso(endMs),
    startedAtMs: startMs,
    endedAtMs: endMs,
    durationS: startMs && endMs ? round((endMs - startMs) / 1000) : null,
    plannedDistanceM: round(leg.route?.totalDistanceM, 1),
    progressM: round(leg.progressAtSaveM ?? 0, 1),
    completionPct:
      leg.route?.totalDistanceM > 0
        ? round(((leg.progressAtSaveM || 0) / leg.route.totalDistanceM) * 100, 1)
        : null,
    arrivalDetected: Boolean(leg.arrivalDetected || arrivalEvent),
    arrivalOffsetM: arrivalEvent
      ? round(dataOf(arrivalEvent).endpointOffsetM, 1)
      : null,
    gps: {
      raw: fixesThisLeg.length,
      accepted: accepted.length,
      rejected: rejected.length,
      rejectionReasons,
      accuracy,
      medianUpdateS: gaps.length ? round(median(gaps), 2) : null,
      gapsOver5s: longGaps,
    },
    targets,
    warningStarts: warnings,
    beeps,
    targetsPassed: passed,
    targetsTotal: targets.length,
    targetsMissed: missed,
  };
}

function analyzeVirtualInterval(leg, fixes, intervalM, warningFraction, repeatGapMs) {
  if (!leg.route?.vertices?.length) return null;
  let route;
  try {
    route = buildRoute(leg.route.vertices);
  } catch {
    return null;
  }
  const waypoints = generateWaypoints(route, intervalM);
  const warningM = intervalM * warningFraction;
  const accepted = legFixes(fixes, leg.index)
    .filter((f) => f.accepted && Number.isFinite(f.progressM))
    .sort((a, b) => a.timestampMs - b.timestampMs);
  const targets = waypoints.filter((w) => !w.isStart);
  let warningStarts = 0;
  let missed = 0;
  let fits = 0;
  let completed = 0;
  const details = [];

  for (const target of targets) {
    let trigger = null;
    let passed = false;
    for (const fix of accepted) {
      const remaining = target.distanceM - fix.progressM;
      if (remaining <= 0) passed = true;
      if (
        !trigger &&
        remaining > 0 &&
        remaining <= warningM &&
        Number(fix.speedKmh) >= 2
      ) {
        trigger = { remaining, speedKmh: fix.speedKmh };
      }
      if (trigger && remaining <= 0) break;
    }
    const timeToTargetS = trigger && trigger.speedKmh > 0
      ? trigger.remaining / (trigger.speedKmh / 3.6)
      : null;
    const threeBeepsFit = timeToTargetS != null
      ? timeToTargetS >= (2 * repeatGapMs) / 1000
      : false;
    if (trigger) {
      warningStarts += 1;
      if (threeBeepsFit) fits += 1;
      if (passed) completed += 1;
    } else if (passed) {
      missed += 1;
    }
    details.push({
      label: target.label,
      distanceM: round(target.distanceM, 1),
      warningTriggered: !!trigger,
      triggerRemainingM: trigger ? round(trigger.remaining, 1) : null,
      threeBeepsFit,
      passed,
    });
  }

  return {
    intervalM,
    source: 'analisis_log',
    note: 'Dihitung dari rekaman posisi. Bunyi tidak dibunyikan pada interval ini.',
    targets: targets.length,
    warningStarts,
    missed,
    threeBeepsFit: fits,
    targetsPassed: completed,
    details,
  };
}

function comparePair(reportLegs, a, b) {
  const la = reportLegs.find((l) => l.index === a);
  const lb = reportLegs.find((l) => l.index === b);
  if (!la || !lb) return null;
  const avgTrigger = (leg) => {
    const vals = leg.targets
      .map((t) => t.warningStartRemainingM)
      .filter(Number.isFinite);
    return vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null;
  };
  return {
    label: `Uji ${a} vs Uji ${b}`,
    accuracyMedianDeltaM:
      Number.isFinite(la.gps.accuracy.median) && Number.isFinite(lb.gps.accuracy.median)
        ? round(lb.gps.accuracy.median - la.gps.accuracy.median, 2)
        : null,
    durationDeltaS:
      Number.isFinite(la.durationS) && Number.isFinite(lb.durationS)
        ? round(lb.durationS - la.durationS, 1)
        : null,
    warningTriggerDeltaM:
      avgTrigger(la) != null && avgTrigger(lb) != null
        ? round(avgTrigger(lb) - avgTrigger(la), 1)
        : null,
    missedDelta: lb.targetsMissed - la.targetsMissed,
    beepsDelta: lb.beeps - la.beeps,
  };
}

export function buildSessionReport(session, fixes, events) {
  const legs = (session.legs || []).map((leg) =>
    summarizeLeg(leg, fixes, events),
  );
  const analysisIntervals = Array.isArray(session.settings?.analysisIntervals)
    ? session.settings.analysisIntervals
    : [];
  const virtual = [];
  for (const intervalM of analysisIntervals) {
    if (intervalM === session.settings?.intervalM) continue;
    for (const leg of session.legs || []) {
      const result = analyzeVirtualInterval(
        leg,
        fixes,
        intervalM,
        Number(session.settings?.warningFraction) || 0.2,
        Number(session.settings?.repeatGapMs) || 2000,
      );
      if (result) {
        virtual.push({
          legIndex: leg.index,
          intervalM,
          ...result,
        });
      }
    }
  }

  const allAccepted = fixes.filter((f) => f.accepted);
  const acceptedInLeg = fixes.filter((f) => f.phase === 'leg' && f.accepted);
  return {
    generatedAt: new Date().toISOString(),
    session: {
      id: session.id,
      schema: session.schema,
      appVersion: session.appVersion,
      createdAt: session.createdAtIso,
      status: session.status,
      phase: session.phase,
      source: session.source,
      mode: session.mode,
      plannedLegs: session.plannedLegs,
      settings: session.settings,
      baseRoute: session.baseRoute,
    },
    totals: {
      legs: legs.length,
      fixes: fixes.length,
      accepted: allAccepted.length,
      acceptedInLeg: acceptedInLeg.length,
      acceptedWaiting: allAccepted.length - acceptedInLeg.length,
      rejected: fixes.filter((f) => !f.accepted).length,
      accuracy: stats(allAccepted.map((f) => Number(f.accuracy))),
      warnings: legs.reduce((sum, l) => sum + l.warningStarts, 0),
      beeps: legs.reduce((sum, l) => sum + l.beeps, 0),
      missed: legs.reduce((sum, l) => sum + l.targetsMissed, 0),
    },
    comparison: [
      comparePair(legs, 1, 2),
      comparePair(legs, 3, 4),
    ].filter(Boolean),
    legs,
    virtualAnalysis: virtual,
  };
}
