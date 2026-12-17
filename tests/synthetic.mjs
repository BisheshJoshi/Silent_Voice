// A pretend mouth. Visemes are rough shapes in the same 12 numbers the tracker gives.
import { seededRandom } from '../site/engine/model.js';
const N = [.56,.005,.005,.19,.46,.09,.1,-.1,1.02,.83,1.42,.0];
const V = { rest:[0,0,0,0,0,0,0,0,0,0,0,0],
 a:[.0,.2,.17,.2,.0,0,0,.0,.17,-.02,.18,.02], e:[.07,.09,.08,.07,.05,-.01,-.01,.02,.06,-.02,.06,-.02],
 i:[.1,.05,.05,.03,.08,-.02,-.02,.03,.03,-.01,.02,-.03], o:[-.12,.12,.08,.15,-.14,.01,.01,-.06,.1,-.02,.1,.01],
 u:[-.17,.03,.02,.06,-.2,.02,.02,-.09,.03,-.01,.03,.01], m:[.01,-.005,-.005,-.03,.01,-.02,-.02,.01,-.01,.01,-.01,0],
 f:[.02,.02,.02,-.01,.01,.0,-.04,.0,-.03,-.02,.0,0], t:[.03,.04,.04,.04,.02,0,0,.01,.03,-.01,.02,-.01],
 sh:[-.08,.06,.05,.11,-.07,.02,.02,-.07,.04,-.03,.02,0], l:[.03,.09,.08,.08,.02,0,0,0,.07,-.01,.07,0] };
export const PHRASES = { water:'a i t u o t a', hello:'e l o', yes:'i e t', no:'t o u', help:'e l m', pain:'a i m e i t', tired:'a i m t a i e t',
 thanks:'t a t i u', cold:'a i m o l t', family:'f a m i l i', toilet:'t o i l e t', light:'l a i t o f' };
export const UNSEEN = { weather:'u e t e sh i t', football:'f u t m o l', maybe:'m e i m i', never:'t e f e', window:'u i t o u', chew:'a m a m a m a', yawn:'a a a', smile:'i i i' };
const g = r => Math.sqrt(-2*Math.log(1-r()))*Math.cos(6.283*r());
/** Continuous frames: rest, phrase, rest. */
export function perform(text, r, { fps = 28, noise = .004, pad = 900 } = {}) {
  const speed = 1 + g(r)*.12, gain = 1 + g(r)*.12, keys = [[0,V.rest],[pad,V.rest]]; let t = pad;
  for (const s of text.split(' ')) { t += (125 + g(r)*18)/speed; keys.push([t, V[s].map(x => x*gain*(1+g(r)*.1) + g(r)*.006)]); }
  t += 130; keys.push([t,V.rest],[t+pad+300,V.rest]);
  const out = [], drift = N.map(()=>g(r)*.01); let cur = V.rest.slice(), k = 0;
  for (let x = 0; x < t+pad+300; x += 1000/fps*(1+g(r)*.1)) {
    while (k < keys.length-2 && keys[k+1][0] < x) k++;
    const w = Math.min(1,(x-keys[k][0])/(keys[k+1][0]-keys[k][0])), e = w*w*(3-2*w);
    cur = cur.map((c,i)=> c + .6*(keys[k][1][i]*(1-e)+keys[k+1][1][i]*e - c));
    out.push({ t:x, v:cur.map((c,i)=>c+N[i]+drift[i]+g(r)*noise) });
  }
  return out;
}
export { seededRandom };
