import { mouthFeatures, LIPS, Segmenter, recognise } from './engine/index.js';
import { drawMouths, hero } from './draw.js';
import { load, save, wipe } from './store.js';

const $ = id => document.getElementById(id);
const TAKES = 5, MIN = 3;
const IDEAS = ['Hello, how are you?', 'Can I have some water please?', "I'm not feeling well", 'मलाई पानी दिनुहोस्'];

let state = { phrases: [], settings: { strict: 1, sense: 1, voice: '' } };
let model = null, test = null, training = false, job = 0;
let teaching = null, open = null, lastFrames = null, lastOutline = null, talking = 0, paused = false, trail = [], fps = 0;
const segmenter = new Segmenter();

const stopHero = hero($('hero'));
const keep = () => save(state).catch(() => note("Your browser wouldn't save that. Phrases will be lost when you close this page."));
const note = text => { $('line').className = 'quiet'; $('line').textContent = text; };
const status = text => { if ($('status').textContent !== text) $('status').textContent = text; };
const ready = p => p.takes.length >= MIN;

/* Learning */
const worker = new Worker(new URL('./engine/worker.js', import.meta.url), { type: 'module' });
worker.onmessage = ({ data }) => {
  if (data.job !== job) return;
  if ('model' in data) { model = data.model; training = false; if (!teaching) idle(); }
  if ('test' in data) test = data.test;
  showScore();
};
worker.onerror = () => { training = false; note("This browser couldn't run the learning part. Try an up-to-date Chrome or Safari."); };
function learn() {
  const phrases = state.phrases.filter(ready).map(({ id, takes }) => ({ id, takes }));
  job++; test = null; model = null; training = phrases.length >= 1;
  if (training) worker.postMessage({ job, phrases });
  showScore(); idle();
}
function idle() {
  const n = state.phrases.filter(ready).length;
  $('wrong').hidden = true; $('choices').replaceChildren(); $('hold').hidden = !model;
  note(training ? 'Learning your phrases. This takes a few seconds.' : n === 0 ? 'Teach it a phrase to begin.' : n === 1 ? 'Ready. Mouth your phrase. Add more phrases whenever you like.' : 'Ready. Mouth one of your phrases.');
}
function showScore() {
  const el = $('score');
  if (!test) { el.textContent = model && model.ids.length > 1 ? 'Testing itself on your takes.' : ''; return; }
  const name = id => state.phrases.find(p => p.id === id)?.text ?? '';
  let text = `In a self-test it spoke the right phrase ${test.right} times out of ${test.total}` + (test.wrong ? `, and the wrong one ${test.wrong} ${test.wrong === 1 ? 'time' : 'times'}.` : ', and never the wrong one.');
  const m = test.mixups[0];
  if (m) text += ` It mixes up "${name(m.ids[0])}" and "${name(m.ids[1])}", so add more takes or reword one.`;
  el.textContent = text;
}

/* Speaking */
let audio = null;
function speak(p) {
  audio?.pause(); speechSynthesis?.cancel();
  talking = performance.now() + 7000;
  const end = () => { talking = performance.now() + 250; };
  if (p.audio) { audio = new Audio(URL.createObjectURL(p.audio)); audio.onended = audio.onerror = end; audio.play().catch(end); return; }
  if (!('speechSynthesis' in window)) return end();
  const u = new SpeechSynthesisUtterance(p.text), voices = speechSynthesis.getVoices();
  const nepali = /[\u0900-\u097F]/.test(p.text);
  const v = nepali ? voices.find(v => /^ne/i.test(v.lang)) || voices.find(v => /^hi/i.test(v.lang)) : voices.find(v => v.voiceURI === state.settings.voice);
  if (v) { u.voice = v; u.lang = v.lang; } else if (nepali) u.lang = 'ne-NP';
  u.onend = u.onerror = end; speechSynthesis.speak(u);
}
function say(p) {
  $('choices').replaceChildren(); $('line').className = ''; $('line').textContent = p.text; $('wrong').hidden = false; speak(p);
}
function heard(frames) {
  lastFrames = frames;
  const out = recognise(model, frames, { strictness: state.settings.strict });
  const find = id => state.phrases.find(p => p.id === id);
  if (out.decision === 'sure') return say(find(out.ranked[0].id));
  $('wrong').hidden = true;
  if (out.decision === 'none') { $('choices').replaceChildren(); return note("Didn't recognise that one."); }
  note('Not sure yet. Tap the one you mouthed, and it learns from it.');
  $('choices').replaceChildren(...out.ranked.slice(0, 3).map(r => {
    const b = document.createElement('button'), p = find(r.id); b.textContent = p.text;
    b.onclick = () => { correct(p); say(p); learnt(p); }; return b;
  }));
}
/** A correction is a free extra take, so it gets better at the phrases you use. */
function correct(p) {
  if (!lastFrames) return;
  p.takes.push(lastFrames); if (p.takes.length > 12) p.takes.splice(0, 1);
  lastFrames = null; keep();
  const phrases = state.phrases.filter(ready).map(({ id, takes }) => ({ id, takes }));
  worker.postMessage({ job: ++job, phrases }); drawList();
}

function learnt(p) {
  const el = $('score'); el.textContent = `Saved that as another take of "${p.text}". It gets surer each time you do this.`;
}

/* Teaching */
function teach(p) {
  teaching = { p, target: p.takes.length >= MIN ? p.takes.length + 3 : TAKES };
  $('speak').hidden = true; $('teach').hidden = false; segmenter.reset(); drawTeach(); scrollTo(0, 0);
}
function drawTeach() {
  const { p, target } = teaching, n = p.takes.length;
  $('teachText').textContent = p.text;
  $('teachCount').textContent = n >= target ? 'All done' : `Take ${n + 1} of ${target}`;
  $('undo').disabled = !n; $('done').textContent = n >= MIN ? 'Done' : 'Stop'; 
  $('takes').replaceChildren(...Array.from({ length: target }, (_, i) => {
    const li = document.createElement('li');
    if (i < n) { li.className = 'got'; const c = document.createElement('canvas'); li.append(c); requestAnimationFrame(() => drawMouths(c, p.shapes[i] || [], '#ff6b5e')); }
    return li;
  }));
}
function took(frames) {
  const { p, target } = teaching;
  if (p.takes.length >= target) return;
  p.takes.push(frames); p.shapes.push(shapes(frames)); keep(); drawTeach();
  if (p.takes.length >= target) setTimeout(() => teaching?.p === p && p.takes.length >= target && finishTeach(), 900);
}
function finishTeach() {
  const { p } = teaching; teaching = null;
  if (!p.takes.length) state.phrases = state.phrases.filter(q => q !== p);
  $('teach').hidden = true; $('speak').hidden = false; segmenter.reset(); keep(); drawList(); learn();
}
/** Ten little mouth outlines that show what the phrase looked like. */
function shapes(frames) {
  const end = performance.now(), took = trail.filter(s => s.t > end - frames.at(-1).t - 900), n = 10;
  if (!took.length) return [];
  return Array.from({ length: n }, (_, i) => took[Math.min(took.length - 1, Math.floor(i / n * took.length))].o);
}

/* List */
function drawList() {
  $('list').replaceChildren(...state.phrases.map(p => {
    const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span'), c = document.createElement('canvas');
    s.textContent = p.text; b.append(s, c);
    if (!ready(p)) { const x = document.createElement('span'); x.className = 'need'; x.textContent = `Needs ${MIN - p.takes.length} more ${MIN - p.takes.length === 1 ? 'take' : 'takes'}`; b.append(x); }
    b.onclick = () => openPhrase(p); li.append(b);
    requestAnimationFrame(() => drawMouths(c, p.shapes[0] || [], '#1c0a0d')); return li;
  }));
}
function openPhrase(p) {
  open = p; $('phraseTitle').textContent = p.text; $('unrecord').hidden = !p.audio; $('record').textContent = 'Record a real voice for this'; $('remove').textContent = 'Delete this phrase'; $('phraseBox').showModal();
}

/* Camera loop */
async function begin() {
  $('go').disabled = true; $('go').textContent = 'Starting';
  if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
    $('video').srcObject = stream; await $('video').play();
  } catch (e) {
    $('go').disabled = false; $('go').textContent = 'Try again';
    $('startNote').textContent = e?.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this site in your browser settings, then try again.'
      : navigator.mediaDevices ? "Couldn't open a camera. Check that no other app is using it." : 'This page needs a secure link (https) to use the camera.';
    return;
  }
  stopHero(); $('start').hidden = true; $('app').hidden = false; drawList(); learn(); status('Loading the face tracker');
  const mesh = new FaceMesh({ locateFile: f => `vendor/face_mesh/${f}` });
  mesh.setOptions({ maxNumFaces: 1, refineLandmarks: false, minDetectionConfidence: .5, minTrackingConfidence: .5 });
  mesh.onResults(r => frame(r.multiFaceLandmarks?.[0]));
  try { await mesh.initialize(); } catch { return status("The face tracker couldn't start on this browser"); }
  navigator.wakeLock?.request('screen').catch(() => {});
  let seen = -1, before = 0;
  const loop = async () => {
    const v = $('video');
    if (v.readyState >= 2 && v.currentTime !== seen && !document.hidden) {
      seen = v.currentTime; stamp = performance.now();
      if (before) fps += .05 * (1000 / (stamp - before) - fps); before = stamp;
      try { await mesh.send({ image: v }); } catch { status('The face tracker stopped. Reload the page.'); return; }
    }
    requestAnimationFrame(loop);
  };
  loop();
}
let stamp = 0;
function frame(face) {
  const v = $('video'), c = $('overlay'), g = c.getContext('2d');
  if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; }
  g.clearRect(0, 0, c.width, c.height);
  $('stage').classList.toggle('on', segmenter.active && !paused);
  if (!face) { status("Can't see your face"); trail = []; return; }
  g.lineWidth = Math.max(2, c.width / 260); g.lineJoin = 'round'; g.strokeStyle = '#ff6b5e';
  for (const ring of [LIPS.OUTER, LIPS.INNER]) { g.beginPath(); for (const i of ring) g.lineTo(face[i].x * c.width, face[i].y * c.height); g.closePath(); g.stroke(); }
  const m = mouthFeatures(face, v.videoWidth, v.videoHeight);
  trail.push({ t: stamp, o: m.outline }); while (trail.length && stamp - trail[0].t > 6000) trail.shift();
  drawMouths($('strip'), trail.filter((_, i, a) => (a.length - 1 - i) % 4 === 0).slice(-16).map(s => s.o), '#ff6b5e', 16);
  const eyes = Math.hypot(face[33].x - face[263].x, (face[33].y - face[263].y) * v.videoHeight / v.videoWidth);
  if (eyes < .09) return status('Come a bit closer');
  if (paused) return status('Paused');
  if (stamp < talking && !teaching) { segmenter.reset(); return status('Speaking'); }
  handle(segmenter.push(stamp, m.values, m.forward));
  if (segmenter.active) status('Reading your lips');
  else if (stamp > hush) status(fps && fps < 9 ? 'This phone is running slowly, so mouth it slower' : teaching ? 'Mouth it now' : model ? 'Watching' : 'Can see you');
}
let hush = 0;
const WHY = { head: 'Head moved too much, try again', short: 'Too quick, try again', long: 'Too long, try a shorter phrase' };
function handle(e) {
  if (!e) return;
  if (e.type === 'rejected' && (teaching || e.reason === 'long')) { status(WHY[e.reason]); hush = performance.now() + 1600; }
  if (e.type === 'phrase') { if (teaching) took(e.frames); else if (model) heard(e.frames); }
}

/* Controls */
$('go').onclick = begin;
$('pause').onclick = e => { paused = !paused; segmenter.reset(); e.target.setAttribute('aria-pressed', paused); e.target.textContent = paused ? 'Resume' : 'Pause'; };
for (const id of ['hold', 'teachHold']) {
  const b = $(id), up = () => segmenter.held && handle(segmenter.hold(false, performance.now()));
  b.onpointerdown = e => { b.setPointerCapture(e.pointerId); segmenter.hold(true, performance.now()); };
  b.onpointerup = b.onpointercancel = up;
  b.onkeydown = e => { if (e.key === ' ' && !e.repeat) { e.preventDefault(); segmenter.hold(true, performance.now()); } };
  b.onkeyup = e => { if (e.key === ' ') { e.preventDefault(); up(); } };
  b.oncontextmenu = e => e.preventDefault();
}
$('add').onclick = () => { $('text').value = ''; $('addBox').showModal(); };
$('ideas').append(...IDEAS.map(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { $('text').value = t; }; return b; }));
$('addForm').onsubmit = e => {
  e.preventDefault(); const text = $('text').value.trim(); if (!text) return;
  const p = { id: 'p' + Date.now().toString(36), text, takes: [], shapes: [] };
  state.phrases.push(p); $('addBox').close(); teach(p);
};
$('undo').onclick = () => { teaching.p.takes.pop(); teaching.p.shapes.pop(); keep(); drawTeach(); };
$('done').onclick = finishTeach;
$('play').onclick = () => speak(open);
$('more').onclick = () => { $('phraseBox').close(); teach(open); };
$('remove').onclick = e => {
  if (e.target.textContent !== 'Tap again to delete') { e.target.textContent = 'Tap again to delete'; return; }
  state.phrases = state.phrases.filter(p => p !== open); $('phraseBox').close(); keep(); drawList(); learn();
};
let recorder = null;
$('record').onclick = async e => {
  if (recorder) return recorder.stop();
  const p = open;
  try {
    const mic = await navigator.mediaDevices.getUserMedia({ audio: true }), bits = [];
    recorder = new MediaRecorder(mic); recorder.ondataavailable = x => bits.push(x.data);
    recorder.onstop = () => {
      mic.getTracks().forEach(t => t.stop()); p.audio = new Blob(bits, { type: recorder.mimeType }); recorder = null; keep();
      if (open === p) { $('record').textContent = 'Record it again'; $('unrecord').hidden = false; } speak(p);
    };
    recorder.start(); e.target.textContent = 'Recording. Tap to stop';
    const r = recorder; setTimeout(() => recorder === r && r.stop(), 8000);
  } catch { $('recordNote').textContent = 'The microphone is blocked. Allow it for this site in your browser settings.'; }
};
$('phraseBox').onclose = () => recorder?.stop();
$('unrecord').onclick = () => { delete open.audio; keep(); $('unrecord').hidden = true; $('record').textContent = 'Record a real voice for this'; };
$('wrong').onclick = () => {
  speechSynthesis?.cancel(); audio?.pause(); talking = 0;
  $('wrongList').replaceChildren(...state.phrases.filter(ready).map(p => { const b = document.createElement('button'); b.textContent = p.text; b.onclick = () => { $('wrongBox').close(); correct(p); say(p); learnt(p); }; return b; }));
  $('wrongBox').showModal();
};
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();

const fillVoices = () => {
  const list = speechSynthesis?.getVoices() ?? [];
  $('voice').replaceChildren(new Option("Phone's default", ''), ...list.map(v => new Option(`${v.name} (${v.lang})`, v.voiceURI))); $('voice').value = state.settings.voice;
};
$('openSettings').onclick = () => { $('strict').value = state.settings.strict; $('sense').value = state.settings.sense; fillVoices(); $('wipe').textContent = 'Delete everything'; $('settings').showModal(); };
$('strict').onchange = e => { state.settings.strict = +e.target.value; keep(); };
$('sense').onchange = e => { state.settings.sense = segmenter.options.sensitivity = +e.target.value; keep(); };
$('voice').onchange = e => { state.settings.voice = e.target.value; keep(); };
$('export').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'silent-voice', version: 1, phrases: state.phrases.map(({ audio, ...p }) => p) })], { type: 'application/json' }));
  a.download = 'silent-voice-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('import').onclick = () => $('file').click();
$('file').onchange = async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text());
    const fine = t => Array.isArray(t) && t.length > 3 && t.every(f => Number.isFinite(f.t) && f.v?.length === 12 && f.v.every(Number.isFinite));
    const add = d.phrases.filter(p => typeof p.text === 'string' && Array.isArray(p.takes) && p.takes.every(fine));
    if (!add.length) throw 0;
    add.forEach((p, i) => state.phrases.push({ id: 'p' + Date.now().toString(36) + i, text: p.text.slice(0, 80), takes: p.takes, shapes: Array.isArray(p.shapes) ? p.shapes : [] }));
    keep(); drawList(); learn(); $('setNote').textContent = `Loaded ${add.length} ${add.length === 1 ? 'phrase' : 'phrases'}.`;
  } catch { $('setNote').textContent = "That file isn't a Silent Voice backup."; }
  e.target.value = '';
};
$('wipe').onclick = async e => {
  if (e.target.textContent !== 'Tap again to delete everything') { e.target.textContent = 'Tap again to delete everything'; return; }
  await wipe(); state.phrases = []; $('settings').close(); drawList(); learn();
};
addEventListener('resize', () => { drawList(); if (teaching) drawTeach(); });

const old = await load().catch(() => null);
if (old) { state = { phrases: old.phrases ?? [], settings: { ...state.settings, ...old.settings } }; segmenter.options.sensitivity = state.settings.sense; }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
