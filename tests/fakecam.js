// Draws a face with a controllable mouth and serves it as the camera.
(() => {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d');
  const V = { r: [44, 2, 12], a: [42, 34, 13], e: [52, 14, 10], i: [56, 8, 9], o: [28, 28, 15], u: [20, 8, 17], m: [43, 0, 8], t: [47, 7, 11] };
  let keys = [[0, V.r]], cur = V.r.slice(); window.spoken = []; window.busy = false;
  window.mime = text => { let t = performance.now() + 350; keys = [[performance.now(), V.r], [t, V.r]]; const k = .92 + Math.random() * .16;
    for (const s of text.split(' ')) { t += 150 * (.93 + Math.random() * .14); keys.push([t, V[s].map(x => x * k)]); } keys.push([t + 150, V.r]); window.busy = true; setTimeout(() => window.busy = false, t + 1100 - performance.now()); };
  const E = (x, y, rx, ry, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
  const draw = () => {
    const now = performance.now(); let i = 0; while (i < keys.length - 1 && keys[i + 1][0] < now) i++;
    const a = keys[i], b = keys[i + 1] || a, w = b[0] > a[0] ? Math.min(1, (now - a[0]) / (b[0] - a[0])) : 0, e = w * w * (3 - 2 * w);
    cur = a[1].map((v, k) => v + (b[1][k] - v) * e); const [half, gap, lip] = cur, jaw = gap * .6;
    g.fillStyle = '#8fa3ad'; g.fillRect(0, 0, 640, 480);
    g.fillStyle = '#39404f'; g.beginPath(); g.ellipse(320, 520, 220, 110, 0, 0, 7); g.fill(); g.fillStyle = '#c08a68'; g.fillRect(270, 350, 100, 90);
    E(320, 205, 138, 172, '#2a1a14');
    const s = g.createRadialGradient(300, 190, 20, 320, 240, 200); s.addColorStop(0, '#efc09c'); s.addColorStop(1, '#b97e5b'); g.fillStyle = s;
    g.beginPath(); g.moveTo(200, 200); g.bezierCurveTo(200, 70, 440, 70, 440, 200); g.bezierCurveTo(440, 300, 400, 385 + jaw, 320, 395 + jaw); g.bezierCurveTo(240, 385 + jaw, 200, 300, 200, 200); g.fill();
    for (const x of [270, 370]) { E(x, 205, 24, 11, '#fff'); E(x, 205, 10, 10, '#3b2416'); E(x, 205, 5, 5, '#000'); g.strokeStyle = '#3a2218'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, 206, 25, 13, 0, 3.3, 6.1); g.stroke(); g.lineWidth = 8; g.beginPath(); g.ellipse(x, 190, 34, 16, 0, 3.6, 5.8); g.stroke(); }
    g.strokeStyle = '#a06a4a'; g.lineWidth = 4; g.beginPath(); g.moveTo(308, 210); g.quadraticCurveTo(302, 255, 296, 270); g.quadraticCurveTo(320, 288, 344, 270); g.stroke(); E(309, 274, 6, 4, '#7a4630'); E(331, 274, 6, 4, '#7a4630');
    const y = 320, up = gap * .25, lo = gap * .75;
    g.fillStyle = '#b0484a'; g.beginPath(); g.moveTo(320 - half, y); g.bezierCurveTo(320 - half * .5, y - up - lip, 320 - 8, y - up - lip * 1.2, 320, y - up - lip); g.bezierCurveTo(328, y - up - lip * 1.2, 320 + half * .5, y - up - lip, 320 + half, y); g.bezierCurveTo(320 + half * .5, y + lo + lip * 1.4, 320 - half * .5, y + lo + lip * 1.4, 320 - half, y); g.fill();
    g.fillStyle = '#3a0f12'; g.beginPath(); g.moveTo(320 - half * .86, y); g.quadraticCurveTo(320, y - up * 2, 320 + half * .86, y); g.quadraticCurveTo(320, y + lo * 2 + 1.5, 320 - half * .86, y); g.fill();
  };
  setInterval(draw, 33); draw();
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(30);
  const speak = speechSynthesis.speak.bind(speechSynthesis);
  speechSynthesis.speak = u => { if (u.text) { window.spoken.push(u.text); setTimeout(() => u.onend?.(), 300); } else speak(u); };
})();
