// The part that learns. Two judges look at every phrase:
//   1. a small neural network trained here, on your takes, with made-up variations
//   2. dynamic time warping, which measures how far it is from takes you recorded
// The network is good at telling phrases apart; the second one is good at saying
// "that is nothing you taught me", which matters more when the result is spoken aloud.

const T = 24, F = 12, IN = T * F + 1;

export function seededRandom(seed = 7) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185 * r());

/** Frames of any length -> a fixed T x F grid, relative to the resting mouth. */
export function toGrid(frames) {
  const end = frames.at(-1).t || 1, grid = new Float32Array(IN), rest = new Float32Array(F);
  const n = Math.max(1, Math.min(3, frames.length >> 2));
  for (let i = 0; i < n; i++) for (let f = 0; f < F; f++) rest[f] += (frames[i].v[f] + frames[frames.length - 1 - i].v[f]) / (2 * n);
  let j = 0;
  for (let s = 0; s < T; s++) {
    const t = end * s / (T - 1);
    while (j < frames.length - 2 && frames[j + 1].t < t) j++;
    const a = frames[j], b = frames[j + 1] || a, w = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
    for (let f = 0; f < F; f++) grid[s * F + f] = a.v[f] + w * (b.v[f] - a.v[f]) - rest[f];
  }
  grid[IN - 1] = Math.log(Math.max(200, end) / 1000);
  return grid;
}

function dtw(a, b, best = Infinity) {
  const W = 6, prev = new Float32Array(T + 1).fill(Infinity), cur = new Float32Array(T + 1);
  prev[0] = 0;
  for (let i = 1; i <= T; i++) {
    cur.fill(Infinity); let low = Infinity;
    for (let j = Math.max(1, i - W); j <= Math.min(T, i + W); j++) {
      let d = 0;
      for (let f = 0; f < F; f++) { const e = a[(i - 1) * F + f] - b[(j - 1) * F + f]; d += e * e; }
      const c = Math.sqrt(d / F) * (i === j ? 1 : 1.05) + Math.min(prev[j], cur[j - 1], prev[j - 1]);
      cur[j] = c; if (c < low) low = c;
    }
    if (low > best * T) return Infinity;
    prev.set(cur);
  }
  const stretch = Math.abs(a[IN - 1] - b[IN - 1]);
  return prev[T] / T + 0.25 * Math.max(0, stretch - 0.15);
}

const softmax = z => { const m = Math.max(...z), e = z.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); };

function vary(g, r) {
  const out = new Float32Array(IN), bend = (r() - .5) * .5, lead = r() * .07, tail = r() * .07, gain = 1 + gauss(r) * .12;
  const fg = Array.from({ length: F }, () => gain * (1 + gauss(r) * .08)), off = Array.from({ length: F }, () => gauss(r) * .12);
  for (let s = 0; s < T; s++) {
    let u = s / (T - 1); u = u + bend * u * (1 - u);
    const x = (lead + u * (1 - lead - tail)) * (T - 1), i = Math.min(T - 2, Math.floor(x)), w = x - i;
    for (let f = 0; f < F; f++) out[s * F + f] = (g[i * F + f] * (1 - w) + g[(i + 1) * F + f] * w) * fg[f] + off[f] + gauss(r) * .05;
  }
  out[IN - 1] = g[IN - 1] + gauss(r) * .12;
  return out;
}

function negative(all, r) {
  const a = all[Math.floor(r() * all.length)], b = all[Math.floor(r() * all.length)], out = new Float32Array(IN), kind = r();
  for (let s = 0; s < T; s++) for (let f = 0; f < F; f++) {
    const i = s * F + f;
    if (kind < .3) out[i] = a[(T - 1 - s) * F + f];                                  // backwards
    else if (kind < .65) out[i] = s < T / 2 ? b[(s + T / 2) * F + f] : a[(s - T / 2) * F + f]; // halves swapped
    else if (kind < .85) out[i] = a[i] * .15;                                         // barely moving
    else out[i] = Math.sin(s / T * 3.14) * (b[(T >> 1) * F + f]);                     // one slow shape
  }
  out[IN - 1] = a[IN - 1];
  return vary(out, r);
}

class Net {
  constructor(classes, hidden, r) {
    this.H = hidden; this.K = classes;
    const init = (n, s) => Float32Array.from({ length: n }, () => gauss(r) * s);
    this.w = [init(hidden * IN, 1 / Math.sqrt(IN)), new Float32Array(hidden), init(classes * hidden, 1 / Math.sqrt(hidden)), new Float32Array(classes)];
  }
  run(x) {
    const { H, K } = this, [A, a, B, b] = this.w, h = new Float32Array(H), z = new Array(K);
    for (let i = 0; i < H; i++) { let s = a[i]; const o = i * IN; for (let j = 0; j < IN; j++) s += A[o + j] * x[j]; h[i] = Math.tanh(s); }
    for (let k = 0; k < K; k++) { let s = b[k]; for (let i = 0; i < H; i++) s += B[k * H + i] * h[i]; z[k] = s; }
    return { h, p: softmax(z) };
  }
  train(make, steps, rate = .004, batch = 24) {
    const { H, K, w } = this, m = w.map(p => new Float32Array(p.length)), v = w.map(p => new Float32Array(p.length)), g = w.map(p => new Float32Array(p.length));
    for (let n = 1; n <= steps; n++) {
      g.forEach(p => p.fill(0));
      for (let q = 0; q < batch; q++) {
        const [x, y] = make(), { h, p } = this.run(x), back = new Float32Array(H);
        for (let k = 0; k < K; k++) {
          const e = p[k] - (k === y ? .95 : .05 / (K - 1)); g[3][k] += e;
          for (let i = 0; i < H; i++) { g[2][k * H + i] += e * h[i]; back[i] += e * w[2][k * H + i]; }
        }
        for (let i = 0; i < H; i++) { const e = back[i] * (1 - h[i] * h[i]), o = i * IN; g[1][i] += e; for (let j = 0; j < IN; j++) g[0][o + j] += e * x[j]; }
      }
      const lr = rate * (1 - .8 * n / steps), c1 = 1 - .9 ** n, c2 = 1 - .999 ** n;
      for (let l = 0; l < 4; l++) for (let i = 0; i < w[l].length; i++) {
        const d = g[l][i] / batch + (l % 2 ? 0 : 2e-4 * w[l][i]);
        m[l][i] = .9 * m[l][i] + .1 * d; v[l][i] = .999 * v[l][i] + .001 * d * d;
        w[l][i] -= lr * (m[l][i] / c1) / (Math.sqrt(v[l][i] / c2) + 1e-8);
      }
    }
  }
}

/**
 * @param phrases [{id, takes: [frames, frames, ...]}] with frames = [{t, v: number[12]}]
 */
export function train(phrases, { seed = 7, hidden = 32, steps } = {}) {
  const r = seededRandom(seed), ids = phrases.map(p => p.id), K = ids.length;
  const raw = phrases.map(p => p.takes.map(toGrid)), flat = raw.flat();
  if (!K || !flat.length) return null;
  const scale = new Float32Array(F);
  for (let f = 0; f < F; f++) { let s = 0; for (const g of flat) for (let t = 0; t < T; t++) s += g[t * F + f] ** 2; scale[f] = 1 / Math.max(.006, Math.sqrt(s / (flat.length * T))); }
  const norm = g => { const o = new Float32Array(g); for (let i = 0; i < T * F; i++) o[i] *= scale[i % F]; return o; };
  const takes = raw.map(list => list.map(norm)), all = takes.flat();

  // How much do your own repeats differ? That sets how strict to be.
  const spread = takes.map(list => {
    const d = list.map((a, i) => Math.min(...list.filter((_, j) => j !== i).map(b => dtw(a, b)))).filter(Number.isFinite).sort((x, y) => x - y);
    return d.length ? d[d.length >> 1] : NaN;
  });
  const known = spread.filter(Number.isFinite).sort((a, b) => a - b), typical = known.length ? known[known.length >> 1] : .5;
  const radius = spread.map(s => .5 * (Number.isFinite(s) ? s : typical) + .5 * typical);

  const net = new Net(K + 1, hidden, r);
  net.train(() => {
    if (r() < .22) return [negative(all, r), K];
    const k = Math.floor(r() * K), list = takes[k];
    if (!list.length) return [negative(all, r), K];
    return [vary(list[Math.floor(r() * list.length)], r), k];
  }, steps ?? Math.min(700, 220 + 40 * K));
  return { ids, scale, takes, radius, typical, net: { K: net.K, H: net.H, w: net.w } };
}

/** @returns {{decision: 'sure'|'unsure'|'none', ranked: {id, score}[], reach: number}} */
export function recognise(model, frames, { strictness = 1 } = {}) {
  const g = toGrid(frames);
  for (let i = 0; i < T * F; i++) g[i] *= model.scale[i % F];
  const net = Object.assign(Object.create(Net.prototype), model.net), p = net.run(g).p;
  const d = model.takes.map(list => { const s = list.map(b => dtw(g, b)).sort((a, b) => a - b); return s.length > 1 ? (s[0] * 2 + s[1]) / 3 : s[0]; });
  const near = softmax(d.map(v => -v / (model.typical * .35)));
  const ranked = model.ids.map((id, k) => ({ id, score: .5 * p[k] + .5 * near[k], reach: d[k] / model.radius[k] })).sort((a, b) => b.score - a.score);
  const [a, b] = ranked, margin = a.score - (b ? b.score : 0), nothing = p[model.ids.length];
  let decision = 'none';
  if (a.reach < 1.45 / strictness && a.score > .62 && margin > .3 && nothing < .4) decision = 'sure';
  else if (a.reach < 2.2 / strictness && nothing < .8) decision = 'unsure';
  return { decision, ranked, reach: a.reach };
}

/** Leaves each take out in turn and checks it is still recognised. Honest score, not a training score. */
export function selfTest(phrases, options = {}) {
  const usable = phrases.filter(p => p.takes.length >= 3);
  if (usable.length < 2) return null;
  const folds = Math.min(5, Math.max(...usable.map(p => p.takes.length))), mixups = {};
  let right = 0, unsure = 0, wrong = 0, missed = 0;
  for (let k = 0; k < folds; k++) {
    const model = train(usable.map(p => ({ id: p.id, takes: p.takes.filter((_, i) => i % folds !== k) })), options);
    for (const p of usable) p.takes.forEach((take, i) => {
      if (i % folds !== k) return;
      const out = recognise(model, take, options), top = out.ranked[0].id;
      if (out.decision === 'sure') top === p.id ? right++ : wrong++;
      else if (out.decision === 'unsure') unsure++; else missed++;
      if (top !== p.id) { const key = [p.id, top].sort().join('|'); mixups[key] = (mixups[key] || 0) + 1; }
    });
  }
  return { total: right + wrong + unsure + missed, right, wrong, unsure, missed, mixups: Object.entries(mixups).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ ids: k.split('|'), count: n })) };
}
