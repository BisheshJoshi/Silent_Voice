// Copies the face tracker and font out of npm packages, so the site serves everything itself.
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
const copy = (from, to, keep) => { mkdirSync(to, { recursive: true }); for (const f of readdirSync(from)) if (keep.test(f)) cpSync(`${from}/${f}`, `${to}/${f}`); };
copy('node_modules/@mediapipe/face_mesh', 'site/vendor/face_mesh', /\.(js|wasm|data|binarypb)$/);
copy('node_modules/@fontsource-variable/rethink-sans/files', 'site/vendor/fonts', /^rethink-sans-latin(-ext)?-wght-normal\.woff2$/);
