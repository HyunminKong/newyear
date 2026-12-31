// Fireworks computed on the graphics card. The show is generated from a fixed seed, so both people see the same sky.
import * as THREE from '../vendor/three/three.module.js';

const K = 1.55, COLORS = ['#ff5a4d', '#ffb84a', '#ffe9b0', '#5fd0ff', '#7dffb0', '#ff86c0', '#b99bff', '#ffffff'];
const VERT = `attribute vec3 v; attribute vec2 r; uniform float t,life,size,grav,px,rise; uniform vec3 o,from; varying float a; varying float w;
void main(){ float tt = t - r.y*0.055; vec3 p; float s = size;
  if (t < 0.0) { tt -= r.x*2.4; float u = clamp(1.0 + tt/rise, 0.0, 1.0); p = vec3(mix(from.x,o.x,u) + sin(tt*9.0+o.x)*0.25*u, mix(from.y, o.y, 1.0-(1.0-u)*(1.0-u)), mix(from.z,o.z,u)); a = r.x < 0.12 ? 0.55*(1.0-r.x/0.12)*(1.0-r.y/4.0) : 0.0; w = 0.4; s *= 0.55; }
  else { tt = max(tt, 0.0); p = o + v*(1.0-exp(-${K}*tt))/${K}; p.y -= grav*tt*tt; float f = t/life; a = (1.0-smoothstep(0.45+0.4*r.x,0.75+0.25*r.x,f)) * pow(0.62, r.y); a *= 1.0 - 0.75*step(0.55,f)*step(0.5,fract(r.x*17.0+t*(5.0+r.x*6.0))); w = 0.75*exp(-t*5.0); s *= 1.0 - 0.45*f; }
  vec4 m = viewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*m; gl_PointSize = clamp(s*px/-m.z, 1.0, 64.0); }`;
const FRAG = `uniform vec3 c1,c2; varying float a; varying float w; void main(){ if (a < 0.01) discard; float d = length(gl_PointCoord-0.5)*2.0; float g = exp(-d*d*4.5); vec3 c = mix(c1, c2, 0.0); gl_FragColor = vec4(mix(c, vec3(1.0), clamp(w + pow(g,5.0)*0.35, 0.0, 1.0))*(0.95+w*0.6), a*g*0.95);
  #include <colorspace_fragment>
}`;
function prng(s) { return () => (s = (s * 48271) % 2147483647) / 2147483647; }

const written = new Map(); // working out the dots of a sentence takes a moment, so it is kept
export function textPoints(text, limit) { const k = text + limit; if (!written.has(k)) { if (written.size > 12) written.clear(); written.set(k, dots(text, limit)); } return written.get(k); }
function dots(text, limit) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), font = '700 90px "Hahmlet", "Noto Serif KR", serif'; g.font = font; const w = Math.ceil(g.measureText(text).width) + 20; c.width = Math.min(1400, w); c.height = 130; g.font = font; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, c.width / 2, 68, c.width - 10);
  const d = g.getImageData(0, 0, c.width, 130).data; let step = 3, out; do { out = []; for (let y = 0; y < 130; y += step) for (let x = (y / step) % 2 ? step / 2 | 0 : 0; x < c.width; x += step) if (d[(y * c.width + x) * 4 + 3] > 128) out.push([(x - c.width / 2) / 100, (65 - y) / 100]); step++; } while (out.length > limit); return out;
}

export function createFireworks(scene, onBurst) {
  const pool = [];
  function make(n) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('v', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('r', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, life: { value: 3 }, size: { value: 1 }, grav: { value: 0.6 }, px: { value: 600 }, rise: { value: 1.2 }, o: { value: new THREE.Vector3() }, from: { value: new THREE.Vector3() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() } } });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.visible = false; p.renderOrder = 5; scene.add(p); const s = { p, g, m, n, busy: false, popped: false }; pool.push(s); return s; }
  for (let i = 0; i < 12; i++) make(880);

  function launch({ kind = 'ball', x = 0, y = 26, z = -58, color = '#ffb84a', color2, seed = 1, scale = 1, text, late = 0, quiet = false, maxW = 1e9, top = 1e9, from = null, face = 0 }) {
    const big = kind === 'text', pts = big ? textPoints(text, 1500) : null; if (big) { if (!pts.length) return; scale = Math.min(scale, maxW / (10.5 * 2 * Math.max(...pts.map(p => p[0])))); y = Math.min(y, top - 10.5 * scale * Math.max(...pts.map(p => p[1]))); }
    const lag = big ? 1 : 4, count = big ? pts.length : 220, need = count * lag;
    let s = pool.find(q => !q.busy && q.n >= need && (big || q.n < 1000)); if (!s) { if (big) s = make(1500); else if (pool.length < 26) s = make(880); else return; }
    const R = prng(seed * 7919 + 13), V = s.g.attributes.v.array, A = s.g.attributes.r.array; let i = 0;
    for (let k = 0; k < count; k++) { let vx, vy, vz; const rr = R();
      if (big) { vx = pts[k][0] * 10.5 * scale * K; vy = pts[k][1] * 10.5 * scale * K; vz = (rr - 0.5) * 0.5; }
      else if (kind === 'heart') { const a = k / count * Math.PI * 2, q = (0.94 + rr * 0.08) * 0.92 * scale; vx = 16 * Math.sin(a) ** 3 * q; vy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * q; vz = (rr - 0.5) * 0.8; }
      else if (kind === 'star') { const a = k / count * 10, c = Math.floor(a), f = a - c, P = i => { const q = i % 2 ? 6.6 : 16.5, w = Math.PI / 2 + i * Math.PI / 5; return [Math.cos(w) * q, Math.sin(w) * q]; }, [ax, ay] = P(c), [bx, by] = P(c + 1), q = (0.96 + rr * 0.06) * scale; vx = (ax + (bx - ax) * f) * q; vy = (ay + (by - ay) * f) * q; vz = (rr - 0.5) * 0.8; }
      else { const u = R() * 2 - 1, a = R() * Math.PI * 2, c = Math.sqrt(1 - u * u); let sp = (kind === 'willow' ? 10 + rr * 3 : k % 3 === 0 ? 7 + rr : 14 + rr * 1.6) * scale; if (kind === 'ring') { vx = Math.cos(a) * 15 * scale; vz = Math.sin(a) * 15 * scale; vy = (Math.cos(a) * 0.55 + (rr - 0.5) * 0.08) * 15 * scale; } else { vx = c * Math.cos(a) * sp; vy = u * sp; vz = c * Math.sin(a) * sp; } }
      if (face) { const c = Math.cos(face), q = Math.sin(face), x0 = vx; vx = x0 * c + vz * q; vz = vz * c - x0 * q; } // turned towards whoever launched it
      for (let l = 0; l < lag; l++, i++) { V[3 * i] = vx; V[3 * i + 1] = vy; V[3 * i + 2] = vz; A[2 * i] = rr; A[2 * i + 1] = l; } }
    s.g.attributes.v.needsUpdate = s.g.attributes.r.needsUpdate = true; s.g.setDrawRange(0, need);
    const U = s.m.uniforms; U.o.value.set(x, y, z); from ? U.from.value.set(from.x, from.y, from.z) : U.from.value.set(x, -6, z); U.c1.value.set(color); U.c2.value.set(color2 || color); U.life.value = big ? 6.4 : kind === 'willow' ? 4.4 : kind === 'heart' || kind === 'star' ? 4 : 3; U.grav.value = big ? 0.1 : kind === 'willow' ? 1.25 : kind === 'heart' || kind === 'star' ? 0.2 : 0.55; U.size.value = (big ? 0.62 : kind === 'willow' ? 0.62 : 0.72) * Math.sqrt(scale); U.rise.value = 1.25; U.t.value = -1.25 + late;
    Object.assign(s, { busy: true, popped: false, color, x, y, z, scale, kind, quiet }); s.p.visible = true;
  }
  function update(dt, pixelH) { for (const s of pool) if (s.busy) { const U = s.m.uniforms; U.t.value += dt; U.px.value = pixelH; if (!s.popped && U.t.value >= 0) { s.popped = true; if (U.t.value < 1.2) onBurst(s); } if (U.t.value > U.life.value) { s.busy = false; s.p.visible = false; } } }

  // times are when the shell bursts, in seconds after midnight
  function show(year, names) {
    const R = prng(year * 31 + 7), list = [], col = () => COLORS[(R() * COLORS.length) | 0], place = () => ({ x: (R() - 0.5) * 78, y: 19 + R() * 19, z: -46 - R() * 26 });
    list.push({ at: 0, kind: 'text', text: String(year), x: 0, y: 43, z: -60, color: '#ffd27a', scale: 1.35 });
    for (const x of [-30, 30]) list.push({ at: 0.15, kind: 'willow', x, y: 24, z: -54, color: '#ffb84a', scale: 1.1 });
    for (let t = 1.6; t < 62; ) { const calm = (t > 11.5 && t < 17.5) || (t > 25 && t < 31.5), k = R(), at = place(); if (calm || t < 7) at.x = (at.x < 0 ? -1 : 1) * (25 + Math.abs(at.x) * 0.4), at.y = Math.min(at.y, 27); list.push({ at: t, kind: k < 0.6 ? 'ball' : k < 0.78 ? 'willow' : k < 0.92 ? 'ring' : 'heart', ...at, color: col(), scale: 0.75 + R() * 0.6 }); t += calm ? 1.4 : t > 54 ? 0.2 + R() * 0.2 : 0.4 + R() * 0.65; }
    list.push({ at: 8, kind: 'heart', x: 0, y: 38, z: -56, color: '#ff4f78', scale: 1.4 });
    if (names) list.push({ at: 12.5, kind: 'text', text: names, x: 0, y: 42, z: -60, color: '#ff9dbb', scale: 1.1 });
    list.push({ at: 26, kind: 'text', text: '새해 복 많이 받아', x: 0, y: 42, z: -62, color: '#ffc861', scale: 1.0 });
    for (let t = 66; t < 900; t += 3.2 + R() * 4.5) list.push({ at: t, kind: ['ball', 'willow', 'ring', 'heart'][(R() * 4) | 0], ...place(), color: col(), scale: 0.7 + R() * 0.5 });
    list.sort((a, b) => a.at - b.at); return list;
  }
  return { launch, update, show, COLORS };
}
