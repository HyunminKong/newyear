// Photo -> avatar face. The photo is only measured, never pasted on: eyes, brows, nose, mouth, face shape and
// colours become a handful of numbers, and the face is drawn from them. Runs entirely in the browser.
import { CANON } from './facemesh-data.js?v=f37ae192';

// The square patch of head surface that the face drawing covers, in centimetres (y up).
export const BOX = { x0: -11, y0: -12, size: 22 };
const TEX = 1024;

const EYES = [
  { up: [246,161,160,159,158,157,173], low: [7,163,144,145,153,154,155], lid: [247,30,29,27,28,56,190], c: [33,133] },
  { up: [466,388,387,386,385,384,398], low: [249,390,373,374,380,381,382], lid: [467,260,259,257,258,286,414], c: [263,362] },
];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');

let landmarker = null;
export function prepare() {
  landmarker ||= (async () => {
    const { FaceLandmarker, FilesetResolver } = await import('../vendor/mp/vision_bundle.mjs');
    const base = new URL('../vendor/mp', import.meta.url).href;
    const files = await FilesetResolver.forVisionTasks(base);
    return FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: base + '/face_landmarker.task', delegate: 'CPU' },
      runningMode: 'IMAGE', numFaces: 1, minFaceDetectionConfidence: 0.4, minFacePresenceConfidence: 0.4,
    });
  })().catch(e => { landmarker = null; throw e; });
  return landmarker;
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* older browsers */ }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}

// Rigid + scale fit of the detected landmarks onto the canonical head (Horn's quaternion method),
// which turns a slightly tilted or turned face to look straight ahead.
function align(P) {
  const n = 468, mp = [0,0,0], mc = [0,0,0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { mp[k] += P[3*i+k] / n; mc[k] += CANON[3*i+k] / n; }
  const S = [0,0,0,0,0,0,0,0,0]; let sp = 0, sc = 0;
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
    const p = P[3*i+a] - mp[a]; sp += p * p; sc += (CANON[3*i+a] - mc[a]) ** 2;
    for (let b = 0; b < 3; b++) S[3*a+b] += p * (CANON[3*i+b] - mc[b]);
  }
  const [xx,xy,xz,yx,yy,yz,zx,zy,zz] = S;
  const N = [[xx+yy+zz, yz-zy, zx-xz, xy-yx],[yz-zy, xx-yy-zz, xy+yx, zx+xz],[zx-xz, xy+yx, -xx+yy-zz, yz+zy],[xy-yx, zx+xz, yz+zy, -xx-yy+zz]];
  const shift = Math.abs(xx)+Math.abs(yy)+Math.abs(zz)+Math.abs(xy)+Math.abs(xz)+Math.abs(yz)+Math.abs(yx)+Math.abs(zx)+Math.abs(zy);
  let q = [1, 0.01, 0.01, 0.01];
  for (let it = 0; it < 400; it++) {
    const r = N.map((row, i) => row.reduce((s, v, j) => s + v * q[j], 0) + shift * q[i]);
    const l = Math.hypot(...r); q = r.map(v => v / l);
  }
  const [w,x,y,z] = q, s = Math.sqrt(sc / sp);
  const R = [1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)];
  const Q = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = P[3*i]-mp[0], b = P[3*i+1]-mp[1], c = P[3*i+2]-mp[2];
    for (let k = 0; k < 3; k++) Q[3*i+k] = s * (R[3*k]*a + R[3*k+1]*b + R[3*k+2]*c) + mc[k]; }
  return { Q, scale: s, yaw: Math.atan2(R[2], R[8]) * 180 / Math.PI };
}

// What makes this face this face, measured on the straightened landmarks (centimetres, left and right averaged).
const BROWS = [{ up: [70,63,105,66,107], low: [46,53,52,65,55] }, { up: [300,293,334,296,336], low: [276,283,282,295,285] }];
function measure(Q, U, P2, sample, skin) {
  const x = i => Q[3*i], y = i => Q[3*i+1], mean = a => a.reduce((s, v) => s + v, 0) / a.length, lumOf = c => c[0]*0.3 + c[1]*0.6 + c[2]*0.1, L = lumOf(skin);
  const eye = EYES.map(e => { const [o, n] = e.c, w = Math.hypot(x(o)-x(n), y(o)-y(n)); return { x: Math.abs(x(o)+x(n))/2, y: (y(o)+y(n))/2, w, h: mean([2,3,4].map(j => y(e.up[j])-y(e.low[j]))), t: (y(o)-y(n))/w }; });
  const E = k => mean(eye.map(e => e[k]));
  // Brow thickness and strength come from the photo itself: how much of a short vertical line is clearly darker than the skin.
  const brow = BROWS.map(b => { const mid = b.up.map((u, j) => [(x(u)+x(b.low[j]))/2, (y(u)+y(b.low[j]))/2]), thick = [], dark = [];
    for (const j of [1,2,3]) { const u = b.up[j], l = b.low[j], cm = Math.max(0.2, y(u)-y(l)), v = []; for (let k = 0; k <= 30; k++) { const t = -0.9 + k/30*2.8; const c = [0,1,2].map(q => sample(U[2*l]+(U[2*u]-U[2*l])*t, U[2*l+1]+(U[2*u+1]-U[2*l+1])*t, q)); v.push(lumOf(c)); }
      const s = [...v].sort((a, c) => a-c), lo = s[2], hi = s[24], cut = lo+(hi-lo)*0.5; thick.push(v.filter(q => q < cut).length/31*2.8*cm); dark.push(lo/Math.max(30, hi)); }
    return { in: mid[4], mid: mid[2], out: mid[0], thick: mean(thick), dark: mean(dark) }; });
  const B = f => mean(brow.map(f));
  return { ex: E('x'), ey: E('y'), ew: E('w'), eh: E('h'), et: E('t'), bi: B(b => b.in[1]), bm: B(b => b.mid[1]), bo: B(b => b.out[1]), bix: B(b => Math.abs(b.in[0])), box: B(b => Math.abs(b.out[0])), bt: B(b => b.thick), bd: B(b => b.dark),
    nw: Math.abs(x(129)-x(358)), ny: y(2), mw: Math.abs(x(61)-x(291)), my: (y(13)+y(14))/2, ml: (y(61)+y(291))/2-(y(13)+y(14))/2, mu: y(0)-y(13), md: y(14)-y(17), mo: y(13)-y(14), fw: Math.abs(x(234)-x(454)), jw: Math.abs(x(172)-x(397)), cw: Math.abs(x(149)-x(378)), cy: y(152) };
}

const median = a => { a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };

// Every trait runs from -1 to 1; 0 is an average face. The dressing panel edits the same numbers.
export const TRAITS = ['eyeH', 'eyeW', 'eyeX', 'eyeY', 'tilt', 'browY', 'browTilt', 'browArch', 'browT', 'noseW', 'mouthW', 'mouthY', 'lips', 'smile', 'jaw', 'chin', 'faceW'];
function traitsOf(m) {
  const t = {}, set = (k, v, avg, span) => { t[k] = +clamp((v - avg) / span, -1, 1).toFixed(3); };
  const grin = clamp((m.mw - 5.3) / 1.4, 0, 1) * 0.6 + clamp(m.ml / 0.7, 0, 1) * 0.4; // a smile narrows the eyes and widens the mouth, so take it back out
  set('eyeH', m.eh + 0.24 * grin, 0.86, 0.3); set('eyeW', m.ew, 2.66, 0.36); set('eyeX', m.ex, 3.13, 0.2); set('eyeY', m.ey, 2.48, 0.4); set('tilt', m.et, 0.08, 0.07);
  set('browY', m.bm - m.ey - 0.05 * grin, 2.24, 0.4); set('browTilt', m.bo - m.bi, -0.46, 0.45); set('browArch', m.bm - (m.bi + m.bo) / 2, 0.61, 0.3); set('browT', m.bt + (0.5 - m.bd) * 0.35, 0.56, 0.2);
  set('noseW', m.nw - 0.15 * grin, 4.4, 0.45); set('mouthW', m.mw - 1.25 * grin, 5.35, 0.7); set('mouthY', m.my, -4.15, 0.35); set('lips', m.mu + m.md + 0.15 * grin, 1.42, 0.4); set('smile', grin, 0.35, 0.65);
  set('jaw', m.jw / m.fw, 0.818, 0.05); set('chin', -m.cy, 9.1, 0.6); set('faceW', m.fw, 14.5, 0.9);
  return t;
}

export class FaceError extends Error {}

export async function faceFromPhoto(file) {
  let bmp; try { bmp = await decode(file); } catch { throw new FaceError('이 사진 파일은 열 수 없어요. JPG나 PNG 사진으로 다시 골라 주세요.'); }
  const bw = bmp.width || bmp.naturalWidth, bh = bmp.height || bmp.naturalHeight;
  const fit = Math.min(1, 1600 / Math.max(bw, bh));
  let img = canvas(Math.max(1, Math.round(bw*fit)), Math.max(1, Math.round(bh*fit)));
  img.getContext('2d').drawImage(bmp, 0, 0, img.width, img.height);
  const lm = await prepare();
  let pts = lm.detect(img).faceLandmarks[0];
  if (!pts) { // a very tight crop hides the face from the detector: try again with room around it
    const pad = canvas(img.width*2, img.height*2), g = pad.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, pad.width, pad.height); g.drawImage(img, img.width/2, img.height/2);
    img = pad; pts = lm.detect(img).faceLandmarks[0];
  }
  if (!pts) throw new FaceError('사진에서 얼굴을 찾지 못했어요. 밝은 곳에서 찍은 정면 사진으로 다시 골라 주세요.');

  // Bring the face to a fixed size, then read the pixels once.
  const span = Math.hypot((pts[454].x-pts[234].x)*img.width, (pts[454].y-pts[234].y)*img.height);
  const k = clamp(380 / span, 0.05, 3), src = canvas(Math.round(img.width*k), Math.round(img.height*k)), sg = src.getContext('2d', { willReadFrequently: true });
  sg.imageSmoothingQuality = 'high'; sg.drawImage(img, 0, 0, src.width, src.height);
  const W = src.width, H = src.height, S = sg.getImageData(0, 0, W, H).data;
  const U = new Float32Array(956), P = new Float32Array(1404);
  for (let i = 0; i < 478 && i < pts.length; i++) { U[2*i] = pts[i].x*W; U[2*i+1] = pts[i].y*H; }
  for (let i = 0; i < 468; i++) { const p = pts[i]; P[3*i] = p.x*W; P[3*i+1] = -p.y*H; P[3*i+2] = -p.z*W; }
  const sample = (x, y, c) => { x = clamp(x-0.5, 0, W-1.001); y = clamp(y-0.5, 0, H-1.001); const x0 = x|0, y0 = y|0, fx = x-x0, fy = y-y0, o = (y0*W+x0)*4+c;
    return (S[o]*(1-fx)+S[o+4]*fx)*(1-fy) + (S[o+W*4]*(1-fx)+S[o+W*4+4]*fx)*fy; };
  const { Q, yaw } = align(P);

  const patch = (cx, cy, r, out) => { for (let y = -r; y <= r; y += 2) for (let x = -r; x <= r; x += 2) { const X = cx+x, Y = cy+y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; for (let c = 0; c < 3; c++) out[c].push(sample(X, Y, c)); } };
  const at = (ids, r) => { const o = [[],[],[]]; for (const i of ids) patch(U[2*i], U[2*i+1], r, o); return o; };
  const lum = c => c[0]*0.3+c[1]*0.6+c[2]*0.1, low = (o, q) => o.map(a => { a.sort((x, y) => x - y); return a[Math.floor(a.length*q)] || 0; });
  const skin = at([50, 280, 151, 101, 330, 205, 425], 9).map(median);
  const upx = U[20]-U[2*152], upy = U[21]-U[2*152+1], hairS = [[],[],[]];
  for (const d of [0.10, 0.15, 0.2]) for (const s of [-0.18, 0, 0.18]) patch(U[20]+upx*d-upy*s, U[21]+upy*d+upx*s, 8, hairS);
  const browC = low(at([105, 334, 52, 282], 5), 0.2);
  let hair = hairS[0].length > 30 ? low(hairS, 0.25) : browC;
  if (lum(hair) > lum(skin)*0.72) hair = mix(browC, [40, 32, 30], 0.4); // cropped, very short or covered hair
  const lip = at([15, 85, 315], 3).map(median), iris = pts.length > 468 ? low(at([468, 473], 4), 0.35) : [58, 38, 28];
  return { traits: traitsOf(measure(Q, U, P, sample, skin)), yaw, hair: hex(mix(hair, [28, 24, 26], 0.18)),
    skin: hex(freshSkin(skin)), brow: hex(mix(browC, hair, 0.35)), lip: hex(mix(lip, [214, 98, 94], 0.35)), iris: hex(mix(iris, [66, 40, 28], 0.45)) };
}
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Dim or yellowish room light should not turn into dull skin.
function freshSkin(c) { const l = c[0]*0.3+c[1]*0.6+c[2]*0.1, want = clamp(l*0.62 + 82, 120, 214), k = want / Math.max(30, l); return mix(c.map(v => Math.min(252, v*k)), [246, 208, 184], 0.22); }

// ---------- the drawing
const EMPTY = Object.fromEntries(TRAITS.map(k => [k, 0]));
export const eyeSpot = t => ({ x: 3.5 + t.eyeX*0.42, y: 1.35 + t.eyeY*0.4 });
export function drawFace(look, kind) { // kind: open, closed, smile
  const t = { ...EMPTY, ...look.traits }, c = canvas(TEX, TEX), g = c.getContext('2d'), f = TEX / BOX.size, skin = rgb(look.skin);
  const css = (a, o = 1) => `rgba(${a.map(v => Math.round(v)).join()},${o})`, shade = mix(skin, [150, 62, 48], 0.42), ink = mix(rgb(look.brow), [34, 22, 22], 0.62);
  g.fillStyle = look.skin; g.fillRect(0, 0, TEX, TEX); g.lineCap = g.lineJoin = 'round';
  g.setTransform(f, 0, 0, -f, -BOX.x0*f, TEX + BOX.y0*f); // from here on: centimetres, y up
  const soft = (x, y, r, col, o, sy = 1) => { g.save(); g.translate(x, y); g.scale(1, sy); const b = g.createRadialGradient(0, 0, 0, 0, 0, r); b.addColorStop(0, css(col, o)); b.addColorStop(0.45, css(col, o*0.62)); b.addColorStop(1, css(col, 0)); g.fillStyle = b; g.fillRect(-r, -r, 2*r, 2*r); g.restore(); };
  const E = eyeSpot(t), W = 2.8 + t.eyeW*0.5, H = 2.2 + t.eyeH*0.82, tilt = 0.06 + t.tilt*0.2, my = -4.15 + t.mouthY*0.35;

  for (const s of [-1, 1]) soft(s*5.1, -1.75, 2.5, [236, 92, 84], kind === 'smile' ? 0.42 : 0.3, 0.8); // cheeks
  for (const s of [-1, 1]) {
    // brow: a tapered stroke that keeps the photo's thickness, slope and arch
    const by = E.y + 3.0 + t.browY*0.65 + (kind === 'smile' ? 0.22 : 0), sl = t.browTilt*0.62, th = 0.43 + t.browT*0.26, p0 = [E.x - 1.55, by - 0.2 - sl*0.5], p2 = [E.x + 1.75, by - 0.38 + sl*0.5], p1 = [E.x + 0.35, by + 0.62 + t.browArch*0.7];
    const top = [], bot = []; for (let i = 0; i <= 24; i++) { const u = i/24, v = 1-u, x = v*v*p0[0]+2*u*v*p1[0]+u*u*p2[0], y = v*v*p0[1]+2*u*v*p1[1]+u*u*p2[1], h = th*(0.62+0.42*Math.sin(Math.PI*Math.min(1, u*1.25+0.1)))*(1-0.8*u**3); top.push([x*s, y+h/2]); bot.unshift([x*s, y-h/2]); }
    g.beginPath(); for (const q of [...top, ...bot]) g.lineTo(...q); g.closePath(); g.fillStyle = g.strokeStyle = look.brow; g.globalAlpha = 0.92; g.lineWidth = 0.1; g.fill(); g.stroke(); g.globalAlpha = 1;

    g.save(); g.translate(E.x*s, E.y); g.scale(s, 1); g.rotate(tilt); // +x now points outward
    if (kind !== 'open') { const d = kind === 'smile' ? 1 : -0.62, w = W*0.44; g.strokeStyle = css(ink); g.lineWidth = 0.34; g.beginPath(); g.moveTo(-w, d > 0 ? -0.35 : 0.05); g.quadraticCurveTo(0, d*1.75 + (d > 0 ? -0.35 : 0.05), w, d > 0 ? -0.3 : 0.12); g.stroke(); if (look.lash) lashes(d > 0 ? 0.25 : -0.35, d > 0 ? 0.5 : -0.5); g.restore(); continue; }
    const upper = (o = 0, wing = 0) => g.bezierCurveTo(-W*0.34, H*0.62+o, W*0.2, H*0.76+o, W/2+wing, H*0.04+o*0.3+wing*0.7), start = o => g.moveTo(-W/2, -H*0.1+o);
    soft(0, 0.15, W*0.78, shade, 0.16, 0.8);
    g.save(); g.beginPath(); start(0); upper(); g.bezierCurveTo(W*0.36, -H*0.6, -W*0.3, -H*0.62, -W/2, -H*0.1); g.closePath(); g.fillStyle = '#fffaf6'; g.fill(); g.clip();
    const R = 0.98 + t.eyeH*0.1, iy = 0.04, dark = mix(rgb(look.iris), [20, 11, 10], 0.62), light = mix(rgb(look.iris), [186, 118, 74], 0.36), b = g.createLinearGradient(0, iy+R, 0, iy-R);
    b.addColorStop(0, css(dark)); b.addColorStop(0.5, css(mix(dark, light, 0.35))); b.addColorStop(1, css(light)); g.fillStyle = b; g.beginPath(); g.arc(-0.04, iy, R, 0, 7); g.fill(); g.strokeStyle = css(dark, 0.9); g.lineWidth = 0.14; g.stroke();
    g.fillStyle = css(mix(dark, [8, 5, 6], 0.7)); g.beginPath(); g.arc(-0.04, iy+0.05, R*0.52, 0, 7); g.fill();
    g.fillStyle = css(shade, 0.22); g.fillRect(-W, H*0.22, 2*W, H); // the lid's soft shadow
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-0.04 + 0.36*s, iy+R*0.42, R*0.3, 0, 7); g.fill(); g.globalAlpha = 0.75; g.beginPath(); g.arc(-0.04 - 0.34*s, iy-R*0.46, R*0.15, 0, 7); g.fill(); g.globalAlpha = 1; g.restore();
    const lashW = 0.3; g.fillStyle = css(ink); g.beginPath(); start(-0.02); upper(0, 0); g.lineTo(W/2+0.2, H*0.04+0.16); g.bezierCurveTo(W*0.24, H*0.76+lashW*1.5, -W*0.34, H*0.62+lashW*0.9, -W/2, -H*0.1); g.closePath(); g.fill();
    g.strokeStyle = css(ink, 0.3); g.lineWidth = 0.09; g.beginPath(); g.moveTo(W*0.46, -H*0.05); g.bezierCurveTo(W*0.34, -H*0.5, 0, -H*0.52, -W*0.16, -H*0.47); g.stroke();
    if (look.lid) { g.strokeStyle = css(mix(shade, ink, 0.35), 0.62); g.lineWidth = 0.12; g.beginPath(); g.moveTo(-W*0.4, H*0.3); g.bezierCurveTo(-W*0.24, H*0.62+0.62, W*0.24, H*0.76+0.62, W/2+0.12, H*0.04+0.55); g.stroke(); }
    if (look.lash) lashes(0.05, 0.42);
    g.restore();
    function lashes(y, len) { g.strokeStyle = css(ink); g.lineWidth = 0.15; for (const [x, up, a] of [[0.5, 0, 0.55], [0.4, 0.24, 0.8]]) { g.beginPath(); g.moveTo(W*x, y + H*up*(len > 0 ? 1 : -0.3)); g.lineTo(W*x + Math.cos(a)*0.5, y + H*up*(len > 0 ? 1 : -0.3) + Math.sin(a)*len*1.1); g.stroke(); } }
  }
  // nose: a small shadow and a touch of light, nothing more
  const nw = 0.64 + t.noseW*0.26; soft(0, -0.95, 1.0 + t.noseW*0.2, [255, 246, 236], 0.34); g.strokeStyle = css(shade, 0.62); g.lineWidth = 0.2; g.beginPath(); g.moveTo(-nw, -1.72); g.quadraticCurveTo(0, -2.18, nw, -1.72); g.stroke();

  const lip = rgb(look.lip), line = mix(lip, [92, 28, 30], 0.62), mw = 1.6 + t.mouthW*0.5 + t.smile*0.16, lift = 0.56 + t.smile*0.24, full = 0.46 + t.lips*0.22;
  if (kind === 'smile') {
    const w = mw + 0.35, top = my + 0.5, d = 1.95; g.save(); g.beginPath(); g.moveTo(-w, top); g.quadraticCurveTo(0, top - 0.42, w, top); g.bezierCurveTo(w*0.86, top - d*1.05, -w*0.86, top - d*1.05, -w, top); g.closePath(); g.fillStyle = '#8b2c34'; g.fill(); g.clip();
    g.fillStyle = '#ec8787'; g.beginPath(); g.ellipse(0, top - d*0.92, w*0.62, d*0.42, 0, 0, 7); g.fill(); g.fillStyle = '#fffdf9'; g.beginPath(); g.moveTo(-w, top + 0.4); g.lineTo(w, top + 0.4); g.lineTo(w*0.86, top - 0.36); g.quadraticCurveTo(0, top - 0.82, -w*0.86, top - 0.36); g.closePath(); g.fill(); g.restore();
    g.strokeStyle = css(line); g.lineWidth = 0.17; g.beginPath(); g.moveTo(-w, top); g.quadraticCurveTo(0, top - 0.42, w, top); g.bezierCurveTo(w*0.86, top - d*1.05, -w*0.86, top - d*1.05, -w, top); g.closePath(); g.stroke();
  } else {
    const y0 = my + 0.1, yc = y0 - lift; // lips under a gently curved line
    g.fillStyle = css(mix(lip, skin, 0.2), 0.8); g.beginPath(); g.moveTo(-mw*0.86, y0 - 0.08); g.bezierCurveTo(-mw*0.5, y0 + full*0.2, -mw*0.24, yc + 0.2 + full*0.95, 0, yc + 0.2 + full*0.62); g.bezierCurveTo(mw*0.24, yc + 0.2 + full*0.95, mw*0.5, y0 + full*0.2, mw*0.86, y0 - 0.08); g.bezierCurveTo(mw*0.5, yc - full*1.35, -mw*0.5, yc - full*1.35, -mw*0.86, y0 - 0.08); g.closePath(); g.fill();
    soft(0, yc - full*0.42, mw*0.42, [255, 236, 230], 0.42, 0.45);
    g.strokeStyle = css(line, 0.92); g.lineWidth = 0.2; g.beginPath(); g.moveTo(-mw, y0 + 0.06); g.quadraticCurveTo(0, yc - lift*0.75, mw, y0 + 0.06); g.stroke();
  }
  return c;
}
export { smooth, clamp };
