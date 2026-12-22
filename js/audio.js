/*
 * Alarm tanpa file audio eksternal. Web Audio harus dibuka oleh sentuhan
 * pengguna; resume() dipanggil lagi saat aplikasi kembali ke foreground.
 */

export class AudioAlarm {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.lastState = 'belum_dibuka';
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      this.lastState = 'tidak_didukung';
      return null;
    }
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.22;
    this.master.connect(this.ctx.destination);
    this.lastState = this.ctx.state;
    return this.ctx;
  }

  async unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return { ok: false, state: 'tidak_didukung' };
    try {
      if (ctx.state !== 'running') await ctx.resume();
    } catch (err) {
      this.lastState = `gagal:${err?.name || 'resume'}`;
      return { ok: false, state: this.lastState };
    }
    this.lastState = ctx.state;
    return { ok: ctx.state === 'running', state: ctx.state };
  }

  async resume() {
    if (!this.ctx) return { ok: false, state: 'belum_dibuka' };
    try {
      if (this.ctx.state !== 'running') await this.ctx.resume();
    } catch (err) {
      this.lastState = `gagal:${err?.name || 'resume'}`;
      return { ok: false, state: this.lastState };
    }
    this.lastState = this.ctx.state;
    return { ok: this.ctx.state === 'running', state: this.ctx.state };
  }

  get state() {
    return this.ctx?.state || this.lastState;
  }

  _tone(frequency, startAt, duration, type = 'sine', volume = 0.7) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(startAt);
    osc.stop(startAt + duration + 0.03);
  }

  async playAlarm() {
    const ctx = this._ensureContext();
    if (!ctx) return { ok: false, state: 'tidak_didukung' };
    if (ctx.state !== 'running') {
      await this.resume();
    }
    if (ctx.state !== 'running') {
      return { ok: false, state: ctx.state };
    }
    const now = ctx.currentTime + 0.02;
    this._tone(880, now, 0.16, 'sine', 0.8);
    this._tone(660, now + 0.2, 0.22, 'sine', 0.7);
    return { ok: true, state: ctx.state };
  }

  vibrate() {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([180, 90, 200]);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  async test() {
    const unlocked = await this.unlock();
    if (!unlocked.ok) return unlocked;
    await this.playAlarm();
    this.vibrate();
    return unlocked;
  }
}
