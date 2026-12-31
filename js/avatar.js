// Builds and animates one person: a rigged model (see models/README.md) that is dyed, dressed and posed here.
import * as THREE from '../vendor/three/three.module.js';
import { TRAITS, smooth, clamp } from './face.js?v=6fc2b3ab';

const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t;

export const SEXES = [['m', '남자'], ['f', '여자']];
export const HAIRS = [['natural', '내추럴'], ['cut', '짧은 머리'], ['long', '긴 생머리'], ['bob', '단발'], ['twin', '양갈래']];
export const HAIRS_OF = { m: ['natural', 'cut'], f: ['long', 'bob', 'twin'] };
export const COATS = [['coat', '롱코트'], ['hood', '후드티만']];
export const BOTTOMS = [['check', '체크 스커트'], ['plain', '민무늬 스커트']];
export const HATS = [['none', '없음'], ['muffs', '귀마개']];
export const HAIR_COLORS = ['#1d1a1c', '#33241f', '#5b3a2b', '#8a5a35', '#b98a5a', '#7b3b3f'];
export const COAT_COLORS = ['#3a4263', '#b98d5e', '#2b2b31', '#8b8f9c', '#6d4a38', '#2f5d53', '#7d2f35', '#efe6d8'];
export const KNIT_COLORS = ['#fbf3e6', '#d9c3c0', '#b9c3d8', '#c98a7a', '#8d5a62', '#5d6f97', '#4f6b5c', '#33333c'];
export const INNER_COLORS = ['#e2ded8', '#2f2e36', '#8d2f38', '#a9adba', '#5d6f97', '#4f6b5c', '#d8b48a'];
export const BOTTOM_COLORS = { m: ['#2c2d38', '#46608c', '#6b6f7d', '#6d5a48', '#cfc4b2'], f: ['#8a4450', '#5b5560', '#efe4d6', '#6d4a38', '#3f5a52', '#3a4263', '#c98a7a'] };
export const SCARF_COLORS = ['#d8b48a', '#b5323c', '#f7f1ea', '#5d6f97', '#2f5d53', '#d9a0a4', '#2b2b31'];
export const GLASSES = [['none', '없음'], ['round', '둥근 안경'], ['square', '네모 안경']];
// What each one wears before anything is chosen.
export const OUTFITS = {
  m: { sex: 'm', hair: 'natural', hairColor: '#33241f', coat: 'coat', coatColor: '#3a4263', inner: '#e2ded8', bottom: 'check', bottomColor: '#2c2d38', wrap: true, scarf: '#d8b48a', hat: 'none' },
  f: { sex: 'f', hair: 'long', hairColor: '#5b3a2b', coat: 'coat', coatColor: '#fbf3e6', inner: '#e2ded8', bottom: 'check', bottomColor: '#8a4450', wrap: true, scarf: '#d8b48a', hat: 'none' },
};
export const DEFAULT_LOOK = { traits: Object.fromEntries(TRAITS.map(k => [k, 0])), photo: false, brow: '#3a2822', lip: '#d9706a', iris: '#4a2e20', glasses: 'none', skin: '#f3cdb2', ...OUTFITS.m };

const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const pick = (list, v, d) => list.some(e => e[0] === v) ? v : d;
const WAS = { part: 'natural', dandy: 'natural', perm: 'cut', wave: 'long', bun: 'bob', pony: 'twin' }; // hairstyles of the first characters
// Looks arrive from storage or from the other person's browser, so every field is checked.
export function cleanLook(a) {
  const d = DEFAULT_LOOK; a = a && typeof a === 'object' ? a : {};
  const traits = {}; for (const k of TRAITS) { const v = Number(a.traits?.[k]); traits[k] = Number.isFinite(v) ? clamp(v, -1, 1) : 0; }
  const sex = a.sex === 'm' || a.sex === 'f' ? a.sex : ['bob', 'long', 'wave', 'pony', 'bun'].includes(a.hair) ? 'f' : 'm', o = OUTFITS[sex], w = isHex(a.inner) ? a : { hair: a.hair, hairColor: a.hairColor }; // clothes of the first characters do not carry over
  let hair = WAS[w.hair] || w.hair; if (sex === 'm' && hair === 'short') hair = 'cut'; if (!HAIRS_OF[sex].includes(hair)) hair = o.hair; const col = (k, q = w, z = o) => isHex(q[k]) ? q[k] : z[k];
  return { sex, hair, hairColor: col('hairColor'), coat: pick(COATS, w.coat, o.coat), coatColor: col('coatColor'), inner: col('inner'), bottom: pick(BOTTOMS, w.bottom, o.bottom), bottomColor: col('bottomColor'), wrap: w.wrap !== false, scarf: col('scarf'), hat: pick(HATS, w.hat, d.hat),
    traits, photo: a.photo === true, skin: col('skin', a, d), brow: col('brow', a, d), lip: col('lip', a, d), iris: col('iris', a, d), glasses: pick(GLASSES, a.glasses, d.glasses) };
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


// ---------- models: small files with quantised points, bones and four faces (blink, smile, laugh, open mouth)
const VERSION = new URL(import.meta.url).search, at = n => new URL('../models/' + n, import.meta.url).href + VERSION, kept = new Map();
const once = (k, f) => { if (!kept.has(k)) kept.set(k, f().catch(e => { kept.delete(k); throw e; })); return kept.get(k); };
const tries = async (f, n = 3) => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= n) throw e; await new Promise(r => setTimeout(r, i * 700)); } };
const model = name => once(name, () => tries(async () => {
  const r = await fetch(at(name)); if (!r.ok) throw new Error(name + ' ' + r.status); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let off = 4 + n;
  const take = (T, len) => { off += (4 - off % 4) % 4; const a = new T(b, off, len); off += a.byteLength; return a; };
  const part = (h, morph) => { const P = take(Uint16Array, h.n * 3), o = { h, uv: take(Uint16Array, h.n * 2), index: take(Uint16Array, h.ni) }; o.pos = new Float32Array(h.n * 3); for (let i = 0; i < h.n * 3; i++) o.pos[i] = h.lo[i % 3] + P[i] / 65535 * (h.hi[i % 3] - h.lo[i % 3]);
    if (morph) o.morph = [0, 1, 2, 3].map(() => { const m = take(Int16Array, h.n * 3), f = new Float32Array(h.n * 3); for (let i = 0; i < f.length; i++) f[i] = m[i] / 32767 * h.mx; return f; });
    const N = take(Int8Array, h.n * 3); o.normal = new Int8Array(h.n * 4); o.joint = take(Uint8Array, h.n * 4); o.weight = take(Uint8Array, h.n * 4); const K = take(Uint8Array, h.n); o.kind = new Uint8Array(h.n * 4); for (let i = 0; i < h.n; i++) { o.normal.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], i * 4); o.kind[i * 4] = K[i]; } return o; };
  const out = { head }; for (const k of ['face', 'cloth', 'hair']) if (head[k]) out[k] = part(head[k], k === 'face'); return out;
}));
const picture = (name, color) => once(name, () => tries(async () => { const t = await new THREE.TextureLoader().loadAsync(at(name)); t.flipY = false; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return t; }));
export const preload = look => Promise.all([model(look.sex + '.bin'), picture(look.sex + '-skin.webp', true), picture(look.sex + '-cloth.webp'), model(`hair-${look.hair}.bin`), picture(`hair-${look.hair}.webp`)]);
function geometry(p, index = p.index, pos = p.pos) {
  const g = new THREE.BufferGeometry(), A = THREE.BufferAttribute; g.setAttribute('position', new A(pos, 3)); g.setAttribute('normal', new A(p.normal, 4, true)); g.setAttribute('uv', new A(p.uv, 2, true)); g.setAttribute('skinIndex', new A(p.joint, 4)); g.setAttribute('skinWeight', new A(p.weight, 4, true)); g.setAttribute('kind', new A(p.kind, 4)); g.setIndex(new A(index, 1));
  if (p.morph) { g.morphAttributes.position = p.morph.map(m => new A(m, 3)); g.morphTargetsRelative = true; } return g;
}

const SEAT = '#include <skinning_vertex>\nif (abs(kind - seat.x) < 0.5 && seat.z > 0.0) { transformed.x *= 1.0 - 0.2 * seat.z * (1.0 - smoothstep(seat.y, seat.y + 0.2, transformed.y)); transformed.y = mix(transformed.y, max(transformed.y, seat.y + UNDER), seat.z); }\n'; // coat and skirt lie flat on what one sits on
// ---------- drawn look: two tones of light, cloth and hair dyed from a light and a dark colour, thin ink outlines
const DYE = 'attribute float kind; uniform vec3 dyeL[8]; uniform vec3 dyeS[8]; uniform vec3 seat; varying vec3 vL; varying vec3 vS; varying float vK;\n', DYED = 'int kd = int(kind + 0.5); vL = dyeL[kd]; vS = dyeS[kd]; vK = kind;\n';
function toon(map, dye, { shade = [0.5, 0.5, 0.64], face = false, glow = 0.16, rim = 0.4 } = {}) {
  const m = new THREE.MeshToonMaterial({ map, side: face ? THREE.FrontSide : THREE.DoubleSide, transparent: false, alphaTest: face ? 0.35 : 0.3 });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, dye, { rimTint, shadeTint: { value: new THREE.Color(...shade) } });
    s.vertexShader = '#define UNDER 0.0\n' + DYE + s.vertexShader.replace('#include <begin_vertex>', DYED + '#include <begin_vertex>').replace('#include <skinning_vertex>', SEAT);
    s.fragmentShader = ('uniform vec3 rimTint; uniform vec3 shadeTint; varying vec3 vL; varying vec3 vS; varying float vK;\n' + s.fragmentShader)
      .replace('#include <gradientmap_pars_fragment>', 'vec3 getGradientIrradiance(vec3 n, vec3 l){ return mix(shadeTint, vec3(1.0), smoothstep(-0.10, 0.12, dot(n, l))); }')
      .replace('#include <map_fragment>', face ? 'vec4 tx = texture2D(map, vMapUv); diffuseColor = vec4(vK > 1.5 && vK < 4.5 ? mix(vS, vL, tx.r) : tx.rgb * vL, tx.a);' : 'vec4 tx = texture2D(map, vMapUv); float tl = tx.r; diffuseColor = vec4(mix(vS, vL, tl * (0.45 + 0.55 * tl)), tx.a);')
      .replace('#include <opaque_fragment>', `float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.5); outgoingLight += diffuseColor.rgb * ${glow.toFixed(3)} + rimTint * rim * ${rim.toFixed(3)} * (0.35 + diffuseColor.rgb);\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'toon' + face + glow + rim; return m;
}
function ink(dye, face = false, thin = 1) { // the same mesh turned inside out and a little larger
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, dye); s.vertexShader = '#define UNDER -0.015\n' + DYE + s.vertexShader.replace('#include <begin_vertex>', DYED + `vec3 transformed = position + normal * clamp(-(modelViewMatrix * vec4(position, 1.0)).z * 0.00042, 0.0007, 0.0026);${thin < 1 ? ` transformed = mix(position, transformed, ${thin.toFixed(2)});` : ''}${face ? ' if (kind > 0.5) transformed = vec3(0.0, 1.5, 0.0);' : ''}`).replace('#include <skinning_vertex>', SEAT);
    s.fragmentShader = 'varying vec3 vL; varying vec3 vS; varying float vK;\n' + s.fragmentShader.replace('#include <map_fragment>', face ? 'diffuseColor.rgb = vL * vec3(0.30, 0.13, 0.12);' : 'diffuseColor.rgb = vS * 0.42;'); };
  m.customProgramCacheKey = () => 'ink' + face + thin; return m;
}
const lin = h => new THREE.Color(h), dark = (h, k = 0.3) => lin(h).multiplyScalar(k).lerp(lin('#1a1436'), 0.12);
const soft = h => { const c = lin(h), g = (c.r + c.g + c.b) / 3; return c.lerp(new THREE.Color(g, g, g), 0.14).lerp(lin('#ffffff'), 0.05); }; // a little chalk, so night light does not make colours glare
const colours = () => ({ dyeL: { value: Array.from({ length: 8 }, () => lin('#ffffff')) }, dyeS: { value: Array.from({ length: 8 }, () => lin('#000000')) }, seat: { value: V(-1, 0, 0) } });

// ---------- glasses and ear muffs
function glasses(kind, e) {
  const g = new THREE.Group(), m = clay('#2a2730', { roughness: 0.4 }), r = 0.0215, y = e.y - 0.002, z = e.z + 0.012;
  for (const s of [-1, 1]) { const ring = mesh(kind === 'round' ? new THREE.TorusGeometry(r, 0.0013, 8, 36) : new THREE.TorusGeometry(r * 1.18, 0.0015, 8, 4).rotateZ(Math.PI / 4).scale(1.18, 0.92, 1), m, g, s * e.x, y, z - 0.002); ring.rotation.y = s * 0.2; const arm = mesh(new THREE.CylinderGeometry(0.001, 0.001, 0.085, 6), m, g, s * (e.x + r + 0.009), y + 0.004, z - 0.05); arm.rotation.set(Math.PI / 2, 0, s * 0.12); }
  const b = mesh(new THREE.TorusGeometry(e.x - r + 0.001, 0.0012, 6, 14, Math.PI), m, g, 0, y - 0.002, z + 0.001); b.scale.y = 0.5; return g;
}
function muffs(color, e) { const g = new THREE.Group(), y = e.y - 0.004, band = mesh(new THREE.TorusGeometry(0.108, 0.006, 8, 40, Math.PI), clay('#3a3d48'), g, 0, y, -0.012); band.scale.set(1, 1.42, 1.5); for (const s of [-1, 1]) mesh(new THREE.IcosahedronGeometry(0.036, 3), clay(color, { roughness: 1 }), g, s * 0.104, y - 0.004, -0.012).scale.x = 0.6; return g; }

// ---------- the person
const SCALE = 0.92, TOAST = new THREE.Color('#b56a2c'), ONE = V(1, 1, 1), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), IQ = new THREE.Quaternion(), E1 = new THREE.Euler();
const PARENT = b => b === 'C_Hips' ? null : { C_Spine: 'C_Hips', C_Chest: 'C_Spine', C_UpperChest: 'C_Chest', C_Neck: 'C_UpperChest', C_Head: 'C_Neck' }[b] || b[0] + '_' + { Shoulder: 0, UpperArm: 'Shoulder', LowerArm: 'UpperArm', Hand: 'LowerArm', UpperLeg: 0, LowerLeg: 'UpperLeg', Foot: 'LowerLeg', ToeBase: 'Foot' }[b.slice(2)] || 0;
const parentOf = b => /Shoulder/.test(b) ? 'C_UpperChest' : /UpperLeg/.test(b) ? 'C_Hips' : /[1]$/.test(b) ? b[0] + '_Hand' : /[23]$/.test(b) ? b.slice(0, -1) + (b.at(-1) - 1) : PARENT(b);
// Poses for two, in metres of the model. H is the hand (x is mirrored), pole is where the elbow points, dy lowers one side so the hands overlap.
const POSES = {
  hug: { H: { m: [0.1, 1.2, 0.36], f: [0.15, 1.09, 0.365] }, dy: 0.045, turn: -0.25, wrist: 1.15, pole: [1, -0.35, 0], roll: 0.08, yaw: -0.3, pitch: 0.16, nod: 0.12, bow: 0.05, eyes: 1 },
  hugged: { H: { m: [0.1, 1.18, 0.36], f: [0.15, 1.12, 0.365] }, dy: 0.045, turn: -0.25, wrist: 1.15, pole: [1, -0.35, 0], roll: 0.08, yaw: -0.3, pitch: 0.06, nod: 0.12, bow: 0.03, eyes: 1 },
  back: { H: { m: [0.12, 1.12, 0.38], f: [0.11, 1.13, 0.37] }, dy: 0.04, turn: -0.3, wrist: 1.05, pole: [0.9, -0.5, 0], roll: 0.07, yaw: -0.2, pitch: 0.14, nod: 0.16, bow: 0.05, eyes: 1 },
  held: { H: { m: [0.13, 1.2, 0.19], f: [0.115, 1.08, 0.19] }, dy: -0.03, turn: -0.4, wrist: 0.8, pole: [0.8, -0.8, -0.1], roll: 0, yaw: 0.1, pitch: -0.04, nod: 0.1, bow: 0, eyes: 0 },
};
// Things to hold: where the hand goes, how long it lasts, and the little model.
export const ITEMS = {
  marsh: { time: 14, food: true, hand: [0.17, 1.08, 0.34] }, cocoa: { time: 20, food: true, hand: [0.09, 1.12, 0.29] }, soup: { time: 17, food: true, hand: [0.1, 1.06, 0.3] }, orange: { time: 11, food: true, hand: [0.09, 1.12, 0.29] }, spark: { time: 34, hand: [0.3, 1.2, 0.34] },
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
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.body.visible = false; this.size = { S: SCALE, top: 1.62 };
    this.action = 'idle'; this.pose = ''; this.partner = 1; this.seated = false; this.drop = 0; this.poseK = 0; this.actionT = 0; this.phase = Math.random() * 6; this.speed = 0; this.smileUntil = 0; this.nextBlink = 1.5; this.jumpT = -1; this.handAt = null; this.lookAt = null; this.headYaw = 0; this.headPitch = 0; this.sitK = 0; this.item = ''; this.itemT = 0; this.tip = V(0, 0, 0); this.mood = 0; this.joy = 0;
    this.setLook(look);
  }
  setLook(raw) {
    const look = this.look = cleanLook(raw), key = look.sex + look.hair + look.coat + look.bottom + look.wrap; if (key === this.key) { this.paint(); this.wear(); this.retouch(look); return this.ready; }
    const want = this.wanted = {}; return this.ready = preload(look).then(got => { if (this.wanted !== want) return; this.key = key; this.build(...got); }).catch(e => { if (this.wanted === want) { this.key = ''; console.warn('model', e); setTimeout(() => this.wanted === want && this.setLook(this.look), 4000); } });
  }
  build(P, skinT, clothT, H, hairT) {
    const look = this.look, f = look.sex === 'f'; this.body.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.skeleton?.dispose(); this.body.clear(); this.extras = null;
    const R = this.rest = {}, B = this.bones = {}, list = []; for (const [n, x, y, z] of P.head.bones) { R[n] = V(x, y, z); const b = B[n] = new THREE.Bone(), p = parentOf(n); b.position.copy(R[n]); if (p) { b.position.sub(R[p]); B[p].add(b); } else this.body.add(b); list.push(b); }
    const sk = this.skeleton = new THREE.Skeleton(list, P.head.bones.map(b => new THREE.Matrix4().makeTranslation(-b[1], -b[2], -b[3])));
    const L = (a, b) => R[a].distanceTo(R[b]); this.arm = [L('L_UpperArm', 'L_LowerArm'), L('L_LowerArm', 'L_Hand')]; this.leg = [L('L_UpperLeg', 'L_LowerLeg'), L('L_LowerLeg', 'L_Foot')]; this.size.top = P.head.head.p ? (R.C_Head.y + 0.23) * SCALE : 1.6;
    const add = (g, mat, cast) => { const m = new THREE.SkinnedMesh(g, mat); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = cast; this.body.add(m); return m; };
    // clothes: only the parts that are worn
    const worn = f ? ['tights', 'knit', 'shoes', look.bottom, ...(look.wrap ? ['scarf'] : [])] : ['inner', 'bottom', 'shoes', look.coat === 'coat' ? 'coat' : 'sleeveIn'], ids = []; for (const [n, a, c] of P.cloth.h.parts) if (worn.includes(n)) ids.push(P.cloth.index.subarray(a, a + c)); const idx = new Uint16Array(ids.reduce((s, a) => s + a.length, 0)); let o = 0; for (const a of ids) { idx.set(a, o); o += a.length; }
    this.dyes = { cloth: colours(), hair: colours(), face: colours() };
    const cp = { ...P.cloth }; if (!f && look.coat === 'coat') { cp.kind = cp.kind.slice(); cp.pos = cp.pos.slice(); const done = new Set(), inner = P.cloth.h.parts.find(e => e[0] === 'inner'); for (let i = inner[1]; i < inner[1] + inner[2]; i++) { const q = cp.index[i], x = Math.abs(cp.pos[q * 3]), y = cp.pos[q * 3 + 1], z = cp.pos[q * 3 + 2]; if (!done.has(q) && y < R.C_Neck.y - 0.01 && (x > (y > 1.32 ? 0.088 : 0.118) || z < -0.03 && y < 1.36)) { done.add(q); cp.kind[q * 4] = 0; for (let c = 0; c < 3; c++) cp.pos[q * 3 + c] -= cp.normal[q * 4 + c] / 127 * 0.012; } } } // under the coat the hoodie takes its colour, so no light seam shows when an arm moves
    const cg = geometry(cp, idx); add(cg, toon(clothT, this.dyes.cloth), true).receiveShadow = true; add(cg, ink(this.dyes.cloth), false);
    // hair hangs from the head, its ends rest on the shoulders
    const hp = H.hair, pos = hp.pos.slice(); for (let i = 0; i < pos.length; i += 3) { pos[i] += R.C_Head.x; pos[i + 1] += R.C_Head.y; pos[i + 2] += R.C_Head.z; }
    let hi = hp.index; if (f && look.wrap) { const keep = [], hid = i => pos[i * 3 + 1] < R.C_Head.y - 0.066 && pos[i * 3 + 2] > -0.03; for (let i = 0; i < hi.length; i += 3) if (!(hid(hi[i]) || hid(hi[i + 1]) || hid(hi[i + 2]))) keep.push(hi[i], hi[i + 1], hi[i + 2]); hi = new Uint16Array(keep); } // front locks are tucked into the scarf
    const hg = geometry(hp, hi, pos); add(hg, toon(hairT, this.dyes.hair, { shade: [0.5, 0.48, 0.6], glow: 0.07, rim: 0.55 }), ['long', 'twin'].includes(look.hair)); add(hg, ink(this.dyes.hair, false, 0.6), false);
    // face, neck and hands
    this.faceP = P.face; this.eye = this.measure(P.face); const fg = this.faceG = geometry(P.face, P.face.index, P.face.pos.slice()); const fm = this.faceM = add(fg, toon(skinT, this.dyes.face, { face: true, shade: [0.74, 0.5, 0.47], glow: 0.2, rim: 0.22 }), false); fm.renderOrder = 1; fm.material.transparent = true; fm.material.alphaTest = 0.04; const fo = add(fg, ink(this.dyes.face, true), false); fo.morphTargetInfluences = fm.morphTargetInfluences;
    const ball = mesh(new THREE.SphereGeometry(1, 12, 9).scale(0.085, 0.115, 0.1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), B.C_Head, 0, 0.1, 0.0); ball.receiveShadow = false; // stands in for the head when shadows are drawn
    this.arms = ['L', 'R'].map(q => ({ q, s: q === 'L' ? 1 : -1, at: null })); this.paint(); this.wear(); this.retouch(look); this.body.visible = true;
  }
  measure(p) { // where the eyes, brows and mouth are, relative to the head
    const mid = (kind, n) => { const c = V(0, 0, 0); let k = 0; for (let i = 0; i < p.h.n; i++) if (p.kind[i * 4] === kind && p.pos[i * 3] > 0) { c.x += p.pos[i * 3]; c.y += p.pos[i * 3 + 1]; c.z += p.pos[i * 3 + 2]; k++; } return c.divideScalar(k || 1); }; const e = mid(2), b = mid(4); return { x: e.x, y: e.y, z: e.z, by: b.y, bx: b.x, my: e.y - 0.062 };
  }
  // Colours only.
  paint() {
    const D = this.dyes, k = this.look, f = k.sex === 'f'; if (!D) return; const set = (d, i, l, s) => { d.dyeL.value[i].copy(l); d.dyeS.value[i].copy(s); };
    const c = D.cloth; for (const [i, h] of [[0, k.coatColor], [1, k.inner], [2, k.bottomColor], [3, f ? '#5a4038' : '#3a3438'], [4, k.scarf], [5, '#3a3036'], [6, '#1c1a20']]) set(c, i, soft(h), dark(h, i === 0 && f || i === 4 ? 0.46 : 0.34)); set(D.hair, 0, lin(k.hairColor).lerp(lin('#d8b8a8'), 0.13), dark(k.hairColor, 0.24));
    // skin: the painted face is tinted towards the chosen tone
    const base = lin(f ? '#fbdcc8' : '#f8dfc4'), t = lin(k.skin), g = q => clamp(lerp(1, q, 0.82), 0.2, 1.12), skin = new THREE.Color(g(t.r / base.r), g(t.g / base.g), g(t.b / base.b)), F = D.face; set(F, 0, skin, skin); for (const i of [1, 5]) set(F, i, lin('#ffffff'), lin('#ffffff'));
    const iris = lin(k.iris); set(F, 2, iris.clone().multiplyScalar(2.2).lerp(lin('#c98a5a'), 0.35), iris.clone().multiplyScalar(0.18)); set(F, 3, lin('#3a2626'), lin('#160d10')); const brow = lin(k.hairColor).lerp(lin(k.brow), 0.35).multiplyScalar(0.8); set(F, 4, brow, brow.clone().multiplyScalar(0.7));
  }
  wear() { // glasses and ear muffs
    const k = this.look, h = this.bones?.C_Head; if (!h) return; if (this.extras) { h.remove(this.extras); this.extras.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); } const g = this.extras = new THREE.Group(), R = this.rest.C_Head, e = { x: this.eye.x, y: this.eye.y - R.y, z: this.eye.z - R.z }; if (k.glasses !== 'none') g.add(glasses(k.glasses, e)); if (k.hat === 'muffs') g.add(muffs(k.scarf, e)); g.traverse(o => { if (o.isMesh) o.castShadow = false; }); h.add(g);
  }
  // Moves the points of the face a little, quickly enough to follow a slider.
  retouch(look) {
    const p = this.faceP; if (!p) return; const t = cleanLook(look).traits, e = this.eye, P = p.pos, a = this.faceG.attributes.position, O = a.array, low = this.rest.C_Head.y;
    for (let i = 0; i < p.h.n; i++) { let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; const kd = p.kind[i * 4], s = Math.sign(x) || 1;
      if (z > 0.02 && y > low - 0.02 && Math.abs(x) < 0.09) {
        let dx = s * x - e.x, dy = y - e.y; const w = 1 - smooth(0.018, 0.034, Math.hypot(dx, dy * 1.1)), wb = kd === 4 ? 1 : 0, wm = (1 - smooth(0.014, 0.03, Math.hypot(x, (y - e.my) * 1.6))) * (kd < 2 ? 1 : 0);
        if (w) { const r = t.tilt * 0.16 * w; let nx = dx * (1 + 0.13 * t.eyeW * w), ny = dy * (1 + 0.17 * t.eyeH * w) + dx * r; x = s * (e.x + nx + 0.0022 * t.eyeX * w); y = e.y + ny + 0.002 * t.eyeY * w; }
        if (wb) { y = e.by + (P[i * 3 + 1] - e.by) * (1 + 0.45 * t.browT) + (s * P[i * 3] - e.bx) * t.browTilt * 0.2 + 0.0022 * (t.browY || 0); x = P[i * 3] + s * 0.0015 * t.eyeX; }
        if (wm) { x *= 1 + 0.2 * t.mouthW * wm; y += 0.0025 * (t.mouthY || 0) * wm; }
        const j = 1 - smooth(e.my - 0.026, e.y - 0.01, y); x *= 1 + 0.05 * t.jaw * j + 0.03 * t.faceW * (kd ? 0 : 1);
      } O[i * 3] = x; O[i * 3 + 1] = y; O[i * 3 + 2] = z; }
    a.needsUpdate = true;
  }
  hold(k) { k = ITEMS[k] ? k : ''; if (k === this.item) return; this.item = k; this.itemT = 0; if (this.prop) { this.root.remove(this.prop); this.prop.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.prop = null; } if (k) { this.prop = buildItem(k); this.prop.scale.setScalar({ cocoa: 0.7, soup: 0.72, orange: 0.75 }[k] || 1); this.root.add(this.prop); } }
  play(action, seconds) { this.action = action; this.actionT = 0; this.actionEnd = seconds; }
  smile(s = 3) { this.smileUntil = Math.max(this.smileUntil, performance.now() / 1000 + s); }
  jump() { if (this.jumpT < 0) this.jumpT = 0; }
  eyeY() { return this.root.position.y + this.body.position.y + this.size.top - 0.13; }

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
    const B = this.bones, R = this.rest, f = this.look.sex === 'f', sit = this.seated, act = this.action !== 'idle' ? this.action : this.pose || 'idle', P = POSES[act], q = this.partner; this.poseK += ((P ? 1 : 0) - this.poseK) * Math.min(1, dt * 6); this.sitK += ((sit ? 1 : 0) - this.sitK) * Math.min(1, dt * 7);
    const s = Math.sin(this.phase), K = this.poseK, sk = this.sitK, breathe = Math.sin(now * 1.9 + this.phase * 0.01), ease = Math.min(1, dt * 5);
    // the whole body
    const tilt = act === 'lean' ? -q * (0.05 + sk * 0.04) : act === 'leaned' ? -q * 0.02 : 0, sway = P ? Math.sin(now * 1.25) * 0.018 * (act === 'hugged' ? -1 : 1) : 0; this.roll = (this.roll || 0) + (tilt - (this.roll || 0)) * ease;
    this.body.scale.setScalar(SCALE); this.body.position.set(0, lift + (1 - sk) * -(0.018 + 0.02 * Math.abs(s)) * walk * (1 + run) + sk * (0.425 - R.L_UpperLeg.y * SCALE), -0.02 * sk); this.body.rotation.set(0.03 * walk + 0.07 * run + K * (P?.bow || 0), 0, this.roll + sway);
    const rx = (b, x, y = 0, z = 0) => B[b].quaternion.setFromEuler(E1.set(x, y, z)); this.bend = (this.bend || 0) + ((P ? P.roll : act === 'lean' ? -q * 0.07 : 0) - (this.bend || 0)) * ease;
    rx('C_Hips', 0, s * 0.06 * walk, 0); rx('C_Spine', -0.02 + sk * 0.03, -s * 0.05 * walk, this.bend * 0.5); rx('C_Chest', 0.006 * breathe, -s * 0.06 * walk, this.bend * 0.5); rx('C_UpperChest', 0.008 * breathe, 0, 0);
    // legs: a swing while walking, feet on the floor while sitting
    const amp = f ? 0.34 + run * 0.12 : 0.44 + run * 0.24, hips = this.frame('C_Hips').clone(); for (const [n, k] of [['L', 1], ['R', -1]]) { const c = Math.cos(this.phase) * k, th = k * s * amp * walk - (lift > 0.02 ? 0.3 : 0), sh = Math.max(0, c) * (0.8 + run * 0.6) * walk + 0.06 * walk + (lift > 0.02 ? 0.62 : 0); rx(n + '_UpperLeg', th, 0, k * (f ? 0 : 0.025)); rx(n + '_LowerLeg', sh); rx(n + '_Foot', -(th + sh) * 0.62 + (lift > 0.02 ? 0.5 : 0)); 
      if (sk > 0.01) { const T = V(k * (f ? 0.062 : 0.115), (0.0 - this.body.position.y - this.drop) / SCALE + R.L_Foot.y, 0.47 + (f ? k * 0.012 : 0)), m = this.limb(n + '_UpperLeg', n + '_LowerLeg', n + '_Foot', hips, T, V(k * (f ? 0 : 0.1), 0.6, 1), this.leg, sk); B[n + '_Foot'].quaternion.slerp(IQ.copy(m.pq).invert(), sk); } }
    this.dyes.cloth.seat.value.set(f ? 2 : 0, R.L_UpperLeg.y - 0.082, sk);
    // arms
    const chest = this.frame('C_Hips', 'C_Spine', 'C_Chest', 'C_UpperChest').clone(), side = this.handAt?.side === 1 ? -1 : 1, top = R.L_UpperArm.y, len = this.arm[0] + this.arm[1]; let bite = 0; if (I) { const t = this.itemT; if (this.item === 'marsh') bite = smooth(9.6, 10.4, t); else if (I.food && t > 1) bite = smooth(0.35, 0.8, Math.sin(t * 1.15)); }
    for (const a of this.arms) {
      const k = a.s, n = a.q, T = V(k * (R.L_UpperArm.x + (f ? 0.115 : 0.085)), top - len * 0.972, 0.035 + 0.03 * run), pole = V(k * 0.45, -0.2, -1); let twist = 0, bendZ = 0, grip = 0.3;
      T.z += -k * s * 0.2 * walk; T.y += Math.abs(s) * 0.03 * walk + run * 0.09; T.z += run * 0.06;
      if (sit) { T.set(k * 0.085, R.L_UpperLeg.y + 0.115, 0.3); pole.set(k * 0.8, -0.3, -0.6); grip = 0.2; }
      if (this.action === 'wave' && k < 0) { T.set(-0.33 + Math.sin(this.actionT * 11) * 0.075, top + 0.27, 0.13); pole.set(-1, -0.7, 0); twist = -1.35; grip = 0.02; }
      if (this.action === 'heart') { T.set(k * 0.1, R.C_Head.y + 0.3 + Math.sin(this.actionT * 5) * 0.008, 0.03); pole.set(k, 0.1, 0.1); grip = 0.3; bendZ = k * 1.15; }
      if (this.action === 'cheer') { T.set(k * (0.33 + Math.sin(this.actionT * 12) * 0.03), top + 0.36, 0.06); pole.set(k, -0.3, 0.1); twist = -1.2; grip = 0.02; }
      if (P) { const h = P.H[this.look.sex]; T.set(k * h[0], h[1] + k * P.dy, h[2] + k * 0.012); pole.set(k * P.pole[0], P.pole[1], P.pole[2]); twist = P.turn; bendZ = -k * P.wrist; grip = 0.14; }
      if (I && k === side) { T.set(k * I.hand[0], I.hand[1] + 0.06 - (f ? 0.07 : 0) + sk * 0.03, I.hand[2]); pole.set(k * 0.8, -1, -0.3); grip = this.item === 'cocoa' ? 0.75 : 0.9; twist = -0.1; if (this.item === 'soup' || this.item === 'orange') { twist = -1.4; grip = 0.35; } if (this.item === 'spark') { T.x += Math.sin(now * 1.7) * 0.05; T.y += Math.sin(now * 2.3) * 0.035; } if (bite) T.lerp(V(k * 0.055, R.C_Head.y - 0.02, this.item === 'marsh' ? 0.12 : 0.2), bite); } else if (I && this.item === 'soup' && this.handAt?.side !== k) { T.set(k * 0.1, 1.05 - (f ? 0.07 : 0), 0.3); pole.set(k * 0.8, -1, -0.3); twist = -1.4; grip = 0.35; }
      const held = this.handAt && this.handAt.side === k; if (held) { T.copy(this.handAt.p); T.y += f ? 0.055 : 0.07; this.root.worldToLocal(T); T.sub(this.body.position).applyQuaternion(IQ.copy(this.body.quaternion).invert()).divideScalar(SCALE); T.x -= k * 0.012; T.z += f ? 0.018 : -0.02; pole.set(k * 0.35, -0.3, -1); twist = f ? 1.5 : 0; grip = f ? 0.55 : 0.7; }
      if (a.at) a.at.lerp(T, Math.min(1, dt * 12)); else a.at = T.clone(); a.pole ? a.pole.lerp(pole, Math.min(1, dt * 9)) : a.pole = pole.clone(); a.twist = lerp(a.twist ?? twist, twist, Math.min(1, dt * 10)); a.grip = lerp(a.grip ?? grip, grip, Math.min(1, dt * 10)); a.bz = lerp(a.bz ?? 0, bendZ, Math.min(1, dt * 10));
      const base = chest.clone().multiply(M2.compose(B[n + '_Shoulder'].position, Q3.setFromEuler(E1.set(0, 0, k * 0.28 * smooth(top - 0.02, top + 0.4, a.at.y))), ONE)); B[n + '_Shoulder'].quaternion.copy(Q3); const m = this.limb(n + '_UpperArm', n + '_LowerArm', n + '_Hand', base, a.at, a.pole, this.arm); B[n + '_LowerArm'].quaternion.multiply(Q3.setFromAxisAngle(ONE_X, a.twist * 0.35)); B[n + '_Hand'].quaternion.setFromEuler(E1.set(a.twist * 0.65, 0, a.bz));
      if (Math.abs((a.done ?? -1) - a.grip) > 0.01) { a.done = a.grip; for (const fn of ['Index', 'Middle', 'Ring', 'Little']) for (const [j, w] of [[1, 1], [2, 1.25], [3, 0.8]]) rx(n + '_' + fn + j, 0, 0, -k * a.grip * w); rx(n + '_Thumb1', 0, k * -0.12, 0); rx(n + '_Thumb2', 0, k * a.grip * 0.25, 0); }
      if (this.prop && k === side) { this.prop.visible = !P; const palm = (this.item === 'cocoa' ? V(k * 0.075, -0.052, 0) : this.item === 'orange' ? V(k * 0.085, -0.04, 0) : this.item === 'soup' ? V(k * 0.05, -0.05, k * -0.09) : V(k * 0.075, -0.022, 0)).applyQuaternion(Q3.copy(m.pq).multiply(Q2.setFromAxisAngle(ONE_X, a.twist))); this.prop.position.copy(m.H).add(palm).multiplyScalar(SCALE).applyQuaternion(this.body.quaternion).add(this.body.position); this.prop.rotation.set((this.item === 'marsh' ? bite * -0.25 : -bite * 0.5) + this.body.rotation.x, 0, 0); const fd = this.prop.userData.food; if (fd) { fd.material.color.set('#fff6ea').lerp(TOAST, smooth(2, 9, this.itemT) * 0.85); fd.scale.setScalar(this.itemT > 11.6 ? Math.max(0.001, 1 - (this.itemT - 11.6) * 1.2) : 1); } }
    }
    if (this.item === 'spark' && this.prop) this.tip.set(0, 0.41, 0.06).applyEuler(this.prop.rotation).add(this.prop.position).applyMatrix4(this.root.matrixWorld);

    // look toward the other person when they are in front
    let yaw = 0, pitch = 0; if (this.lookAt) { const p = this.root.worldToLocal(this.lookAt.clone()), y = Math.atan2(p.x, p.z), dist = Math.hypot(p.x, p.z); if (Math.abs(y) < 2 && dist < 9) { yaw = clamp(y, -1, 1); pitch = clamp(-Math.atan2(p.y - this.size.top + 0.13 - this.body.position.y, Math.max(dist, 0.6)), -0.55, 0.4); } }
    if (P) { yaw = P.yaw; pitch = P.pitch; } if (act === 'lean' || act === 'leaned') yaw *= 0.4;
    const nod = act === 'lean' ? -q * 0.3 : act === 'leaned' ? -q * 0.14 : P ? P.nod : 0; this.nod = (this.nod || 0) + (nod - (this.nod || 0)) * ease; this.headYaw += (yaw - this.headYaw) * ease; this.headPitch += (pitch - this.headPitch) * ease;
    const roll = this.nod + s * 0.02 * walk + (this.action === 'heart' ? Math.sin(this.actionT * 5) * 0.08 : 0), hp = this.headPitch + Math.sin(now * 0.9) * 0.012; rx('C_Neck', hp * 0.35, this.headYaw * 0.35, roll * 0.4); rx('C_Head', hp * 0.65, this.headYaw * 0.65, roll * 0.6);

    if (now > this.nextBlink + 0.15) this.nextBlink = now + 1.8 + Math.random() * 3.6; const m = this.faceM.morphTargetInfluences, u = now - this.nextBlink, blink = u > 0 ? Math.sin(clamp(u / 0.15, 0, 1) * Math.PI) : 0, joy = P?.eyes || (now < this.smileUntil && ['cheer', 'heart'].includes(this.action)) ? 1 : 0;
    this.joy += (joy - this.joy) * Math.min(1, dt * 9); this.mood += ((now < this.smileUntil || P ? 1 : 0.35) - this.mood) * Math.min(1, dt * 7); const eat = bite && this.item !== 'spark' ? 0.4 * bite : 0; m[0] = Math.max(blink, this.joy); m[1] = this.mood * (this.joy > 0.5 ? 0.6 : 1); m[2] = 0; m[3] = eat;
  }
}
const ONE_X = V(1, 0, 0);
