// The sky and light shared by every place, and the first place: a snowy hill above a small invented town.
import * as THREE from '../vendor/three/three.module.js';
import { matte, rimTint } from './avatar.js?v=910bf42c';
import { smooth, clamp } from './face.js?v=910bf42c';
import { buildSea, buildPeak, buildHome } from './places.js?v=910bf42c';

const TAU = Math.PI * 2;
const TOWER = { x: -7.6, z: -15 }, FIRE = { x: 0, z: 2.6 }, BENCH = { x: 0, z: 4.7 }, POND = { x: 9.6, z: 2.2, r: 4.4 }, EDGE = 19;
// Sunrise: the sun comes up through the gap between the mountains, straight across from the bench.
export const SUN_AZ = 0.052, RISE = 70; // radians right of the town, seconds from night to morning
const RAD = Math.PI / 180;
export const sunHeight = p => 14 * (p - 0.6); // degrees above the horizon: a steady climb, centre on the horizon at p = 0.6
export const sunDir = (p, out = new THREE.Vector3()) => { const el = sunHeight(p) * RAD, c = Math.cos(el); return out.set(Math.sin(SUN_AZ) * c, Math.sin(el), -Math.cos(SUN_AZ) * c); };
// How bright it really is for a height of the sun. Sky light: typical clear-sky lux on the ground, joined on a log scale the way eyes see it.
const LUX = [[-9, 0.15], [-6, 3.4], [-4, 25], [-2, 140], [0, 500], [2, 1500], [5, 4200], [10, 9500], [15, 15000]].map(([h, l]) => [h, Math.log(l)]);
function skyLight(h) { let i = 0; while (i < LUX.length - 2 && h > LUX[i + 1][0]) i++; const [a, u] = LUX[i], [b, v] = LUX[i + 1], at = x => u + (v - u) * clamp((x - a) / (b - a), 0, 1); return clamp((at(h) + 1.386) / (9.473 + 1.386), 0, 1); } // 0 = where our sunrise begins, 1 = morning
// Direct light: how much of the disc is over the horizon, times what survives the air it crosses (Kasten and Young), red more than blue.
const discPart = h => { const u = clamp(h / 2, -1, 1); return 0.5 + (u * Math.sqrt(1 - u * u) + Math.asin(u)) / Math.PI; };
function sunBeam(h, out) { const e = Math.max(h, 0), air = 1 / (Math.sin(e * RAD) + 0.50572 * (e + 6.07995) ** -1.6364); out.setRGB(Math.exp(-0.09 * air), Math.exp(-0.15 * air), Math.exp(-0.3 * air)); const l = 0.2126 * out.r + 0.7152 * out.g + 0.0722 * out.b; out.setRGB(1, Math.sqrt(out.g / out.r), Math.sqrt(out.b / out.r)); return discPart(h) * l ** 0.45; }
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export const PLACES = { hill: '언덕', sea: '바다', peak: '산', home: '우리 집' };
let ground = null; // the walkable height of the current place
export const groundH = (x, z) => ground(x, z);
export function hillH(x, z) {
  const r = Math.hypot(x, z), town = clamp(-z / Math.max(r, 0.01), -1, 1), far = smooth(17, 62, r);
  const slope = -5.2 * smooth(-0.05, 0.75, town) + 10 * smooth(0.25, -0.5, town);
  return far * slope + smooth(9, 24, r) * (Math.sin(x * 0.23 + 1) * Math.cos(z * 0.19) * 0.5) + 0.02 * Math.sin(x * 1.7) * Math.cos(z * 1.3);
}

// Joins simple shapes into one coloured geometry so a whole building is a single draw call.
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geo, color, x = 0, y = 0, z = 0, rot = null, scale = null) {
    const g = geo.index ? geo.toNonIndexed() : geo, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), new THREE.Vector3(...(scale || [1, 1, 1])));
    g.applyMatrix4(m); const c = new THREE.Color(color), n = g.attributes.position.count; this.p.push(...g.attributes.position.array); this.n.push(...g.attributes.normal.array); for (let i = 0; i < n; i++) this.c.push(c.r, c.g, c.b); return this;
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
export function gable(w, h, d) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g; }
function glowTexture() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), a = g.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, 'rgba(255,255,255,1)'); a.addColorStop(0.18, 'rgba(255,255,255,.55)'); a.addColorStop(0.5, 'rgba(255,255,255,.13)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }

// Soft cloud noise (r) and small ripples (g height, b and a slope) in one repeating picture, so the graphics card looks it up instead of working it out.
function noiseTexture() {
  const N = 256, d = new Uint8Array(N * N * 4), H = new Float32Array(N * N), rn = n => Array.from({ length: n * n }, rnd), f = t => t * t * (3 - 2 * t);
  const layer = (out, n, amp) => { const g = rn(n); for (let y = 0; y < N; y++) { const v = y / N * n, j = v | 0, b = f(v - j), j1 = (j + 1) % n; for (let x = 0; x < N; x++) { const u = x / N * n, i = u | 0, a = f(u - i), i1 = (i + 1) % n, p = g[j * n + i] + (g[j * n + i1] - g[j * n + i]) * a, q = g[j1 * n + i] + (g[j1 * n + i1] - g[j1 * n + i]) * a; out[y * N + x] += amp * (p + (q - p) * b); } } };
  const C = new Float32Array(N * N); [[8, 0.5], [16, 0.25], [32, 0.125], [64, 0.0625]].forEach(([n, a]) => layer(C, n, a)); [[12, 0.5], [26, 0.3], [52, 0.16]].forEach(([n, a]) => layer(H, n, a));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], dy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]; d.set([C[i] * 255, H[i] * 255, clamp(128 + dx * 900, 0, 255), clamp(128 + dy * 900, 0, 255)], i * 4); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function createWorld(scene) {
  const solid = matte('#ffffff', { vertexColors: true }), glowMap = glowTexture(), noise = { value: noiseTexture() }, colliders = [], far = new THREE.Group(), plaza = new THREE.Group(), common = new THREE.Group(); scene.add(far, plaza, common); let group = far; ground = hillH; // add() and glow() fill whichever group is current
  const add = (geo, mat = solid, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; group.add(m); return m; };
  const night = [], lampLights = []; // things that dim as the day comes
  const glow = (x, y, z, size, color, op = 0.7, fades = true) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.position.set(x, y, z); s.scale.setScalar(size); group.add(s); if (fades) night.push([s.material, op]); return s; };

  // ---- sky, moon, light
  scene.fog = new THREE.FogExp2('#222c55', 0.0105);
  const V3 = () => ({ value: new THREE.Color(0, 0, 0) });
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { flash: V3(), time: { value: 0 }, day: { value: 0 }, sunD: { value: new THREE.Vector3(0, -1, 0) }, glow: { value: 0 }, zen: V3(), mid: V3(), hor: V3(), anti: V3(), sunC: V3(), cLit: V3(), cDark: V3(), townK: { value: 1 }, milky: { value: 0 }, nz: noise },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 flash,sunD,zen,mid,hor,anti,sunC,cLit,cDark; uniform float time,day,glow,townK,milky; uniform sampler2D nz;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float fbm(vec2 p){ return textureLod(nz, p*0.125, 0.0).r; }
      void main(){ vec3 n = normalize(d); float y = n.y; if (y < -0.06) { gl_FragColor = vec4(mix(vec3(0.030,0.040,0.10), mix(anti,hor,0.5), day),1.0); return; } /* below the horizon there is always ground or water in front */ vec3 c = mix(vec3(0.022,0.036,0.115), vec3(0.004,0.008,0.036), smoothstep(0.02,0.6,y));
        float town = smoothstep(-0.1,1.0,-n.z); c += vec3(0.21,0.085,0.075) * exp(-max(y,0.0)*9.5) * (0.18+0.82*town) * townK; c = mix(c, vec3(0.030,0.040,0.10), smoothstep(0.0,-0.12,y));
        if (milky > 0.0 && day < 0.7) { float b = dot(n, normalize(vec3(0.55,0.62,0.35))); float w = exp(-b*b*16.0); float f = fbm(n.xz*4.0+n.y*3.0); c += milky*(1.0-day)*w*smoothstep(0.3,0.8,f)*mix(vec3(0.05,0.06,0.13),vec3(0.13,0.09,0.12),f)*smoothstep(0.02,0.3,y); vec3 g2 = floor(n*260.0); float s2 = h(g2); c += milky*(1.0-day)*step(0.992-w*0.006,s2)*smoothstep(0.4,0.0,length(fract(n*260.0)-0.5))*0.5*smoothstep(0.03,0.2,y); }
        vec3 g = floor(n*150.0); float s = h(g); vec3 q = fract(n*150.0)-0.5; float star = step(0.9965,s) * smoothstep(0.42,0.0,length(q)) * smoothstep(0.04,0.35,y) * (1.0-smoothstep(0.1,0.65,day)); c += star * (0.55+0.45*sin(time*(1.0+s*3.0)+s*900.0)) * vec3(0.85,0.92,1.0);
        if (day > 0.001) {
          float m = max(dot(n,sunD),0.0), side = 0.5+0.5*dot(normalize(n.xz+1e-5), normalize(sunD.xz)), Y = max(y,0.0);
          vec3 k = mix(anti, hor, side*side); k = mix(k, mid, smoothstep(0.0,0.24,Y)); k = mix(k, zen, smoothstep(0.14,0.72,Y));
          k += sunC * glow * (pow(m,7.0)*0.16 + pow(m,50.0)*0.24 + pow(m,420.0)*0.5);
          vec2 u = vec2(atan(n.x,-n.z)*2.6 + time*0.0035, Y*13.0); float a = fbm(u), a2 = fbm(u - vec2(0.0,0.42)), band = smoothstep(0.015,0.10,Y)*(1.0-smoothstep(0.36,0.62,Y)), cl = smoothstep(0.46,0.72,a)*band;
          vec3 cc = mix(cDark, cLit, clamp((a-a2)*3.2+0.35 + 0.35*pow(m,5.0),0.0,1.0)); k = mix(k, cc, cl*0.82);
          k = mix(k, vec3(1.0,0.93,0.74), min(1.0,glow*1.6)*smoothstep(0.99925,0.99955,m));
          c = mix(c, k, day);
        }
        c += flash * (0.10 + 0.35*exp(-abs(y-0.22)*4.0)) * (0.35+0.65*town);
        gl_FragColor = vec4(c,1.0);
        #include <colorspace_fragment>
      }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 24), skyMat); sky.frustumCulled = false; sky.renderOrder = 10; /* after everything solid, so hidden sky costs nothing */ scene.add(sky);
  const moonDir = new THREE.Vector3(0.55, 0.62, 0.42).normalize();
  const mt = document.createElement('canvas'); mt.width = mt.height = 128; { const g = mt.getContext('2d'); g.fillStyle = '#f7f0df'; g.beginPath(); g.arc(64, 64, 44, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(46, 52, 40, 0, 7); g.fill(); }
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mt), fog: false, depthWrite: false })); moon.position.set(-150, 150, -250); moon.scale.setScalar(26); scene.add(moon); const mg = glow(-150, 150, -251, 110, '#b9c8ff', 0.3); mg.renderOrder = -5;
  const hemi = new THREE.HemisphereLight('#8199dd', '#57608e', 0.95); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#b4c7ff', 1.15); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.03; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 }); scene.add(sun, sun.target);
  const flashLight = new THREE.HemisphereLight('#ffffff', '#ffffff', 0); scene.add(flashLight);
  const flashDir = new THREE.DirectionalLight('#ffffff', 0); flashDir.position.set(0, 18, -30); scene.add(flashDir);

  // ---- snow ground
  const size = 260, seg = 116, gg = new THREE.PlaneGeometry(size, size, seg, seg); gg.rotateX(-Math.PI / 2); const gp = gg.attributes.position;
  for (let i = 0; i < gp.count; i++) { let x = gp.getX(i), z = gp.getZ(i); const k = 0.25 + 0.75 * Math.pow(Math.max(Math.abs(x), Math.abs(z)) / (size / 2), 1.2); x *= k; z *= k; const pd = Math.hypot(x - POND.x, z - POND.z); gp.setXYZ(i, x, groundH(x, z) - 0.35 * smooth(POND.r + 0.1, POND.r - 0.6, pd) + 0.12 * Math.exp(-((pd - POND.r - 0.5) ** 2) / 0.25), z); }
  gg.computeVertexNormals();
  const snow = new THREE.MeshLambertMaterial({ color: '#dbe4f7' });
  snow.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\nfloat hh(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*45758.5453); }')
      .replace('#include <opaque_fragment>', `vec2 cell = floor(vWp.xz*42.0); float a = hh(cell); vec2 f = fract(vWp.xz*42.0)-0.5; float near = smoothstep(16.0,3.0,length(vViewPosition)); outgoingLight += vec3(0.8,0.9,1.0) * step(0.985,a) * smoothstep(0.35,0.0,length(f)) * near * pow(abs(sin(a*900.0 + cameraPosition.x*2.1 + cameraPosition.z*1.7 + cameraPosition.y)),6.0);\n#include <opaque_fragment>`); };
  add(gg, snow, 0, 0, 0, false);
  const ice = add(new THREE.CircleGeometry(POND.r, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7fa3c9', roughness: 0.16, metalness: 0.25 }), POND.x, 0.0, POND.z, false); ice.position.y = 0.015;
  const scratch = new Kit(); for (let i = 0; i < 16; i++) { const a = rnd() * TAU, r = rnd() * 3, l = 0.5 + rnd() * 1.6; scratch.add(box(l, 0.002, 0.012), '#dcebfb', POND.x + Math.cos(a) * r, 0.02, POND.z + Math.sin(a) * r, [0, rnd() * 3, 0]); } add(scratch.geometry(), solid, 0, 0, 0, false);

  // ---- clock tower
  const T = new Kit(), brick = '#8a5148', brick2 = '#7a453f', stone = '#cfc4b6', slate = '#3b4a66', white = '#eef3ff';
  T.add(box(3.6, 0.5, 3.6), stone, 0, 0.2, 0).add(box(2.7, 6, 2.7), brick, 0, 3.2, 0).add(box(3.0, 0.24, 3.0), stone, 0, 2.6, 0).add(box(3.1, 0.3, 3.1), stone, 0, 6.2, 0).add(box(2.9, 2.9, 2.9), brick2, 0, 7.75, 0).add(box(3.4, 0.28, 3.4), stone, 0, 9.3, 0);
  for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) T.add(box(0.36, 5.9, 0.36), stone, x * 1.08, 3.2, z * 1.08).add(cyl(0.12, 0.14, 1.5, 8), stone, x, 10.1, z);
  T.add(cyl(0.02, 2.55, 3.1, 4), slate, 0, 12.35, 0, [0, Math.PI / 4, 0]).add(cyl(0.02, 1.7, 1.55, 4), white, 0, 13.15, 0, [0, Math.PI / 4, 0]).add(box(3.2, 0.12, 3.2), white, 0, 9.48, 0).add(box(3.7, 0.14, 3.7), white, 0, 0.5, 0).add(cyl(0.34, 0.5, 0.62, 16), '#c99a4b', 0, 10.2, 0).add(new THREE.SphereGeometry(0.34, 16, 8), '#c99a4b', 0, 10.5, 0).add(new THREE.SphereGeometry(0.12, 10, 8), '#e8c06a', 0, 14, 0).add(box(1.1, 1.9, 0.12), '#4c342c', 0, 1.4, 1.36).add(box(1.4, 0.18, 0.3), stone, 0, 2.42, 1.45);
  add(T.geometry(), solid, TOWER.x, 0, TOWER.z); colliders.push([TOWER.x, TOWER.z, 2.5]);
  const dial = document.createElement('canvas'); dial.width = dial.height = 512; { const g = dial.getContext('2d'); g.translate(256, 256); g.fillStyle = '#ffe9bd'; g.beginPath(); g.arc(0, 0, 250, 0, 7); g.fill(); g.strokeStyle = '#3a2a26'; g.lineWidth = 14; g.beginPath(); g.arc(0, 0, 243, 0, 7); g.stroke(); g.fillStyle = '#3a2a26';
    for (let i = 0; i < 60; i++) { g.save(); g.rotate(i / 60 * TAU); g.fillRect(i % 5 ? -1.5 : -5, -226, i % 5 ? 3 : 10, i % 5 ? 12 : 24); g.restore(); }
    g.font = '600 50px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => { const a = i / 12 * TAU; g.save(); g.rotate(a); g.translate(0, -170); if (i > 3 && i < 9) g.rotate(Math.PI); g.fillText(n, 0, 0); g.restore(); }); }
  const dialTex = new THREE.CanvasTexture(dial); dialTex.colorSpace = THREE.SRGBColorSpace; dialTex.anisotropy = 8; const dialMat = new THREE.MeshBasicMaterial({ map: dialTex, fog: false }), hands = [];
  for (let i = 0; i < 4; i++) { const f = new THREE.Group(); f.position.set(TOWER.x, 7.75, TOWER.z); f.rotation.y = i * Math.PI / 2; const d = new THREE.Mesh(new THREE.CircleGeometry(1.22, 40), dialMat); d.position.z = 1.47; f.add(d);
    const ink = new THREE.MeshBasicMaterial({ color: '#2b1d1a' }), h = new THREE.Mesh(box(0.1, 0.68, 0.02).translate(0, 0.27, 0), ink), m = new THREE.Mesh(box(0.065, 1.02, 0.02).translate(0, 0.42, 0), ink); h.position.z = 1.49; m.position.z = 1.51; f.add(h, m); hands.push([h, m]); group.add(f); }
  const dialGlow = glow(TOWER.x, 7.75, TOWER.z + 1.7, 5.2, '#ffc774', 0.3);

  // ---- cabins with lit windows
  const pane = new THREE.MeshBasicMaterial({ color: '#ffcb7d' });
  const cabin = (x, z, rot, wall, roof, w = 4.4, d = 3.8) => { const k = new Kit(), g = new THREE.Group(), win = new Kit(); g.position.set(x, groundH(x, z) - 0.05, z); g.rotation.y = rot;
    k.add(box(w, 2.5, d), wall, 0, 1.25, 0).add(gable(w, 1.7, d - 0.02), wall, 0, 2.5, 0);
    const ang = Math.atan2(1.7, w / 2), len = Math.hypot(1.7, w / 2) + 0.5; for (const s of [-1, 1]) k.add(box(len, 0.14, d + 0.9), roof, s * (w / 4 + 0.13), 3.28, 0, [0, 0, -s * ang]).add(box(len - 0.12, 0.2, d + 0.98), white, s * (w / 4 + 0.16), 3.42, 0, [0, 0, -s * ang]);
    k.add(box(0.6, 1.6, 0.6), '#7a5a50', -w * 0.27, 4.1, -0.5).add(box(0.7, 0.14, 0.7), white, -w * 0.27, 4.95, -0.5).add(box(0.95, 1.8, 0.1), '#5a372d', 0.05, 0.9, d / 2 + 0.03).add(box(1.4, 0.16, 0.7), '#6c5448', 0.05, 0.06, d / 2 + 0.4);
    for (const wx of [-w * 0.32, w * 0.33]) { k.add(box(1.02, 1.02, 0.08), '#efe5d6', wx, 1.45, d / 2 + 0.02).add(box(0.06, 0.86, 0.06), '#efe5d6', wx, 1.45, d / 2 + 0.08).add(box(0.86, 0.06, 0.06), '#efe5d6', wx, 1.45, d / 2 + 0.08).add(box(1.12, 0.1, 0.24), white, wx, 0.93, d / 2 + 0.1); win.add(box(0.84, 0.84, 0.04), '#fff', wx, 1.45, d / 2 + 0.05); }
    win.add(cyl(0.34, 0.34, 0.04, 20), '#fff', 0, 3.05, d / 2 + 0.02, [Math.PI / 2, 0, 0]);
    const m = new THREE.Mesh(k.geometry(), solid); m.castShadow = m.receiveShadow = true; g.add(m, new THREE.Mesh(win.geometry(), pane)); const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: '#ffb45e', opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); night.push([gl.material, 0.32]); gl.position.set(0, 1.4, d / 2 + 0.7); gl.scale.set(6.5, 4, 1); g.add(gl); group.add(g); colliders.push([x, z, w * 0.62]); };
  function aframe(x, z, rot) { // our house: the glass front glows, and the door really opens
    const k = new Kit(), g = new THREE.Group(), W = 2.7, H = 5, D = 5, a = Math.atan2(H, W), L = Math.hypot(W, H) + 0.35; g.position.set(x, hillH(x, z) - 0.05, z); g.rotation.y = rot;
    for (const s of [-1, 1]) k.add(box(L, 0.16, D + 0.5), '#5b3b30', s * W / 2, H / 2, 0, [0, 0, -s * a]).add(box(L - 0.25, 0.2, D + 0.58), white, s * (W / 2 + 0.12), H / 2 + 0.07, 0, [0, 0, -s * a]);
    k.add(box(W * 2 + 0.3, 0.16, D + 1.6), '#7b5a45', 0, 0.08, 0.6).add(box(0.12, H - 0.5, 0.12), '#5b3b30', 0, H / 2, D / 2).add(box(3.3, 0.12, 0.12), '#5b3b30', 0, 2.12, D / 2).add(box(1.16, 2.02, 0.14), '#5b3b30', 0, 1.1, D / 2 + 0.03).add(box(0.96, 1.86, 0.1), '#a63a34', 0, 1.08, D / 2 + 0.1).add(new THREE.SphereGeometry(0.05, 8, 6), '#e8c06a', 0.36, 1.05, D / 2 + 0.18).add(new THREE.TorusGeometry(0.2, 0.06, 8, 18), '#3d6b4c', 0, 1.5, D / 2 + 0.18).add(box(0.6, 1.5, 0.6), '#7a5a50', 1.15, 4.1, -1);
    const sh = new THREE.Shape(); sh.moveTo(-W + 0.2, 0.18); sh.lineTo(W - 0.2, 0.18); sh.lineTo(0, H - 0.35); sh.closePath(); const m = new THREE.Mesh(k.geometry(), solid); m.castShadow = m.receiveShadow = true; const gl = new THREE.Mesh(new THREE.ShapeGeometry(sh), pane); gl.position.z = D / 2 - 0.02; g.add(m, gl);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: '#ffb45e', opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); night.push([s.material, 0.42]); s.position.set(0, 1.9, D / 2 + 0.9); s.scale.set(8, 7, 1); g.add(s); group.add(g); colliders.push([x, z, 2.75]);
  }
  cabin(-13.4, -6.2, 0.95, '#a9604f', '#4a3a40'); aframe(12.8, -8.6, -0.8); cabin(-15.6, 5.4, 1.75, '#c08a55', '#54403a', 4, 3.6);

  // ---- pines
  const pine = new Kit(); pine.add(cyl(0.13, 0.18, 0.8, 7), '#4b372f', 0, 0.35, 0); [[1.35, 1.7, 1.3], [1.08, 1.5, 2.25], [0.74, 1.35, 3.1]].forEach(([r, h, y], i) => { pine.add(new THREE.ConeGeometry(r, h, 9), ['#25493f', '#2a5347', '#315d4f'][i], 0, y, 0, [0, i, 0]); pine.add(new THREE.ConeGeometry(r * 0.72, h * 0.6, 9), '#dfe9fb', 0.02, y + h * 0.23, 0.02, [0.03, i + 0.3, 0]); });
  const spots = []; for (let i = 0; i < 1500 && spots.length < 190; i++) { const a = rnd() * TAU, r = 19.5 + rnd() ** 1.5 * 52, x = Math.sin(a) * r, z = Math.cos(a) * r; if (z < -8 && Math.abs(x) < 9 - z * 0.42) continue; if (colliders.some(c => Math.hypot(c[0] - x, c[1] - z) < c[2] + 1.6) || spots.some(s => Math.hypot(s[0] - x, s[1] - z) < 1.8)) continue; spots.push([x, z, 0.9 + rnd() * 1.1]); }
  const forest = new THREE.InstancedMesh(pine.geometry(), solid, spots.length), o3 = new THREE.Object3D(); spots.forEach(([x, z, s], i) => { o3.position.set(x, groundH(x, z) - 0.1, z); o3.rotation.y = rnd() * 6; o3.scale.set(s, s * (0.9 + rnd() * 0.35), s); o3.updateMatrix(); forest.setMatrixAt(i, o3.matrix); }); forest.frustumCulled = false; group.add(forest);

  // ---- town and mountains
  const roofs = [], hb = new Kit(); hb.add(box(1, 1, 1), '#2b3558', 0, 0.5, 0).add(gable(1.15, 0.5, 1.1), '#c4d1ee', 0, 1, 0);
  for (let i = 0; i < 150; i++) { const z = -52 - rnd() * 95, x = (rnd() - 0.5) * (60 - z * 0.8), s = 2.4 + rnd() * 3, h = 2.2 + rnd() * 4.5; roofs.push([x, z, s, Math.abs(x - 2 + z * SUN_AZ) < 11 ? Math.min(h, 2.3) : h, rnd() * 3]); } // low roofs where the sun comes up
  const town = new THREE.InstancedMesh(hb.geometry(), solid, roofs.length), lp = [], lc = []; const tones = [new THREE.Color('#ffca7a'), new THREE.Color('#ffdca8'), new THREE.Color('#ff9d5c'), new THREE.Color('#bcd4ff')];
  roofs.forEach(([x, z, s, h, r], i) => { const y = groundH(x, z) - 0.2; o3.position.set(x, y, z); o3.rotation.y = r; o3.scale.set(s, h, s); o3.updateMatrix(); town.setMatrixAt(i, o3.matrix); for (let k = 0; k < 7; k++) { lp.push(x + (rnd() - 0.5) * s, y + 0.6 + rnd() * h * 0.8, z + s * 0.62); const c = tones[rnd() < 0.08 ? 3 : (rnd() * 3) | 0]; lc.push(c.r, c.g, c.b); } }); group.add(town);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3)); const tlMat = new THREE.PointsMaterial({ size: 1.5, map: glowMap, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), tl = new THREE.Points(lg, tlMat); tl.frustumCulled = false; group.add(tl);
  const ridges = [];
  for (const [R, base, amp, col] of [[215, -10, 34, '#111a3b'], [175, -16, 22, '#18234c']]) { const p = [], idx = []; for (let i = 0; i <= 160; i++) { const a = i / 160 * TAU, h = base + amp * (0.5 + 0.28 * Math.sin(a * 7 + R) + 0.16 * Math.sin(a * 17 + 2) + 0.09 * Math.sin(a * 41)); p.push(Math.sin(a) * R, -40, Math.cos(a) * R, Math.sin(a) * R, h, Math.cos(a) * R); if (i < 160) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, fog: false })); m.frustumCulled = false; group.add(m); ridges.push(m.material); }

  group = plaza;
  // ---- plaza: bench, campfire, lamps, string lights, big tree, snowman
  const P = new Kit(), wood = '#8d6242';
  for (let i = 0; i < 3; i++) P.add(box(1.9, 0.045, 0.13), wood, BENCH.x, 0.345, BENCH.z - 0.15 + i * 0.15).add(box(1.9, 0.11, 0.04), wood, BENCH.x, 0.5 + i * 0.15, BENCH.z + 0.26 + i * 0.03, [0.18, 0, 0]);
  for (const s of [-0.8, 0.8]) P.add(box(0.07, 0.34, 0.42), '#2f3548', BENCH.x + s, 0.17, BENCH.z).add(box(0.07, 0.62, 0.06), '#2f3548', BENCH.x + s, 0.6, BENCH.z + 0.3, [0.18, 0, 0]);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; P.add(new THREE.DodecahedronGeometry(0.13 + rnd() * 0.05), '#6d7183', FIRE.x + Math.cos(a) * 0.52, 0.06, FIRE.z + Math.sin(a) * 0.52, [rnd() * 3, rnd() * 3, 0]); }
  for (let i = 0; i < 4; i++) P.add(cyl(0.055, 0.065, 0.72, 8), '#5b3d2c', FIRE.x, 0.14 + i * 0.02, FIRE.z, [Math.PI / 2 - 0.32, i / 4 * Math.PI, 0]);
  const S = [4.9, -2.6]; P.add(new THREE.SphereGeometry(0.52, 20, 16), white, S[0], 0.42, S[1]).add(new THREE.SphereGeometry(0.38, 20, 16), white, S[0], 1.08, S[1]).add(new THREE.SphereGeometry(0.27, 20, 16), white, S[0], 1.58, S[1]).add(new THREE.ConeGeometry(0.045, 0.28, 8), '#e08040', S[0] - 0.24, 1.58, S[1] + 0.26, [0.95, 0, 0.75]).add(cyl(0.22, 0.22, 0.26, 16), '#2a2f42', S[0], 1.94, S[1]).add(cyl(0.36, 0.36, 0.03, 18), '#2a2f42', S[0], 1.81, S[1]).add(new THREE.TorusGeometry(0.27, 0.06, 8, 20), '#b5392f', S[0], 1.35, S[1], [Math.PI / 2, 0, 0]);
  for (const e of [[-0.2, 1.67, 0.13], [-0.07, 1.67, 0.25]]) P.add(new THREE.SphereGeometry(0.03, 8, 6), '#1c2030', S[0] + e[0], e[1], S[1] + e[2]); P.add(cyl(0.014, 0.02, 0.7, 5), '#4b372f', S[0] - 0.55, 1.25, S[1], [0, 0, 1.0]).add(cyl(0.014, 0.02, 0.7, 5), '#4b372f', S[0] + 0.55, 1.25, S[1], [0, 0, -1.0]);
  colliders.push([S[0], S[1], 0.62], [FIRE.x, FIRE.z, 0.72], [BENCH.x - 0.55, BENCH.z + 0.1, 0.42], [BENCH.x, BENCH.z + 0.1, 0.42], [BENCH.x + 0.55, BENCH.z + 0.1, 0.42]);
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffd691' }), posts = [[-5.4, 3.6], [5.0, 5.6], [-4.4, -6.4], [4.4, -6.4]], bulbs = [];
  posts.forEach(([x, z], i) => { P.add(cyl(0.05, 0.075, 3.1, 8), '#2b3146', x, 1.55, z).add(cyl(0.16, 0.2, 0.16, 10), '#2b3146', x, 0.08, z).add(cyl(0.05, 0.24, 0.2, 6), '#2b3146', x, 3.5, z).add(cyl(0.03, 0.2, 0.08, 6), white, x, 3.62, z); const b = add(cyl(0.15, 0.1, 0.32, 6), lampMat, x, 3.26, z, false); b.receiveShadow = false; glow(x, 3.26, z, 2.6, '#ffb765', 0.55); colliders.push([x, z, 0.22]); if (i < 2) { const l = new THREE.PointLight('#ffb468', 13, 11, 1.8); l.position.set(x, 3.0, z); group.add(l); lampLights.push([l, 13]); } });
  const wire = []; const span = (a, b, sag) => { for (let i = 0; i < 26; i++) { const p = t => [a[0] + (b[0] - a[0]) * t, 3.25 - sag * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t], q = p(i / 26); wire.push(...q, ...p((i + 1) / 26)); if (i % 2 === 1) bulbs.push([q[0], q[1] - 0.06, q[2], bulbs.length]); } };
  span(posts[0], posts[2], 0.5); span(posts[2], posts[3], 0.45); span(posts[3], posts[1], 0.55); span(posts[0], posts[1], 0.5);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); group.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#1a2036' })));
  const tree = [-7.6, -2.4]; const bt = new THREE.Mesh(pine.geometry(), solid); bt.position.set(tree[0], -0.05, tree[1]); bt.scale.set(1.35, 1.35, 1.35); bt.castShadow = bt.receiveShadow = true; group.add(bt); colliders.push([tree[0], tree[1], 1.25]);
  for (let i = 0; i < 64; i++) { const t = i / 64, a = t * TAU * 5.5, y = 1.05 + t * 3.9, r = 1.85 * (1 - t) ** 0.85 + 0.06; bulbs.push([tree[0] + Math.cos(a) * r, y, tree[1] + Math.sin(a) * r, i]); }
  const treeBulbs = bulbs.splice(-64), star = add(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: '#ffe3a0' }), tree[0], 5.35, tree[1], false); star.receiveShadow = false; glow(tree[0], 5.35, tree[1], 2.2, '#ffcf7a', 0.6);
  add(P.geometry());
  const tc = ['#ffc870', '#ff7b62', '#ffe6b8', '#8fc7ff'].map(c => new THREE.Color(c)), bulbMat = new THREE.PointsMaterial({ size: 0.42, map: glowMap, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), core = new THREE.PointsMaterial({ size: 0.1, vertexColors: true, map: glowMap, transparent: true, depthWrite: false, fog: false });
  // Little lights along any list of points; used by every place.
  function lights(list, pick, mat = bulbMat) { const g = new THREE.BufferGeometry(), c = []; list.forEach((b, i) => { const q = pick(i); c.push(q.r, q.g, q.b); }); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(b => b.slice(0, 3)), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); group.add(new THREE.Points(g, mat), new THREE.Points(g, core)); return g; }
  lights(bulbs, i => tc[i % 5 === 0 ? 2 : 0]); const treeMat = bulbMat.clone(), treeGeo = lights(treeBulbs, i => tc[i % 4], treeMat); let treeMode = 0;
  function setTree(v) { treeMode = v; const a = treeGeo.attributes.color, mono = ['#ff8fae', '#ffd9e4'].map(c => new THREE.Color(c)); for (let i = 0; i < a.count; i++) { const c = v === 1 ? mono[i % 2] : v === 2 ? tc[i % 2 ? 0 : 2] : tc[i % 4]; a.setXYZ(i, c.r, c.g, c.b); } a.needsUpdate = true; }

  // ---- fire
  const fires = [];
  function campfire(x, z, y = 0, size = 1, spread = 1) { // flames, glow and light; set(0) puts it out
    const L = new THREE.PointLight('#ff9448', 16, 12, 1.7); L.position.set(x, y + 0.8, z); group.add(L); const G = glow(x, y + 0.5, z, 3.4 * size, '#ff8a3c', 0.5, false), home = group;
    const N = 26, fa = new Float32Array(N * 4), fc = new Float32Array(N * 3); for (let i = 0; i < N; i++) { fa.set([i / N, rnd() * TAU, rnd() * 0.2 * spread, 0.8 + rnd() * 0.5], i * 4); const c = new THREE.Color(i % 3 ? '#ff7a2c' : '#ffc45a'); fc.set([c.r, c.g, c.b], i * 3); }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); fg.setAttribute('q', new THREE.BufferAttribute(fa, 4)); fg.setAttribute('c', new THREE.BufferAttribute(fc, 3));
    const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 1 }, px: { value: 600 }, s: { value: size }, map: { value: glowMap } }, vertexShader: 'attribute vec4 q; attribute vec3 c; uniform float t,px,s; varying vec3 vc; varying float a; void main(){ float u = fract(t*q.w + q.x*3.0), r = q.z*(1.0-u); vec4 m = modelViewMatrix * vec4(cos(q.y+t)*r + sin(t*3.0+q.y)*0.05*u, 0.12*s + u*0.85*s, sin(q.y+t)*r, 1.0); vc = c; a = 0.75*sin(3.14159*min(1.0, u*1.15+0.12)); gl_Position = projectionMatrix*m; gl_PointSize = s*(0.52*pow(1.0-u,0.8)+0.03)*px/-m.z; }', fragmentShader: 'uniform sampler2D map; uniform float k; varying vec3 vc; varying float a; void main(){ gl_FragColor = vec4(vc, texture2D(map, gl_PointCoord).a*a*k);\n#include <colorspace_fragment>\n}' });
    const flames = new THREE.Points(fg, fm); flames.position.set(x, y, z); flames.frustumCulled = false; group.add(flames);
    const f = { x, z, on: 1, k: 1, seen: () => home.visible, set(v) { f.on = v ? 1 : 0; }, update(dt, now, px) { if (!home.visible) return; f.k += (f.on - f.k) * Math.min(1, dt * 2.5); const fl = (0.82 + 0.1 * Math.sin(now * 9.1 + x) + 0.08 * Math.sin(now * 23.7)) * f.k; L.intensity = (6 + 11 * lampK) * fl; G.material.opacity = 0.42 * fl; fm.uniforms.t.value = now; fm.uniforms.k.value = f.k; fm.uniforms.px.value = px; flames.visible = f.k > 0.02; } };
    fires.push(f); return f;
  }
  const hillFire = campfire(FIRE.x, FIRE.z);
  // snowman's dressing-up box
  const shades = new Kit().add(cyl(0.085, 0.085, 0.03, 16), '#14161f', S[0] - 0.03 - 0.12, 1.66, S[1] + 0.25, [Math.PI / 2, 0, -0.45]).add(cyl(0.085, 0.085, 0.03, 16), '#14161f', S[0] + 0.1, 1.66, S[1] + 0.26, [Math.PI / 2, 0, 0.3]).add(box(0.12, 0.02, 0.02), '#14161f', S[0] - 0.03, 1.67, S[1] + 0.28), heartS = new THREE.Shape(); heartS.moveTo(0, -0.16); heartS.bezierCurveTo(-0.3, 0.06, -0.12, 0.22, 0, 0.08); heartS.bezierCurveTo(0.12, 0.22, 0.3, 0.06, 0, -0.16);
  const wear = [add(shades.geometry()), add(new THREE.ExtrudeGeometry(heartS, { depth: 0.04, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: '#e63f57', roughness: 0.6 }), S[0], 1.1, S[1] + 0.355)]; wear.forEach(w => { w.visible = false; });

  group = common;
  // ---- falling snow, wrapped around the camera
  const SN = 750, sp = new Float32Array(SN * 3), sr = new Float32Array(SN); for (let i = 0; i < SN; i++) { sp[3 * i] = rnd() * 26; sp[3 * i + 1] = rnd() * 14; sp[3 * i + 2] = rnd() * 26; sr[i] = rnd(); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('r', new THREE.BufferAttribute(sr, 1));
  const snowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() }, k: { value: 600 }, o: { value: 0.8 }, inn: { value: 0 } }, vertexShader: `attribute float r; uniform float t,k,inn; uniform vec3 c; varying float a; void main(){ vec3 p = position; p.y -= t*(0.55+r*0.5); p.x += sin(t*0.6+r*40.0)*0.5 + t*0.18; p.z += cos(t*0.5+r*70.0)*0.4; vec3 b = vec3(26.0,14.0,26.0); p = mod(p - c + b*0.5, b) - b*0.5 + c; vec4 m = viewMatrix*vec4(p,1.0); a = smoothstep(0.4,1.6,-m.z)*smoothstep(13.0,8.0,-m.z); if (inn > 0.5 && p.z > -3.95) a = 0.0; gl_Position = projectionMatrix*m; gl_PointSize = (0.028+r*0.03)*k/-m.z; }`, fragmentShader: 'varying float a; uniform float o; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(0.93,0.96,1.0, a*o*smoothstep(0.5,0.12,d)); }' });
  const flakes = new THREE.Points(sg, snowMat); flakes.frustumCulled = false; scene.add(flakes);

  // ---- sunrise: mist in the valley, birds, and everything that changes colour with the light
  const mistTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); for (let i = 0; i < 46; i++) { const x = 128 + (rnd() - 0.5) * 170, y = 72 + (rnd() - 0.5) * 34, r = 16 + rnd() * 30, b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, 'rgba(255,255,255,.2)'); b.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = b; g.fillRect(x - r, y - r, 2 * r, 2 * r); } return new THREE.CanvasTexture(c); })();
  group = far;
  const mist = Array.from({ length: 16 }, (_, i) => { const z = -48 - i * 7, x = (rnd() - 0.5) * (70 - z * 0.7), m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0, depthWrite: false, fog: false })); m.position.set(x, groundH(x, z) + 2.4, z); m.scale.set(44 + rnd() * 30, 9 + rnd() * 5, 1); m.visible = false; m.userData = { x, v: 0.15 + rnd() * 0.2, o: 0.4 + rnd() * 0.3 }; group.add(m); return m; });
  const bloom = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: '#ffc27a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false })); bloom.scale.setScalar(150); bloom.renderOrder = 8; bloom.visible = false; scene.add(bloom);
  const BN = 9, birdPos = new Float32Array(BN * 12), birdGeo = new THREE.BufferGeometry(); birdGeo.setAttribute('position', new THREE.BufferAttribute(birdPos, 3)); birdGeo.setIndex(Array.from({ length: BN }, (_, i) => [0, 1, 2, 0, 3, 1].map(k => k + i * 4)).flat()); const birds = new THREE.Mesh(birdGeo, new THREE.MeshBasicMaterial({ color: '#3a2b3f', side: THREE.DoubleSide, fog: false })); birds.frustumCulled = false; birds.visible = false; group = common; group.add(birds);
  function flock(t) { // a loose V crossing in front of the sun
    const x0 = -46 + t * 4.2, y0 = 20 + Math.sin(t * 0.3) * 1.2; for (let i = 0; i < BN; i++) { const s = i % 2 ? 1 : -1, k = Math.ceil(i / 2), x = x0 - k * 2.3, y = y0 + s * k * 0.55 + Math.sin(t * 0.9 + i) * 0.25, z = -118 + s * k * 1.9, f = Math.sin(t * 7 + i * 1.3) * 0.75, w = 1.25; birdPos.set([x + 0.75, y, z, x - 0.55, y, z, x - 0.1, y + f * w, z - w, x - 0.1, y + f * w, z + w], i * 12); } birdGeo.attributes.position.needsUpdate = true; }
  const tones2 = { // night, blue hour, glow, sun on the horizon, morning
    at: [0, 0.2, 0.42, 0.62, 1], day: [0, 0.75, 1, 1, 1], glow: [0, 0.05, 0.45, 1, 0.55],
    zen: ['#070a1c', '#141c45', '#34407f', '#5272b4', '#5f9ddc'], mid: ['#101736', '#2f3a78', '#a06a9c', '#e79a92', '#a9d0ec'], hor: ['#43283a', '#6d5684', '#ff8a5c', '#ffb45e', '#ffe3b0'], anti: ['#1a2044', '#3a4478', '#8676ac', '#c79fb4', '#c4dcee'],
    sunC: ['#000000', '#ff8a4a', '#ff8a3c', '#ffb050', '#ffd68e'], cLit: ['#20264a', '#54508a', '#ff7f6b', '#ffc58a', '#fff3df'], cDark: ['#141a38', '#2c3266', '#7c5088', '#b56f86', '#c3cfe4'],
    fog: ['#222c55', '#39457c', '#8a6b98', '#dfa08c', '#d9dfe9'], far: ['#111a3b', '#28305f', '#6a4f82', '#a8748c', '#9db0d2'], nearR: ['#18234c', '#232c5c', '#4b3f72', '#7c5878', '#7389b6'], mist: ['#2a3260', '#4a5288', '#c08aa6', '#ffc79c', '#ffffff'],
    hemi: ['#8199dd', '#8f9fe0', '#b39ad6', '#e0b0b6', '#cfe2ff'], hemi2: ['#57608e', '#5d6596', '#7c6a98', '#a98a98', '#c9cbd8'], hemiI: [0.95, 0.9, 1.15, 1.45, 1.75], sunL: ['#b4c7ff', '#8fa0e0', '#ff9a62', '#ffa860', '#ffe0b4'], sunI: [1.15, 0.25, 0.35, 2.7, 3.3], rim: ['#9eadcf', '#9eadcf', '#e8a08c', '#ffc27e', '#ffe2b4'], rimI: [1, 1, 1.35, 1.75, 1.0], lamp: [1, 1, 0.8, 0.45, 0.06], snowO: [0.8, 0.75, 0.6, 0.45, 0.3], mistO: [0, 0.3, 0.8, 1, 0.7], pane: ['#ffcb7d', '#ffcb7d', '#ffbd72', '#e8a978', '#8fa3bd'], bulb: ['#ffd691', '#ffd691', '#ffd08a', '#f3cf9c', '#cfd4dc'],
  };
  for (const k in tones2) if (typeof tones2[k][0] === 'string') tones2[k] = tones2[k].map(c => new THREE.Color(c));
  const nightRim = rimTint.value.clone(), T2 = tones2, sunV = new THREE.Vector3(), lightV = new THREE.Vector3(0, 1, 0); let dawnP = -1, lastDawn = 0, lampK = 1;
  const TONES = [[-8.4, 0], [-5.5, 0.2], [-2.2, 0.42], [0.4, 0.62], [12, 1]], glowC = new THREE.Color(), beamC = new THREE.Color(), GROUND = 0.6; // which colours belong to which height; how light the ground is at night
  function setDawn(raw) { // 0 = night, 0.6 = the sun on the horizon, 1.6 = morning. Colours are painted, brightness is worked out from the sun.
    if (raw === dawnP) return; dawnP = lastDawn = raw; const h = sunHeight(raw); let t = 0; while (t < 3 && h > TONES[t + 1][0]) t++; const p = raw === 0 ? 0 : TONES[t][1] + (TONES[t + 1][1] - TONES[t][1]) * clamp((h - TONES[t][0]) / (TONES[t + 1][0] - TONES[t][0]), 0, 1);
    let i = 0; while (i < 3 && p > T2.at[i + 1]) i++; const f = clamp((p - T2.at[i]) / (T2.at[i + 1] - T2.at[i]), 0, 1);
    const n = k => T2[k][i] + (T2[k][i + 1] - T2[k][i]) * f, c = (k, out) => out.copy(T2[k][i]).lerp(T2[k][i + 1], f), U = skyMat.uniforms;
    for (const k of ['zen', 'mid', 'hor', 'anti', 'sunC', 'cLit', 'cDark']) c(k, U[k].value); U.day.value = n('day'); U.glow.value = n('glow') * (0.35 + 0.65 * discPart(h + 0.6)); sunDir(raw, sunV); U.sunD.value.copy(sunV);
    c('fog', scene.fog.color); scene.fog.density = 0.0105 - 0.004 * smooth(0.5, 1, p); c('far', ridges[0].color); c('nearR', ridges[1].color); c('hemi', hemi.color); c('hemi2', hemi.groundColor);
    const moonlight = 1.15 * (1 - smooth(-8.4, -4.8, h)), direct = 4.2 * sunBeam(h, beamC), arch = 0.4 * smooth(-4.8, -1.2, h) * (1 - discPart(h)); // the moon fades, the horizon glows, then the beam itself
    if (h < -4.8 || raw === 0) { lightV.copy(moonDir); sun.color.copy(T2.sunL[0]); sun.intensity = moonlight; } else { lightV.copy(sunV); lightV.y = Math.max(0.09, lightV.y); lightV.normalize(); sun.intensity = direct + arch; sun.color.copy(beamC).lerp(c('hor', glowC), arch / Math.max(1e-4, direct + arch)); }
    const lightness = GROUND * (1 + 2.3 * skyLight(h) ** 3.4); hemi.intensity = Math.max(0.4, (lightness - sun.intensity * lum(sun.color) * lightV.y) / lum(hemi.color)); // open ground gets exactly the brightness worked out above
    if (raw === 0) rimTint.value.copy(nightRim); else c('rim', rimTint.value).multiplyScalar(n('rimI') * 0.72); lampK = n('lamp'); for (const [m, o] of night) m.opacity = o * lampK; for (const [l, v] of lampLights) l.intensity = v * lampK; c('pane', pane.color); c('bulb', lampMat.color); tlMat.opacity = lampK; moon.material.opacity = 1 - smooth(0.1, 0.4, p); snowMat.uniforms.o.value = n('snowO');
    dialMat.color.set('#ffffff').multiplyScalar(1 - 0.12 * smooth(0.6, 1, p)); prints.material.opacity = 0.42 - 0.12 * p; const mo = n('mistO'); c('mist', mistC); for (const m of mist) { m.visible = raw > 0; m.material.opacity = mo * m.userData.o; m.material.color.copy(mistC); }
    const E = here.env || {}; scene.fog.density *= E.fog ?? 1; sun.intensity *= E.sun ?? 1; hemi.intensity *= E.hemi ?? 1; skyMat.uniforms.townK.value = E.town ?? 1; skyMat.uniforms.milky.value = E.milky ?? 0; here.dawn?.(p, { hemi, sun, rimTint, lampK, smooth });
    bloom.visible = h > -2; bloom.material.opacity = 0.5 * discPart(h) * (1 - 0.6 * smooth(0.75, 1, p)) * (here.env?.bloom ?? 1); birds.visible = p > 0.5;
  }
  const mistC = new THREE.Color();

  // ---- footprints
  const FP = 90, prints = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 12).rotateX(-Math.PI / 2).scale(0.8, 1, 1.5), new THREE.MeshBasicMaterial({ color: '#5d6fa6', transparent: true, opacity: 0.42, depthWrite: false }), FP); prints.frustumCulled = false; let pi = 0; o3.scale.setScalar(0); o3.updateMatrix(); for (let i = 0; i < FP; i++) prints.setMatrixAt(i, o3.matrix); group.add(prints);
  function footprint(x, z, r) { if (!here.prints || onIce(x, z)) return; o3.position.set(x, groundH(x, z) + 0.012, z); o3.rotation.set(0, r, 0); o3.scale.setScalar(1); o3.updateMatrix(); prints.setMatrixAt(pi = (pi + 1) % FP, o3.matrix); prints.instanceMatrix.needsUpdate = true; }

  // ---- wish lanterns
  const lanterns = [], lathe = (() => { // paper body and lid in one shape; the lid takes its colour from the top edge of the paper
    const a = new THREE.CylinderGeometry(0.3, 0.22, 0.62, 16, 1, true).rotateY(Math.PI / 2).toNonIndexed(), b = new THREE.SphereGeometry(0.3, 16, 6, 0, TAU, 0, Math.PI / 2).scale(1, 0.4, 1).translate(0, 0.31, 0).toNonIndexed(), u = b.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.09, 0.985);
    const g = new THREE.BufferGeometry(); for (const k of ['position', 'uv']) { const A = a.attributes[k], B = b.attributes[k], o = new Float32Array(A.array.length + B.array.length); o.set(A.array); o.set(B.array, A.array.length); g.setAttribute(k, new THREE.BufferAttribute(o, A.itemSize)); } return g; })();
  function paper(text) { const c = document.createElement('canvas'); c.width = 1024; c.height = 320; const g = c.getContext('2d'), a = g.createLinearGradient(0, 0, 0, 320); a.addColorStop(0, '#e2662a'); a.addColorStop(0.55, '#ff9d45'); a.addColorStop(1, '#ffe08e'); g.fillStyle = a; g.fillRect(0, 0, 1024, 320); g.fillStyle = 'rgba(140,50,16,.35)'; for (let i = 0; i < 6; i++) g.fillRect(i * 171, 0, 3, 320);
    if (text) { g.fillStyle = '#4a1a0c'; g.textAlign = 'center'; g.textBaseline = 'middle'; const lines = []; g.font = '40px "Gowun Dodum", sans-serif'; let l = ''; for (const ch of text) { if (g.measureText(l + ch).width > 236) { lines.push(l); l = ch; } else l += ch; } if (l) lines.push(l); for (const cx of [256, 768]) lines.slice(0, 5).forEach((s, i, A) => g.fillText(s.trim(), cx, 160 + (i - (Math.min(5, A.length) - 1) / 2) * 48)); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  let blank = null;
  function lantern(x, z, text, y = 1.7, life = 110) {
    if (lanterns.length > 60) { const k = lanterns.findIndex(l => !l.text); drop(k < 0 ? 0 : k); }
    const g = new THREE.Group(), tex = text ? paper(text) : (blank ||= paper('')), m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, fog: false }); const b = new THREE.Mesh(lathe, m), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: '#ff9a4c', opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.scale.setScalar(2.4); g.add(b, s); group.add(g);
    lanterns.push({ g, m, s, tex, text, x, z, y: Math.max(groundH(x, z), here.water ?? here.base ?? -1e9) + y, t: 0, life, w: rnd() * 6 });
  }
  function drop(i) { const l = lanterns.splice(i, 1)[0]; if (!l) return; group.remove(l.g); if (l.text) l.tex.dispose(); l.m.dispose(); l.s.material.dispose(); }

  function onIce(x, z) { return here === built.hill && Math.hypot(x - POND.x, z - POND.z) < POND.r - 0.15; }
  const push = (list, p) => { for (const [x, z, r] of list) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = r + 0.2; if (d < m && d > 1e-4) { p.x = x + dx / d * m; p.z = z + dz / d * m; } } };
  function collide(p, old = p) { push(here.colliders, p); here.limit(p, old); } // keeps a walker out of things and inside the place

  const flashC = new THREE.Color(0, 0, 0);
  function flash(color, power) { flashC.lerp(new THREE.Color(color), 0.7); flashLight.intensity = Math.min(0.85, flashLight.intensity + power * 0.42); }

  function update(dt, now, clockMs, focus, camera, pixelH) {
    sky.position.copy(camera.position); skyMat.uniforms.time.value = now;
    const e = Math.exp(-dt * 2.6); flashLight.intensity *= e; flashLight.color.copy(flashC); flashLight.groundColor.copy(flashC).multiplyScalar(0.6); flashDir.color.copy(flashC); flashDir.intensity = flashLight.intensity * 1.3; skyMat.uniforms.flash.value.copy(flashC).multiplyScalar(flashLight.intensity * 0.2);
    sun.target.position.set(focus.x, 0, focus.z); sun.position.copy(sun.target.position).addScaledVector(lightV, 24);
    if (dawnP > 0) { bloom.position.copy(camera.position).addScaledVector(sunV, 330); for (const m of mist) m.position.x = m.userData.x + Math.sin(now * 0.05 * m.userData.v * 4 + m.userData.x) * 6; if (birds.visible) flock((now * 1 + 4) % 34); }
    const d = new Date(clockMs + 9 * 3600e3), mi = d.getUTCMinutes() + d.getUTCSeconds() / 60, ho = d.getUTCHours() % 12 + mi / 60; for (const [h, m] of hands) { h.rotation.z = -ho / 12 * TAU; m.rotation.z = -mi / 60 * TAU; }
    for (const f of fires) f.update(dt, now, pixelH);
    bulbMat.size = 0.42 + 0.05 * Math.sin(now * 2); star.rotation.y = now; dialGlow.material.opacity = (0.28 + 0.03 * Math.sin(now * 1.3)) * lampK; bulbMat.opacity = 0.25 + 0.75 * lampK; treeMat.size = treeMode === 2 ? 0.3 + 0.32 * Math.max(0, Math.sin(now * 4)) : bulbMat.size; treeMat.opacity = bulbMat.opacity; here.update?.(dt, now, { camera, focus, lampK });
    snowMat.uniforms.t.value = now; snowMat.uniforms.c.value.copy(camera.position); snowMat.uniforms.k.value = pixelH; snowMat.uniforms.inn.value = here.inside ? 1 : 0;
    for (let i = lanterns.length - 1; i >= 0; i--) { const l = lanterns[i]; l.t += dt; if (l.t > l.life) { drop(i); continue; } const up = l.t < 2.2 ? 0.12 * l.t * l.t : 0.58 + (l.t - 2.2) * 0.52; l.g.position.set(l.x + Math.sin(l.t * 0.35 + l.w) * 0.25 * Math.min(1, l.t / 4), l.y + up, l.z - Math.max(0, l.t - 2) * 0.24); l.g.rotation.y = l.text ? Math.sin(l.t * 0.3) * 0.35 : l.t * 0.12 + l.w; l.g.rotation.z = Math.sin(l.t * 0.8 + l.w) * 0.05; const a = Math.min(1, l.t * 1.5, (l.life - l.t) / 8); l.m.opacity = a; l.s.material.opacity = 0.42 * a * (0.9 + 0.1 * Math.sin(now * 7 + l.w)); }
  }

  // ---- places
  const HOUSE = { x: 12.8, z: -8.6, r: -0.8 }, door = { x: HOUSE.x + Math.sin(HOUSE.r) * 3.5, z: HOUSE.z + Math.cos(HOUSE.r) * 3.5 };
  const kit = { scene, solid, glowMap, noise, night, lampLights, add, glow, lights, campfire, rnd, tones: tc, sky: skyMat.uniforms, mistC, moonDir: moon.position.clone().normalize(), pane, lampMat, ridges, forestGeo: pine.geometry(), into(g) { scene.add(g); group = g; }, done() { group = common; }, push, hillH };
  const built = { hill: { name: '눈 내리는 언덕', groups: [far, plaza], ground: hillH, uneven: true, colliders, prints: true, step: 'snow', start: { x: 0, z: 7.2 }, doors: { home: { ...door, r: HOUSE.r } }, env: {},
    limit(p) { const d = Math.hypot(p.x, p.z); if (d > EDGE) { p.x *= EDGE / d; p.z *= EDGE / d; } },
    seats: [-0.31, 0.31].map(o => ({ x: BENCH.x + o, z: BENCH.z - 0.06, r: Math.PI, b: 0 })),
    things: [
      { id: 'hill.bench', kind: 'seat', b: 0, x: 0, z: 4.5, y: 1.05, r: 1.7, text: '벤치에 앉기' },
      { id: 'hill.fire', kind: 'item', item: 'marsh', x: FIRE.x, z: FIRE.z, y: 1.0, r: 1.75, text: '마시멜로 굽기' },
      { id: 'hill.snowman', kind: 'cycle', n: 4, x: S[0], z: S[1], y: 2.25, r: 1.7, text: '눈사람 꾸미기', set(v) { wear[0].visible = v === 1 || v === 3; wear[1].visible = v >= 2; } },
      { id: 'hill.tree', kind: 'cycle', n: 3, x: tree[0], z: tree[1], y: 1.7, r: 2.5, text: '트리 불빛 바꾸기', set: setTree },
      { id: 'hill.bell', kind: 'event', x: TOWER.x, z: TOWER.z + 1.6, y: 2.1, r: 2.9, text: '종 울리기' },
      { id: 'hill.door', kind: 'door', to: 'home', x: HOUSE.x + Math.sin(HOUSE.r) * 2.7, z: HOUSE.z + Math.cos(HOUSE.r) * 2.7, y: 2.4, r: 2.1, text: '우리 집에 들어가기' },
    ] } };
  let here = built.hill;
  function setPlace(k) {
    if (!built[k]) { built[k] = { sea: buildSea, peak: buildPeak, home: buildHome }[k](kit); if (k === 'home') built[k].groups.push(far); for (const [id, v] of saved) built[k].things.find(t => t.id === id)?.set?.(v, true); if (k === 'home' && shot) built[k].picture(shot); }
    for (const p of Object.values(built)) for (const g of p.groups) g.visible = false; here = built[k]; for (const g of here.groups) g.visible = true; ground = here.ground;
    while (lanterns.length) drop(0); o3.scale.setScalar(0); o3.updateMatrix(); for (let i = 0; i < FP; i++) prints.setMatrixAt(i, o3.matrix); prints.instanceMatrix.needsUpdate = true; dawnP = -1; setDawn(lastDawn);
  }
  // Something was used: remember it for places that are not built yet, and show it if it is.
  let shot = null; const saved = new Map(); function use(id, v, keep = true) { if (keep) saved.set(id, v); const t = built[id.split('.')[0]]?.things.find(q => q.id === id); t?.set?.(v, false); return t; }

  setDawn(0);
  return { get place() { return here; }, setPlace, use, saved, fireNear(x, z) { let m = 0; for (const f of fires) if (f.seen()) m = Math.max(m, f.k * clamp(1.15 - Math.hypot(f.x - x, f.z - z) / 6, 0, 1)); return m; }, value: (id, d) => saved.has(id) ? saved.get(id) : d, picture(img) { shot = img; built.home?.picture(img); }, fires, refresh() { dawnP = -1; setDawn(lastDawn); }, update, setDawn, collide, onIce, footprint, lantern, flash, setShadows(v) { sun.castShadow = v; }, sun };
}
