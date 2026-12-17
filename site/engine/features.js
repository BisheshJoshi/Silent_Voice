// Turns 468 face points into 12 numbers that describe the mouth.
// Everything is measured in the head's own frame and divided by eye distance,
// so leaning in, tilting or turning a little does not look like talking.

export const FEATURES = [
  'outerWidth', 'openMiddle', 'openSides', 'outerHeight', 'innerWidth', 'upperLip',
  'lowerLip', 'protrusion', 'lowerLipDrop', 'upperLipRaise', 'jawDrop', 'cornerLift',
];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dist = (a, b) => len(sub(a, b));

const OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
export const LIPS = { OUTER, INNER };

/**
 * @param landmarks MediaPipe face landmarks ({x, y, z}, 0..1)
 * @param width  video width in pixels
 * @param height video height in pixels
 * @returns {{values: number[], forward: number[], outline: {outer: number[][], inner: number[][]}}}
 */
export function mouthFeatures(landmarks, width, height) {
  const p = i => [landmarks[i].x * width, landmarks[i].y * height, landmarks[i].z * width];
  const eyeA = p(33), eyeB = p(263), bridge = p(168), brow = p(10);
  const scale = dist(eyeA, eyeB) || 1;
  const ax = unit(sub(eyeB, eyeA));
  let down = sub(bridge, brow);
  const k = dot(down, ax);
  down = unit([down[0] - k * ax[0], down[1] - k * ax[1], down[2] - k * ax[2]]);
  const az = cross(ax, down);
  const local = i => { const d = sub(p(i), bridge); return [dot(d, ax) / scale, dot(d, down) / scale, dot(d, az) / scale]; };

  const L = {};
  for (const i of [61, 291, 13, 14, 82, 87, 312, 317, 0, 17, 78, 308, 152]) L[i] = local(i);
  const values = [
    dist(L[61], L[291]),
    dist(L[13], L[14]),
    (dist(L[82], L[87]) + dist(L[312], L[317])) / 2,
    dist(L[0], L[17]),
    dist(L[78], L[308]),
    dist(L[0], L[13]),
    dist(L[14], L[17]),
    (L[0][2] + L[17][2] + L[13][2] + L[14][2]) / 4 - (L[61][2] + L[291][2]) / 2,
    L[17][1],
    L[0][1],
    L[152][1],
    (L[61][1] + L[291][1]) / 2 - (L[13][1] + L[14][1]) / 2,
  ];
  const flat = list => list.map(i => { const q = local(i); return [q[0], q[1]]; });
  return { values, forward: az, outline: { outer: flat(OUTER), inner: flat(INNER) } };
}
