// A phrase drawn as a row of mouths, the way a sound is drawn as a wave.
const smooth = (g, pts) => {
  const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  g.beginPath(); g.moveTo(...mid(pts[n - 1], pts[0]));
  for (let i = 0; i < n; i++) g.quadraticCurveTo(...pts[i], ...mid(pts[i], pts[(i + 1) % n]));
  g.closePath();
};
const fit = c => { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth * d | 0, h = c.clientHeight * d | 0; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.clearRect(0, 0, w, h); return [g, w, h]; };

export function mouth(g, o, x, y, size) {
  let cy = 0, cx = 0; for (const p of o.outer) { cx += p[0] / o.outer.length; cy += p[1] / o.outer.length; }
  const at = p => [x - (p[0] - cx) * size, y + (p[1] - cy) * size];
  smooth(g, o.outer.map(at));
  g.save(); g.fill(); g.globalCompositeOperation = 'destination-out'; smooth(g, o.inner.map(at)); g.fill(); g.lineWidth = size * .012; g.stroke(); g.restore();
}
export function drawMouths(c, list, colour, slots = 10) {
  const [g, w, h] = fit(c); if (!w || !list.length) return;
  g.fillStyle = colour; const n = Math.max(slots, list.length), step = w / n, size = Math.min(step * 1.35, h * 1.75);
  list.forEach((o, i) => o?.outer && mouth(g, o, step * (i + n - list.length + .5), h / 2, size));
}

/** The mouth on the first screen. One drawn shape, talking quietly to itself. */
export function hero(c) {
  const shapes = [[.5, .02, .13], [.46, .3, .15], [.54, .13, .13], [.3, .16, .17], [.5, .02, .12], [.44, .36, .15], [.34, .1, .17], [.5, .02, .13]];
  let id, off = false; const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const frame = now => {
    if (off) return; const [g, w, h] = fit(c), t = still ? 1 : now / 330 % shapes.length, i = t | 0, e = (t - i) ** 2 * (3 - 2 * (t - i));
    const a = shapes[i], b = shapes[(i + 1) % shapes.length], [half, gap, lip] = a.map((v, k) => v + (b[k] - v) * e), s = Math.min(w * .82, h * 1.25), P = (x, y) => [w / 2 + x * s, h * .52 + y * s];
    const top = -gap * .42, low = gap * .58;
    const lips = () => { g.beginPath(); g.moveTo(...P(-half, 0)); g.bezierCurveTo(...P(-half * .62, top - lip * .6), ...P(-half * .3, top - lip * 1.12), ...P(0, top - lip * .74)); g.bezierCurveTo(...P(half * .3, top - lip * 1.12), ...P(half * .62, top - lip * .6), ...P(half, 0)); g.bezierCurveTo(...P(half * .66, low + lip * .95), ...P(half * .3, low + lip * 1.3), ...P(0, low + lip * 1.3)); g.bezierCurveTo(...P(-half * .3, low + lip * 1.3), ...P(-half * .66, low + lip * .95), ...P(-half, 0)); g.closePath(); };
    const inside = () => { g.beginPath(); g.moveTo(...P(-half * .86, 0)); g.bezierCurveTo(...P(-half * .4, top * 1.25), ...P(half * .4, top * 1.25), ...P(half * .86, 0)); g.bezierCurveTo(...P(half * .45, low * 1.3), ...P(-half * .45, low * 1.3), ...P(-half * .86, 0)); g.closePath(); };
    g.fillStyle = '#b3202b'; lips(); g.fill();
    g.save(); lips(); g.clip(); g.fillStyle = '#d8343a'; g.beginPath(); g.ellipse(...P(0, low + lip * .35), half * .74 * s, lip * .62 * s, 0, 0, 7); g.fill(); g.restore();
    g.fillStyle = '#1c0a0d'; inside(); g.fill();
    if (gap > .06) { g.save(); inside(); g.clip(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(...P(0, top * 1.05), half * .56 * s, gap * .2 * s, 0, 0, 7); g.fill(); g.fillStyle = '#ff6b5e'; g.beginPath(); g.ellipse(...P(0, low * 1.16), half * .5 * s, gap * .24 * s, 0, 0, 7); g.fill(); g.restore(); }
    if (!still) id = requestAnimationFrame(frame);
  };
  const again = () => still && frame(0); addEventListener('resize', again); id = requestAnimationFrame(frame);
  return () => { off = true; cancelAnimationFrame(id); removeEventListener('resize', again); };
}
