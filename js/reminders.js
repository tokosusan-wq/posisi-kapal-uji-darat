/*
 * Pengatur episode pengingat: 3 kali dengan jeda yang dapat diatur.
 * Tidak ada tombol konfirmasi. Episode dibatalkan saat titik terlewati,
 * keluar rute, atau Uji disimpan.
 */

export class ReminderController {
  constructor({ alarm, onBeep, onComplete } = {}) {
    this.alarm = alarm;
    this.onBeep = onBeep;
    this.onComplete = onComplete;
    this.episode = null;
  }

  start({ targetId, label, gapMs, legIndex, context = {} }) {
    if (!targetId) return null;
    this.cancelAll('diganti');
    const gap = Number.isFinite(gapMs) ? Math.max(250, gapMs) : 2000;
    const episode = {
      id: `${targetId}-${Date.now()}`,
      targetId,
      label,
      gapMs: gap,
      legIndex,
      context,
      startedAt: Date.now(),
      beeps: 0,
      timers: [],
    };
    this.episode = episode;
    for (let i = 0; i < 3; i += 1) {
      episode.timers.push(
        setTimeout(() => this._fire(i + 1), i * gap),
      );
    }
    return episode;
  }

  async _fire(repeat) {
    const episode = this.episode;
    if (!episode) return;
    episode.beeps = Math.max(episode.beeps, repeat);
    const result = this.alarm
      ? await this.alarm.playAlarm()
      : { ok: false, state: 'tidak_ada' };
    const vibrated = this.alarm ? this.alarm.vibrate() : false;
    const info = {
      targetId: episode.targetId,
      targetLabel: episode.label,
      legIndex: episode.legIndex,
      repeat,
      at: Date.now(),
      audioOk: Boolean(result?.ok),
      audioState: result?.state || 'tidak_diketahui',
      vibrated,
      context: episode.context,
    };
    if (this.onBeep) this.onBeep(info);
    if (repeat >= 3) {
      const finished = this.episode;
      this.episode = null;
      if (this.onComplete) this.onComplete(finished);
    }
  }

  cancel(targetId, reason = 'manual') {
    const ep = this.episode;
    if (!ep) return null;
    if (targetId && ep.targetId !== targetId) return null;
    for (const timer of ep.timers) clearTimeout(timer);
    this.episode = null;
    return {
      targetId: ep.targetId,
      label: ep.label,
      beepsPlayed: ep.beeps,
      reason,
    };
  }

  cancelAll(reason = 'manual') {
    if (!this.episode) return null;
    return this.cancel(this.episode.targetId, reason);
  }

  activeInfo() {
    if (!this.episode) return null;
    return {
      targetId: this.episode.targetId,
      label: this.episode.label,
      beeps: this.episode.beeps,
      startedAt: this.episode.startedAt,
    };
  }
}
