// Builds and animates one person. Head shapes are worked out in centimetres, then scaled up for figurine proportions.
import * as THREE from '../vendor/three/three.module.js';
import { BOX, TRAITS, drawFace, eyeSpot, smooth, clamp } from './face.js?v=e758d440';

const CM = 0.0178;                       // head centimetres -> body metres
const C = { y: 1, up: 11.2, down: 11, rx: 8.5, zf: 8, zb: 9.6, z: -2.2 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

export const SEXES = [['m', '남자'], ['f', '여자']];
export const HAIRS = [['part', '가르마'], ['dandy', '댄디컷'], ['short', '짧은 머리'], ['perm', '펌'], ['long', '긴 생머리'], ['wave', '긴 웨이브'], ['bob', '단발'], ['pony', '포니테일'], ['bun', '똥머리']];
export const HAIRS_OF = { m: ['part', 'dandy', 'short', 'perm'], f: ['long', 'wave', 'bob', 'pony', 'bun', 'short'] };
export const BOTTOMS = [['pants', '바지'], ['skirt', '치마']];
export const BOTTOM_COLORS = ['#3d4456', '#23252f', '#46608c', '#8b8f9c', '#e4d9c8', '#6d4a38', '#7d2f35'];
export const COATS = [['coat', '코트'], ['short', '숏패딩'], ['long', '롱패딩']];
export const HATS = [['none', '없음'], ['beanie', '비니'], ['muffs', '귀마개']];
export const HAIR_COLORS = ['#1d1a1c', '#2b211e', '#5b3a2b', '#8a5a35', '#c39a63', '#7b3b3f'];
export const COAT_COLORS = ['#23262e', '#454b5c', '#f0ebe2', '#b98d5e', '#a63a34', '#2f5d53', '#5d6f97', '#d9a0a4', '#6d4a38'];
export const GLASSES = [['none', '없음'], ['round', '둥근 안경'], ['square', '네모 안경']];
// What each one wears before anything is chosen.
export const OUTFITS = {
  m: { sex: 'm', hair: 'part', bangs: true, hairColor: '#2b211e', lid: true, lash: false, coat: 'coat', coatColor: '#b98d5e', bottom: 'pants', bottomColor: '#3d4456', wrap: true, scarf: '#2f5d53', hat: 'none' },
  f: { sex: 'f', hair: 'long', bangs: true, hairColor: '#5b3a2b', lid: true, lash: true, coat: 'coat', coatColor: '#f0ebe2', bottom: 'skirt', bottomColor: '#6d4a38', wrap: true, scarf: '#a63a34', hat: 'none' },
};
export const DEFAULT_LOOK = { traits: Object.fromEntries(TRAITS.map(k => [k, 0])), photo: false, brow: '#3a2822', lip: '#d9706a', iris: '#4a2e20', glasses: 'none', skin: '#f3cdb2', ...OUTFITS.m };

const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const pick = (list, v, d) => list.some(e => e[0] === v) ? v : d;
// Looks arrive from storage or from the other person's browser, so every field is checked.
export function cleanLook(a) {
  const d = DEFAULT_LOOK; a = a && typeof a === 'object' ? a : {};
  const traits = {}; for (const k of TRAITS) { const v = Number(a.traits?.[k]); traits[k] = Number.isFinite(v) ? clamp(v, -1, 1) : 0; }
  const sex = a.sex === 'm' || a.sex === 'f' ? a.sex : ['bob', 'long', 'wave', 'pony', 'bun'].includes(a.hair) ? 'f' : 'm', o = OUTFITS[sex];
  return { sex, bottom: pick(BOTTOMS, a.bottom, o.bottom), bottomColor: isHex(a.bottomColor) ? a.bottomColor : o.bottomColor, wrap: a.wrap !== false, hair: pick(HAIRS, a.hair, o.hair), bangs: a.bangs !== false, hairColor: isHex(a.hairColor) ? a.hairColor : o.hairColor, skin: isHex(a.skin) ? a.skin : d.skin,
    coat: pick(COATS, a.coat, o.coat), coatColor: isHex(a.coatColor) ? a.coatColor : o.coatColor, scarf: isHex(a.scarf) ? a.scarf : o.scarf, hat: pick(HATS, a.hat, d.hat),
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
  const f = look.sex === 'f', { chin, faceW } = look.traits, jw = look.traits.jaw * 0.85 + (f ? -0.75 : -0.42), jaw = JAW.map((v, i) => v * (1 + 0.17 * jw * (1 - i / 15) + 0.05 * faceW) + 0.25 * Math.exp(-((i - 7) ** 2) / 9)), down = C.down * (f ? 0.95 : 0.98) * (1 + 0.05 * chin);
  const width = y => { const j = clamp((y + 9.4) / 0.8, 0, 14.999), i = j | 0; return jaw[i] + (jaw[i + 1] - jaw[i]) * (j - i); };
  // A point on the bare skull for a unit direction.
  return (x, y, z, off = 0) => {
    const Y = C.y + y * (y > 0 ? C.up : down), s = Math.sqrt(Math.max(0.0001, 1 - y * y));
    let k = 1; if (y < 0) { const want = clamp((width(Y) + 0.7) / (C.rx * s), 0.7, 1.12); k = 1 + (want - 1) * smooth(0, -0.35, y); }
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
  return gridSphere(68, 52, (th, ph) => {
    const d = dirOf(th, ph), p = shape(...d);
    if (d[2] > 0) {
      const f = look.sex === 'f', w = (f ? 0.72 : 1) + 0.16 * look.traits.noseW; p.z += Math.exp(-(p.x ** 2 / (0.8 * w) + (p.y + 2.2) ** 2 / 0.9)) * (f ? 0.7 : 0.95) + Math.exp(-(p.x ** 2 / 0.8 + (p.y + 0.6) ** 2 / 4)) * (f ? 0.1 : 0.32); // a small nose
      const E = eyeSpot(look), ex = Math.abs(p.x) - E.x, g = (x, y, a, b) => Math.exp(-(x * x / a + y * y / b)); p.z += -0.42 * g(ex, p.y - E.y, 3.4, 2.6) + (f ? 0.08 : 0.34) * g(ex, p.y - E.y - 2.5, 5, 0.9) + (f ? 0.42 : 0.2) * g(Math.abs(p.x) - 5, p.y + 2.4, 4, 4) + 0.34 * g(p.x, p.y + (f ? 5.1 : 5.2), 2.6, 0.9) - 0.16 * g(p.x, p.y + 6.6, 3, 0.4) + (f ? 0.2 : 0.36) * g(p.x, p.y + 8, 3, 1.6); // sockets, brow, cheeks, lips and chin
    }
    const out = d[2] > 0 ? 1 : 1 + -d[2] * 3;
    return [p.x, p.y, p.z, (p.x * out - BOX.x0) / BOX.size, (p.y * out - BOX.y0) / BOX.size];
  });
}

// ---------- hair: a fitted shell plus tapered locks laid over it
class Locks {
  constructor() { this.p = []; this.c = []; this.i = []; }
  add(path, normals, wid, thk, shade, blunt = 0.9) {
    const n = path.length, R = 6, base = this.p.length / 3, T = V(), W = V(), N = V(), q = V();
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1); T.subVectors(path[Math.min(n - 1, k + 1)], path[Math.max(0, k - 1)]).normalize(); N.copy(normals[k]); N.addScaledVector(T, -N.dot(T)).normalize(); W.crossVectors(T, N);
      const w = wid * Math.min(1, 0.55 + t * 2.2) * (1 - Math.pow(t, 7) * blunt), h = thk * (1 - Math.pow(t, 5) * 0.9), sh = shade * (0.86 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * (1.18 + 0.9 * Math.exp(-(((path[k].y - 8.6) / 1.5) ** 2))); // a band of light around the crown
      for (let r = 0; r < R; r++) { const a = r / R * TAU, ca = Math.cos(a), sa = Math.sin(a); q.copy(path[k]).addScaledVector(W, ca * w).addScaledVector(N, sa * h - ca * ca * h * 0.45); this.p.push(q.x, q.y, q.z); const s = sh * (0.9 + 0.12 * sa); this.c.push(s, s, s); }
    }
    for (let k = 0; k < n - 1; k++) for (let r = 0; r < R; r++) { const a = base + k * R + r, b = base + k * R + (r + 1) % R; this.i.push(a, b, a + R, b, b + R, a + R); }
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function buildHair(look, shape, group, mat) {
  seed = 7;
  const kind = look.hair, longish = ['bob', 'long', 'wave'].includes(kind), tied = ['pony', 'bun'].includes(kind), part = kind === 'part', perm = kind === 'perm', cropped = part || perm || kind === 'short' || kind === 'dandy', f = look.sex === 'f', open = part || !look.bangs;
  const top = cropped ? 1.7 : 1.0, side = cropped ? 0.75 : 1.0;
  const line = ph => { const a = Math.abs(ph); // hairline height around the head
    const front = !open ? 7.7 - 0.7 * smooth(0.3, 0.75, a) : 9.7 - 3.2 * smooth(0.05, 0.75, a), temple = 3.4, ear = cropped && !f ? -0.2 : -1.8, nape = cropped ? -6.4 : tied ? -5.6 : -8.6;
    if (tied || cropped) { const base = a < 0.75 ? front : front + (temple - front) * smooth(0.75, 1.1, a); return base + (ear - temple) * smooth(1.08, 1.4, a) + 2 * smooth(1.45, 1.85, a) + (nape - ear - 2) * smooth(1.85, 2.5, a); }
    if (a < 0.75) return front; if (a < 1.08) return front + (temple - front) * smooth(0.75, 1.08, a); if (a < 1.42) return temple + (ear - temple) * smooth(1.08, 1.3, a); if (a < 1.75) return ear + (tied || cropped ? 2.4 : 0) * smooth(1.42, 1.55, a); return ear + (tied || cropped ? 2.4 : 0) + (nape - ear - (tied || cropped ? 2.4 : 0)) * smooth(1.75, 2.15, a); };
  const shell = gridSphere(68, 46, (th, ph) => { const d = dirOf(th, ph), y = shape(...d).y, on = smooth(line(ph) - 0.5, line(ph) + 0.6, y), thick = side + top * smooth(3, 11, y) + 0.12 * Math.sin(ph * 22 + y * 0.6); const p = shape(...d, -3.2 + on * (3.2 + thick)); return [p.x, p.y, p.z]; });
  const col = new Float32Array(shell.attributes.position.count * 3).fill(0.86); shell.setAttribute('color', new THREE.BufferAttribute(col, 3));
  mesh(shell, mat, group);

  const L = new Locks();
  // A lock that follows the skull from (theta0,phi0) to (theta1,phi1), then optionally hangs down.
  const lay = (t0, p0, t1, p1, off0, off1, wid, thk, { drop = 0, lift = 0, wave = 0, curl = 0, spread = 0, rest = false, n = 13, blunt = 0.9 } = {}) => {
    const path = [], nor = [], arc = drop ? 0.45 : 1; const w0 = rnd() * TAU;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), u = Math.min(1, t / arc), v = drop ? Math.max(0, (t - arc) / (1 - arc)) : 0, e = u * u * (3 - 2 * u) * 0.4 + u * 0.6;
      const d = dirOf(t0 + (t1 - t0) * u, p0 + (p1 - p0) * e), p = shape(...d, off0 + (off1 - off0) * u + lift * Math.sin(Math.PI * u)), out = V(d[0], v > 0 ? 0 : d[1], d[2]).normalize();
      if (v > 0) { p.y -= drop * v; p.addScaledVector(out, spread * v - curl * v * v * v + wave * Math.sin(v * 9 + w0) * v); p.addScaledVector(V(d[2], 0, -d[0]), wave * 0.9 * Math.cos(v * 9 + w0) * v);
        if (rest) { const a = Math.abs(p1), f = smooth(0.1, 0.5, v), sg = Math.sign(p1); if (a < 1.75) { const m = smooth(1.75, 1.3, a); p.x += (sg * (6.6 + (a - 1.0) * 5) - p.x) * f * 0.85; p.z += ((9.3 - (a - 1.0) * 3.4) * m - 9 * (1 - m) - p.z) * f; } else p.z = Math.min(p.z, p.z + (-11.6 - p.z) * f * smooth(1.75, 2.1, a)); } }
      path.push(p); nor.push(out);
    }
    L.add(path, nor, wid, thk, 0.86 + rnd() * 0.3, blunt);
  };
  const thetaAt = y => Math.acos(clamp((y - C.y) / (y > C.y ? C.up : C.down), -0.98, 0.98));

  if (part) { // parted a little off centre, lifted at the roots, falling to both temples
    const p0 = -0.3; for (const [sd, n, far] of [[1, 14, 1.32], [-1, 9, 0.86]]) for (let i = 0; i < n; i++) { const q = i / (n - 1); lay(0.5 - q * 0.22, p0 + sd * 0.05, thetaAt(6.9 - q * 3.4 + (i % 2) * 0.4), p0 + sd * (0.42 + q * far * 0.72), 1.3, 1.0 + (1 - q) * 0.5, 1.15, 0.5, { lift: 1.8 - q * 0.8 + (i % 3) * 0.12, n: 14 }); }
  } else if (perm) { /* curls below */ }
  else if (look.bangs) {
    const low = kind === 'short' ? (f ? 5.6 : 7.2) : kind === 'dandy' ? 6.4 : f ? 4.6 : 5.0, N = f ? 19 : 12, sweep = kind === 'short' ? 0.22 : kind === 'dandy' ? 0.3 : 0.05;
    for (let i = 0; i < N; i++) { const q = i / (N - 1) * 2 - 1; lay(0.22, q * 0.55 - sweep, thetaAt(low - Math.abs(q) ** 2.2 * 2.6 + (i % 2) * (f ? 0.18 : 0.5)), q * 0.92 + sweep * 0.5, 2.2, 1.0, f ? 0.95 : 1.25, 0.45, { lift: cropped && !f ? 0.8 : 0.35, blunt: f ? 0.55 : 0.85 }); }
  } else if (cropped) for (let i = 0; i < 9; i++) { const q = i / 8 * 2 - 1; lay(1.0 - Math.abs(q) * 0.1 - 0.42, q * 0.8, 0.2, q * 0.5 + 0.2, 0.9, 2.6, 1.7, 0.7, { lift: 1.6 }); } // brushed up
  else for (const s of [-1, 1]) for (let i = 0; i < 6; i++) lay(0.2 + i * 0.05, s * 0.06 + 0.1, thetaAt(4.8 - i * 1.6), s * (0.8 + i * 0.13) + 0.04, 1.7, 1.05, 1.7, 0.55, { lift: 0.9 }); // long hair parted in the middle

  if (cropped && !perm) {
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + 0.2; if (part && Math.cos(a) > 0.45) continue; lay(0.06, a, 0.98 + rnd() * 0.25, a + 0.3, 2.3, 1.7 + rnd() * 0.5, 1.45, 0.5, { lift: 0.5 }); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) lay(0.85, s * (1.15 + i * 0.36), thetaAt(1.6 - i * 1.3), s * (1.2 + i * 0.37), 1.7, 0.7, 1.6, 0.42);
  }
  if (perm) for (let i = 0; i < 190; i++) { // loose curls over the whole crown
    const u = (i + 0.5) / 190, th = Math.acos(1 - u * 1.08), ph = i * 2.39996, d = dirOf(th, ph), at = shape(...d, 1.5 + rnd() * 0.7), front = d[2] > 0.25 && Math.abs(d[0]) < 0.75; if (at.y < (front ? 6.6 : Math.abs(ph % TAU - Math.PI) < 1.7 ? -2.5 : 1.6)) continue;
    const r = 0.72 + rnd() * 0.3, path = [], nor = [], n = V(...d), a = V(0, 1, 0).cross(n).normalize(), b = n.clone().cross(a), w = rnd() * TAU; for (let k = 0; k < 9; k++) { const t = w + k / 8 * 4.6, o = a.clone().multiplyScalar(Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r).addScaledVector(n, 0.55 * Math.sin(t * 0.7 + w)); path.push(o.clone().add(at)); nor.push(n.clone().addScaledVector(o, 0.35).normalize()); } L.add(path, nor, 0.88, 0.7, 0.8 + rnd() * 0.36, 0.5); }
  if (longish) {
    const drop = kind === 'bob' ? 6 : 23, wave = kind === 'wave' ? 1.15 : 0.05, count = 18;
    for (const s of [-1, 1]) for (let i = 0; i < count; i++) { const q = i / (count - 1), ph = s * (1.02 + q * 2.1); lay(0.1, s * (0.35 + q * 2.6), 1.62, ph, 1.9, 1.4 + rnd() * 0.45, 1.65, 0.65, { blunt: 0.72, drop: drop * (0.93 + rnd() * 0.12) * (i === 0 ? 0.9 : 1), wave, curl: kind === 'bob' ? 1.7 : 0.9, spread: kind === 'wave' ? 0.9 : 0.35, rest: kind !== 'bob', n: 21, lift: 0.5 }); }
  }
  if (tied) {
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const q = i / 7; lay(0.16 + q * 0.1, s * (0.3 + q * 2.4), kind === 'bun' ? 0.95 : 1.15, s * (2.75 + q * 0.3), 1.6, 1.5, 2.0, 0.5, { lift: 0.35 }); }
    const knot = kind === 'bun' ? shape(...dirOf(0.55, Math.PI), 4.2) : shape(...dirOf(1.02, Math.PI), 2.6);
    if (kind === 'bun') for (let i = 0; i < 9; i++) { const path = [], nor = [], tilt = i / 9 * Math.PI; for (let k = 0; k < 18; k++) { const a = k / 17 * TAU * 0.96, r = 3.0; const o = V(Math.cos(a) * r, Math.sin(a) * r, 0).applyAxisAngle(V(0, 1, 0), tilt).applyAxisAngle(V(1, 0, 0), -0.55); path.push(o.clone().add(knot)); nor.push(o.normalize()); } L.add(path, nor, 1.5, 0.8, 0.86 + rnd() * 0.22); }
    else { mesh(new THREE.TorusGeometry(1.7, 0.75, 8, 18), clay(look.scarf), group, knot.x, knot.y, knot.z).rotation.x = -0.5;
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, path = [], nor = []; for (let k = 0; k < 18; k++) { const t = k / 17, r = 0.7 + Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.62) * 2.0 * (1 - t * 0.35); path.push(V(knot.x + Math.cos(a) * r + Math.sin(t * 5) * 0.35, knot.y + 1.4 * Math.sin(t * 3.1) - 18 * t * t - 1.5 * t, knot.z - 3.6 * Math.sin(Math.min(1, t * 1.7) * 1.57) + Math.sin(a) * r)); nor.push(V(Math.cos(a), 0.05, Math.sin(a) - 0.3).normalize()); } L.add(path, nor, 1.7, 0.8, 0.86 + rnd() * 0.24); } }
  }
  mesh(L.geometry(), mat, group).userData.strands = true;
}

function glasses(look) {
  const g = new THREE.Group(), E = eyeSpot(look), mat = clay('#2a2422', { roughness: 0.35 }), square = look.glasses === 'square', n = square ? 4.5 : 2, rx = square ? 2.45 : 2.3, ry = square ? 1.85 : 2.3, zAt = x => 6.9 - x * x * 0.03;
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

// ---------- the body: cloth is lofted through a few outlines, so shoulders, waist and hips are real shapes
const BODY = {
  m: { S: 0.95, leg: 0.17, sh: 0.162, up: [0.063, 0.054], fore: [0.054, 0.047], hand: 1, hip: 0.08, thigh: [0.08, 0.066], shin: [0.066, 0.058], head: 1.213, wrap: [0.1, 0.037] },
  f: { S: 0.9, leg: 0.17, sh: 0.138, up: [0.05, 0.043], fore: [0.043, 0.037], hand: 0.84, hip: 0.062, thigh: [0.064, 0.05], shin: [0.049, 0.033], head: 1.2, wrap: [0.086, 0.034] },
};
// Outlines from hem to neck: height, half width, half depth, how far forward.
const TOP = { m: [[0.78, 0.192, 0.136], [0.86, 0.187, 0.126], [0.913, 0.17, 0.108], [0.95, 0.1, 0.088], [0.99, 0.072, 0.074]], f: [[0.77, 0.15, 0.12, 0.01], [0.85, 0.146, 0.108, 0.004], [0.905, 0.122, 0.09], [0.948, 0.075, 0.07], [0.99, 0.055, 0.058]] };
const CUTS = {
  m: { coat: [[0.15, 0.202, 0.15], [0.34, 0.19, 0.142], [0.6, 0.174, 0.126], ...TOP.m], short: [[0.41, 0.184, 0.138], [0.46, 0.197, 0.15], [0.62, 0.198, 0.152], ...TOP.m.map(([y, x, z]) => [y, x * 1.04, z * 1.08])], long: [[0.12, 0.2, 0.152], [0.35, 0.204, 0.156], [0.6, 0.194, 0.148], ...TOP.m.map(([y, x, z]) => [y, x * 1.03, z * 1.06])] },
  f: { coat: [[0.2, 0.232, 0.186], [0.33, 0.196, 0.156], [0.5, 0.147, 0.116], [0.605, 0.12, 0.094], [0.67, 0.126, 0.1, 0.003], ...TOP.f], short: [[0.5, 0.138, 0.11], [0.54, 0.158, 0.13], [0.66, 0.158, 0.13], ...TOP.f.map(([y, x, z, o]) => [y, x * 1.06, z * 1.1, o])], long: [[0.14, 0.186, 0.146], [0.35, 0.178, 0.138], [0.6, 0.143, 0.114], ...TOP.f.map(([y, x, z, o]) => [y, x * 1.03, z * 1.05, o])] },
};
const SKIRT = [[0.315, 0.205, 0.168], [0.42, 0.166, 0.136], [0.56, 0.122, 0.097], [0.6, 0.116, 0.092]], FLOOR = 0.5; // the cloth below this height swings with the legs
function outline(rows, y) { // smooth between the given rows
  let i = 0; while (i < rows.length - 2 && y > rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1], h = b[0] - a[0], t = clamp((y - a[0]) / h, 0, 1), p = rows[i - 1] || a, n = rows[i + 2] || b, out = [];
  for (let k = 1; k < 4; k++) { const A = a[k] || 0, B = b[k] || 0, m0 = p === a ? (B - A) / h : (B - (p[k] || 0)) / (b[0] - p[0]), m1 = n === b ? (B - A) / h : ((n[k] || 0) - A) / (n[0] - a[0]), t2 = t * t, t3 = t2 * t; out.push(A * (2 * t3 - 3 * t2 + 1) + m0 * h * (t3 - 2 * t2 + t) + B * (3 * t2 - 2 * t3) + m1 * h * (t3 - t2)); }
  return out;
}
// A point on the cloth: angle 0 is the front.
const onCloth = (rows, y, a, off = 0, n = 2.25) => { const [rx, rz, o] = outline(rows, y), c = Math.cos(a), q = Math.sin(a), e = 2 / n; return V(Math.sign(q) * Math.abs(q) ** e * (rx + off), y, Math.sign(c) * Math.abs(c) ** e * (rz + off) + o); };
function surface(nu, nv, fn) { // a sheet of points; fn(u, v) with both from 0 to 1
  const pos = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pos.push(p.x, p.y, p.z); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// The whole garment with even shading, returned as an upper and a lower part.
function garment(rows, puff, split, pleat = 0) {
  const nu = 32, nv = 56, y0 = rows[0][0], y1 = rows.at(-1)[0], at = (u, v) => { const a = u * TAU - Math.PI, rim = v < 0 ? 1 : 0, y = y0 + (y1 - y0) * Math.max(0, v), w = puff ? Math.abs(Math.sin((y - y0) / puff * Math.PI)) ** 0.7 * 0.016 * (1 - smooth(0.88, 0.97, y)) : 0; const p = onCloth(rows, y, a, w - rim * 0.03 + pleat * Math.cos(a * 18) * (1 - Math.max(0, v))); p.y += rim * 0.012; return p; };
  const g = surface(nu, nv + 1, (u, v) => at(u, (v * (nv + 1) - 1) / nv)), n = g.attributes.normal; for (let j = 0; j <= nv + 1; j++) { const a = j * (nu + 1), b = a + nu, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  if (split <= y0) return [g]; const row = Math.round((split - y0) / (y1 - y0) * nv) + 1, k = row * nu * 6, low = g.clone(); low.setIndex([...g.index.array.slice(0, k)]); g.setIndex([...g.index.array.slice(k)]); return [g, low];
}
// A round, tapering limb along y from 0 (radius a) to len (radius b), with soft ends.
function limb(len, a, b, puff = 0, close = 1) { const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0001, a * Math.sin(t)), -a * Math.cos(t))); } for (let i = 1; i < 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(a + (b - a) * t + puff * Math.abs(Math.sin(t * Math.PI * 3)), len * t)); } for (let i = 0; i <= 6; i++) { const t = i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0001, b * Math.cos(t)), len + b * Math.sin(t) * close)); } return new THREE.LatheGeometry(pts, 14); }
function shoe(w, h, l, flat) { return gridSphere(18, 14, (th, ph) => { const d = dirOf(th, ph), y = d[1] * h * (d[2] > 0 ? 1 - d[2] * 0.42 : 1); return [d[0] * w * (1 - Math.max(0, -d[2]) * 0.14), Math.max(flat, y), d[2] * l]; }); }
function join(...list) { const P = [], N = []; for (let g of list) { g = g.index ? g.toNonIndexed() : g; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g; }
const mitten = (k, s) => join(gridSphere(16, 12, (th, ph) => { const d = dirOf(th, ph); return [d[0] * 0.031 * k, d[1] * 0.058 * k + 0.022 * k, d[2] * 0.046 * k]; }), new THREE.SphereGeometry(0.0175 * k, 10, 8).scale(0.9, 1.9, 0.95).rotateX(0.5).translate(0, 0.02 * k, 0.05 * k), new THREE.CylinderGeometry(0.036 * k, 0.04 * k, 0.03, 14).translate(0, -0.026 * k, 0));
// Fluffy trim: a ring with an uneven surface.
function fluff(r, w, arc = TAU, sx = 1, sz = 1) { const g = new THREE.TorusGeometry(r, w, 9, 48, arc), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x), k = 1 + 0.16 * Math.sin(a * 23 + z * 260) * Math.cos(a * 11 + z * 140), cx = Math.cos(a) * r, cy = Math.sin(a) * r; p.setXYZ(i, (cx + (x - cx) * k) * sx, (cy + (y - cy) * k) * sz, z * k); } g.computeVertexNormals(); return g; }

// A sleeve from shoulder over elbow to wrist, bent afresh in every frame.
const RINGS = 19, SEG = 14, sT = V(0, 0, 0), sN = V(0, 0, 0), sB = V(0, 0, 0), sP = V(0, 0, 0), sA = V(0, 0, 0), sC = V(0, 0, 0), sL = V(0, 0, 0);
class Sleeve {
  constructor([r0, r1], [, r2], puff, cuff) {
    this.g = new THREE.BufferGeometry(); this.p = new Float32Array(RINGS * (SEG + 1) * 3); this.n = new Float32Array(this.p.length); const idx = []; for (let j = 0; j < RINGS - 1; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + SEG + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    this.g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3).setUsage(THREE.DynamicDrawUsage)); this.g.setIndex(idx);
    this.r = Array.from({ length: RINGS }, (_, j) => { const t = clamp((j - 2) / (RINGS - 4), 0, 1), r = t < 0.5 ? r0 + (r1 - r0) * t * 2 : r1 + (r2 - r1) * (t - 0.5) * 2; return j === 0 ? 0.0001 : j === 1 ? r * 0.8 : j === RINGS - 1 ? r * 0.6 : r + puff * Math.abs(Math.sin(t * Math.PI * 5)) + cuff * smooth(0.8, 0.95, t); });
  }
  bend(S, E, H, side) {
    sA.copy(S).lerp(E, 0.5); sC.copy(E).lerp(H, 0.5); sN.set(side, 0, 0.2);
    const at = (t, o) => { if (t < 0.25) return o.copy(S).lerp(sA, t * 4); if (t > 0.75) return o.copy(sC).lerp(H, (t - 0.75) * 3.6); const u = (t - 0.25) * 2, v = 1 - u; return o.set(0, 0, 0).addScaledVector(sA, v * v).addScaledVector(E, 2 * u * v).addScaledVector(sC, u * u); };
    for (let j = 0, q = 0; j < RINGS; j++) {
      const t = clamp((j - 2) / (RINGS - 4), 0, 1), r = this.r[j]; at(t, sP); at(Math.min(1, t + 0.03), sT); at(Math.max(0, t - 0.03), sL); sT.sub(sL).normalize(); if (j === 0) sP.addScaledVector(sT, -this.r[2] * 0.92); if (j === 1) sP.addScaledVector(sT, -this.r[2] * 0.56);
      sN.addScaledVector(sT, -sN.dot(sT)).normalize(); sB.crossVectors(sT, sN); const back = j === 0 ? 1 : j === 1 ? 0.7 : 0, k = Math.sqrt(1 - back * back);
      for (let i = 0; i <= SEG; i++, q += 3) { const a = i / SEG * TAU, c = Math.cos(a), d = Math.sin(a), x = sN.x * c + sB.x * d, y = sN.y * c + sB.y * d, z = sN.z * c + sB.z * d; this.p[q] = sP.x + x * r; this.p[q + 1] = sP.y + y * r; this.p[q + 2] = sP.z + z * r; this.n[q] = x * k - sT.x * back; this.n[q + 1] = y * k - sT.y * back; this.n[q + 2] = z * k - sT.z * back; }
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
}

// ---------- the person
const TOAST = new THREE.Color('#b56a2c'), UP = V(0, 1, 0), DOWN = V(0, -1, 0), UA = 0.185, FA = 0.175, BASIS = new THREE.Matrix4(), TWIST = { 1: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.95), '-1': new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -0.95) };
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
    const f = look.sex === 'f', B = this.size = BODY[look.sex], rows = CUTS[look.sex][look.coat], padded = look.coat !== 'coat', skirt = look.bottom === 'skirt', tone = (c, w, t) => new THREE.Color(c).lerp(new THREE.Color(w), t);
    const skin = clay(look.skin), coat = clay(look.coatColor, { roughness: padded ? 0.55 : 0.9 }), dark = clay(tone(look.coatColor, '#15161f', 0.3)), light = clay(tone(look.coatColor, '#ffffff', 0.3), { roughness: 0.5 }), cloth = clay(look.bottomColor, { roughness: 0.95 }), knit = clay(look.scarf, { roughness: 1 }), inner = clay(f ? '#97a1b8' : '#2f3341', { roughness: 1 }), fur = clay(f ? '#f6eee2' : '#8a7563', { roughness: 1 }), hair = clay(look.hairColor, { roughness: 0.5, vertexColors: true, side: THREE.DoubleSide }, 0.16);
    const tights = clay('#2a2530', { roughness: 0.75 }), boot = clay(f ? '#7a5138' : '#2c2624', { roughness: 0.7 }), sole = clay(f ? '#e9dfd0' : '#ece8e0', { roughness: 0.9 });
    // legs: thigh and shin, so sitting bends the knee
    const LEN = this.half = (0.44 + B.leg) / 2, leg = skirt ? tights : cloth; this.shins = []; this.laps = [];
    this.legs = [-1, 1].map(s => {
      const hip = new THREE.Group(), knee = new THREE.Group(); hip.position.set(s * B.hip, 0.44, 0); knee.position.y = -LEN; this.body.add(hip); hip.add(knee); const thin = skirt ? 0.88 : 1;
      mesh(limb(LEN, B.thigh[0] * thin, B.thigh[1] * thin).rotateX(Math.PI), leg, hip); mesh(limb(LEN - 0.06, B.shin[0] * thin, B.shin[1] * thin).rotateX(Math.PI), leg, knee);
      const y = -LEN + 0.034; if (f) { mesh(limb(0.115, 0.041, 0.044, 0, 0.3), boot, knee, 0, y + 0.015, 0); mesh(shoe(0.045, 0.052, 0.082, -0.024), boot, knee, 0, y, 0.026); mesh(shoe(0.049, 0.03, 0.087, -0.012), sole, knee, 0, y - 0.022, 0.026); mesh(fluff(0.046, 0.016), fur, knee, 0, y + 0.135, 0).rotation.x = Math.PI / 2; }
      else { mesh(shoe(0.056, 0.058, 0.102, -0.022), boot, knee, 0, y, 0.03); mesh(shoe(0.061, 0.034, 0.108, -0.013), sole, knee, 0, y - 0.021, 0.03); }
      const lap = mesh(limb(LEN * 0.86, B.thigh[0] + 0.016, B.thigh[1] + 0.02).rotateX(Math.PI).scale(1.06, 1, 1), rows[0][0] < 0.4 ? coat.clone() : cloth.clone(), hip); lap.material.onBeforeCompile = coat.onBeforeCompile; lap.material.customProgramCacheKey = coat.customProgramCacheKey; lap.visible = false; this.laps.push(rows[0][0] < 0.4 || skirt ? lap : null); this.shins.push(knee); fuse(knee); fuse(hip, [lap, ...knee.children]); return hip; });
    // coat, and what shows under it
    this.torso = new THREE.Group(); this.body.add(this.torso); const low = this.low = new THREE.Group(); low.position.y = FLOOR; this.torso.add(low);
    const [upper, lower] = garment(rows, padded ? 0.094 : 0, FLOOR); mesh(upper, coat, this.torso); if (lower) mesh(lower.translate(0, -FLOOR, 0), coat, low);
    if (skirt && rows[0][0] > 0.3) mesh(garment(SKIRT, 0, 0, 0.007)[0].translate(0, -FLOOR, 0), cloth, low); else mesh(new THREE.SphereGeometry(1, 20, 12).scale(B.hip + B.thigh[0] * 0.93, 0.1, B.thigh[0] * 1.25), leg, this.torso, 0, 0.475, 0);
    this.hem = Math.min(rows[0][0], skirt && rows[0][0] > 0.3 ? SKIRT[0][0] : 9); const on = (y, a, off) => onCloth(rows, y, a, off), put = (geo, mat, y, a, off = 0, parent = this.torso) => { const p = on(y, a, off), q = on(y, a, off + 0.01).sub(p); const m = mesh(geo, mat, parent, p.x, parent === low ? p.y - FLOOR : p.y, p.z); m.rotation.y = Math.atan2(q.x, q.z); return m; };
    const strip = (a0, a1, y0, y1, off, mat, parent = this.torso) => { const g = surface(3, 24, (u, v) => { const y = y0 + (y1 - y0) * v, p = on(y, a0 + (a1 - a0) * u, off + (u > 0 && u < 1 ? 0.003 : 0)); if (parent === low) p.y -= FLOOR; return p; }); return mesh(g, mat, parent); };
    if (padded) {
      const w = 0.045; strip(-w, w, FLOOR, 0.94, 0.014, dark); if (this.hem < FLOOR && rows[0][0] < FLOOR) strip(-w, w, rows[0][0] + 0.004, FLOOR, 0.014, dark, low); mesh(new THREE.BoxGeometry(0.012, 0.03, 0.01), light, this.torso, 0, 0.88, on(0.88, 0, 0.022).z);
      for (const s of [-1, 1]) { const m = put(new THREE.BoxGeometry(0.075, 0.012, 0.012), dark, 0.6, s * 0.75, 0.012); m.rotation.z = s * 0.5; }
      const hood = mesh(new THREE.SphereGeometry(1, 22, 14).scale(B.sh * 0.92, 0.1, 0.075), coat, this.torso, 0, 0.905, -on(0.9, 0, 0).z - 0.012); hood.rotation.x = 0.25; mesh(fluff(B.sh * 0.74, 0.03, TAU, 1, 0.8), fur, this.torso, 0, 0.962, -0.038).rotation.x = Math.PI / 2 - 0.42;
    } else {
      // shirt front, lapels and collar
      const top = 0.987, vee = f ? 0.74 : 0.7, edge = v => 0.02 + 0.62 * v ** 1.2; mesh(surface(8, 14, (u, v) => { const y = vee + (top - vee) * v; return on(y, (u * 2 - 1) * edge(v), 0.003); }), inner, this.torso);
      for (const s of [-1, 1]) { const g = surface(8, 18, (u, v) => { const w = v < 0.62 ? 0.62 * Math.sin(v / 0.62 * 1.57) : 0.62 - 0.1 * Math.sin((v - 0.62) / 0.38 * Math.PI), q = s > 0 ? u : 1 - u; return on(vee + (top - vee) * v - 0.012 * q, s * (edge(v) + q * w), 0.006 + 0.008 * Math.sin(Math.PI * q)); }); mesh(g, dark, this.torso); }
      mesh(surface(20, 6, (u, v) => { const a = Math.PI + (u - 0.5) * 3.9; const p = on(0.988 - 0.046 * v, a, 0.012 + 0.014 * v); return p; }), dark, this.torso).material.side = THREE.DoubleSide;
      strip(f ? 0.02 : 0.05, f ? 0.045 : 0.075, FLOOR, vee + 0.02, 0.004, dark); strip(f ? 0.02 : 0.05, f ? 0.04 : 0.07, rows[0][0] + 0.004, FLOOR, 0.004, dark, low);
      const button = () => new THREE.SphereGeometry(f ? 0.0125 : 0.014, 10, 8).scale(1, 1, 0.55), bm = f ? clay('#c49a5a', { roughness: 0.4 }) : clay('#1d1c22', { roughness: 0.4 });
      if (f) { mesh(surface(40, 4, (u, v) => { const p = on(0.59 + 0.042 * v, u * TAU - Math.PI, 0.007 + 0.004 * Math.sin(v * Math.PI)); return p; }), dark, this.torso); put(new THREE.TorusGeometry(0.02, 0.0055, 8, 18).scale(1.15, 1, 1), bm, 0.611, 0, 0.014); for (const y of [0.695]) for (const a of [-0.3, 0.3]) put(button(), bm, y, a, 0.005); for (const a of [-0.24, 0.24]) put(button(), bm, 0.53, a, 0.005); }
      else for (const y of [0.52, 0.605, 0.69]) for (const a of [-0.36, 0.36]) put(button(), bm, y, a, 0.005);
      for (const s of [-1, 1]) { const m = put(new THREE.BoxGeometry(f ? 0.066 : 0.085, 0.024, 0.012), dark, 0.455, s * 0.82, 0.004, low); m.rotation.z = s * (f ? 0.18 : 0.06); }
    }
    // scarf
    const [wr, ww] = B.wrap; if (look.wrap) {
      for (const [y, r, w, rx, rz] of [[0.965, wr, ww, 0.12, 0.05], [1.004, wr * 0.93, ww * 0.9, 0, -0.08]]) { const g = new THREE.TorusGeometry(r, w, 12, 40), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), z = p.getZ(i); p.setXYZ(i, p.getX(i) * 1.04, p.getY(i) * 0.98, z * 0.92 + 0.004 * Math.sin(a * 3 + y * 40)); } g.computeVertexNormals(); mesh(g, knit, this.torso, 0, y, 0.004).rotation.set(Math.PI / 2 + rx, rz, 0); }
      const len = f ? 0.2 : 0.24, tail = new THREE.BoxGeometry(0.07, len, 0.024, 6, 10, 2), tp = tail.attributes.position; for (let i = 0; i < tp.count; i++) { const y = tp.getY(i), x = tp.getX(i), t = 0.5 - y / len; tp.setX(i, x * (0.78 + t * 0.34)); tp.setZ(i, tp.getZ(i) * (1 - (x / 0.035) ** 2 * 0.55) + Math.sin(t * 2.6) * 0.012 + Math.cos(x * 130) * 0.002); }
      tail.computeVertexNormals(); const y = 0.945 - len / 2, tm = mesh(tail, knit, this.torso, 0.05, y, (on(y, 0.3, 0).z + on(0.9, 0.3, 0).z) / 2 + 0.03); tm.rotation.set(-0.13, 0.2, 0.09); for (let i = 0; i < 5; i++) mesh(new THREE.CapsuleGeometry(0.0055, 0.022, 3, 6), knit, tm, -0.033 + i * 0.0165, -len / 2 - 0.011, 0.004);
    } else { if (!padded) mesh(new THREE.CylinderGeometry(B.wrap[0] * 0.62, B.wrap[0] * 0.7, 0.06, 20), inner, this.torso, 0, 0.985, 0.002); else mesh(new THREE.TorusGeometry(wr * 0.78, 0.026, 10, 30).scale(1, 1, 1.5), coat, this.torso, 0, 0.978, 0.002).rotation.x = Math.PI / 2; }
    // arms
    const sleeve = clay(look.coatColor, { roughness: padded ? 0.55 : 0.9 }), puff = padded ? 0.007 : 0;
    this.arms = [-1, 1].map(s => ({ s, sleeve: new Sleeve(B.up, B.fore, puff, padded ? -0.003 : 0.005), hand: mesh(mitten(B.hand, s), knit, this.body), at: V(s * 0.24, 0.6, 0.05), el: V(s * 0.26, 0.75, 0.02) })); for (const a of this.arms) mesh(a.sleeve.g, sleeve, this.body);
    // head
    const head = this.head = new THREE.Group(); head.position.set(0, B.head, 0.0); this.body.add(head);
    const cm = this.headCm = new THREE.Group(); cm.scale.setScalar(CM); cm.position.z = 0.012; head.add(cm);
    const shape = headShape(look);
    this.tex = {};
    for (const k of ['open', 'closed', 'smile']) { const tx = this.tex[k] = new THREE.CanvasTexture(drawFace(look, k)); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; }
    // A little self-light keeps faces readable at night.
    this.faceMat = clay('#ffffff', { map: this.tex.open, emissive: '#ffffff', emissiveMap: this.tex.open, emissiveIntensity: 0.2, roughness: 0.75 });
    mesh(headGeometry(look, shape), this.faceMat, cm);
    for (const s of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(1.7, 14, 12), skin, cm, s * 8.5, 0.4, -2.4); e.scale.set(0.5, 1.15, 0.8); e.rotation.y = s * 0.35; }
    mesh(new THREE.CylinderGeometry(f ? 2.7 : 3.5, f ? 2.9 : 3.8, 8, 16), skin, cm, 0, -11.4, -1.8); if (f && ['pony', 'bun', 'short', 'bob'].includes(look.hair)) for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.62, 10, 8), clay('#fff6ea', { roughness: 0.3 }), cm, s * 8.9, -2.1, -1.9);
    if (look.glasses !== 'none') cm.add(glasses(look));
    const hg = new THREE.Group(); cm.add(hg); buildHair(look, shape, hg, hair);
    if (look.hat === 'beanie') {
      const g = gridSphere(72, 40, (th, ph) => { const d = dirOf(th, ph), y = shape(...d).y, a = Math.abs(ph), rim = 6.0 - 4.6 * smooth(0.7, 2.6, a), on = smooth(rim - 0.4, rim + 0.4, y), p = shape(...d, -1 + on * (4.3 + 0.16 * Math.cos(ph * 36))); return [p.x, p.y + smooth(8, 13, p.y) * 1.2, p.z]; });
      mesh(g, clay(look.scarf, { roughness: 1 }), cm); const pom = mesh(new THREE.IcosahedronGeometry(2.6, 3), clay('#efe9df', { roughness: 1 }), cm, 0, 18.2, -2.4); pom.scale.y = 0.9;
    }
    if (look.hat === 'muffs') { const band = mesh(new THREE.TorusGeometry(11.4, 0.6, 8, 40, Math.PI), clay('#3a3d48'), cm, 0, 1.6, -2.4); band.scale.set(0.98, 1.16, 1.6); for (const s of [-1, 1]) { const m = mesh(new THREE.IcosahedronGeometry(3.4, 3), clay(look.scarf, { roughness: 1 }), cm, s * 10.6, 0.6, -2.2); m.scale.x = 0.62; } }
    // One simple ball stands in for the detailed head when shadows are drawn.
    head.traverse(o => { if (o.isMesh) o.castShadow = false; }); fuse(low); fuse(this.torso, low.children); const joined = fuse(cm); if (joined) joined.castShadow = look.hat !== 'none'; hg.children.forEach(o => { if (o.userData.strands && ['bob', 'long', 'wave', 'pony', 'bun'].includes(look.hair)) o.castShadow = true; });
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
    const Z = this.size, sk = this.sitK; this.body.scale.setScalar(Z.S); this.body.position.y = lift + Math.abs(Math.cos(this.phase)) * 0.03 * walk + (1 - sk) * Z.S * Z.leg + sk * (0.385 - 0.44 * Z.S); this.lift = lift;
    const tilt = act === 'lean' ? -q * (0.1 + this.sitK * 0.11) : act === 'leaned' ? -q * 0.035 : 0, sway = P ? Math.sin(now * 1.25) * 0.022 * (act === 'hugged' ? -1 : 1) : 0; this.roll = (this.roll || 0) + (tilt - (this.roll || 0)) * Math.min(1, dt * 5);
    this.body.rotation.x = 0.05 * walk + 0.08 * run + this.poseK * (P?.bow || 0); this.body.rotation.z = Math.sin(this.phase) * 0.025 * walk + this.roll + sway;
    this.legs.forEach((l, i) => { const k = i ? 1 : -1, c = Math.cos(this.phase) * k; l.rotation.x = -sk * 1.45 + (1 - sk) * (k * s * (0.5 + run * 0.28) * walk - (lift > 0 ? 0.35 : 0)); this.shins[i].rotation.x = sk * 1.3 + (1 - sk) * (Math.max(0, c) * (0.75 + run * 0.6) * walk + (lift > 0 ? 0.7 : 0)); if (this.laps[i]) this.laps[i].visible = sk > 0.35; });
    this.torso.scale.y = 1 + breathe; this.low.scale.set(1 + sk * 0.04, 1 - sk * (1 - Math.min(1, 0.12 / Math.max(0.01, FLOOR - this.hem))), 1 + sk * 0.1); this.low.rotation.x = Math.sin(this.phase * 2) * 0.03 * walk + 0.06 * run;

    const wide = Z.sh + 0.068, I = this.item && !P ? ITEMS[this.item] : null, side = this.handAt?.side === 1 ? -1 : 1; let bite = 0; if (I) { this.itemT += dt; const t = this.itemT; if (this.item === 'marsh') bite = smooth(9.6, 10.4, t); else if (I.food && t > 1) bite = smooth(0.35, 0.8, Math.sin(t * 1.15)); }
    for (const a of this.arms) {
      const k = a.s, T = V(k * wide, 0.545 + breathe, 0.045);
      T.z += -k * s * 0.2 * walk; T.y += Math.abs(s) * 0.03 * walk + run * 0.06;
      if (this.action === 'wave' && k < 0) T.set(-0.36 + Math.sin(this.actionT * 11) * 0.075, 1.16, 0.1);
      if (this.action === 'heart') T.set(k * 0.035, 0.86 + Math.sin(this.actionT * 5) * 0.012, 0.27);
      if (this.action === 'cheer') T.set(k * (0.34 + Math.sin(this.actionT * 12) * 0.03), 1.19, 0.08);
      if (sit) T.set(k * 0.075, 0.56, 0.22);
      if (P) T.set(k * P.H[0], P.H[1] + k * P.H[3], P.H[2]);
      if (I && k === side) { T.set(k * I.hand[0], I.hand[1] - this.sitK * 0.02, I.hand[2]); if (this.item === 'spark') T.x += Math.sin(now * 1.7) * 0.05, T.y += Math.sin(now * 2.3) * 0.035; if (bite) T.lerp(V(k * 0.05, 0.93, this.item === 'marsh' ? 0.02 : 0.24), bite); } else if (I && this.item === 'soup' && this.handAt?.side !== k) T.set(k * 0.1, 0.72, 0.28);
      if (this.handAt && this.handAt.side === k) { T.copy(this.handAt.p); this.body.worldToLocal(T); }
      a.at.lerp(T, Math.min(1, dt * 12));
      const S = V(k * Z.sh, 0.862, 0), to = a.at.clone().sub(S); const K = this.poseK; let d = clamp(to.length(), 0.08, (UA + FA) * (1 + K) - 0.002); to.normalize(); const H = S.clone().addScaledVector(to, d);
      const dd = Math.min(d, UA + FA - 0.002), ca = clamp((UA * UA + dd * dd - FA * FA) / (2 * UA * dd), -1, 1), pole = V(k * 0.5, -0.4, -0.9); pole.addScaledVector(to, -pole.dot(to)).normalize();
      const E = S.clone().addScaledVector(to, ca * UA).addScaledVector(pole, Math.sqrt(1 - ca * ca) * UA);
      if (P) a.el.set(k * P.E[0], P.E[1], P.E[2]); if (K > 0.01) E.lerp(a.el, K);
      a.sleeve.bend(S, E, H, k); a.hand.position.copy(H); { const y = H.clone().sub(E).normalize(), z = V(0, 0.7, 0.75); z.addScaledVector(y, -z.dot(y)).normalize(); a.hand.quaternion.setFromRotationMatrix(BASIS.makeBasis(V(0, 0, 0).crossVectors(y, z), y, z)).multiply(TWIST[k]); }
      if (this.prop && k === side) { this.prop.visible = !P; this.prop.position.copy(H).multiplyScalar(Z.S).applyQuaternion(this.body.quaternion).add(this.body.position); this.prop.rotation.set((this.item === 'marsh' ? bite * -0.25 : -bite * 0.5) + this.body.rotation.x, 0, 0); const f = this.prop.userData.food; if (f) { f.material.color.set('#fff6ea').lerp(TOAST, smooth(2, 9, this.itemT) * 0.85); f.scale.setScalar(this.itemT > 11.6 ? Math.max(0.001, 1 - (this.itemT - 11.6) * 1.2) : 1); } }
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
