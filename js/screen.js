// The song that is projected onto the sky so that one line of it begins exactly at midnight.
// The player lies under the 3D picture, and a soft-edged window in the picture lets it show, so trees, people and fireworks pass in front of it.
import * as THREE from '../vendor/three/three.module.js';
const VIDEO = 'rGRC_Nf8fww', LINE = 23.0 /* seconds into the video where the line starts */, END = 296, LW = 640, LH = 360, HOST = 'https://www.youtube-nocookie.com';
export const SONG_START = -LINE;

export class SkyScreen {
  constructor(scene, { onReady, onAsk }) {
    Object.assign(this, { onReady, onAsk, state: 'none', st: -1, k: 0, vol: 72, sound: true, silent: false, running: false, comp: 0.16, lead: 0.16, errs: [], fixes: 0, fixAt: 0, tries: 0, cur: 0, ads: 0, adAt: -1e9, muted: false });
    this.el = document.getElementById('song'); const g = this.g = new THREE.Group(); g.visible = false; scene.add(g);
    // the window: what is already drawn fades out by h, and the video underneath fades in by the same amount
    this.holeM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { k: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float k; varying vec2 v; void main(){ vec2 p = abs(v-0.5)*2.0*vec2(1.7778,1.0), b = vec2(1.7778,1.0)-0.13; float d = length(max(p-b,0.0)); gl_FragColor = vec4(0.0,0.0,0.0,k*0.95*(1.0-smoothstep(0.02,0.13,d))); }' });
    this.hole = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.holeM); this.hole.renderOrder = -1; this.hole.frustumCulled = false; g.add(this.hole);
    // the beam from the projector, and the light around the picture
    const bg = this.beamG = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3)); bg.setAttribute('e', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1]), 1));
    this.beamM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'attribute float e; varying float v; void main(){ v = e; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float k,t; varying float v; void main(){ float a = 0.03 + 0.20*exp(-v*26.0) + 0.05*exp(-v*5.0); gl_FragColor = vec4(0.80,0.86,1.0,a*k*(0.93+0.07*sin(t*17.0)*sin(t*5.3))); }' });
    this.beam = new THREE.Mesh(bg, this.beamM); this.beam.frustumCulled = false; this.beam.renderOrder = -2; g.add(this.beam);
    this.haloM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'uniform float k; varying vec2 v; void main(){ vec2 p = abs(v-0.5)*2.0; float d = length(max(p-vec2(0.70,0.62),0.0)/vec2(0.30,0.38)); gl_FragColor = vec4(0.62,0.66,0.95,k*0.17*pow(max(0.0,1.0-d),2.0)); }' });
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.6), this.haloM); this.halo.renderOrder = -3; this.halo.frustumCulled = false; g.add(this.halo);
    const box = this.box = new THREE.Group(), dark = new THREE.MeshLambertMaterial({ color: '#2b2f42' }), pale = new THREE.MeshLambertMaterial({ color: '#d9dbe6' }), add = (geo, mat, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; box.add(m); return m; };
    const leg = new THREE.CylinderGeometry(0.012, 0.012, 0.46, 6); add(leg, dark, 0.09, 0.21, 0.06, 0.28, 0.32); add(leg, dark, -0.09, 0.21, 0.06, 0.28, -0.32); add(leg, dark, 0, 0.21, -0.09, -0.36, 0);
    const head = this.head = new THREE.Group(); head.position.y = 0.5; box.add(head); const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.15, 0.27), pale), rim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 16), dark), lens = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false })); body.castShadow = true; rim.rotation.x = Math.PI / 2; rim.position.set(0.07, 0, 0.15); lens.position.set(0.07, 0, 0.182); head.add(body, rim, lens); g.add(box);
    this.cam = new THREE.PerspectiveCamera(); this.M = new THREE.Matrix4(); this.V = [0, 1, 2, 3].map(() => new THREE.Vector3());
    addEventListener('message', e => { if (!this.frame || e.source !== this.frame.contentWindow || e.origin !== HOST) return; let d; try { d = JSON.parse(e.data); } catch { return; } this.heard(d); });
  }
  get ready() { return this.state === 'ready'; }
  get on() { return this.ready && this.running && this.k > 0.05; }

  // ---------- the player
  load() { if (this.frame) return; this.state = 'loading'; const f = this.frame = document.createElement('iframe'); f.width = LW; f.height = LH; f.title = '자정에 하늘에 비추는 노래'; f.allow = 'autoplay; encrypted-media'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.tabIndex = -1;
    f.src = `${HOST}/embed/${VIDEO}?enablejsapi=1&playsinline=1&controls=0&rel=0&fs=0&disablekb=1&iv_load_policy=3&origin=${encodeURIComponent(location.origin)}`; this.el.append(f); this.hello = setInterval(() => this.post({ event: 'listening' }), 300); }
  post(m) { this.frame?.contentWindow?.postMessage(JSON.stringify({ ...m, id: 1, channel: 'widget' }), HOST); }
  say(func, ...args) { this.post({ event: 'command', func, args }); }
  heard(d) {
    clearInterval(this.hello); const now = performance.now(), i = d.info && typeof d.info === 'object' ? d.info : {};
    if (d.event === 'onError' || d.info?.videoData?.errorCode) { if (this.state !== 'ready') this.state = 'failed'; return; }
    if ((d.event === 'onReady' || d.event === 'initialDelivery') && this.state === 'loading') { this.state = 'probe'; this.say('addEventListener', 'onError'); this.say('addEventListener', 'onAutoplayBlocked'); this.probe(1); }
    if (d.event === 'onAutoplayBlocked' && this.state === 'probe') this.ask();
    if (i.playerState !== undefined) this.st = i.playerState; if (i.muted !== undefined) this.muted = i.muted;
    // an advert comes first: its time runs on although the video itself is not playing
    if (i.currentTime !== undefined) { const step = i.currentTime - this.cur; this.ads = this.st !== 1 && this.st !== 2 && step > 0.03 && step < 1 ? this.ads + 1 : this.st === 1 ? 0 : this.ads; if (this.ads > 2) { this.adAt = now; if (this.state === 'probe') this.advert(); } }
    if (this.state === 'ask' && this.st === 2 && this.askAt && now - this.askAt > 600) { this.askAt = now; this.say('unMute'); this.say('playVideo'); } // the tap stopped a silent video: go on with sound
    if (i.currentTime !== undefined) { this.cur = i.currentTime; this.curAt = now;
      if (this.st === 1 && i.currentTime > 0.02) { if (this.state === 'probe' && !this.settling) this.probed(now); else if ((this.state === 'ask' && i.currentTime > 1.2 && !this.muted) || this.state === 'advert') this.prepared(); }
      if (this.running && this.st === 1 && this.clock) { this.errs.push(i.currentTime - (this.clock() + LINE)); if (this.errs.length > 5) this.errs.shift(); } }
  }
  probe(n) { this.pass = n; this.settling = false; this.t0 = performance.now(); this.say('setVolume', 1); this.say('unMute'); this.say('playVideo'); clearTimeout(this.wait); this.wait = setTimeout(() => { if (this.state === 'probe') this.ask(); }, 8000); } // almost silent: is it allowed to play with sound here?
  probed(now) { this.settling = true; clearTimeout(this.wait); if (this.pass === 2) this.lead = this.comp = Math.min(0.6, Math.max(0.02, (now - this.t0) / 1000 - this.cur)); this.say('pauseVideo'); this.say('seekTo', 0, true); if (this.pass === 1 && this.clock && this.clock() < SONG_START - 4) setTimeout(() => this.probe(2), 700); else this.prepared(); }
  get late() { const s = this.clock(); return s > SONG_START - 2 && s < 60; } // too close to midnight to cover the screen
  ask(asked) { if (this.state === 'ask') return; clearTimeout(this.wait); if (this.late && !asked) return this.skip(); this.state = 'ask'; this.askAt = performance.now(); this.say('setVolume', this.vol); this.onAsk('tap'); }
  advert() { clearTimeout(this.wait); this.state = 'advert'; if (!this.late) { this.say('setVolume', 30); this.onAsk('advert'); } }
  hush() { if (this.state === 'advert') { this.say('setVolume', 1); this.onAsk(false); } else this.skip(); } // the button on the card
  wake() { this.silent = false; this.tries = 0; this.setSound(true); this.say('setVolume', this.vol); this.say('playVideo'); clearTimeout(this.wait); this.wait = setTimeout(() => { if (this.running && (this.st === 2 || this.st < 0 || this.muted)) this.ask(true); }, 1500); }
  prepared() { const asked = this.state === 'ask' || this.state === 'advert'; this.state = 'ready'; if (this.clock && this.clock() < SONG_START) { this.say('pauseVideo'); this.say('seekTo', 0, true); } this.say('setVolume', this.vol); if (asked) this.onAsk(false); this.onReady(asked); }
  skip() { this.silent = true; this.onAsk('quiet'); this.state = 'ready'; this.say('mute'); this.say('pauseVideo'); this.say('seekTo', 0, true); this.onAsk(false); }
  setSound(v) { this.sound = v; if (this.ready && !this.silent) this.say(v ? 'unMute' : 'mute'); }
  play(s) { const v = s + LINE; this.running = true; this.errs = []; this.fixes = 0; this.fixAt = performance.now(); if (v > 0.5) this.say('seekTo', v + this.comp, true); this.say('setVolume', this.vol); this.say(this.sound && !this.silent ? 'unMute' : 'mute'); this.say('playVideo'); this.kick = performance.now(); }
  // Keeps the video at the moment it should be at; the last seconds before midnight are left alone unless it is far off.
  tick(s) {
    if (this.late && this.askAt !== 0 && performance.now() - (this.askAt || 0) > 9000 && document.body.classList.contains('asking')) this.state === 'advert' ? this.hush() : this.skip();
    if (!this.ready) return; const v = s + LINE, now = performance.now(); if (v >= END || v < -this.lead - 0.02) { if (this.running) { this.running = false; this.say('pauseVideo'); } return; }
    if (!this.running) return this.play(s);
    if (this.st !== 1 && this.st !== 3 && now - this.adAt > 1500 && now - this.kick > 1800) { this.kick = now; if (++this.tries > 2 && !this.silent && this.sound) { this.silent = true; this.say('mute'); this.onAsk('quiet'); } this.say('seekTo', v + this.comp, true); this.say('playVideo'); this.errs = []; this.fixAt = now; return; }
    if (this.errs.length < 4 || now - this.fixAt < 900) return; const e = [...this.errs].sort((a, b) => a - b)[this.errs.length >> 1]; this.err = e; this.tries = 0;
    if (this.k < 0.99 && !this.quiet) { this.quiet = true; this.say('unloadModule', 'captions'); }
    if (Math.abs(e) > (s < -4 ? 0.09 : 0.5) && this.fixes < 9) { if (this.fixes) this.comp = Math.min(1.5, Math.max(0, this.comp - e)); this.fixes++; this.errs = []; this.fixAt = now; this.say('seekTo', v + this.comp, true); }
  }

  // ---------- where it hangs: seen from the place where the two look up at the sky together, beside or above the names in the fireworks
  hang(c, from, to, W, H, fov, ground, top, narrow, inside) { const D = inside ? 2.7 : 60; this.holeM.depthTest = this.haloM.depthTest = !inside; // at home it lands on the slope of the ceiling
    const q = this.cam; q.fov = fov; q.aspect = W / H; q.updateProjectionMatrix(); q.position.copy(from); q.lookAt(to); q.updateMatrixWorld();
    const w = narrow ? Math.min(0.47 * W, 330) : Math.min(0.25 * W, (H * 0.34) * 16 / 9), h = w * 9 / 16, x = narrow ? W / 2 : W * 0.935 - w / 2, y = top + h / 2;
    const p = this.hole.position.set(x / W * 2 - 1, 1 - y / H * 2, 0.5).unproject(q).sub(from).normalize(), f = q.getWorldDirection(this.V[0]), depth = D * p.dot(f); this.eye = from.clone(); p.multiplyScalar(D).add(from); const size = w / H * 2 * depth * Math.tan(fov * Math.PI / 360);
    this.hole.quaternion.copy(q.quaternion); this.hole.scale.set(size, size * 9 / 16, 1); this.hole.updateMatrixWorld(); this.halo.position.copy(p); this.halo.quaternion.copy(q.quaternion); this.halo.scale.copy(this.hole.scale);
    const bx = c.x + (narrow ? 1.0 : 2.0), bz = c.z - (narrow ? 1.5 : 1.0); this.box.position.set(bx, ground(bx, bz), bz); this.box.updateMatrixWorld(); this.head.lookAt(p); const o = new THREE.Vector3(0.07, 0, 0.19).applyMatrix4((this.head.updateMatrixWorld(), this.head.matrixWorld));
    const C = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([a, b], i) => this.V[i].set(a * 0.97, b * 0.97, 0).applyMatrix4(this.hole.matrixWorld)), P = this.beamG.attributes.position; for (let i = 0; i < 4; i++) { P.setXYZ(i * 3, o.x, o.y, o.z); P.setXYZ(i * 3 + 1, C[i].x, C[i].y, C[i].z); P.setXYZ(i * 3 + 2, C[(i + 1) % 4].x, C[(i + 1) % 4].y, C[(i + 1) % 4].z); } P.needsUpdate = true;
  }
  // How high something at depth z may reach without covering the picture.
  under(z) { const e = this.eye, b = new THREE.Vector3(0, -0.5, 0).applyMatrix4(this.hole.matrixWorld); return e.y + (b.y - e.y) * (z - e.z) / (b.z - e.z) - 1.2; }
  // Lays the player under the window: the same projection the window gets, written as a CSS matrix. Call after the camera has moved.
  draw(dt, now, camera, W, H, hide, faces) {
    const want = this.ready && this.running && this.st >= 1 && this.st !== 2 && !this.moving && this.clock() + LINE < END - 1.6; this.k = Math.min(1, Math.max(0, this.k + (want ? dt / 0.9 : -dt / 0.45))); const k = this.k < 0.35 && want ? this.k * (0.55 + 0.45 * Math.sin(now * 46)) : this.k, on = this.k > 0 && !hide;
    this.g.visible = on; this.box.visible = this.beam.visible = !faces; this.holeM.uniforms.k.value = this.haloM.uniforms.k.value = this.beamM.uniforms.k.value = k; this.beamM.uniforms.t.value = now; if (this.state === 'ask') return;
    if (!on) { if (this.laid !== 0) { this.laid = 0; this.el.style.transform = 'scale(.3)'; } return; } this.laid = 1; camera.updateMatrixWorld(); const m = this.M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.hole.matrixWorld).elements;
    // corner of the page element -> plane -> clip space -> pixels
    const col = (a, b, c) => { const cx = m[0] * a + m[4] * b + m[12] * c, cy = m[1] * a + m[5] * b + m[13] * c, cw = m[3] * a + m[7] * b + m[15] * c; return [W / 2 * (cx + cw), H / 2 * (cw - cy), cw]; }, X = col(1 / LW, 0, 0), Y = col(0, -1 / LH, 0), O = col(-0.5, 0.5, 1), w = O[2], far = [w, w + X[2] * LW, w + Y[2] * LH, w + X[2] * LW + Y[2] * LH];
    if (Math.min(...far) < 1) { this.el.style.transform = 'scale(.3)'; return; } const n = v => (v / w).toFixed(9); this.el.style.transform = `matrix3d(${n(X[0])},${n(X[1])},0,${n(X[2])},${n(Y[0])},${n(Y[1])},0,${n(Y[2])},0,0,1,0,${n(O[0])},${n(O[1])},0,1)`;
  }
}
