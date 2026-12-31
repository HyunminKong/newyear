// Builds and animates one person. Head shapes are worked out in centimetres, then scaled up for figurine proportions.
import * as THREE from '../vendor/three/three.module.js';
import { BOX, TRAITS, drawFace, eyeSpot, smooth, clamp } from './face.js?v=f37ae192';

const CM = 0.0195;                       // head centimetres -> world metres
const C = { y: 1, up: 11.2, down: 11, rx: 8.5, zf: 8, zb: 9.6, z: -2.2 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

export const HAIRS = [['short', '짧은 머리'], ['dandy', '댄디컷'], ['bob', '단발'], ['long', '긴 생머리'], ['wave', '긴 웨이브'], ['pony', '포니테일'], ['bun', '똥머리']];
export const COATS = [['long', '롱패딩'], ['short', '숏패딩'], ['coat', '코트']];
export const HATS = [['none', '없음'], ['beanie', '비니'], ['muffs', '귀마개']];
export const HAIR_COLORS = ['#1d1a1c', '#33241f', '#573625', '#8a5a35', '#c39a63', '#7b3b3f'];
export const COAT_COLORS = ['#23262e', '#f0ebe2', '#a63a34', '#2f5d53', '#c98a3a', '#5d6f97', '#d9a0a4', '#6d4a38'];
export const GLASSES = [['none', '없음'], ['round', '둥근 안경'], ['square', '네모 안경']];
export const DEFAULT_LOOK = { traits: Object.fromEntries(TRAITS.map(k => [k, 0])), photo: false, brow: '#3a2822', lip: '#d9706a', iris: '#4a2e20', lid: true, lash: false, glasses: 'none',
  hair: 'short', bangs: true, hairColor: '#33241f', skin: '#edc3a5', coat: 'long', coatColor: '#23262e', scarf: '#a63a34', hat: 'none' };

const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const pick = (list, v, d) => list.some(e => e[0] === v) ? v : d;
// Looks arrive from storage or from the other person's browser, so every field is checked.
export function cleanLook(a) {
  const d = DEFAULT_LOOK; a = a && typeof a === 'object' ? a : {};
  const traits = {}; for (const k of TRAITS) { const v = Number(a.traits?.[k]); traits[k] = Number.isFinite(v) ? clamp(v, -1, 1) : 0; }
  return { hair: pick(HAIRS, a.hair, d.hair), bangs: a.bangs !== false, hairColor: isHex(a.hairColor) ? a.hairColor : d.hairColor, skin: isHex(a.skin) ? a.skin : d.skin,
    coat: pick(COATS, a.coat, d.coat), coatColor: isHex(a.coatColor) ? a.coatColor : d.coatColor, scarf: isHex(a.scarf) ? a.scarf : d.scarf, hat: pick(HATS, a.hat, d.hat),
    traits, photo: a.photo === true, brow: isHex(a.brow) ? a.brow : d.brow, lip: isHex(a.lip) ? a.lip : d.lip, iris: isHex(a.iris) ? a.iris : d.iris, lid: a.lid !== false, lash: a.lash === true, glasses: pick(GLASSES, a.glasses, d.glasses) };
}

// ---------- materials: matte clay with a cool rim so people separate from the night
const RIM = `float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0); outgoingLight += rimTint * rim * 0.55;\n#include <opaque_fragment>`;
export const rimTint = { value: new THREE.Color(0.34, 0.42, 0.62) }; // cool at night, golden at sunrise
// matte() is the same look without highlights: much cheaper, used for ground and buildings that fill the screen.
export const matte = (color, opt = {}) => clay(color, opt, 1, true);
export function clay(color, opt = {}, rim = 1, plain = false) {
  const m = plain ? new THREE.MeshLambertMaterial({ color, ...opt }) : new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0, ...opt });
  m.onBeforeCompile = s => { s.uniforms.rimTint = rimTint; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimTint;').replace('#include <opaque_fragment>', RIM.replace('0.55', (0.55 * rim).toFixed(3))); };
  m.customProgramCacheKey = () => 'clay' + rim;
  return m;
}
const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };

// ---------- head
const JAW = [1.6, 3.5, 4.5, 5.2, 5.75, 6.15, 6.5, 6.8, 7.05, 7.25, 7.4, 7.55, 7.65, 7.7, 7.7, 7.65];
function headShape(look) {
  const { jaw: jw, chin, faceW } = look.traits, jaw = JAW.map((v, i) => v * (1 + 0.17 * jw * (1 - i / 15) + 0.05 * faceW) + 0.25 * Math.exp(-((i - 7) ** 2) / 9)), down = C.down * (1 + 0.06 * chin);
  const width = y => { const j = clamp((y + 9.4) / 0.8, 0, 14.999), i = j | 0; return jaw[i] + (jaw[i + 1] - jaw[i]) * (j - i); };
  // A point on the bare skull for a unit direction.
  return (x, y, z, off = 0) => {
    const Y = C.y + y * (y > 0 ? C.up : down), s = Math.sqrt(Math.max(0.0001, 1 - y * y));
    let k = 1; if (y < 0) { const want = clamp((width(Y) + 0.7) / (C.rx * s), 0.78, 1.12); k = 1 + (want - 1) * smooth(0, -0.35, y); }
    return V(x * (C.rx * k + off), Y + y * off, C.z + z * ((z > 0 ? C.zf : C.zb) + off));
  };
}
const dirOf = (theta, phi) => [Math.sin(theta) * Math.sin(phi), Math.cos(theta), Math.sin(theta) * Math.cos(phi)];

function gridSphere(nu, nv, fn) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn((j / nv) * Math.PI, (i / nu) * TAU - Math.PI, i, j); pos.push(p[0], p[1], p[2]); uv.push(p[3] || 0, p[4] || 0); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; // close the seam at the back
  for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
function headGeometry(look, shape) {
  return gridSphere(92, 72, (th, ph) => {
    const d = dirOf(th, ph), p = shape(...d);
    if (d[2] > 0) {
      const w = 1 + 0.18 * look.traits.noseW; p.z += Math.exp(-(p.x ** 2 / (0.95 * w) + (p.y + 1.1) ** 2 / 1.15)) * 0.95; // a button nose
    }
    const out = d[2] > 0 ? 1 : 1 + -d[2] * 3;
    return [p.x, p.y, p.z, (p.x * out - BOX.x0) / BOX.size, (p.y * out - BOX.y0) / BOX.size];
  });
}

// ---------- hair: a fitted shell plus tapered locks laid over it
class Locks {
  constructor() { this.p = []; this.c = []; this.i = []; }
  add(path, normals, wid, thk, shade) {
    const n = path.length, R = 8, base = this.p.length / 3, T = V(), W = V(), N = V(), q = V();
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1); T.subVectors(path[Math.min(n - 1, k + 1)], path[Math.max(0, k - 1)]).normalize(); N.copy(normals[k]); N.addScaledVector(T, -N.dot(T)).normalize(); W.crossVectors(T, N);
      const w = wid * Math.min(1, 0.55 + t * 2.2) * (1 - Math.pow(t, 6) * 0.9), h = thk * (1 - Math.pow(t, 5) * 0.9), sh = shade * (0.8 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.15)));
      for (let r = 0; r < R; r++) { const a = r / R * TAU, ca = Math.cos(a), sa = Math.sin(a); q.copy(path[k]).addScaledVector(W, ca * w).addScaledVector(N, sa * h - ca * ca * h * 0.45); this.p.push(q.x, q.y, q.z); const s = sh * (0.9 + 0.12 * sa); this.c.push(s, s, s); }
    }
    for (let k = 0; k < n - 1; k++) for (let r = 0; r < R; r++) { const a = base + k * R + r, b = base + k * R + (r + 1) % R; this.i.push(a, b, a + R, b, b + R, a + R); }
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function buildHair(look, shape, group, mat) {
  seed = 7;
  const kind = look.hair, longish = ['bob', 'long', 'wave'].includes(kind), tied = ['pony', 'bun'].includes(kind), cropped = kind === 'short' || kind === 'dandy';
  const top = cropped ? 1.7 : 1.0, side = cropped ? 0.75 : 1.0;
  const line = ph => { const a = Math.abs(ph); // hairline height around the head
    const front = look.bangs ? 7.7 - 0.7 * smooth(0.3, 0.75, a) : 9.7 - 3.2 * smooth(0.05, 0.75, a), temple = 3.4, ear = kind === 'short' ? -0.6 : -1.8, nape = cropped ? -6.4 : tied ? -5.6 : -8.6;
    if (a < 0.75) return front; if (a < 1.08) return front + (temple - front) * smooth(0.75, 1.08, a); if (a < 1.42) return temple + (ear - temple) * smooth(1.08, 1.3, a); if (a < 1.75) return ear + (tied || cropped ? 2.4 : 0) * smooth(1.42, 1.55, a); return ear + (tied || cropped ? 2.4 : 0) + (nape - ear - (tied || cropped ? 2.4 : 0)) * smooth(1.75, 2.15, a); };
  const shell = gridSphere(80, 56, (th, ph) => { const d = dirOf(th, ph), y = shape(...d).y, on = smooth(line(ph) - 0.5, line(ph) + 0.6, y), thick = side + top * smooth(3, 11, y) + 0.12 * Math.sin(ph * 22 + y * 0.6); const p = shape(...d, -3.2 + on * (3.2 + thick)); return [p.x, p.y, p.z]; });
  const col = new Float32Array(shell.attributes.position.count * 3).fill(0.86); shell.setAttribute('color', new THREE.BufferAttribute(col, 3));
  mesh(shell, mat, group);

  const L = new Locks();
  // A lock that follows the skull from (theta0,phi0) to (theta1,phi1), then optionally hangs down.
  const lay = (t0, p0, t1, p1, off0, off1, wid, thk, { drop = 0, wave = 0, curl = 0, spread = 0, rest = false, n = 16 } = {}) => {
    const path = [], nor = [], arc = drop ? 0.45 : 1; const w0 = rnd() * TAU;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), u = Math.min(1, t / arc), v = drop ? Math.max(0, (t - arc) / (1 - arc)) : 0, e = u * u * (3 - 2 * u) * 0.4 + u * 0.6;
      const d = dirOf(t0 + (t1 - t0) * u, p0 + (p1 - p0) * e), p = shape(...d, off0 + (off1 - off0) * u), out = V(d[0], v > 0 ? 0 : d[1], d[2]).normalize();
      if (v > 0) { p.y -= drop * v; p.addScaledVector(out, spread * v - curl * v * v * v + wave * Math.sin(v * 9 + w0) * v); p.addScaledVector(V(d[2], 0, -d[0]), wave * 0.9 * Math.cos(v * 9 + w0) * v);
        if (rest) { const a = Math.abs(p1), f = smooth(0.1, 0.5, v), sg = Math.sign(p1); if (a < 1.75) { const m = smooth(1.75, 1.3, a); p.x += (sg * (6.6 + (a - 1.0) * 5) - p.x) * f * 0.85; p.z += ((9.3 - (a - 1.0) * 3.4) * m - 9 * (1 - m) - p.z) * f; } else p.z = Math.min(p.z, p.z + (-11.6 - p.z) * f * smooth(1.75, 2.1, a)); } }
      path.push(p); nor.push(out);
    }
    L.add(path, nor, wid, thk, 0.9 + rnd() * 0.22);
  };
  const thetaAt = y => Math.acos(clamp((y - C.y) / (y > C.y ? C.up : C.down), -0.98, 0.98));

  if (look.bangs) {
    const low = kind === 'short' ? 6.3 : 5.0, N = kind === 'short' ? 7 : 9;
    for (let i = 0; i < N; i++) { const f = i / (N - 1) * 2 - 1, sweep = kind === 'short' ? 0.24 : 0.06; lay(0.3, f * 0.5 - sweep, thetaAt(low - Math.abs(f) * 1.6 + (i % 2) * 0.5), f * 0.86 + sweep * 0.5, 2.3, 1.0, 1.75, 0.62); }
  } else for (const s of [-1, 1]) for (let i = 0; i < 4; i++) lay(0.22 + i * 0.05, s * 0.12 + 0.16, thetaAt(4.5 - i * 2.2), s * (0.86 + i * 0.16), 2.2, 1.05, 1.9, 0.6);

  if (cropped) {
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.2; lay(0.08, a, 0.95 + rnd() * 0.25, a + 0.35, 2.7, 1.9 + rnd() * 0.5, 2.0, 0.7); }
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) lay(0.9, s * (1.15 + i * 0.4), thetaAt(1.4 - i * 1.4), s * (1.18 + i * 0.42), 1.7, 0.75, 1.7, 0.45);
  }
  if (longish) {
    const drop = kind === 'bob' ? 5.4 : 23, wave = kind === 'wave' ? 1.15 : 0.05, count = 12;
    for (const s of [-1, 1]) for (let i = 0; i < count; i++) { const f = i / (count - 1), ph = s * (1.02 + f * 2.1); lay(0.35, s * (0.5 + f * 2.5), 1.62, ph, 2.1, 1.5 + rnd() * 0.4, 2.15, 0.8, { drop: drop * (0.93 + rnd() * 0.12) * (i === 0 ? 0.9 : 1), wave, curl: kind === 'bob' ? 1.7 : 0.9, spread: kind === 'wave' ? 0.9 : 0.35, rest: kind !== 'bob', n: 26 }); }
  }
  if (tied) {
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const f = i / 7; lay(0.35 + f * 0.1, s * (0.45 + f * 2.2), kind === 'bun' ? 0.95 : 1.15, s * (2.75 + f * 0.3), 1.5, 1.5, 2.0, 0.5); }
    const knot = kind === 'bun' ? shape(...dirOf(0.55, Math.PI), 4.2) : shape(...dirOf(1.02, Math.PI), 2.6);
    if (kind === 'bun') for (let i = 0; i < 9; i++) { const path = [], nor = [], tilt = i / 9 * Math.PI; for (let k = 0; k < 18; k++) { const a = k / 17 * TAU * 0.96, r = 3.0; const o = V(Math.cos(a) * r, Math.sin(a) * r, 0).applyAxisAngle(V(0, 1, 0), tilt).applyAxisAngle(V(1, 0, 0), -0.55); path.push(o.clone().add(knot)); nor.push(o.normalize()); } L.add(path, nor, 1.5, 0.8, 0.86 + rnd() * 0.22); }
    else { mesh(new THREE.TorusGeometry(1.7, 0.75, 8, 18), clay(look.scarf), group, knot.x, knot.y, knot.z).rotation.x = -0.5;
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, path = [], nor = []; for (let k = 0; k < 18; k++) { const t = k / 17, r = 0.7 + Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.62) * 2.0 * (1 - t * 0.35); path.push(V(knot.x + Math.cos(a) * r + Math.sin(t * 5) * 0.35, knot.y + 1.4 * Math.sin(t * 3.1) - 18 * t * t - 1.5 * t, knot.z - 3.6 * Math.sin(Math.min(1, t * 1.7) * 1.57) + Math.sin(a) * r)); nor.push(V(Math.cos(a), 0.05, Math.sin(a) - 0.3).normalize()); } L.add(path, nor, 1.7, 0.8, 0.86 + rnd() * 0.24); } }
  }
  mesh(L.geometry(), mat, group).userData.strands = true;
}

function glasses(look) {
  const g = new THREE.Group(), E = eyeSpot(look.traits), mat = clay('#2a2422', { roughness: 0.35 }), square = look.glasses === 'square', n = square ? 4.5 : 2, rx = square ? 2.45 : 2.3, ry = square ? 1.85 : 2.3, zAt = x => 6.9 - x * x * 0.03;
  const tube = (pts, r, closed) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), closed ? 64 : 14, r, 8, closed), mat, g);
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, c = Math.cos(a), q = Math.sin(a), x = s * E.x + Math.sign(c) * Math.abs(c) ** (2 / n) * rx; pts.push(V(x, E.y - 0.1 + Math.sign(q) * Math.abs(q) ** (2 / n) * ry, zAt(x))); }
    tube(pts, 0.17, true); const o = E.x + rx; tube([V(s * o, E.y + 0.5, zAt(o)), V(s * (o + 1.9), E.y + 0.6, 3.6), V(s * 9.1, E.y + 0.5, -0.6), V(s * 9.0, E.y - 0.1, -3)], 0.16);
  }
  const i = E.x - rx; tube([V(-i, E.y + 0.35, zAt(i)), V(0, E.y + 0.75, zAt(0) + 0.35), V(i, E.y + 0.35, zAt(i))], 0.17); return g;
}

// Joins the plain coloured parts under one bone into a single mesh, so a person is a dozen draw calls instead of thirty.
function fuse(root, skip = []) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), parts = []; root.traverse(o => { if (o.isMesh && !skip.includes(o) && !o.material.map && !o.material.vertexColors) parts.push(o); }); if (parts.length < 2) return;
  const P = [], N = [], K = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), nm = new THREE.Matrix3(); let rough = 0, area = 0;
  for (const o of parts) { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, n = g.attributes.normal, c = o.material.color; m.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); K.push(c.r, c.g, c.b); } rough += o.material.roughness * p.count; area += p.count; o.geometry.dispose(); o.material.dispose(); o.parent.remove(o); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); return mesh(g, clay('#ffffff', { vertexColors: true, roughness: rough / area, side: THREE.FrontSide }), root);
}

// ---------- the person
const TOAST = new THREE.Color('#b56a2c'), UP = V(0, 1, 0), DOWN = V(0, -1, 0), UA = 0.185, FA = 0.175;
// Poses for two. Arms are given by elbow and hand (x is mirrored), the last hand number lowers one side so they overlap.
const POSES = {
  hug: { E: [0.31, 0.77, 0.2], H: [0.13, 0.7, 0.5, 0.035], head: [0.1, 0.02], yaw: -0.3, pitch: 0.14, nod: 0.1, bow: 0.07, eyes: 'smile' },
  hugged: { E: [0.29, 0.93, 0.18], H: [0.14, 0.93, 0.5, 0.03], head: [0.1, 0.02], yaw: -0.3, pitch: 0.14, nod: 0.1, bow: 0.07, eyes: 'smile' },
  back: { E: [0.31, 0.82, 0.25], H: [0.06, 0.77, 0.57, 0.03], head: [0.13, 0.05], yaw: -0.12, pitch: 0.08, nod: 0.2, bow: 0.06, eyes: 'smile' },
  held: { E: [0.27, 0.72, 0.04], H: [0.07, 0.76, 0.24, -0.03], head: [-0.05, 0], yaw: 0, pitch: -0.06, nod: 0.12, bow: 0, eyes: '' },
};
// Things to hold: where the hand goes, how long it lasts, and the little model.
export const ITEMS = {
  marsh: { time: 14, food: true, hand: [0.17, 0.7, 0.3] }, cocoa: { time: 20, food: true, hand: [0.1, 0.74, 0.28] }, soup: { time: 17, food: true, hand: [0.07, 0.72, 0.29] }, orange: { time: 11, food: true, hand: [0.09, 0.74, 0.28] }, spark: { time: 34, hand: [0.3, 0.9, 0.3] },
};
function buildItem(k) {
  const g = new THREE.Group(), m = (geo, color, x = 0, y = 0, z = 0, opt = {}) => mesh(geo, clay(color, opt), g, x, y, z), C = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
  if (k === 'marsh') { const s = m(C(0.008, 0.01, 0.8, 6), '#7a5a40', 0, -0.03, 0.36); s.rotation.x = Math.PI / 2 + 0.12; g.userData.food = m(new THREE.CapsuleGeometry(0.042, 0.036, 5, 14), '#fff6ea', 0, -0.075, 0.75); g.userData.food.rotation.x = Math.PI / 2 + 0.12; }
  if (k === 'cocoa') { m(C(0.058, 0.05, 0.11), '#f4efe6', 0, 0.04, 0.05); m(C(0.05, 0.05, 0.006), '#5a3525', 0, 0.09, 0.05); const h = m(new THREE.TorusGeometry(0.03, 0.009, 8, 16), '#f4efe6', 0.066, 0.04, 0.05); h.scale.y = 1.15; m(new THREE.SphereGeometry(0.018, 8, 6), '#ffffff', 0.015, 0.096, 0.05); m(new THREE.SphereGeometry(0.016, 8, 6), '#ffffff', -0.018, 0.096, 0.04); }
  if (k === 'soup') { m(C(0.115, 0.06, 0.075, 22), '#f7f4ee', 0, 0.03, 0.09); m(C(0.103, 0.103, 0.006, 22), '#efe2bd', 0, 0.066, 0.09); for (let i = 0; i < 5; i++) m(C(0.026, 0.026, 0.01, 10), '#ffffff', Math.cos(i * 1.4) * 0.055, 0.071, 0.09 + Math.sin(i * 1.4) * 0.055).scale.z = 0.7; m(new THREE.BoxGeometry(0.04, 0.008, 0.014), '#e8b43f', 0, 0.076, 0.09); m(new THREE.BoxGeometry(0.014, 0.008, 0.04), '#4b7d46', 0.02, 0.078, 0.1); }
  if (k === 'orange') { m(new THREE.SphereGeometry(0.056, 16, 12), '#f08a2c', 0, 0.045, 0.045).scale.y = 0.86; for (let i = 0; i < 4; i++) { const p = m(new THREE.SphereGeometry(0.03, 8, 6), '#f4a24c', Math.cos(i * 1.57) * 0.05, 0.075, 0.045 + Math.sin(i * 1.57) * 0.05); p.scale.set(1, 0.25, 0.7); p.rotation.y = -i * 1.57; } }
  if (k === 'spark') { m(C(0.005, 0.006, 0.42, 6), '#8b8f9c', 0, 0.2, 0.03).rotation.x = 0.14; }
  return g;
}
export class Avatar {
  constructor(look) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.action = 'idle'; this.pose = ''; this.partner = 1; this.seated = false; this.poseK = 0; this.actionT = 0; this.phase = Math.random() * 6; this.speed = 0; this.smileUntil = 0; this.nextBlink = 1.5; this.jumpT = -1; this.handAt = null; this.lookAt = null; this.headYaw = 0; this.headPitch = 0; this.blend = {}; this.sitK = 0; this.item = ''; this.itemT = 0; this.tip = V(0, 0, 0);
    this.setLook(look);
  }
  setLook(raw) {
    const look = this.look = cleanLook(raw);
    this.body.traverse(o => { if (o.isMesh) { o.geometry.dispose(); (o.material.map)?.dispose(); o.material.dispose(); } }); this.body.clear();
    for (const t of Object.values(this.tex || {})) t.dispose();
    const skin = clay(look.skin), coat = clay(look.coatColor, { roughness: 0.62 }), pants = clay('#2c3040'), boot = clay('#4a3529', { roughness: 0.7 }), knit = clay(look.scarf, { roughness: 1 }), hair = clay(look.hairColor, { roughness: 0.55, vertexColors: true, side: THREE.DoubleSide }, 0.16);
    // legs
    this.legs = [-1, 1].map(s => { const hip = new THREE.Group(); hip.position.set(s * 0.085, 0.44, 0); this.body.add(hip); mesh(new THREE.CapsuleGeometry(0.075, 0.2, 5, 12), pants, hip, 0, -0.15, 0); const b = mesh(new THREE.SphereGeometry(0.088, 16, 12), boot, hip, 0, -0.355, 0.028); b.scale.set(0.95, 0.88, 1.35); mesh(new THREE.CylinderGeometry(0.086, 0.088, 0.1, 14), boot, hip, 0, -0.29, 0); return hip; });
    // coat
    const prof = [], quilt = look.coat !== 'coat', y0 = look.coat === 'long' ? 0.2 : look.coat === 'coat' ? 0.27 : 0.42;
    for (let i = 0; i <= 60; i++) { const t = i / 60, y = y0 + (0.985 - y0) * t; let r = look.coat === 'coat' ? 0.262 - 0.105 * smooth(0, 0.62, t) + 0.035 * smooth(0.55, 0.85, t) : 0.226 - 0.018 * t; r *= 1 - 0.62 * smooth(0.86, 1.0, t) ** 1.5; if (quilt) r += 0.013 * Math.abs(Math.sin((y - 0.2) / 0.112 * Math.PI)); prof.push(new THREE.Vector2(r, y)); }
    this.hem = y0;
    prof.unshift(new THREE.Vector2(0.0, y0 + 0.03), new THREE.Vector2(prof[0].x - 0.02, y0 + 0.004));
    this.torso = new THREE.Group(); this.body.add(this.torso);
    const t = mesh(new THREE.LatheGeometry(prof, 36), coat, this.torso); t.scale.z = 0.82;
    const trim = clay(new THREE.Color(look.coatColor).lerp(new THREE.Color('#ffffff'), 0.28));
    if (quilt) { const z = mesh(new THREE.BoxGeometry(0.014, 0.74 - (y0 - 0.2), 0.012), trim, this.torso, 0, (y0 + 0.92) / 2, 0.19); z.scale.y = 0.93; }
    else for (let i = 0; i < 3; i++) mesh(new THREE.SphereGeometry(0.017, 10, 8), trim, this.torso, 0.045, 0.52 + i * 0.13, 0.17 - Math.abs(i - 1) * -0.006 - (i === 1 ? 0.014 : 0));
    // scarf
    for (const [y, r, w, rx, rz] of [[0.95, 0.128, 0.046, 0.1, 0.05], [0.992, 0.116, 0.043, -0.02, -0.09]]) { const sc = mesh(new THREE.TorusGeometry(r, w, 12, 30), knit, this.torso, 0, y, 0.006); sc.rotation.set(Math.PI / 2 + rx, rz, 0); }
    const tail = new THREE.BoxGeometry(0.078, 0.2, 0.026, 6, 10, 2), tp = tail.attributes.position;
    for (let i = 0; i < tp.count; i++) { const y = tp.getY(i), x = tp.getX(i), t = 0.5 - y / 0.2; tp.setX(i, x * (0.74 + t * 0.4)); tp.setZ(i, tp.getZ(i) * (1 - (x / 0.039) ** 2 * 0.55) + Math.sin(t * 2.6) * 0.016 + Math.cos(x * 130) * 0.0022); }
    tail.computeVertexNormals(); const tm = mesh(tail, knit, this.torso, 0.062, 0.855, 0.186); tm.rotation.set(-0.06, 0.16, 0.12);
    for (let i = 0; i < 5; i++) mesh(new THREE.CapsuleGeometry(0.0062, 0.024, 3, 6), knit, tm, -0.036 + i * 0.018, -0.112, 0.004);
    // arms
    const sleeve = clay(look.coatColor, { roughness: 0.62 });
    this.arms = [-1, 1].map(s => ({ s, up: mesh(new THREE.CapsuleGeometry(0.064, UA - 0.03, 5, 12), sleeve, this.body), fore: mesh(new THREE.CapsuleGeometry(0.058, FA - 0.05, 5, 12), sleeve, this.body), hand: mesh(new THREE.SphereGeometry(0.056, 14, 10), knit, this.body), at: V(s * 0.27, 0.6, 0.05), el: V(s * 0.28, 0.75, 0.02) }));
    // head
    const head = this.head = new THREE.Group(); head.position.set(0, 1.2, 0.0); this.body.add(head);
    const cm = this.headCm = new THREE.Group(); cm.scale.setScalar(CM); cm.position.z = 0.02; head.add(cm);
    const shape = headShape(look);
    this.tex = {};
    for (const k of ['open', 'closed', 'smile']) { const tx = this.tex[k] = new THREE.CanvasTexture(drawFace(look, k)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; }
    // A little self-light keeps faces readable at night.
    this.faceMat = clay('#ffffff', { map: this.tex.open, emissive: '#ffffff', emissiveMap: this.tex.open, emissiveIntensity: 0.2, roughness: 0.75 });
    mesh(headGeometry(look, shape), this.faceMat, cm);
    for (const s of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(1.7, 14, 12), skin, cm, s * 8.5, 0.4, -2.4); e.scale.set(0.5, 1.15, 0.8); e.rotation.y = s * 0.35; }
    mesh(new THREE.CylinderGeometry(3.6, 4, 7, 14), skin, cm, 0, -11, -2.6);
    if (look.glasses !== 'none') cm.add(glasses(look));
    const hg = new THREE.Group(); cm.add(hg); buildHair(look, shape, hg, hair);
    if (look.hat === 'beanie') {
      const g = gridSphere(72, 40, (th, ph) => { const d = dirOf(th, ph), y = shape(...d).y, a = Math.abs(ph), rim = 6.0 - 4.6 * smooth(0.7, 2.6, a), on = smooth(rim - 0.4, rim + 0.4, y), p = shape(...d, -1 + on * (4.3 + 0.16 * Math.cos(ph * 36))); return [p.x, p.y + smooth(8, 13, p.y) * 1.2, p.z]; });
      mesh(g, clay(look.scarf, { roughness: 1 }), cm); const pom = mesh(new THREE.IcosahedronGeometry(2.6, 3), clay('#efe9df', { roughness: 1 }), cm, 0, 18.2, -2.4); pom.scale.y = 0.9;
    }
    if (look.hat === 'muffs') { const band = mesh(new THREE.TorusGeometry(11.4, 0.6, 8, 40, Math.PI), clay('#3a3d48'), cm, 0, 1.6, -2.4); band.scale.set(0.98, 1.16, 1.6); for (const s of [-1, 1]) { const m = mesh(new THREE.IcosahedronGeometry(3.4, 3), clay(look.scarf, { roughness: 1 }), cm, s * 10.6, 0.6, -2.2); m.scale.x = 0.62; } }
    // One simple ball stands in for the detailed head when shadows are drawn.
    head.traverse(o => { if (o.isMesh) o.castShadow = false; }); for (const l of this.legs) fuse(l); fuse(this.torso); const joined = fuse(cm); if (joined) joined.castShadow = look.hat !== 'none'; hg.children.forEach(o => { if (o.userData.strands && ['bob', 'long', 'wave', 'pony', 'bun'].includes(look.hair)) o.castShadow = true; });
    const ball = mesh(new THREE.SphereGeometry(1, 12, 9).scale(9.2, 11.4, 10.2), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), cm, 0, 1, -1); ball.receiveShadow = false;
    this.body.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  }
  hold(k) { k = ITEMS[k] ? k : ''; if (k === this.item) return; this.item = k; this.itemT = 0; if (this.prop) { this.root.remove(this.prop); this.prop.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.prop = null; } if (k) { this.prop = buildItem(k); this.root.add(this.prop); } }
  // Redraws only the face, quickly enough to follow a slider.
  retouch(look) { look = cleanLook(look); for (const k in this.tex) { this.tex[k].image = drawFace(look, k); this.tex[k].needsUpdate = true; } }
  play(action, seconds) { this.action = action; this.actionT = 0; this.actionEnd = seconds; }
  smile(s = 3) { this.smileUntil = Math.max(this.smileUntil, performance.now() / 1000 + s); }
  jump() { if (this.jumpT < 0) this.jumpT = 0; }

  update(dt, now) {
    this.actionT += dt; if (this.actionEnd && this.actionT > this.actionEnd) { this.action = 'idle'; this.actionEnd = 0; }
    const v = this.speed, walk = clamp(v / 1.6, 0, 1), run = clamp((v - 2.2) / 1.6, 0, 1); this.phase += dt * (v > 0.05 ? 3.6 + v * 2.3 : 0);
    const sit = this.seated, act = this.action !== 'idle' ? this.action : this.pose || 'idle', P = POSES[act], q = this.partner; this.poseK += ((P ? 1 : 0) - this.poseK) * Math.min(1, dt * 6); this.sitK += ((sit ? 1 : 0) - this.sitK) * Math.min(1, dt * 7);
    const s = Math.sin(this.phase), breathe = Math.sin(now * 1.9 + this.phase * 0.01) * 0.006;
    let lift = 0; if (this.jumpT >= 0) { this.jumpT += dt; const u = this.jumpT / 0.55; if (u >= 1) this.jumpT = -1; else lift = Math.sin(u * Math.PI) * 0.42; }
    if (this.action === 'cheer') lift += Math.abs(Math.sin(this.actionT * 6.2)) * 0.1;
    this.body.position.y = lift + Math.abs(Math.cos(this.phase)) * 0.035 * walk - this.sitK * 0.06; this.lift = lift;
    const tilt = act === 'lean' ? -q * (0.1 + this.sitK * 0.11) : act === 'leaned' ? -q * 0.035 : 0, sway = P ? Math.sin(now * 1.25) * 0.022 * (act === 'hugged' ? -1 : 1) : 0; this.roll = (this.roll || 0) + (tilt - (this.roll || 0)) * Math.min(1, dt * 5);
    this.body.rotation.x = 0.05 * walk + 0.08 * run + this.poseK * (P?.bow || 0); this.body.rotation.z = Math.sin(this.phase) * 0.025 * walk + this.roll + sway;
    this.legs.forEach((l, i) => { const k = i ? 1 : -1; l.rotation.x = -this.sitK * 1.45 + (1 - this.sitK) * (k * s * (0.62 + run * 0.3) * walk + (lift > 0 ? 0.25 : 0)); });
    const squash = 1 - this.sitK * (1 - Math.min(1, 0.585 / (0.985 - this.hem))); this.torso.scale.y = squash + breathe; this.torso.position.y = 0.985 * (1 - squash);

    const look3 = this.look.coat === 'coat', I = this.item && !P ? ITEMS[this.item] : null, side = this.handAt?.side === 1 ? -1 : 1; let bite = 0; if (I) { this.itemT += dt; const t = this.itemT; if (this.item === 'marsh') bite = smooth(9.6, 10.4, t); else if (I.food && t > 1) bite = smooth(0.35, 0.8, Math.sin(t * 1.15)); }
    for (const a of this.arms) {
      const k = a.s, T = V(k * (look3 ? 0.272 : 0.262), 0.585 + breathe, 0.06);
      T.z += -k * s * 0.2 * walk; T.y += Math.abs(s) * 0.03 * walk + run * 0.06;
      if (this.action === 'wave' && k < 0) T.set(-0.36 + Math.sin(this.actionT * 11) * 0.075, 1.16, 0.1);
      if (this.action === 'heart') T.set(k * 0.035, 0.86 + Math.sin(this.actionT * 5) * 0.012, 0.27);
      if (this.action === 'cheer') T.set(k * (0.34 + Math.sin(this.actionT * 12) * 0.03), 1.19, 0.08);
      if (sit) T.set(k * 0.09, 0.58, 0.24);
      if (P) T.set(k * P.H[0], P.H[1] + k * P.H[3], P.H[2]);
      if (I && k === side) { T.set(k * I.hand[0], I.hand[1] - this.sitK * 0.02, I.hand[2]); if (this.item === 'spark') T.x += Math.sin(now * 1.7) * 0.05, T.y += Math.sin(now * 2.3) * 0.035; if (bite) T.lerp(V(k * 0.05, 0.93, this.item === 'marsh' ? 0.02 : 0.24), bite); } else if (I && this.item === 'soup' && this.handAt?.side !== k) T.set(k * 0.1, 0.72, 0.28);
      if (this.handAt && this.handAt.side === k) { T.copy(this.handAt.p); this.body.worldToLocal(T); }
      a.at.lerp(T, Math.min(1, dt * 12));
      const S = V(k * 0.178, 0.885, 0), to = a.at.clone().sub(S); const K = this.poseK; let d = clamp(to.length(), 0.08, (UA + FA) * (1 + K) - 0.002); to.normalize(); const H = S.clone().addScaledVector(to, d);
      const dd = Math.min(d, UA + FA - 0.002), ca = clamp((UA * UA + dd * dd - FA * FA) / (2 * UA * dd), -1, 1), pole = V(k * 0.5, -0.4, -0.9); pole.addScaledVector(to, -pole.dot(to)).normalize();
      const E = S.clone().addScaledVector(to, ca * UA).addScaledVector(pole, Math.sqrt(1 - ca * ca) * UA);
      if (P) a.el.set(k * P.E[0], P.E[1], P.E[2]); if (K > 0.01) E.lerp(a.el, K); a.up.scale.y = clamp(E.distanceTo(S) / UA, 0.8, 1.9); a.fore.scale.y = clamp(H.distanceTo(E) / FA, 0.8, 2.1);
      a.up.position.copy(S).lerp(E, 0.5); a.up.quaternion.setFromUnitVectors(UP, E.clone().sub(S).normalize()); a.fore.position.copy(E).lerp(H, 0.42); a.fore.quaternion.setFromUnitVectors(UP, H.clone().sub(E).normalize()); a.hand.position.copy(H);
      if (this.prop && k === side) { this.prop.visible = !P; this.prop.position.copy(H).applyQuaternion(this.body.quaternion).add(this.body.position); this.prop.rotation.set((this.item === 'marsh' ? bite * -0.25 : -bite * 0.5) + this.body.rotation.x, 0, 0); const f = this.prop.userData.food; if (f) { f.material.color.set('#fff6ea').lerp(TOAST, smooth(2, 9, this.itemT) * 0.85); f.scale.setScalar(this.itemT > 11.6 ? Math.max(0.001, 1 - (this.itemT - 11.6) * 1.2) : 1); } }
    }
    if (this.item === 'spark' && this.prop) this.tip.set(0, 0.41, 0.06).applyEuler(this.prop.rotation).add(this.prop.position).applyMatrix4(this.root.matrixWorld);

    // look toward the other person when they are in front
    let yaw = 0, pitch = 0; if (this.lookAt) { const p = this.root.worldToLocal(this.lookAt.clone()); const y = Math.atan2(p.x, p.z), dist = Math.hypot(p.x, p.z); if (Math.abs(y) < 2 && dist < 9) { yaw = clamp(y, -0.95, 0.95); pitch = clamp(-Math.atan2(p.y - 1.2, Math.max(dist, 0.6)), -0.5, 0.35); } }
    if (P) { yaw = P.yaw; pitch = P.pitch; } if (act === 'lean' || act === 'leaned') yaw *= 0.4;
    const hx = P ? P.head[0] : 0, hk = Math.min(1, dt * 5); this.head.position.x += (hx - this.head.position.x) * hk; this.head.position.z += ((P ? P.head[1] : 0) - this.head.position.z) * hk;
    const nod = act === 'lean' ? -q * 0.34 : act === 'leaned' ? -q * 0.13 : P ? P.nod : 0; this.nod = (this.nod || 0) + (nod - (this.nod || 0)) * hk;
    const e = Math.min(1, dt * 5); this.headYaw += (yaw - this.headYaw) * e; this.headPitch += (pitch - this.headPitch) * e;
    this.head.rotation.set(this.headPitch + Math.sin(now * 0.9) * 0.012, this.headYaw, this.nod + Math.sin(this.phase) * 0.03 * walk + (this.action === 'heart' ? Math.sin(this.actionT * 5) * 0.08 : 0));

    if (now > this.nextBlink + 0.13) this.nextBlink = now + 1.8 + Math.random() * 3.6;
    const kind = P?.eyes ? P.eyes : now > this.nextBlink ? 'closed' : now < this.smileUntil ? 'smile' : 'open';
    if (this.kind !== kind || this.faceMat.map !== this.tex[kind]) { this.kind = kind; this.faceMat.map = this.faceMat.emissiveMap = this.tex[kind]; }
  }
}
