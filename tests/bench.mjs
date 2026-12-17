import { Segmenter, train, recognise, selfTest } from '../site/engine/index.js';
import { perform, PHRASES, UNSEEN, seededRandom } from './synthetic.mjs';
const noise = +(process.argv[2] || .004), r = seededRandom(11);
let cuts = 0, bad = 0;
export const cut = text => { const s = new Segmenter(), got = []; for (const f of perform(text, r, { noise })) { const e = s.push(f.t, f.v, [0,0,1]); if (e?.type === 'phrase') got.push(e.frames); } cuts++; if (got.length !== 1) bad++; return got[0]; };
const data = Object.entries(PHRASES).map(([id, p]) => ({ id, takes: Array.from({ length: 5 }, () => cut(p)).filter(Boolean) }));
let t = performance.now(); const model = train(data); const ms = performance.now() - t;
const tally = { sure: 0, wrong: 0, unsure: 0, none: 0 }, odd = { sure: 0, unsure: 0, none: 0 };
for (const [id, p] of Object.entries(PHRASES)) for (let i = 0; i < 25; i++) { const c = cut(p); if (!c) { tally.none++; continue; } const o = recognise(model, c); if (o.decision === 'sure') o.ranked[0].id === id ? tally.sure++ : tally.wrong++; else tally[o.decision]++; }
for (const p of Object.values(UNSEEN)) for (let i = 0; i < 25; i++) { const c = cut(p); if (!c) { odd.none++; continue; } odd[recognise(model, c).decision]++; }
t = performance.now(); const st = selfTest(data); 
console.log({ noise, trainMs: Math.round(ms), selfTestMs: Math.round(performance.now() - t), badCuts: `${bad}/${cuts}`, taught: tally, untaught: odd, st: st && { ...st, mixups: st.mixups.slice(0,3) } });
