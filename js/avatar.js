// Builds and animates one person: a rigged model (see models/README.md) that is dyed, dressed and posed here.
import * as THREE from '../vendor/three/three.module.js';
import { TRAITS, smooth, clamp } from './face.js?v=c296ea69';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t;

export const SEXES = [['m', '남자'], ['f', '여자']];
export const HAIRS = [['short', '내추럴'], ['dandy', '덮은 머리'], ['long', '긴 생머리'], ['braid', '땋은 머리'], ['bob', '단발'], ['braids', '양갈래']];
export const HAIRS_OF = { m: ['short', 'dandy'], f: ['braid', 'long', 'bob', 'braids'] };
export const COATS_OF = { m: [['cardi', '가디건'], ['hood', '후드티']], f: [['knit', '카라 니트'], ['cardi', '가디건']] };
export const BOTTOMS_OF = { m: [['pants', '바지']], f: [['skirt', '치마'], ['pleats', '주름치마'], ['pants', '바지']] };
export const HATS = [['none', '없음'], ['muffs', '귀마개']];
export const HAIR_COLORS = ['#231d1f', '#3a2d2b', '#4a372f', '#5d4236', '#8a5a35', '#b98a5a', '#7b3b3f'];
export const TOP_COLORS = ['#3f5a78', '#e3ac55', '#cc735a', '#7fa08c', '#f3e9d8', '#9a6470', '#3d3f4a'];
export const INNER_COLORS = ['#f3e9d8', '#d9dde6', '#3d3f4a', '#cc735a', '#e3ac55', '#7fa08c', '#3f5a78'];
export const BOTTOM_COLORS = { m: ['#cdb796', '#587899', '#3c4152', '#757a86', '#7a5c48'], f: ['#3f5a78', '#cc735a', '#e9dcc6', '#7a5c48', '#587899', '#6f8371', '#3d3f4a'] };
export const SCARF_COLORS = ['#d8b48a', '#c0453f', '#f7f1ea', '#5d6f97', '#5f8a72', '#d9a0a4', '#3d3f4a'];
export const GLASSES = [['none', '없음'], ['round', '둥근 안경'], ['square', '네모 안경']];
// What each one wears before anything is chosen.
export const OUTFITS = {
  m: { sex: 'm', hair: 'short', hairColor: '#3a2d2b', coat: 'cardi', coatColor: '#3f5a78', inner: '#f3e9d8', bottom: 'pants', bottomColor: '#cdb796', wrap: false, scarf: '#c0453f', hat: 'none' },
  f: { sex: 'f', hair: 'braid', hairColor: '#4a372f', coat: 'knit', coatColor: '#cc735a', inner: '#f3e9d8', bottom: 'skirt', bottomColor: '#3f5a78', wrap: false, scarf: '#d8b48a', hat: 'none' },
};
export const DEFAULT_LOOK = { v: 3, traits: Object.fromEntries(TRAITS.map(k => [k, 0])), photo: false, brow: '#54403a', lip: '#e07f76', iris: '#6b3f27', glasses: 'none', skin: '#f5ceb1', ...OUTFITS.m };

const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const pick = (list, v, d) => list.some(e => e[0] === v) ? v : d;
const WAS = { natural: 'short', part: 'short', dandy: 'dandy', cut: 'dandy', perm: 'dandy', wave: 'long', bun: 'bob', pony: 'braid', twin: 'braids' }; // hairstyles of earlier characters
// Looks arrive from storage or from the other person's browser, so every field is checked.
export function cleanLook(a) {
  const d = DEFAULT_LOOK; a = a && typeof a === 'object' ? a : {};
  const traits = {}; for (const k of TRAITS) { const v = Number(a.traits?.[k]); traits[k] = Number.isFinite(v) ? clamp(v, -1, 1) : 0; }
  const sex = a.sex === 'm' || a.sex === 'f' ? a.sex : ['bob', 'long', 'wave', 'pony', 'bun'].includes(a.hair) ? 'f' : 'm', o = OUTFITS[sex], now = a.v === 3, w = now ? a : { hair: a.hair, hat: a.hat, hairColor: a.photo === true ? a.hairColor : '' }, face = now || a.photo === true ? a : {}; // clothes of earlier characters do not carry over
  let hair = now ? w.hair : WAS[w.hair] || w.hair; if (!HAIRS_OF[sex].includes(hair)) hair = o.hair; const col = (k, q = w, z = o) => isHex(q[k]) ? q[k] : z[k];
  return { v: 3, sex, hair, hairColor: col('hairColor'), coat: pick(COATS_OF[sex], w.coat, o.coat), coatColor: col('coatColor'), inner: col('inner'), bottom: pick(BOTTOMS_OF[sex], w.bottom, o.bottom), bottomColor: col('bottomColor'), wrap: w.wrap === true, scarf: col('scarf'), hat: pick(HATS, w.hat, d.hat),
    traits, photo: a.photo === true, skin: col('skin', face, d), brow: col('brow', face, d), lip: col('lip', face, d), iris: col('iris', face, d), glasses: pick(GLASSES, a.glasses, d.glasses) };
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


// ---------- models: small files with quantised points, bones and four faces (blink, smile, happy closed eyes, open mouth)
const VERSION = new URL(import.meta.url).search, at = n => new URL('../models/' + n, import.meta.url).href + VERSION, kept = new Map();
const once = (k, f) => { if (!kept.has(k)) kept.set(k, f().catch(e => { kept.delete(k); throw e; })); return kept.get(k); };
const tries = async (f, n = 3) => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= n) throw e; await new Promise(r => setTimeout(r, i * 700)); } };
const TYPES = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array };
const model = name => once(name, () => tries(async () => {
  const r = await fetch(at(name)); if (!r.ok) throw new Error(name + ' ' + r.status); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), out = { head };
  for (const k in head) { const h = head[k]; if (k.includes('.') || k === 'shade') { const a = new TYPES[h[0]](b, 4 + n + h[1], h[2]); if (k === 'shade') out.shade = a; else { const [p, q] = k.split('.'); (out[p] ||= {})[q] = a; } } }
  for (const k of ['face', 'cloth', 'hair']) { const o = out[k], h = head[k]; if (!o) continue; o.h = h; const P = o.pos; o.pos = new Float32Array(h.n * 3); for (let i = 0; i < h.n * 3; i++) o.pos[i] = h.lo[i % 3] + P[i] / 65535 * (h.hi[i % 3] - h.lo[i % 3]); if (o.m0) o.morph = [0, 1, 2, 3].map(q => Float32Array.from(o['m' + q], v => v / 32767 * h.mx)); }
  return out;
}));
export const preload = look => Promise.all([model(look.sex + '.bin'), model(`hair-${look.hair}.bin`)]);
function geometry(p, index = p.index, pos = p.pos) {
  const g = new THREE.BufferGeometry(), A = THREE.BufferAttribute; g.setAttribute('position', new A(pos, 3)); g.setAttribute('normal', new A(p.normal, 4, true)); g.setAttribute('skinIndex', new A(p.joint, 4)); g.setAttribute('skinWeight', new A(p.weight, 4, true)); g.setAttribute('kind', new A(p.kind, 4)); if (p.uv) g.setAttribute('uv', new A(p.uv, 2, true)); g.setIndex(new A(index, 1));
  if (p.morph) { g.morphAttributes.position = p.morph.map(m => new A(m, 3)); g.morphTargetsRelative = true; } return g;
}

// ---------- soft look: light that wraps around, colour and soft shade kept in the points, a sheen on the hair, painted eyes
const SEAT = '#include <skinning_vertex>\nif (abs(kind.x - seat.x) < 0.5 && seat.z > 0.0) { transformed.x *= 1.0 - 0.18 * seat.z * (1.0 - smoothstep(seat.y, seat.y + 0.16, transformed.y)); transformed.y = mix(transformed.y, max(transformed.y, seat.y), seat.z); }\n'; // a skirt lies flat on what one sits on
const EYE = `float st(float e, float v, float s){ return clamp((e - v) / s + 0.5, 0.0, 1.0); }
vec3 eye(vec2 p, vec3 ic, float ri, float pu){ p -= 0.5; float r = length(p), w = max(0.006, fwidth(r) * 1.3); vec3 c = vec3(0.90) * (1.0 - 0.28 * clamp((p.y - 0.05) / 0.30, 0.0, 1.0)), dk = ic * 0.16, I = dk + (ic * 1.35 - dk) * pow(clamp((0.10 - p.y) / 0.36, 0.0, 1.0), 1.3);
 I *= 0.35 + 0.65 * st(ri * 0.9, r, 0.03); c = mix(c, I, st(ri, r, w)); c = mix(c, vec3(0.006, 0.004, 0.005), st(pu, r, max(0.05, w))); c = mix(c, vec3(1.0), st(0.060, length(p - vec2(-0.115, 0.150)), w)); c = mix(c, vec3(1.0), st(0.032, length(p - vec2(0.140, 0.105)), w)); return mix(c, vec3(1.0), 0.35 * st(0.024, length(p - vec2(0.06, -0.25)), w)); }\n`;
function felt(dye, { face = false, hair = false, iris, shade = [0.42, 0.42, 0.56], glow = 0.12, rim = 0.3, dim = [0.42, 0.40, 0.50], lit = 1 } = {}) {
  const m = new THREE.MeshToonMaterial({ side: THREE.DoubleSide }), n3 = a => `vec3(${a.map(v => v.toFixed(3)).join(', ')})`;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, dye, { rimTint }, iris);
    s.vertexShader = `attribute vec4 kind; ${face ? 'attribute float shade; varying float vK; varying vec2 vU;' : ''} uniform vec3 dye[8]; uniform vec3 seat; varying vec3 vC; varying float vA;\n` + s.vertexShader.replace('#include <begin_vertex>', (face ? 'vK = kind.x; vU = uv; vA = kind.x > 1.5 ? 0.55 + 0.45 * shade : shade; vC = kind.x < 0.5 ? mix(mix(dye[0], dye[1], kind.z / 255.0), dye[5], kind.w / 255.0) : dye[int(kind.x + 0.5)];' : 'vA = kind.y / 255.0; vC = dye[int(kind.x + 0.5)] * kind.z / 170.0;') + '\n#include <begin_vertex>').replace('#include <skinning_vertex>', face || hair ? '#include <skinning_vertex>' : SEAT);
    s.fragmentShader = (`uniform vec3 rimTint; varying vec3 vC; varying float vA; ${face ? 'varying float vK; varying vec2 vU; uniform vec3 iris; uniform vec2 irisR;\n' + EYE : ''}\n` + s.fragmentShader)
      .replace('#include <gradientmap_pars_fragment>', `vec3 getGradientIrradiance(vec3 n, vec3 l){ float w = dot(n, l) * 0.5 + 0.5; return mix(${n3(shade)}, vec3(${lit.toFixed(2)}), smoothstep(0.12, 0.92, w)); }`)
      .replace('#include <map_fragment>', `${face ? 'diffuseColor.rgb = vK > 1.5 && vK < 2.5 ? eye(vU, iris, irisR.x, irisR.y) : vC; if (!gl_FrontFacing && vK < 1.5) diffuseColor.rgb = mix(vC, vec3(0.86), 0.45);' : 'diffuseColor.rgb = vC;'} diffuseColor.rgb *= mix(${n3(dim)}, vec3(1.0), smoothstep(0.05, 0.95, vA));`)
      .replace('#include <opaque_fragment>', `float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0); ${hair ? 'float sp = pow(clamp(dot(normal, normalize(vec3(0.18, 0.72, 0.62))), 0.0, 1.0), 18.0) * vA; outgoingLight = outgoingLight * (1.0 + 0.9 * sp) + rimTint * sp * 0.10;' : ''} outgoingLight += diffuseColor.rgb * ${face ? '(vK > 1.5 && vK < 2.5 ? 0.30 : ' + glow.toFixed(3) + ')' : glow.toFixed(3)} + rimTint * rim * ${rim.toFixed(3)} * (0.25 + diffuseColor.rgb) * vA;\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'felt' + face + hair + glow + lit; return m;
}
const lin = h => new THREE.Color(h), colours = () => ({ dye: { value: Array.from({ length: 8 }, () => lin('#ffffff')) }, seat: { value: V(-1, 0, 0) } });

// ---------- glasses and ear muffs
function glasses(kind, e) {
  const g = new THREE.Group(), m = clay('#2a2730', { roughness: 0.4 }), r = 0.047, y = e.y - 0.004, z = e.z + 0.030;
  for (const s of [-1, 1]) { const ring = mesh(kind === 'round' ? new THREE.TorusGeometry(r, 0.0028, 8, 40) : new THREE.TorusGeometry(r * 1.16, 0.0032, 8, 4).rotateZ(Math.PI / 4).scale(1.14, 0.90, 1), m, g, s * e.x, y, z - 0.006); ring.rotation.y = s * 0.26; const arm = mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.13, 6), m, g, s * (e.x + r + 0.018), y + 0.008, z - 0.082); arm.rotation.set(Math.PI / 2, 0, s * 0.16); }
  const b = mesh(new THREE.TorusGeometry(e.x - r + 0.002, 0.0026, 6, 14, Math.PI), m, g, 0, y - 0.003, z + 0.006); b.scale.y = 0.5; return g;
}
function muffs(color, e) { const g = new THREE.Group(), y = e.y - 0.012, band = mesh(new THREE.TorusGeometry(0.182, 0.010, 8, 44, Math.PI), clay('#3a3d48'), g, 0, y, -0.012); band.scale.set(1, (e.top - y + 0.008) / 0.182, 1.4); for (const s of [-1, 1]) mesh(new THREE.IcosahedronGeometry(0.058, 3), clay(color, { roughness: 1 }), g, s * 0.180, y - 0.004, -0.008).scale.x = 0.62; return g; }

// ---------- the person
const SIZE = { m: 1.10, f: 1.06 }, TOAST = new THREE.Color('#b56a2c'), ONE = V(1, 1, 1), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), IQ = new THREE.Quaternion(), E1 = new THREE.Euler();
const PARENT = { C_Spine: 'C_Hips', C_Chest: 'C_Spine', C_UpperChest: 'C_Chest', C_Neck: 'C_UpperChest', C_Head: 'C_Neck', Shoulder: 'C_UpperChest', UpperLeg: 'C_Hips', UpperArm: 'Shoulder', LowerArm: 'UpperArm', Hand: 'LowerArm', LowerLeg: 'UpperLeg', Foot: 'LowerLeg' };
const parentOf = b => { const p = PARENT[b] || PARENT[b.slice(2)]; return p && (p[1] === '_' ? p : b[0] + '_' + p); };
// Poses for two, in metres of the model, seen from the shoulder. H is the hand (x is mirrored), pole is where the elbow points, dy lowers one side so the hands overlap.
const POSES = {
  hug: { H: { m: [0.13, -0.12, 0.29], f: [0.15, 0.00, 0.28] }, cx: 0.07, dy: 0.02, wrist: 0.8, pole: [1, -0.4, 0], roll: 0.15, yaw: -0.10, pitch: 0.12, nod: -0.10, bow: 0.05, eyes: 1 },
  hugged: { H: { m: [0.13, -0.12, 0.29], f: [0.15, 0.00, 0.28] }, cx: 0.07, dy: 0.02, wrist: 0.8, pole: [1, -0.4, 0], roll: 0.15, yaw: -0.10, pitch: 0.02, nod: -0.10, bow: 0.05, eyes: 1 },
  back: { H: { m: [0.11, -0.17, 0.28], f: [0.13, -0.05, 0.28] }, cx: 0.05, dy: 0.02, wrist: 0.9, pole: [0.9, -0.5, 0], roll: 0.20, yaw: 0.12, pitch: 0.08, nod: -0.12, bow: 0.06, eyes: 1 },
  held: { H: { m: [0.07, -0.06, 0.20], f: [0.06, -0.05, 0.19] }, dy: -0.02, wrist: 0.6, pole: [0.9, -0.7, -0.1], roll: 0, yaw: 0.12, pitch: -0.04, nod: 0.10, bow: 0, eyes: 0 },
};
// Things to hold: where the hand goes (seen from the shoulder), how long it lasts, and the little model.
export const ITEMS = {
  marsh: { time: 14, food: true, hand: [0.15, -0.13, 0.21] }, cocoa: { time: 20, food: true, hand: [0.09, -0.09, 0.21] }, soup: { time: 17, food: true, hand: [0.085, -0.13, 0.20] }, orange: { time: 11, food: true, hand: [0.09, -0.10, 0.20] }, spark: { time: 34, hand: [0.25, 0.04, 0.20] },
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
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.body.visible = false; this.size = { S: 1.1, top: 1.6, eye: 1.3 };
    this.action = 'idle'; this.pose = ''; this.partner = 1; this.seated = false; this.drop = 0; this.poseK = 0; this.actionT = 0; this.phase = Math.random() * 6; this.speed = 0; this.smileUntil = 0; this.nextBlink = 1.5; this.jumpT = -1; this.handAt = null; this.lookAt = null; this.headYaw = 0; this.headPitch = 0; this.sitK = 0; this.item = ''; this.itemT = 0; this.tip = V(0, 0, 0); this.mood = 0; this.joy = 0;
    this.setLook(look);
  }
  setLook(raw) {
    const look = this.look = cleanLook(raw), key = look.sex + look.hair + look.coat + look.bottom + look.wrap; if (key === this.key) { this.paint(); this.wear(); this.retouch(look); return this.ready; }
    const want = this.wanted = {}; return this.ready = preload(look).then(got => { if (this.wanted !== want) return; this.key = key; this.build(...got); }).catch(e => { if (this.wanted === want) { this.key = ''; console.warn('model', e); setTimeout(() => this.wanted === want && this.setLook(this.look), 4000); } });
  }
  build(P, H) {
    const look = this.look, f = look.sex === 'f', h = P.head.face; this.body.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.skeleton?.dispose(); this.body.clear(); this.extras = null;
    const R = this.rest = {}, B = this.bones = {}, list = []; for (const [n, x, y, z] of P.head.bones) { R[n] = V(x, y, z); const b = B[n] = new THREE.Bone(), p = parentOf(n); b.position.copy(R[n]); if (p) { b.position.sub(R[p]); B[p].add(b); } else this.body.add(b); list.push(b); }
    const sk = this.skeleton = new THREE.Skeleton(list, P.head.bones.map(b => new THREE.Matrix4().makeTranslation(-b[1], -b[2], -b[3])));
    const L = (a, b) => R[a].distanceTo(R[b]), S = SIZE[look.sex]; this.arm = [L('L_UpperArm', 'L_LowerArm'), L('L_LowerArm', 'L_Hand')]; this.leg = [L('L_UpperLeg', 'L_LowerLeg'), L('L_LowerLeg', 'L_Foot')]; this.size = { S, top: h.top * S, eye: h.eye[1] * S }; this.eye = { x: h.eye[0], y: h.eye[1], z: h.eye[2], bx: h.brow[0], by: h.brow[1], my: h.mouth, chin: h.chin, top: h.top };
    const add = (g, mat, cast) => { const m = new THREE.SkinnedMesh(g, mat); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = cast; this.body.add(m); return m; };
    // clothes: only the parts that are worn
    const worn = [look.coat, look.bottom, ...(look.wrap ? ['scarf'] : [])], ids = P.head.cloth.parts.filter(p => worn.includes(p[0])).map(([, a, c]) => P.cloth.index.subarray(a, a + c)), idx = new Uint16Array(ids.reduce((q, a) => q + a.length, 0)); let o = 0; for (const a of ids) { idx.set(a, o); o += a.length; }
    this.dyes = { cloth: colours(), hair: colours(), face: { ...colours(), iris: { value: lin('#6b3f27') }, irisR: { value: new THREE.Vector2(f ? 0.372 : 0.345, f ? 0.245 : 0.220) } } };
    add(geometry(P.cloth, idx), felt(this.dyes.cloth), true).receiveShadow = true;
    // hair hangs from the head, long ends rest on the chest
    add(geometry(H.hair), felt(this.dyes.hair, { hair: true, shade: [0.36, 0.34, 0.46], glow: 0.08, rim: 0.42, dim: [0.46, 0.42, 0.46] }), !['short', 'dandy'].includes(look.hair));
    // face, neck and eyes; the soft shade below the fringe comes with the hairstyle
    this.faceP = P.face; const fg = this.faceG = geometry(P.face, P.face.index, P.face.pos.slice()); fg.setAttribute('shade', new THREE.BufferAttribute(H.shade, 1, true)); this.faceM = add(fg, felt(this.dyes.face, { face: true, lit: 0.88, shade: [0.62, 0.43, 0.41], glow: 0.17, rim: 0.2, dim: [0.62, 0.44, 0.42] }), false);
    const ball = mesh(new THREE.SphereGeometry(1, 14, 10).scale(0.150, 0.205, 0.165), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), B.C_Head, 0, 0.17, -0.005); ball.receiveShadow = false; // stands in for the head when shadows are drawn
    this.arms = ['L', 'R'].map(q => ({ q, s: q === 'L' ? 1 : -1, at: null, ax: R[q + '_Hand'].clone().sub(R[q + '_LowerArm']).normalize() })); this.paint(); this.wear(); this.retouch(look); this.body.visible = true;
  }
  // Colours only.
  paint() {
    const D = this.dyes, k = this.look, f = k.sex === 'f'; if (!D) return; const soft = h => lin(h).lerp(lin('#ffffff'), 0.03), c = D.cloth.dye.value, skin = lin(k.skin); if (f) skin.lerp(lin('#ffe9da'), 0.28);
    c[0].copy(soft(k.coatColor)); c[1].copy(soft(k.inner)); c[2].copy(soft(k.bottomColor)); c[3].set(f ? (k.coat === 'cardi' ? '#6b4433' : '#7a4b33') : k.coat === 'hood' ? '#3f5a78' : '#b9583f'); c[4].copy(soft(k.scarf)); c[5].set(k.bottom === 'pleats' ? '#4a3f45' : '#f3ece0'); c[6].set('#f7f2ea'); c[7].copy(skin);
    const h = D.hair.dye.value; h[1].copy(lin(k.hairColor)); h[4].copy(lin('#e3ac55'));
    const F = D.face.dye.value; F[0].copy(skin); F[1].copy(skin).multiply(lin('#f29a8c')); F[5].copy(lin(k.lip)).lerp(skin, 0.12); F[3].set('#1c1312'); F[4].copy(lin(k.hairColor).lerp(lin(k.brow), 0.6)); D.face.iris.value.copy(lin(k.iris));
  }
  wear() { // glasses and ear muffs
    const k = this.look, h = this.bones?.C_Head; if (!h) return; if (this.extras) { h.remove(this.extras); this.extras.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); } const g = this.extras = new THREE.Group(), R = this.rest.C_Head, e = { x: this.eye.x, y: this.eye.y - R.y, z: this.eye.z - R.z, top: this.eye.top - R.y }; if (k.glasses !== 'none') g.add(glasses(k.glasses, e)); if (k.hat === 'muffs') g.add(muffs(k.wrap ? k.scarf : '#f3e9d8', e)); g.traverse(o => { if (o.isMesh) o.castShadow = false; }); h.add(g);
  }
  // Moves the points of the face a little, quickly enough to follow a slider.
  retouch(look) {
    const p = this.faceP; if (!p) return; const t = cleanLook(look).traits, e = this.eye, P = p.pos, a = this.faceG.attributes.position, O = a.array;
    for (let i = 0; i < p.h.n; i++) { let x = P[i * 3], y = P[i * 3 + 1]; const z = P[i * 3 + 2], kd = p.kind[i * 4], s = Math.sign(x) || 1, front = smooth(0.0, 0.07, z);
      if (front && y > e.chin - 0.03) {
        const dx = s * x - e.x, dy = y - e.y, w = (1 - smooth(0.042, 0.078, Math.hypot(dx, dy * 1.1))) * (kd === 4 ? 0 : 1), wm = (1 - smooth(0.030, 0.062, Math.hypot(x, (y - e.my) * 1.6))) * (kd ? 0 : 1);
        if (w) { x = s * (e.x + dx * (1 + 0.09 * t.eyeW * w) + 0.0045 * t.eyeX * w); y = e.y + dy * (1 + 0.12 * t.eyeH * w) + dx * t.tilt * 0.13 * w + 0.004 * t.eyeY * w; }
        if (kd === 4) { y = e.by + (y - e.by) * (1 + 0.45 * t.browT) + (s * x - e.bx) * t.browTilt * 0.2 + 0.005 * t.browY; x += s * 0.003 * t.eyeX; }
        if (wm) { x *= 1 + 0.2 * t.mouthW * wm; y += 0.005 * t.mouthY * wm; }
        const j = (1 - smooth(e.my - 0.04, e.y - 0.02, y)) * smooth(e.chin - 0.03, e.chin + 0.01, y); x *= 1 + front * (0.05 * t.jaw * j + 0.03 * t.faceW * (kd ? 0.3 : 1));
      } O[i * 3] = x; O[i * 3 + 1] = y; O[i * 3 + 2] = z; }
    a.needsUpdate = true;
  }
  hold(k) { k = ITEMS[k] ? k : ''; if (k === this.item) return; this.item = k; this.itemT = 0; if (this.prop) { this.root.remove(this.prop); this.prop.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.prop = null; } if (k) { this.prop = buildItem(k); this.prop.scale.setScalar({ cocoa: 0.7, soup: 0.72, orange: 0.75 }[k] || 1); this.root.add(this.prop); } }
  play(action, seconds) { this.action = action; this.actionT = 0; this.actionEnd = seconds; }
  smile(s = 3) { this.smileUntil = Math.max(this.smileUntil, performance.now() / 1000 + s); }
  jump() { if (this.jumpT < 0) this.jumpT = 0; }
  eyeY() { return this.root.position.y + this.body.position.y + this.size.eye; }

  // Where a bone's parent is, in the space of the body.
  frame(...names) { M1.identity(); for (const n of names) { const b = this.bones[n]; M1.multiply(M2.compose(b.position, b.quaternion, ONE)); } return M1; }
  // Two bones that end at T, bent towards the pole.
  limb(up, low, end, base, T, pole, [a, b], mix = 1) {
    const u = this.bones[up], l = this.bones[low], h = this.bones[end], S = u.position.clone().applyMatrix4(base), pq = new THREE.Quaternion().setFromRotationMatrix(base), d = T.clone().sub(S), D = clamp(d.length(), 0.09, (a + b) * 0.9985); d.normalize();
    const c = clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), E = S.clone().addScaledVector(d, a * c).addScaledVector(p, a * Math.sqrt(1 - c * c)), H = S.clone().addScaledVector(d, D);
    Q1.setFromUnitVectors(l.position.clone().normalize(), E.clone().sub(S).normalize().applyQuaternion(IQ.copy(pq).invert())); u.quaternion.slerp(Q1, mix); if (mix === 1) u.quaternion.copy(Q1); pq.multiply(Q1); Q2.setFromUnitVectors(h.position.clone().normalize(), H.clone().sub(E).normalize().applyQuaternion(IQ.copy(pq).invert())); mix === 1 ? l.quaternion.copy(Q2) : l.quaternion.slerp(Q2, mix); pq.multiply(Q2); return { H, pq };
  }
  update(dt, now) {
    this.actionT += dt; if (this.actionEnd && this.actionT > this.actionEnd) { this.action = 'idle'; this.actionEnd = 0; }
    const v = this.speed, walk = clamp(v / 1.6, 0, 1), run = clamp((v - 2.2) / 1.6, 0, 1); this.phase += dt * (v > 0.05 ? 3.4 + v * 2 : 0); let lift = 0; if (this.jumpT >= 0) { this.jumpT += dt; const u = this.jumpT / 0.55; if (u >= 1) this.jumpT = -1; else lift = Math.sin(u * Math.PI) * 0.42; }
    if (this.action === 'cheer') lift += Math.abs(Math.sin(this.actionT * 6.2)) * 0.09; this.lift = lift; const I = this.item && !POSES[this.pose] ? ITEMS[this.item] : null; if (I) this.itemT += dt; if (!this.bones) return;
    const B = this.bones, R = this.rest, S = this.size.S, f = this.look.sex === 'f', sit = this.seated, act = this.action !== 'idle' ? this.action : this.pose || 'idle', P = POSES[act], q = this.partner; this.poseK += ((P ? 1 : 0) - this.poseK) * Math.min(1, dt * 6); this.sitK += ((sit ? 1 : 0) - this.sitK) * Math.min(1, dt * 7);
    const s = Math.sin(this.phase), K = this.poseK, sk = this.sitK, breathe = Math.sin(now * 1.9 + this.phase * 0.01), ease = Math.min(1, dt * 5);
    // the whole body
    const tilt = act === 'lean' ? -q * (0.03 + sk * 0.02) : act === 'leaned' ? q * 0.03 : 0, sway = P ? Math.sin(now * 1.25) * 0.018 * (act === 'hugged' ? -1 : 1) : 0; this.roll = (this.roll || 0) + (tilt - (this.roll || 0)) * ease;
    this.body.scale.setScalar(S); this.body.position.set(0, lift + (1 - sk) * -(0.010 + 0.014 * Math.abs(s)) * walk * (1 + run) + sk * (0.425 - R.L_UpperLeg.y * S), 0.03 * sk); this.body.rotation.set(0.03 * walk + 0.07 * run + K * (P?.bow || 0), 0, this.roll + sway);
    const rx = (b, x, y = 0, z = 0) => B[b].quaternion.setFromEuler(E1.set(x, y, z)); this.bend = (this.bend || 0) + ((P ? P.roll : act === 'lean' ? -q * 0.03 : 0) - (this.bend || 0)) * ease;
    rx('C_Hips', 0, s * 0.06 * walk, 0); rx('C_Spine', -0.02 + sk * 0.03, -s * 0.05 * walk, this.bend * 0.5); rx('C_Chest', 0.006 * breathe, -s * 0.06 * walk, this.bend * 0.5); rx('C_UpperChest', 0.008 * breathe, 0, 0);
    // legs: a swing while walking, feet on the floor while sitting
    const amp = f && this.look.bottom !== 'pants' ? 0.40 + run * 0.16 : 0.48 + run * 0.24, hips = this.frame('C_Hips').clone(); for (const [n, k] of [['L', 1], ['R', -1]]) { const c = Math.cos(this.phase) * k, th = k * s * amp * walk - (lift > 0.02 ? 0.3 : 0), sh = Math.max(0, c) * (0.8 + run * 0.6) * walk + 0.06 * walk + (lift > 0.02 ? 0.62 : 0); rx(n + '_UpperLeg', th, 0, k * (f ? 0 : 0.025)); rx(n + '_LowerLeg', sh); rx(n + '_Foot', -(th + sh) * 0.62 + (lift > 0.02 ? 0.5 : 0)); 
      if (sk > 0.01) { const T = V(k * (f ? 0.060 : 0.095), Math.max((0.0 - this.body.position.y - this.drop) / S + R.L_Foot.y, R.L_UpperLeg.y - 0.215), 0.25), m = this.limb(n + '_UpperLeg', n + '_LowerLeg', n + '_Foot', hips, T, V(k * (f ? 0 : 0.1), 0.6, 1), this.leg, sk); B[n + '_Foot'].quaternion.slerp(IQ.copy(m.pq).invert(), sk); } }
    this.dyes.cloth.seat.value.set(this.look.bottom === 'pants' ? -1 : 2, R.L_UpperLeg.y - 0.062, sk);
    // arms
    const chest = this.frame('C_Hips', 'C_Spine', 'C_Chest', 'C_UpperChest').clone(), side = this.handAt?.side === 1 ? -1 : 1, top = R.L_UpperArm.y, len = this.arm[0] + this.arm[1]; let bite = 0; if (I) { const t = this.itemT; if (this.item === 'marsh') bite = smooth(9.6, 10.4, t); else if (I.food && t > 1) bite = smooth(0.35, 0.8, Math.sin(t * 1.15)); }
    for (const a of this.arms) {
      const k = a.s, n = a.q, T = V(k * (R.L_Hand.x + 0.004), R.L_Hand.y + 0.004, R.L_Hand.z + 0.03 * run), pole = V(k * 0.45, -0.2, -1); let twist = 0, bendZ = 0, grip = 0.3;
      T.z += -k * s * 0.13 * walk; T.y += Math.abs(s) * 0.02 * walk + run * 0.05; T.z += run * 0.03;
      if (sit) { T.set(k * (f ? 0.075 : 0.105), R.L_UpperLeg.y + 0.115, 0.155); pole.set(k * 0.9, -0.3, -0.6); grip = 0.2; }
      if (this.action === 'wave' && k < 0) { T.set(-0.33 + Math.sin(this.actionT * 11) * 0.075, top + 0.27, 0.13); pole.set(-1, -0.7, 0); twist = -1.35; grip = 0.02; }
      if (this.action === 'heart') { T.set(k * 0.105, this.eye.chin - 0.045 + Math.sin(this.actionT * 5) * 0.004, 0.165); pole.set(k * 0.6, -1, 0.1); bendZ = k * 0.25; }
      if (this.action === 'cheer') { T.set(k * (0.33 + Math.sin(this.actionT * 12) * 0.03), top + 0.36, 0.06); pole.set(k, -0.3, 0.1); twist = -1.2; grip = 0.02; }
      if (P) { const h = P.H[this.look.sex]; T.set((P.cx || 0) + k * h[0], top + h[1] + k * P.dy, h[2] + k * 0.012); pole.set(k * P.pole[0], P.pole[1], P.pole[2]); twist = P.turn || 0; bendZ = -k * P.wrist; grip = 0.14; }
      if (I && k === side) { T.set(k * I.hand[0], top + I.hand[1] + sk * 0.02, I.hand[2]); pole.set(k * 0.8, -1, -0.3); grip = this.item === 'cocoa' ? 0.75 : 0.9; twist = -0.1; if (this.item === 'soup' || this.item === 'orange') { twist = -1.4; grip = 0.35; } if (this.item === 'spark') { T.x += Math.sin(now * 1.7) * 0.05; T.y += Math.sin(now * 2.3) * 0.035; } if (bite) T.lerp(V(k * 0.080, this.eye.my - 0.075, this.item === 'marsh' ? 0.16 : 0.215), bite); } else if (I && this.item === 'soup' && this.handAt?.side !== k) { T.set(k * 0.085, top - 0.13, 0.20); pole.set(k * 0.8, -1, -0.3); twist = -1.4; grip = 0.35; }
      const held = this.handAt && this.handAt.side === k; if (held) { T.copy(this.handAt.p); T.y += f ? 0.045 : 0.052; this.root.worldToLocal(T); T.sub(this.body.position).applyQuaternion(IQ.copy(this.body.quaternion).invert()).divideScalar(S); T.x -= k * 0.006; T.z += f ? 0.012 : -0.012; pole.set(k * 0.35, -0.3, -1); twist = 0; grip = f ? 0.55 : 0.7; }
      if (a.at) a.at.lerp(T, Math.min(1, dt * 12)); else a.at = T.clone(); a.pole ? a.pole.lerp(pole, Math.min(1, dt * 9)) : a.pole = pole.clone(); a.twist = lerp(a.twist ?? twist, twist, Math.min(1, dt * 10)); a.grip = lerp(a.grip ?? grip, grip, Math.min(1, dt * 10)); a.bz = lerp(a.bz ?? 0, bendZ, Math.min(1, dt * 10));
      const base = chest.clone().multiply(M2.compose(B[n + '_Shoulder'].position, Q3.setFromEuler(E1.set(0, 0, k * 0.2 * smooth(top - 0.02, top + 0.25, a.at.y))), ONE)); B[n + '_Shoulder'].quaternion.copy(Q3); const m = this.limb(n + '_UpperArm', n + '_LowerArm', n + '_Hand', base, a.at, a.pole, this.arm); B[n + '_LowerArm'].quaternion.multiply(Q3.setFromAxisAngle(a.ax, k * a.twist * 0.35)); B[n + '_Hand'].quaternion.setFromAxisAngle(a.ax, k * a.twist * 0.65).premultiply(Q3.setFromAxisAngle(FRONT, a.bz));
      if (this.prop && k === side) { this.prop.visible = !P; const palm = (this.item === 'cocoa' ? V(-k * 0.060, -0.048, 0) : this.item === 'orange' ? V(-k * 0.045, -0.05, 0) : this.item === 'soup' ? V(-k * 0.05, -0.06, 0) : V(-k * 0.020, -0.052, 0)).applyQuaternion(Q3.copy(m.pq).multiply(Q2.setFromAxisAngle(a.ax, k * a.twist))); this.prop.position.copy(m.H).add(palm).multiplyScalar(S).applyQuaternion(this.body.quaternion).add(this.body.position); this.prop.rotation.set((this.item === 'marsh' ? bite * -0.25 : -bite * 0.5) + this.body.rotation.x, 0, 0); const fd = this.prop.userData.food; if (fd) { fd.material.color.set('#fff6ea').lerp(TOAST, smooth(2, 9, this.itemT) * 0.85); fd.scale.setScalar(this.itemT > 11.6 ? Math.max(0.001, 1 - (this.itemT - 11.6) * 1.2) : 1); } }
    }
    if (this.item === 'spark' && this.prop) this.tip.set(0, 0.41, 0.06).applyEuler(this.prop.rotation).add(this.prop.position).applyMatrix4(this.root.matrixWorld);

    // look toward the other person when they are in front
    let yaw = 0, pitch = 0; if (this.lookAt) { const p = this.root.worldToLocal(this.lookAt.clone()), y = Math.atan2(p.x, p.z), dist = Math.hypot(p.x, p.z); if (Math.abs(y) < 2 && dist < 9) { yaw = clamp(y, -1, 1); pitch = clamp(-Math.atan2(p.y - this.size.eye - this.body.position.y, Math.max(dist, 0.6)), -0.55, 0.4); } }
    if (P) { yaw = P.yaw; pitch = P.pitch; } if (act === 'lean' || act === 'leaned') yaw *= 0.4;
    const nod = act === 'lean' ? -q * 0.22 : act === 'leaned' ? -q * 0.10 : P ? P.nod : 0; this.nod = (this.nod || 0) + (nod - (this.nod || 0)) * ease; this.headYaw += (yaw - this.headYaw) * ease; this.headPitch += (pitch - this.headPitch) * ease;
    const roll = this.nod + s * 0.02 * walk + (this.action === 'heart' ? Math.sin(this.actionT * 5) * 0.08 : 0), hp = this.headPitch + Math.sin(now * 0.9) * 0.012; rx('C_Neck', hp * 0.35, this.headYaw * 0.35, roll * 0.4); rx('C_Head', hp * 0.65, this.headYaw * 0.65, roll * 0.6);

    if (now > this.nextBlink + 0.15) this.nextBlink = now + 1.8 + Math.random() * 3.6; const m = this.faceM.morphTargetInfluences, u = now - this.nextBlink, blink = u > 0 ? Math.sin(clamp(u / 0.15, 0, 1) * Math.PI) : 0, joy = P?.eyes || (now < this.smileUntil && ['cheer', 'heart'].includes(this.action)) ? 1 : 0;
    this.joy += (joy - this.joy) * Math.min(1, dt * 9); this.mood += ((now < this.smileUntil || P ? 1 : 0.35) - this.mood) * Math.min(1, dt * 7); const eat = bite && this.item !== 'spark' ? 0.4 * bite : 0; m[0] = blink * (1 - this.joy); m[1] = this.mood; m[2] = this.joy; m[3] = eat;
  }
}
const FRONT = V(0, 0, 1);
