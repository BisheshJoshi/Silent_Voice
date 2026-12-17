// Finds where a mouthed phrase starts and stops by watching how fast the mouth moves
// compared with how much it jitters at rest. Learns that resting jitter as it goes.

export class Segmenter {
  constructor(options = {}) {
    this.options = {
      sensitivity: 1,     // above 1 reacts to smaller movements
      endPause: 520,      // ms of stillness that ends a phrase
      preRoll: 160,       // ms kept from before movement was noticed
      minLength: 280, maxLength: 5000,
      maxHeadTurn: 0.22,  // radians; more than this and the phrase is thrown away
      ...options,
    };
    this.reset();
  }

  reset() {
    this.frames = []; this.active = false; this.rest = []; this.level = 0;
    this.last = null; this.smooth = null; this.hits = 0; this.held = false;
  }

  /** Hold to talk: the caller decides where the phrase starts and ends. */
  hold(on, time) {
    if (on) { this.held = true; this.active = true; this.start = this.quiet = time; return null; }
    this.held = false;
    return this.active ? this.finish(time) : null;
  }

  /** Feed one frame. Returns {type: 'start' | 'phrase' | 'rejected'} or null. */
  push(time, values, forward) {
    const o = this.options;
    if (this.last !== null && time - this.last > 600) { const held = this.held; this.reset(); this.held = held; }
    const dt = this.last === null ? 33 : Math.max(8, time - this.last);
    const a = 1 - Math.exp(-dt / 45);
    const prev = this.smooth;
    this.smooth = prev ? values.map((v, i) => prev[i] + a * (v - prev[i])) : values.slice();
    this.last = time;
    this.frames.push({ t: time, v: this.smooth.slice(), forward });
    if (!this.active) while (this.frames.length && time - this.frames[0].t > 900) this.frames.shift();

    // Movement over the last tenth of a second. One frame on its own is mostly tracker jitter.
    let back = this.frames.length - 1;
    while (back > 0 && time - this.frames[back].t < 100) back--;
    const then = this.frames[back], span = Math.max(60, time - then.t);
    let moved = 0;
    for (let i = 0; i < values.length; i++) moved += (this.smooth[i] - then.v[i]) ** 2;
    const speed = Math.sqrt(moved) / span * 1000;

    // The quiet end of the last few seconds is the resting jitter.
    if (back > 0 || prev) this.rest.push(speed);
    if (this.rest.length > 150) this.rest.shift();
    if (this.rest.length < 14 && !this.held) return null;
    const sorted = this.rest.slice().sort((x, y) => x - y);
    const noise = sorted[Math.floor(sorted.length * .2)];
    const threshold = Math.max(0.3, noise * 3.4) / o.sensitivity;
    this.threshold = threshold;
    this.level = Math.min(1, speed / (threshold * 4));

    if (this.held) return null;
    if (!this.active) {
      if (speed > threshold) this.hits++;
      else this.hits = 0;
      if (this.hits >= 2) {
        this.active = true; this.hits = 0;
        this.start = time - 2 * dt - o.preRoll; this.quiet = time;
        return { type: 'start' };
      }
      return null;
    }
    if (speed > threshold * 0.6) this.quiet = time;
    if (time - this.start > o.maxLength) { this.drop(); return { type: 'rejected', reason: 'long' }; }
    if (time - this.quiet > o.endPause) return this.finish(this.quiet + 120);
    return null;
  }

  finish(end) {
    const o = this.options, frames = this.frames.filter(f => f.t >= this.start && f.t <= end);
    this.drop();
    if (frames.length < 5 || frames.at(-1).t - frames[0].t < o.minLength) return { type: 'rejected', reason: 'short' };
    const f0 = frames[0].forward;
    let turn = 0;
    if (f0) for (const f of frames) {
      const c = f0[0] * f.forward[0] + f0[1] * f.forward[1] + f0[2] * f.forward[2];
      turn = Math.max(turn, Math.acos(Math.min(1, Math.max(-1, c))));
    }
    if (turn > o.maxHeadTurn) return { type: 'rejected', reason: 'head' };
    return { type: 'phrase', frames: frames.map(f => ({ t: f.t - frames[0].t, v: f.v })) };
  }

  drop() { this.active = false; this.frames = this.frames.slice(-3); this.hits = 0; }
}
