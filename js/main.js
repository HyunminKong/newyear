import * as THREE from '../vendor/three/three.module.js';
import { Avatar, ITEMS, cleanLook, preload, DEFAULT_LOOK, OUTFITS, SEXES, HAIRS, HAIRS_OF, COATS_OF, BOTTOMS_OF, BOTTOM_COLORS, INNER_COLORS, SCARF_COLORS, HATS, GLASSES, HAIR_COLORS, TOP_COLORS } from './avatar.js?v=252c16ec';
import { createWorld, groundH, PLACES, RISE, SUN_AZ, sunDir } from './world.js?v=252c16ec';
import { createFireworks, textPoints } from './fireworks.js?v=252c16ec';
import { faceFromPhoto, prepare, FaceError, clamp } from './face.js?v=252c16ec';
import { Sound } from './audio.js?v=252c16ec';
import { SkyScreen, SONG_START } from './screen.js?v=252c16ec';
import { Net } from './net.js?v=252c16ec';

const $ = id => document.getElementById(id), body = document.body, KST = 9 * 3600e3, TAU = Math.PI * 2;
const store = { get(k) { try { return localStorage.getItem('newyear.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('newyear.' + k, v); } catch { /* private mode or full */ } } };
const touch = matchMedia('(pointer: coarse)').matches;
const room = location.hash.slice(1).toLowerCase();

// ---------- who I am
let id = store.get('id'); if (!/^[a-z0-9]{8,40}$/.test(id || '')) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join(''); store.set('id', id); }
let look = DEFAULT_LOOK, photoHair = null, photoSkin = null; try { const s = JSON.parse(store.get('look')); if (s) { look = cleanLook(s); photoHair = s.photoHair || null; photoSkin = s.photoSkin || null; } } catch { /* start fresh */ }
$('name').value = store.get('name') || '';
const myName = () => $('name').value.trim().slice(0, 12) || '나';

// ---------- scene
const canvas = $('view');
let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, /* the song shows through a window in the sky */ powerPreference: 'high-performance' }); } catch { stop('3D 화면을 열 수 없어요', '이 브라우저에서는 3D가 꺼져 있어요. 크롬이나 사파리에서 링크를 다시 열어 주세요.', null); throw new Error('no webgl'); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.08, 900), world = createWorld(scene), sound = new Sound();
const works = createFireworks(scene, s => { const p = s.kind === 'text' ? 1.2 : s.kind === 'heart' ? 0.9 : 0.62; world.flash(s.color, p * Math.min(1.2, s.scale)); if (!s.quiet) sound.boom(clamp(s.scale, 0.4, 1.2) * (s.kind === 'text' ? 1.3 : 0.8), s.kind === 'willow'); });
let W = 1, H = 1, ratio = Math.min(devicePixelRatio || 1, touch ? 1.75 : 2);
function resize() { W = innerWidth; H = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = W < H ? 62 : 50; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const pixelH = () => H * ratio / (2 * Math.tan(camera.fov * Math.PI / 360));

// ---------- people
const START = { x: 1.6, z: 7.2 };
const me = { av: new Avatar(look), x: START.x, z: START.z, r: Math.PI, vx: 0, vz: 0, glide: null, seat: -1, foot: 0, place: 'hill' }; scene.add(me.av.root);
let peer = null; // { id, name, av, x, z, r, to, vx, vz, gone }
let holding = false, handSide = 1, trail = false, walk = 0, /* hand in hand exactly one of the two trails; walk: 1 going by their own will, 2 trailing, 0 neither */ pair = null, goal = null; // pair = { k, lead, x, z, r, g }: a pose for two; goal = walking over to the other person first
const tags = { me: tag(), peer: tag() };
function tag() { const el = document.createElement('div'); el.className = 'tag'; const say = document.createElement('div'), name = document.createElement('div'); say.className = 'say'; name.className = 'name'; el.append(say, name); el.hidden = true; $('tags').append(el); return { el, say, name, until: 0 }; }
function speak(t, text) { t.say.textContent = text; t.until = performance.now() + 5200 + text.length * 90; }

// ---------- time
let net = null, target = 0, rehearsal = false, base = 0, year = 0, show = null, showAt = 0, lastSecond = null, entered = false;
const serverNow = () => net ? net.now() : Date.now();
const since = () => (serverNow() - target) / 1000; // seconds after midnight, negative before it
function setTarget(t, isRehearsal) { target = t; rehearsal = isRehearsal; const n = new Date((isRehearsal ? Date.now() : t) + KST).getUTCFullYear(); year = isRehearsal ? n + 1 : n; base = Date.UTC(year, 0, 1) - KST; show = null; $('clock-label').textContent = isRehearsal ? '리허설, 새해까지' : '새해까지'; }
{ const now = Date.now(), y = new Date(now + KST).getUTCFullYear(), ny = Date.UTC(y, 0, 1) - KST; setTarget(now - ny < 7 * 86400e3 ? ny : Date.UTC(y + 1, 0, 1) - KST, false); }
const two = n => String(n).padStart(2, '0');
// ---------- the song on the sky (screen.js)
const song = new SkyScreen(scene, { onReady: asked => { if (asked) toast(since() < SONG_START ? '노래가 준비됐어요. 자정 직전에 하늘에서 시작해요' : '이제 노래가 들려요'); }, onAsk: v => { if (v === 'quiet') { $('mute').textContent = '노래 켜기'; return; } body.classList.toggle('asking', !!v); if (v) { const [h, p, b] = v === 'advert' ? ['유튜브 광고가 먼저 나와요', '끝나거나 건너뛰면 자정에 틀 노래 준비가 끝나요.', '창 닫기'] : ['자정에 틀 노래 준비', '영상을 한 번 눌러 주세요. 소리가 나면 준비가 끝나요.', '소리 없이 보기']; $('ask-title').textContent = h; $('ask-text').textContent = p; $('song-skip').textContent = b; } } }); song.clock = since;
$('song-skip').onclick = () => song.hush();
// One tap looks up at the sky where the fireworks and the song are, another one looks ahead again.
const lookingUp = () => (camAim ? camAim.pitch : cam.pitch) < -0.2;
$('sky').onclick = () => { sound.start(); camAim = lookingUp() ? { yaw: cam.yaw, pitch: 0.13, dist: cam.dist, t: 0 } : { yaw: dawnP > 0.3 ? -SUN_AZ : 0, pitch: dawnP > 0.3 ? -0.24 : W < H ? -0.5 : -0.38, dist: cam.dist, t: 0 }; };
const showFrom = () => song.ready ? SONG_START - 2 : -11; let hung = null; // when the two begin to look up; where the projector stands
function songFrame(dt, now) { if (!entered) return; const l = lookingUp() ? '앞 보기' : '하늘 보기'; if ($('sky').textContent !== l) $('sky').textContent = l; const s = since(); if (s > -7200 && s < 270) song.load(); song.tick(s); sound.duck(song.on && song.sound && !song.silent); if (song.k === 0 && !song.running) return;
  const c = together() && gap() < 4.5 ? { x: (me.x + peer.x) / 2, z: (me.z + peer.z) / 2 } : { x: me.x, z: me.z }, key = [me.place, W, H].join(), far = hung ? Math.hypot(hung.x - c.x, hung.z - c.z) : 99; song.moving = !!hung && (hung.key !== key || far > 9 || (cine && s < -9 && far > 0.6)); if (hung && !(song.moving && song.k === 0)) return; song.moving = false; hung = { ...c, key };
  const n = W < H, a = new THREE.Vector3(), b = new THREE.Vector3(); skyShot(a, b, c.x, c.z, 0); world.place.cam?.(a); song.hang(c, a, b, W, H, camera.fov, groundH, $(n ? 'clock' : 'corner').getBoundingClientRect().bottom + (n ? 6 : 10), n, world.place.inside); }

function tickClock() {
  const s = since(), el = $('clock-time');
  if (s < 0) { const left = Math.ceil(-s), h = Math.floor(left / 3600); el.textContent = `${two(h)}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`;
    if (left !== lastSecond) { lastSecond = left; if (entered && left <= 10) { big('n', String(left)); sound.tick(left === 1); } else if (entered && left <= 20 && left > 17) textPoints([String(year), online() ? ours(' ♥ ') : '♥', '새해 복 많이 받아'][20 - left], 1500); /* worked out early so midnight itself is smooth */ else if (entered && left === 60) toast(online() && !together() ? `이제 1분 남았어요. ${peer.name}에게 가서 같이 맞아요` : '이제 1분 남았어요'); }
  } else {
    const d = new Date(base + s * 1000 + KST), h = d.getUTCHours(); $('clock-label').textContent = `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; el.textContent = `${two(h)}:${two(d.getUTCMinutes())}`;
    if (entered && lastSecond !== 0) { lastSecond = 0; if (s < 8) midnight(); }
  }
}
function big(cls, text, small) { const el = $('big'); el.textContent = ''; const d = document.createElement('div'); d.className = cls; d.textContent = text; if (small) { const q = document.createElement('small'); q.textContent = small; d.append(q); } el.append(d); }
function midnight() {
  big('msg', '새해 복 많이 받아!', peer && !peer.gone ? `${myName()} 그리고 ${peer.name}, ${year}년도 함께` : `${year}년이 밝았어요`);
  setTimeout(() => { $('big').textContent = ''; }, 6800);
  for (const p of [me, peer]) if (p) { if (!pair && !p.av.seated) p.av.play('cheer', 5); p.av.smile(30); }
  for (let i = 0; i < 12; i++) setTimeout(() => sound.bell(), i * 1700);
  for (let i = 0; i < 26; i++) setTimeout(() => { const a = i * 2.4, r = 9 + (i * 7 % 13); world.lantern(Math.sin(a) * r, -Math.abs(Math.cos(a)) * r - 4, '', 1.2 + i % 3, 90); }, 2500 + i * 520);
}
// ---------- sunrise: the server remembers when it began, so both skies are always at the same moment
const SUN_R = Math.PI - SUN_AZ; let dawnAt = 0, dawnP = 0, dawnStill = true, dawnSaid = true, dawnCine = false;
const midnightNear = () => { const s = since(); return s > -26 && s < 66; };
const dawnOn = () => dawnAt > 0 && !midnightNear() && !(since() >= 66 && dawnAt < target);
const dawnT = () => (serverNow() - dawnAt) / 1000;
function setDawn(at, by) { dawnAt = at; if (at) { dawnStill = false; dawnSaid = dawnT() > RISE * 0.7; if (dawnT() > 8) dawnStill = true; if (by) toast(`${josa(by, '이', '가')} 같이 일출을 보자고 해요`); } else if (by) toast('다시 별이 뜨는 밤으로 돌아가요'); sound.chime(!!at); }
$('sun').onclick = () => { const on = !dawnOn(); if (!say({ t: 'sun', on })) setDawn(on ? serverNow() : 0); };
function tickDawn(dt) {
  const on = dawnOn(), want = on ? clamp(dawnT() / RISE, 0, 1.6) : 0; dawnP = on ? (want - dawnP > 0.02 ? Math.min(want, dawnP + dt * 0.4) : want) : Math.max(0, dawnP - dt / 4); /* the sun keeps climbing for a while after the first minute */ world.setDawn(dawnP);
  const s = since(), label = on ? '밤' : '일출'; if ($('sun').textContent !== label) $('sun').textContent = label; $('sun').hidden = s > -110 && s < 66;
  if (on && !dawnSaid && dawnP > 0.655) { dawnSaid = true; const first = s >= 0 && s < 86400; big('msg high', first ? '새해 첫 해가 떴어!' : '해가 떴어!', peer && !peer.gone ? `${myName()} 그리고 ${peer.name}, 같이 봐서 좋다` : '오늘도 좋은 하루'); setTimeout(() => { $('big').textContent = ''; }, 5600); sound.sunrise(); for (const p of [me, peer]) p?.av.smile(9); if (!pair && peer && !peer.gone && gap() < 3) hearts(me, 5, 0.4); }
}
const fitW = () => 2 * 70 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect * 0.86;
function runShow() {
  const s = since(); if (s < -1.5) return;
  if (!show) { const names = peer ? (id < peer.id ? [myName(), peer.name] : [peer.name, myName()]).join(' ♥ ') : null; show = works.show(year, names); showAt = 0; while (showAt < show.length && show[showAt].at < s - 1) showAt++; }
  while (showAt < show.length && show[showAt].at - 1.25 <= s) { const e = show[showAt++], late = s - (e.at - 1.25); const inn = world.place.inside, t = e.kind === 'text', c = together() ? { x: (me.x + peer.x) / 2, z: (me.z + peer.z) / 2 } : me; /* the show follows the two, so it is centred from the beach, the pier or the hill */ works.launch({ ...e, x: e.x + c.x, z: e.z + clamp(c.z - 5, -32, 8), ...(inn ? { z: e.z } : {}), ...(inn ? { x: e.x * 0.45, y: t ? 14.5 : 7 + e.y * 0.36, scale: e.scale * (t ? 1 : 0.8) } : {}), seed: showAt + 1, late: clamp(late, 0, 2), ...(t && !inn && W < H && song.on && hung ? { top: song.under(e.z + clamp(c.z - 5, -32, 8)) } : {}), maxW: inn ? Math.min(24, fitW() * 0.8) : fitW() }); if (e.kind !== 'text' && showAt % 4 === 0) sound.whistle(); }
}

// ---------- input
const keys = new Set(), stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, looks = new Map(); let cam = { yaw: 0, pitch: 0.2, dist: 4.6 }, camTouched = -99, pinch = 0, cine = false, cineOff = false;
const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '') || document.querySelector('dialog[open]');
addEventListener('keydown', e => { if (!entered || body.classList.contains('dressing')) return; if (e.key === 'Enter' && !typing()) { $('chat-text').focus(); e.preventDefault(); return; } if (typing()) { if (e.key === 'Escape') document.activeElement.blur(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; keys.add(e.code); if (e.code === 'Space') { e.preventDefault(); act('jump'); } if (e.code.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const knob = document.createElement('div'); knob.style.cssText = 'position:fixed;left:0;top:0;width:112px;height:112px;margin:-56px;border-radius:50%;border:2px solid #ffffff80;background:radial-gradient(circle at var(--x,50%) var(--y,50%),#ffffffe6 0 24px,#ffffff24 25px);pointer-events:none;display:none'; body.append(knob);
canvas.addEventListener('pointerdown', e => { document.activeElement?.blur?.(); sound.start(); try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
  if (entered && !body.classList.contains('dressing') && !shooting && e.pointerType === 'touch' && e.clientX < W * 0.45 && stick.id === null && !scoping) { Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }); knob.style.display = 'block'; knob.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; knob.style.setProperty('--x', '50%'); knob.style.setProperty('--y', '50%'); return; }
  looks.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
canvas.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) { let x = (e.clientX - stick.ox) / 46, y = (e.clientY - stick.oy) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; knob.style.setProperty('--x', 50 + x * 32 + '%'); knob.style.setProperty('--y', 50 + y * 32 + '%'); return; }
  const p = looks.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; looks.set(e.pointerId, [e.clientX, e.clientY]);
  if (looks.size === 2) { const [a, b] = [...looks.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.dist = clamp(cam.dist * pinch / d, 1.7, 10); pinch = d; return; }
  if (body.classList.contains('dressing')) { me.r += dx * 0.011; return; }
  if (scoping) { scoping.yaw += dx * 0.0011; scoping.pitch = clamp(scoping.pitch + dy * 0.0011, -0.25, 1.2); return; }
  cam.yaw -= dx * 0.0062; cam.pitch = clamp(cam.pitch + dy * (cam.pitch < 0.1 ? 0.0066 : 0.0052), -1.1, 1.25); camTouched = performance.now(); if (Math.hypot(dx, dy) > 2) { camAim = null; if (cine) cineOff = true; if (dawnCine) dawnStill = true; } });
const up = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; knob.style.display = 'none'; } looks.delete(e.pointerId); pinch = 0; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.0011), 1.7, 10); }, { passive: false }); canvas.addEventListener('contextmenu', e => e.preventDefault());
if (window.visualViewport) { const kb = () => document.documentElement.style.setProperty('--kb', Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) + 'px'); visualViewport.addEventListener('resize', kb); visualViewport.addEventListener('scroll', kb); }

// ---------- things to do together
const say = m => net && net.send(m);
const gap = () => together() ? Math.hypot(peer.x - me.x, peer.z - me.z) : Infinity;
const online = () => !!peer && !peer.gone, together = () => online() && peer.place === me.place; // connected, and in the same place
const seatOf = p => world.place.seats[p === me ? me.seat : together() ? peer.seat : -1];
function stand() { const q = seatOf(me); if (q) { if (pair) endPair(true); me.seat = -1; me.glide = { x: q.x + Math.sin(q.r) * 0.7, z: q.z + Math.cos(q.r) * 0.7, r: q.r, t: 0 }; } }
function sit(b = 0, then) { const S = world.place.seats, far = i => Math.hypot(S[i].x - me.x, S[i].z - me.z), free = S.map((q, i) => i).filter(i => S[i].b === b && !(together() && peer.seat === i)).sort((i, j) => far(i) - far(j)); if (!free.length) return false; if (pair) endPair(true); const q = S[free[0]]; me.seat = -1; me.glide = { x: q.x, z: q.z, r: q.r, t: 0, seat: free[0], then }; return true; }
function act(k) {
  if (k === 'jump') { if (me.seat >= 0) return stand(); me.av.jump(); } else { me.av.play(k, k === 'cheer' ? 3 : 3.4); me.av.smile(3.6); if (k === 'heart') hearts(me); }
  sound.pop(); say({ t: 'emote', k });
}
function setHold(on, tell) { if (on && gap() > 4) return; if (on && pair && pair.k !== 'lean') endPair(tell); holding = on; if (on) { handSide = (me.x - peer.x) * Math.cos(peer.r) - (me.z - peer.z) * Math.sin(peer.r) > 0 ? 1 : -1; sound.chime(); buzz(40); me.av.smile(4); peer.av.smile(4); } if (tell) say({ t: 'hand', on }); }
const buzz = p => { try { navigator.vibrate?.(p); } catch { /* not allowed */ } };
// Where each of the two stands for a pose. (x, z) is the middle, r the heading, g which side the starter is on.
const APART = { hug: 0.31, back: 0.35, lean: 0.46 }, ASIDE = { hug: 0.075, back: 0.05 }, ROLE = { hug: ['hug', 'hugged'], back: ['back', 'held'], lean: ['lean', 'leaned'] };
function spot(p, lead) { const h = APART[p.k] / 2, sx = Math.sin(p.r), cz = Math.cos(p.r); if (p.k === 'lean') { const q = (lead ? 1 : -1) * p.g * h; return { x: p.x + cz * q, z: p.z - sx * q, r: p.r }; } const q = lead ? -h : h, o = (lead ? -1 : 1) * ASIDE[p.k]; /* a little to the side, so the heads rest next to each other */ return { x: p.x + sx * q + cz * o, z: p.z + cz * q - sx * o, r: p.k === 'hug' && !lead ? p.r + Math.PI : p.r }; }
function startPair(k, from) { // from = sent by the other person, who already chose the place
  if (!together() || !APART[k]) return; const lead = !from; let p;
  if (from) p = { k, lead, x: from.x, z: from.z, r: from.r, g: from.g };
  else {
    const x = (me.x + peer.x) / 2; let z = (me.z + peer.z) / 2; const facing = dawnOn() ? SUN_R : peer.r, r = k === 'hug' ? Math.atan2(peer.x - me.x, peer.z - me.z) : facing, bench = seatOf(me) || seatOf(peer);
    if (k !== 'lean' && bench) z = bench.z - 0.89; if (k === 'lean' && peer.sit && me.seat < 0) { sit(seatOf(peer)?.b, 'lean'); return; } if (k === 'lean' && me.seat >= 0 && !peer.sit) z = bench.z - 0.89;
    p = { k, lead, x, z, r, g: (me.x - peer.x) * Math.cos(r) - (me.z - peer.z) * Math.sin(r) > 0 ? 1 : -1 }; say({ t: 'pair', k, x, z, r, g: p.g });
  }
  const seated = k === 'lean' && me.seat >= 0 && (peer.sit || !lead); if (holding && k !== 'lean') setHold(false); if (k !== 'lean') take(''); pair = p; pair.seated = seated; pair.t = 0; if (!seated) { me.seat = -1; me.glide = { ...spot(p, lead), t: 0 }; } me.av.play('idle'); peer.av.play('idle');
  me.av.smile(5); peer.av.smile(5); hearts(me, k === 'lean' ? 4 : 9, 0.5); sound.chime(); buzz(k === 'lean' ? 40 : [60, 120, 60]); const r = p.r; if (k === 'hug') aimCam([r + 0.65 + Math.PI / 2, r + 0.65 - Math.PI / 2], 0.1, 3.1); else aimCam(dawnP > 0.3 ? [r + Math.PI - 0.15] : [r + 0.55, r - 0.55], 0.1, 3.2);
}
function endPair(tell) { if (!pair) return; pair = null; me.av.pose = ''; if (peer) { peer.av.pose = ''; } if (tell) say({ t: 'pair', k: '' }); }
let camAim = null; function aimCam(yaws, pitch, dist) { const near = y => Math.abs(Math.sin((y - cam.yaw) / 2)); camAim = { yaw: yaws.sort((a, b) => near(a) - near(b))[0], pitch, dist: W < H ? dist + 0.5 : dist, t: 0 }; }
function want(k) { // a button for two: walk over first when the other person is far away
  if (!together()) return toast(online() && !peer.place ? '잠깐만요, 상대가 들어오는 중이에요' : online() ? `${peer.name}에게 먼저 가야 해요` : '상대가 들어오면 함께할 수 있어요');
  if (k === 'hand' && holding) return setHold(false, true); if (pair && pair.k === k) return endPair(true);
  if (gap() < 1.25) return go(k); if (me.seat >= 0) stand(); goal = { k, t: 0, best: gap(), veer: 0, check: 0 };
}
function go(k) { goal = null; if (k === 'hand') setHold(true, true); else startPair(k); }
$('acts').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });

// ---------- fireworks of our own: shot from where someone stands, towards where they are looking
let gaze = null, fired = 0; const tray = on => { $('tray').hidden = !on; $('acts').hidden = on; };
$('fire').onclick = () => tray(true); $('tray-close').onclick = () => tray(false);
$('tray').addEventListener('click', e => { const k = e.target.closest('[data-fire]')?.dataset.fire; if (!k) return; sound.start();
  if (k === 'spark') { if (pair && pair.k !== 'lean') return toast('포옹을 풀면 들 수 있어요'); take('spark'); return; }
  if (k === 'text') return askText({ title: '하늘에 글씨 쏘기', hint: '적은 글씨가 폭죽으로 터져요.', max: 12, names: true, yes: '쏘기' }, t => shoot('text', t)); shoot(k); });
function shoot(k, text = '') { const n = performance.now(); if (n - fired < (k === 'text' || k === 'salvo' ? 1300 : 260)) return; fired = n; const inn = world.place.inside, a = inn ? Math.PI : cam.yaw + Math.PI, off = a + (Math.random() - 0.5) * (k === 'text' ? 0.04 : 0.36), D = 50 + Math.random() * 10, m = { t: 'fire', p: me.place, x: me.x + Math.sin(off) * D, z: me.z + Math.cos(off) * D, a, k, n: (Math.random() * 1e6) | 0, s: text }; burst(m, me); say(m); }
function burst(m, who) {
  const n = Math.abs(m.n | 0), inn = world.place.inside, g = groundH(who.x, who.z), a = m.a, col = i => works.COLORS[(n + i * 3) % works.COLORS.length], from = inn ? { x: (n % 5 - 2) * 1.1, y: 0.4, z: -8 } : { x: who.x + Math.sin(a) * 1.6, y: g + 0.3, z: who.z + Math.cos(a) * 1.6 };
  const one = (kind, i, turn = 0, up = 0, extra) => { const c = Math.cos(turn), q = Math.sin(turn), dx = clamp(m.x - who.x, -80, 80), dz = clamp(m.z - who.z, -80, 80); works.launch({ kind, x: inn ? (n % 9 - 4) * 2.4 + turn * 30 : who.x + dx * c + dz * q, y: inn ? 13 + n % 4 + up * 0.5 : g + 18 + n % 6 + up, z: inn ? -60 : who.z + dz * c - dx * q, color: kind === 'heart' ? ['#ff4f78', '#ff86c0', '#ff5a4d'][(n + i) % 3] : kind === 'willow' ? '#ffb84a' : col(i), scale: (0.86 + (n + i) % 5 * 0.07) * (inn ? 0.8 : 1), seed: n + i + 1, from, face: inn ? 0 : a - Math.PI, ...extra }); if (i < 3) sound.whistle(); };
  if (m.k === 'text') { if (m.s) one('text', 0, 0, 3, { text: m.s, scale: 0.95, maxW: Math.min(inn ? 26 : 46, fitW() * 0.78) }); }
  else if (m.k === 'salvo') for (let i = 0; i < 7; i++) setTimeout(() => one(['ball', 'willow', 'ball', 'heart', 'ball', 'star', 'willow'][i], i, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.13, i % 3 * 3 - 2), i * 260);
  else one(['heart', 'ball', 'star', 'willow', 'ring'].includes(m.k) ? m.k : 'ball', 0);
  if (!pair && !who.av.seated && !who.av.item) who.av.play('cheer', 1.3); const idle = performance.now() - camTouched > 2500 && stick.id === null && !keys.size && Math.cos(cam.yaw + Math.PI - a) > 0.5;
  gaze = { a, until: performance.now() + (m.k === 'salvo' ? 5200 : m.k === 'text' ? 6200 : 3800), tilt: gaze?.tilt || who === me || idle, at: performance.now() }; if (gaze.tilt && !scoping) camAim = { yaw: cam.yaw, pitch: inn ? 0.02 : -0.21, dist: cam.dist, t: 0 };
}

// ---------- things in the hand
const EATEN = { marsh: '노릇노릇하게 구워서 맛있게 먹었어요', cocoa: '따뜻한 코코아로 몸이 녹았어요', soup: '떡국을 먹었으니 한 살 더 먹었어요', orange: '새콤달콤한 귤이에요' };
function take(k) { me.av.hold(''); me.av.hold(k); sendState(true); }
function tickItem() { const k = me.av.item; if (k && me.av.itemT > ITEMS[k].time) { take(''); if (EATEN[k]) { toast(EATEN[k]); me.av.smile(3); } } }

// ---------- using the things around us
const val = t => world.value(t.id, t.v0 ?? 0), nameOf = t => typeof t.text === 'function' ? t.text(val(t)) : t.text, ours = sep => online() ? (id < peer.id ? [myName(), peer.name] : [peer.name, myName()]).join(sep) : myName();
const distTo = t => Math.hypot(t.x - me.x, t.z - me.z);
function put(t, v) { world.use(t.id, v); say({ t: 'use', k: t.id, v }); }
function useThing(t) {
  sound.start(); const v = val(t); if (me.seat < 0 && !pair && !['seat', 'door'].includes(t.kind)) me.r = Math.atan2(t.x - me.x, t.z - me.z);
  if (t.kind === 'seat') return sit(t.b) || toast('자리가 다 찼어요'); if (t.kind === 'door') return goTo(t.to, true); if (t.kind === 'scope') return scope(true);
  if (t.kind === 'item') { if (pair && pair.k !== 'lean') return toast('포옹을 풀면 들 수 있어요'); take(t.item); sound.pop(); }
  if (t.kind === 'cycle') { put(t, (v + 1) % t.n); sound.pop(); } if (t.kind === 'toggle') { put(t, v ? 0 : 1); sound.pop(); }
  if (t.kind === 'count' && v < t.n) { put(t, v + 1); sound.stone(); if (v + 1 === t.n) { toast('돌탑이 완성됐어요. 이제 소원을 빌 수 있어요'); sound.chime(); } } else if (t.kind === 'count' || t.kind === 'event') { happen(t.id, me); say({ t: 'use', k: t.id, v: 0, e: true }); }
  if (t.kind === 'ask') askText(t.ask, s => { put(t, s); sound.pop(); }); if (t.kind === 'names') { put(t, ours('|♥|')); sound.chime(); hearts(me, 5, 0.4); }
  if (t.kind === 'bottle') { const write = () => askText({ title: '유리병에 편지 넣기', hint: '상대가 유리병을 열면 읽을 수 있어요.', max: 80, yes: '넣기' }, s => { put(t, `${myName()}|${s}`); sound.chime(); }); if (!v) return write(); const i = v.indexOf('|'); $('letter-from').textContent = `${v.slice(0, i)}의 편지`; $('letter-text').textContent = v.slice(i + 1); $('letter-box').returnValue = ''; $('letter-box').onclose = () => { if ($('letter-box').returnValue === 'again') write(); }; $('letter-box').showModal(); sound.pop(); }
}
function happen(k, who) { // things that happen once and leave nothing behind
  if (k === 'hill.bell') sound.bell(); if (k === 'home.cat') { world.use(k, 0, false); sound.purr(); hearts(who, 3, 0.3); } if (k === 'peak.stones') { hearts(who, 8, 0.5); sound.chime(); toast('돌탑이 둘의 소원을 들었어요'); }
  if (k === 'peak.stone') { const t = who === me ? tags.me : tags.peer; if (!pair) who.av.play('cheer', 2); speak(t, '야호!'); sound.echo(); setTimeout(() => speak(t, '야호… 야호…'), 1500); } who.av.smile(3);
}
const USED = { 'sea.sand': '모래에 글씨를 썼어요', 'sea.bottle': '바다의 유리병에 편지를 넣었어요', 'peak.lock': '산 정상에 둘의 자물쇠를 걸었어요', 'home.music': '레코드를 바꿨어요' };
let asked = null; function askText(o, done) { $('ask-title').textContent = o.title; $('ask-hint').textContent = o.hint; $('ask-text').value = ''; $('ask-text').maxLength = o.max; $('ask-go').textContent = o.yes || '쓰기'; $('ask-names').hidden = !(o.names && online()); $('ask-names').textContent = ours(' ♥ '); asked = done; $('ask-box').returnValue = ''; $('ask-box').showModal(); }
$('ask-names').onclick = () => { $('ask-text').maxLength = 30; $('ask-text').value = ours('♥'); $('ask-box').close('yes'); };
$('ask-box').addEventListener('close', () => { const f = asked, t = $('ask-text').value.replace(/\|/g, ' ').trim(); asked = null; if ($('ask-box').returnValue === 'yes' && t && f) f(t); });
let scoping = null; function scope(on) { if (!on === !scoping) return; body.classList.toggle('scoping', on); snap = true; if (!on) { scoping = null; resize(); return; } const h = world.place.heart; scoping = { yaw: Math.atan2(h.x, h.z) + 0.3, pitch: Math.asin(h.y) - 0.12 }; stick.id = null; stick.x = stick.y = 0; knob.style.display = 'none'; me.r = Math.PI; camera.fov = 17; camera.updateProjectionMatrix(); toast(dawnP < 0.25 ? '화면을 끌어 별 사이에 숨은 하트를 찾아보세요' : '화면을 끌어 먼 봉우리를 둘러보세요'); }

// ---------- going places
let traveling = false, next = null, apart = 0; const wait = ms => new Promise(r => setTimeout(r, ms));
function goTo(p, door = false) { if (traveling || shooting || p === me.place) return; const w = together() && (holding || !!pair); say({ t: 'go', p, f: me.place, d: door, w }); travel(p, { door, bring: w }); }
async function travel(p, { from = me.place, door = false, near = false, bring = false } = {}) {
  if (traveling || p === me.place) return; traveling = true; goal = null; scope(false); if (pair) endPair(!bring); if (holding && !bring) setHold(false, true); if (me.seat >= 0) me.seat = -1; me.glide = null; me.vx = me.vz = 0; if (me.av.item) take(''); if (door) sound.door();
  $('veil').firstElementChild.textContent = PLACES[p]; body.classList.add('travel'); await wait(360);
  world.setPlace(p); me.place = p; const L = world.place, d = door && L.doors[from], q = d || L.start, r = d ? d.r : Math.PI, o = online() ? (id < peer.id ? -0.42 : 0.42) : 0; let at = { x: q.x + Math.cos(r) * o, z: q.z - Math.sin(r) * o }; me.r = r;
  warm(); if (near && together()) for (const k of [0.8, -0.8]) { at = { x: peer.x + Math.cos(peer.r) * k, z: peer.z - Math.sin(peer.r) * k }; if (seatOf(peer)) at.z -= 1; world.collide(at, peer); me.r = peer.r; if (Math.hypot(at.x - peer.x, at.z - peer.z) > 0.5) break; }
  world.collide(at, at); me.x = at.x; me.z = at.z; cam = { yaw: me.r + Math.PI, pitch: L.inside ? 0.1 : 0.16, dist: L.inside ? 3.2 : W < H ? 5 : 4.6 }; camAim = gaze = null; snap = true; apart = 0; sendState(true); partnerLine(); await wait(260); body.classList.remove('travel'); traveling = false; if (together() && !bring) { sound.chime(); me.av.smile(4); }
  if (next) { const n = next; next = null; travel(...n); }
}
$('map').onclick = () => { for (const b of $('map-art').querySelectorAll('button')) { const k = b.value, who = [me.place === k ? '나' : '', online() && peer.place === k ? peer.name : ''].filter(Boolean).join(', '); b.classList.toggle('here', me.place === k); b.replaceChildren(PLACES[k]); if (who) { const q = document.createElement('small'); q.textContent = who; b.append(q); } } $('map-hint').textContent = !online() ? '가고 싶은 곳을 누르세요.' : together() && (holding || pair) ? `${peer.name}의 손을 잡고 함께 가요.` : together() ? '손을 잡고 고르면 둘이 함께 이동해요.' : `${josa(peer.name, '은', '는')} 지금 ${PLACES[peer.place] || '들어오는 중'}${peer.place ? '에 있어요' : '이에요'}.`; $('map-box').returnValue = ''; $('map-box').showModal(); };
$('map-box').addEventListener('close', () => { const k = $('map-box').returnValue; if (!PLACES[k] || k === me.place) return; if (online() && !together() && peer.place === k) travel(k, { near: true }); else goTo(k); });

function fill(el, list) { const key = list.map(b => b[1] + !!b[2]).join(); if (el.dataset.key === key) return; el.dataset.key = key; el.replaceChildren(...list.map(([k, t, on, fn]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.dataset.do = k; if (on) b.className = 'on'; if (fn) b.classList.add('solo'); b.onclick = () => { sound.start(); fn ? fn() : want(k); }; return b; })); }
let around = [], checked = 0; function nearButtons() {
  const list = [], extra = []; around = [];
  if (online() && !together() && peer.place) list.push(['follow', `${peer.name}에게 가기`, false, () => travel(peer.place, { near: true })]);
  else { list.push(['hand', holding ? '손 놓기' : '손잡기', holding]); for (const [k, a, b] of [['hug', '안기', '포옹 풀기'], ['back', '백허그', '포옹 풀기'], ['lean', '기대기', '그만 기대기']]) list.push([k, pair?.k === k ? b : a, pair?.k === k]); }
  if (scoping) extra.push(['unscope', '망원경 그만 보기', false, () => scope(false)]);
  else if (!traveling && (!pair || pair.k === 'lean')) {
    const seated = me.seat >= 0, food = ITEMS[me.av.item]?.food; if (seated) extra.push(['stand', '일어나기', false, stand]); if (food && gap() < 1.6) extra.push(['feed', '한 입 주기', false, () => { say({ t: 'emote', k: 'feed' }); feed(me, peer); }]);
    around = world.place.things.filter(t => distTo(t) < t.r + (seated ? 0.25 : 0) && !(seated && ['seat', 'door', 'scope'].includes(t.kind)) && !(t.if && !t.if((k, d) => world.value(k, d))) && !(t.kind === 'item' && t.item === me.av.item)).sort((a, b) => distTo(a) - distTo(b)); for (const t of around.slice(0, 3 - Math.min(1, extra.length))) extra.push([t.id, nameOf(t), false, () => useThing(t)]);
  }
  $('near').classList.toggle('alone', !online()); fill($('near'), list); fill($('things'), extra);
}
function feed(a, b) { hearts(b, 5, 0.35); b.av.smile(3.5); a.av.smile(3.5); sound.pop(); }

// hearts
const heartTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(32, 56); g.bezierCurveTo(-6, 28, 12, 2, 32, 19); g.bezierCurveTo(52, 2, 70, 28, 32, 56); g.fill(); return new THREE.CanvasTexture(c); })(), floats = [];
function hearts(p, n = 7, spread = 0.35) { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, color: ['#ff5d73', '#ff8fa3', '#e63f57'][i % 3], transparent: true, depthWrite: false, fog: false })); s.visible = false; scene.add(s); floats.push({ s, p, t: -i * 0.22, a: Math.random() * TAU, r: spread * (0.4 + Math.random() * 0.6), z: 0.09 + Math.random() * 0.09 }); } }

// chat, wishes, corner buttons
$('chat').addEventListener('submit', e => { e.preventDefault(); const i = $('chat-text'), t = i.value.trim(); if (!t) { i.blur(); return; } speak(tags.me, t); if (!say({ t: 'chat', s: t })) toast('아직 연결되지 않아 전하지 못했어요'); i.value = ''; });
$('chat-text').addEventListener('keydown', e => { if (e.key === 'Enter' && e.isComposing) e.stopPropagation(); });
$('wish').onclick = () => { $('wish-text').value = ''; $('wish-box').showModal(); };
$('wish-box').addEventListener('close', () => { if ($('wish-box').returnValue !== 'yes') return; const s = $('wish-text').value.trim().slice(0, 40); if (!s) return; const inn = world.place.inside, x = inn ? clamp(me.x, -1.5, 1.5) : me.x + Math.sin(me.r) * 0.7, z = inn ? -6.4 : me.z + Math.cos(me.r) * 0.7; world.lantern(x, z, s, 1.25); me.av.play('cheer', 2); sound.chime(); say({ t: 'lantern', s, p: me.place, x, z }); });
$('mute').onclick = () => { if (song.silent && song.running && sound.on) { song.wake(); $('mute').textContent = '소리 끄기'; return; } sound.setOn(!sound.on); song.setSound(sound.on); $('mute').textContent = sound.on ? '소리 끄기' : '소리 켜기'; $('mute').setAttribute('aria-pressed', String(!sound.on)); };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(location.href); toast('링크를 복사했어요. 상대에게 보내 주세요.'); } catch { toast('주소창의 링크를 복사해서 보내 주세요.'); } };
let toastTimer; function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3400); }
function stop(title, text, button, go) { $('stop-title').textContent = title; $('stop-text').textContent = text; $('stop-go').hidden = !button; $('stop-go').textContent = button || ''; $('stop-go').onclick = go || null; $('stop').hidden = false; }
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 ? (c % 28 ? a : b) : ` ${a === '이' ? '님이' : a}`); };
function partnerLine() { const n = !net ? '' : !net.ready ? '다시 연결하는 중' : together() || (online() && !peer.place) ? `지금 함께: ${peer.name}` : online() ? `${peer.name}: ${PLACES[peer.place]}에 있어요` : peer ? `${peer.name} 연결이 끊겼어요` : '아직 혼자예요'; $('partner-text').textContent = n; $('copy').hidden = !net?.ready || !!(peer && !peer.gone); }

// ---------- dressing panel
function choices(key, list) { const el = document.querySelector(`.chips[data-key=${key}]`); el.replaceChildren(...list.map(([v, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(look[key] === v)); b.onclick = () => change({ [key]: v }); return b; })); }
function swatches(key, list, names) { const el = document.querySelector(`.swatches[data-key=${key}]`); el.replaceChildren(...list.map((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', names?.[i] || `색 ${i + 1}`); b.title = names?.[i] || ''; b.setAttribute('aria-pressed', String(look[key] === c)); b.onclick = () => change({ [key]: c }); return b; })); }
const worn = {}; // what the other one of the two wore last, so switching back and forth loses nothing
function setSex(sex) { if (sex === look.sex) return; worn[look.sex] = Object.fromEntries(Object.keys(OUTFITS.m).map(k => [k, look[k]])); change({ ...(worn[sex] || { ...OUTFITS[sex], ...(photoHair && { hairColor: photoHair }) }) }); me.av.smile(2); }
function drawPanel() {
  const m = look.sex === 'm'; choices('sex', SEXES); for (const b of document.querySelectorAll('.chips[data-key=sex] button')) b.onclick = () => setSex(SEXES.find(e => e[1] === b.textContent)[0]);
  $('low-title').textContent = m ? '바지' : '치마나 바지'; $('bottoms').hidden = m; $('inner-set').hidden = look.coat !== 'cardi'; $('scarf-colors').hidden = !look.wrap;
  choices('glasses', GLASSES); choices('hair', HAIRS.filter(e => HAIRS_OF[look.sex].includes(e[0]))); choices('coat', COATS_OF[look.sex]); choices('bottom', BOTTOMS_OF[look.sex]); choices('hat', HATS);
  swatches('hairColor', photoHair ? [photoHair, ...HAIR_COLORS] : HAIR_COLORS, photoHair ? ['사진에서 고른 색'] : null); swatches('skin', photoSkin ? [photoSkin, ...SKINS] : SKINS, photoSkin ? ['사진에서 고른 색'] : null);
  swatches('coatColor', TOP_COLORS); swatches('inner', INNER_COLORS); swatches('bottomColor', BOTTOM_COLORS[look.sex]); swatches('scarf', SCARF_COLORS); $('wrap').checked = look.wrap;
  for (const i of $('sliders').querySelectorAll('input')) i.value = look.traits[i.dataset.key]; $('no-photo').hidden = !look.photo; $('photo-label').textContent = look.photo ? '다른 사진 고르기' : '얼굴 사진 고르기';
}
function change(patch) { look = cleanLook({ ...look, ...patch }); me.av.setLook(look); store.set('look', JSON.stringify({ ...look, photoHair, photoSkin })); drawPanel(); }
$('wrap').onchange = e => change({ wrap: e.target.checked });
const SKINS = ['#fbdcc6', '#f5ceb1', '#ebc09f', '#dca884', '#b87f5c', '#7d5340'];
$('sliders').replaceChildren(...[['eyeW', '눈 크기'], ['eyeH', '눈 뜬 정도'], ['eyeX', '눈 사이'], ['tilt', '눈꼬리'], ['browT', '눈썹 굵기'], ['browTilt', '눈썹 기울기'], ['mouthW', '입 크기'], ['jaw', '턱 폭'], ['faceW', '얼굴 폭']].map(([k, t]) => {
  const l = document.createElement('label'), i = document.createElement('input'); Object.assign(i, { type: 'range', min: -1, max: 1, step: 0.05 }); i.dataset.key = k; l.append(t, i);
  i.oninput = () => me.av.retouch({ ...look, traits: { ...look.traits, [k]: +i.value } }); i.onchange = () => change({ traits: { ...look.traits, [k]: +i.value } }); return l; }));
$('no-photo').onclick = () => { photoHair = photoSkin = null; const { traits, brow, lip, iris, skin } = DEFAULT_LOOK; change({ photo: false, traits, brow, lip, iris, skin }); note('밝은 곳에서 찍은 정면 사진이 가장 닮아요. 사진은 이 기기 밖으로 나가지 않고, 눈매와 얼굴형을 재는 데만 쓰여요.'); };
function note(t, bad) { $('photo-note').textContent = t; $('photo-note').classList.toggle('bad', !!bad); }
$('photo').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; note('얼굴을 찾아 아바타로 옮기는 중이에요. 처음에는 조금 걸려요.'); $('photo-label').setAttribute('aria-disabled', 'true');
  await new Promise(r => setTimeout(r, 60));
  try { const o = await faceFromPhoto(f); photoHair = o.hair; photoSkin = o.skin; change({ photo: true, traits: o.traits, brow: o.brow, lip: o.lip, iris: o.iris, skin: o.skin, hairColor: o.hair }); me.r = 0; me.av.smile(2.5); note(Math.abs(o.yaw) > 24 ? '얼굴이 옆을 보고 있어서 덜 닮을 수 있어요. 정면 사진이면 더 좋아요.' : '아바타가 됐어요. 머리, 안경, 옷을 고르고, 덜 닮은 곳은 ‘더 닮게 다듬기’에서 바꿔 보세요.'); }
  catch (err) { console.warn(err); note(err instanceof FaceError ? err.message : '얼굴 인식을 불러오지 못했어요. 인터넷 연결을 확인하거나 크롬, 사파리에서 열어 주세요.', true); }
  $('photo-label').removeAttribute('aria-disabled'); };
$('dress').onclick = () => { goal = null; scope(false); tray(false); if (pair) endPair(true); if (me.seat >= 0) { const q = seatOf(me); me.seat = -1; me.z = q.z - 0.8; } if (holding) setHold(false, true); body.classList.add('dressing'); me.r = 0; $('enter').textContent = '이 모습으로 돌아가기'; };
$('enter').onclick = () => {
  if (!$('name').value.trim()) { $('name').focus(); toast('이름을 적어 주세요'); return; }
  store.set('name', myName()); sound.start(); body.classList.remove('dressing'); document.activeElement?.blur?.(); tags.me.name.textContent = myName();
  if (entered) { me.r = Math.PI; say({ t: 'look', name: myName(), avatar: look }); return; }
  entered = true; me.r = Math.PI; cam = { yaw: 0, pitch: 0.16, dist: W < H ? 5 : 4.6 };
  net = new Net({ room, id, me: () => ({ name: myName(), avatar: look }), on: receive }); net.open(); partnerLine(); wakeLock();
  const h = $('hint'); h.textContent = touch ? '화면 왼쪽을 끌어 걷고, 오른쪽을 끌어 둘러보세요' : 'WASD나 방향키로 걷고, 마우스로 끌어 둘러보세요'; h.hidden = false; setTimeout(() => { h.hidden = true; }, 9000);
};
async function wakeLock() { try { await navigator.wakeLock?.request('screen'); } catch { /* not supported */ } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && entered) { wakeLock(); sound.ctx?.resume?.(); net?.wake(); } }); addEventListener('online', () => net?.wake());

// ---------- messages from the other one, and from the connection itself
function addPeer(m, again) {
  if (peer && peer.id === m.id) { peer.gone = 0; peer.name = m.name; const k = JSON.stringify(m.avatar); if (k !== peer.key) { peer.key = k; peer.av.setLook(m.avatar); } }
  else { if (peer) scene.remove(peer.av.root); peer = { id: m.id, name: m.name, key: JSON.stringify(m.avatar), av: new Avatar(m.avatar), x: -START.x, z: START.z, r: Math.PI, vx: 0, vz: 0, to: null, gone: 0, sit: false, seat: -1, place: 'hill', foot: 0 }; scene.add(peer.av.root); }
  tags.peer.name.textContent = peer.name; if (m.state) { peer.to = m.state; peer.x = m.state.x; peer.z = m.state.z; peer.r = m.state.r; peerState(m.state); } else if (again !== 'look') peer.place = ''; /* unknown until the first word from them */ if (since() < -2) show = null;
}
function peerState(m) { peer.place = PLACES[m.p] ? m.p : 'hill'; peer.seat = Number.isInteger(m.s) ? m.s : -1; peer.sit = peer.seat >= 0; peer.walk = m.w || 0; peer.av.hold(m.i || ''); }
function picture(d) { if (!/^data:image\/jpeg;base64,/.test(d || '')) return; const i = new Image(); i.onload = () => world.picture(i); i.src = d; }
function receive(m) {
  const mine = peer && m.id === peer.id;
  switch (m.t) {
    case 'welcome': endPair(false); setTarget(m.target, m.rehearsal); if ((m.sun || 0) !== dawnAt) { dawnAt = m.sun || 0; dawnStill = dawnT() > 8; dawnSaid = dawnT() > RISE * 0.7; } if (since() >= 0) lastSecond = 0;
      { const T = m.things || {}; for (const k in T) world.use(k, T[k]); for (const [k, v] of world.saved) if (!(k in T)) say({ t: 'use', k, v }); } if (m.pic) picture(m.pic);
      if (m.peers[0]) { const again = peer?.id === m.peers[0].id; addPeer(m.peers[0]); if (!again) { const d = Math.hypot(me.x - peer.x, me.z - peer.z); if (together() && d < 0.6) { me.x = peer.x + 1.2; } me.av.smile(4); sound.chime(); toast(together() ? `${josa(peer.name, '이', '가')} 먼저 와서 기다리고 있었어요` : `${josa(peer.name, '이', '가')} ${PLACES[peer.place]}에서 기다리고 있어요`); } } else if (peer) { peer.gone ||= performance.now(); }
      sendState(true); break;
    case 'join': { const again = peer?.id === m.id; addPeer(m); sendState(true); sound.chime(); toast(`${josa(m.name, '이', '가')} ${again ? '다시 연결됐어요' : '도착했어요'}`); me.av.smile(4); break; }
    case 'leave': if (mine) { peer.gone = performance.now(); if (holding) setHold(false); endPair(false); goal = null; } break;
    case 'offline': toast('연결이 끊겨 다시 잇는 중이에요'); break;
    case 'state': if (mine) { const was = peer.place, sat = m.s >= 0 && !peer.sit; peer.to = m; peerState(m); if (peer.place !== was) { peer.x = m.x; peer.z = m.z; peer.r = m.r; peer.vx = peer.vz = 0; if (was && together() && !holding) { sound.chime(); me.av.smile(4); peer.av.smile(4); } } if (sat && holding && me.seat < 0 && !me.glide && gap() < 2.2) sit(seatOf(peer)?.b); } break;
    case 'go': if (mine) { const way = [m.p, { from: m.f, door: m.d, bring: true }]; if (m.w && m.f === me.place && !body.classList.contains('dressing')) { if (!traveling) travel(...way); } else if (m.w && traveling && id > m.id) next = way; else if (m.p !== me.place) toast(`${josa(peer.name, '이', '가')} ${PLACES[m.p]}${m.p === 'sea' ? '' : '으'}로 갔어요`); } break;
    case 'use': if (mine) { if (m.e) { if (m.k.split('.')[0] === me.place) happen(m.k, peer); } else { world.use(m.k, m.v); if (USED[m.k] && m.v !== '') toast(`${josa(peer.name, '이', '가')} ${USED[m.k]}`); if (m.k.split('.')[0] === me.place) sound.pop(); } } break;
    case 'things': for (const k in m.things) world.use(k, m.things[k]); break;
    case 'pic': if (mine) picture(m.d); break;
    case 'look': if (mine) addPeer(m, 'look'); break;
    case 'chat': if (mine) { speak(tags.peer, m.s); sound.pop(); } break;
    case 'emote': if (mine) { if (m.k === 'jump') peer.av.jump(); else if (['wave', 'heart', 'cheer'].includes(m.k)) { peer.av.play(m.k, m.k === 'cheer' ? 3 : 3.4); peer.av.smile(3.6); if (m.k === 'heart') hearts(peer); } else if (m.k === 'feed') feed(peer, me); if (together()) sound.pop(); } break;
    case 'pair': if (mine) { if (!m.k) endPair(false); else if (pair?.lead && pair.k === m.k && pair.t < 1.5 && id > m.id) break; /* both pressed at once: one of us leads */ else if (together() && Math.hypot(m.x - me.x, m.z - me.z) < 4 && !body.classList.contains('dressing')) startPair(m.k, m); } break;
    case 'sun': setDawn(m.at, m.id === id ? '' : peer?.name || ''); break;
    case 'hand': if (mine) setHold(m.on, false); break;
    case 'lantern': if (mine) { if (m.p === me.place) world.lantern(m.x, m.z, m.s, 1.25); peer.av.play('cheer', 2); sound.chime(); toast(`${josa(peer.name, '이', '가')} 소원등을 띄웠어요`); } break;
    case 'fire': if (mine && m.p === me.place && together()) burst(m, peer); break;
    case 'photo': if (mine) { peer.av.smile(4); toast(`${josa(peer.name, '이', '가')} 셀카를 찍고 있어요`); me.av.smile(4); } break;
    case 'denied': if (m.why === 'full') stop('이미 둘이 함께 있어요', '이곳에는 두 사람만 들어올 수 있어요.', '다시 시도', () => { $('stop').hidden = true; net.retry(); }); else if (m.why === 'elsewhere') stop('다른 창에서 이어졌어요', '같은 브라우저의 다른 창에서 들어와서 이 창은 멈췄어요.', '여기서 이어 하기', () => { $('stop').hidden = true; net.retry(); }); else noKey(); break;
  }
  partnerLine();
}
function noKey() { stop('초대 링크가 필요해요', '받은 링크를 끝까지 눌러서 열어 주세요. 주소의 # 뒤까지 모두 있어야 들어올 수 있어요.', null); }

let lastSent = '', lastAt = 0;
function sendState(force) { if (!net?.ready) return; const m = { t: 'state', p: me.place, x: +me.x.toFixed(3), z: +me.z.toFixed(3), r: +me.r.toFixed(3), a: pair ? ROLE[pair.k][pair.lead ? 0 : 1] : 'idle', h: holding, s: me.seat, i: me.av.item, w: walk }, k = JSON.stringify(m), n = performance.now(); if (!force && (k === lastSent ? n - lastAt < 2000 : n - lastAt < 85)) return; lastSent = k; lastAt = n; net.send(m); }

// ---------- selfie
let shooting = false, capture = null, shotUrl = null;
$('selfie').onclick = async () => {
  if (shooting || traveling) return; scope(false); shooting = true; body.classList.add('shooting'); say({ t: 'photo' }); me.av.smile(6); peer?.av.smile(6);
  for (const n of [3, 2, 1]) { big('n', String(n)); sound.tick(false); await new Promise(r => setTimeout(r, 850)); } $('big').textContent = '';
  await new Promise(r => { capture = r; }); sound.shutter(); $('flash').animate([{ opacity: 0.9 }, { opacity: 0 }], 420);
  shooting = false; body.classList.remove('shooting'); $('photo-box').showModal();
};
const warm = () => { try { renderer.compileAsync(scene, camera).catch(() => {}); } catch { /* it will compile when drawn */ } }; // prepares hidden things too, so the first firework does not stutter
function takeShot() { // called right after a render, while the picture is still in the canvas
  const done = capture; capture = null; const w = canvas.width, h = canvas.height, side = Math.min(w, h * 1.25), sh = Math.min(h, side * (W < H ? 1.2 : 0.8)), out = document.createElement('canvas'); out.width = 1200; const pw = 1120, ph = Math.round(pw * sh / side); out.height = ph + 210; const g = out.getContext('2d');
  g.fillStyle = '#f7f8fc'; g.fillRect(0, 0, out.width, out.height); g.drawImage(canvas, (w - side) / 2, (h - sh) / 2, side, sh, 40, 40, pw, ph);
  const d = new Date((since() < 0 && !rehearsal ? serverNow() : base + since() * 1000) + KST), who = peer ? `${myName()} ♥ ${peer.name}` : myName(); g.fillStyle = '#16204a'; g.textAlign = 'center'; g.font = '700 54px "Hahmlet", serif'; g.fillText(who, 600, ph + 118, 1080); g.font = '30px "Gowun Dodum", sans-serif'; g.fillStyle = '#56618c'; g.fillText(`${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`, 600, ph + 170);
  const url = out.toDataURL('image/jpeg', 0.92); $('shot').src = url; out.toBlob(b => { if (shotUrl) URL.revokeObjectURL(shotUrl); shotUrl = URL.createObjectURL(b); $('shot-save').href = shotUrl; $('shot-save').download = `둘만의새해-${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}-${two(d.getUTCHours())}${two(d.getUTCMinutes())}.jpg`; }, 'image/jpeg', 0.92);
  const f = document.createElement('canvas'), q = Math.min(w, h); f.width = f.height = 512; f.getContext('2d').drawImage(canvas, (w - q) / 2, (h - q) / 2, q, q, 0, 0, 512, 512); world.picture(f); say({ t: 'pic', d: f.toDataURL('image/jpeg', 0.82) }); done(); // hangs in the frame at home
}
$('shot-close').onclick = () => $('photo-box').close();

// ---------- every frame
const turn = (a, b, k) => { const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * k; };
function moveMe(dt) {
  walk = 0; if (traveling) { me.vx = me.vz = 0; trail = false; return; }
  if (me.glide) { const g = me.glide; g.t += dt; const k = Math.min(1, dt * 9); me.x += (g.x - me.x) * k; me.z += (g.z - me.z) * k; me.r = turn(me.r, g.r, k); me.vx = me.vz = 0; if (g.t > 0.5) { me.x = g.x; me.z = g.z; me.r = g.r; me.glide = null; if (g.seat !== undefined) me.seat = g.seat; if (g.then) setTimeout(() => want(g.then), 250); } return; }
  let ix = stick.x, iy = stick.y; const K = (...c) => c.some(k => keys.has(k)); if (!typing()) { ix += (K('KeyD', 'ArrowRight') ? 1 : 0) - (K('KeyA', 'ArrowLeft') ? 1 : 0); iy += (K('KeyS', 'ArrowDown') ? 1 : 0) - (K('KeyW', 'ArrowUp') ? 1 : 0); }
  let mag = Math.min(1, Math.hypot(ix, iy)); if (mag < 0.12 || body.classList.contains('dressing') || shooting) mag = 0;
  if (mag || goal) { walk = 1; trail = false; }
  if (mag) { if (goal) goal = null; if (scoping) scope(false); if (pair) endPair(true); }
  let speed = (stick.id !== null ? 0.9 + mag * 2.3 : K('ShiftLeft', 'ShiftRight') ? 3.8 : 2.4) * (mag ? 1 : 0), wx = 0, wz = 0, led = false;
  if (mag) { if (holding && together()) speed *= clamp(1.7 - gap() * 0.36, 0.2, 1); /* never tears away from the hand */ const a = Math.atan2(ix, iy) + cam.yaw; wx = Math.sin(a) * speed; wz = Math.cos(a) * speed; if (me.seat >= 0) { stand(); return; } if (me.av.action !== 'idle') me.av.play('idle'); }
  else if (goal) { walkOver(dt); return; }
  else if (pair) { me.vx = me.vz = 0; pair.t += dt; if (pair.t > 4) { pair.t = 0; hearts(me, 2, 0.45); } if (!pair.seated && gap() > 2.5) endPair(true); return; }
  else if (holding && !together()) { if ((apart += dt) > 9 || !online()) setHold(false, true); }
  else if (holding && peer) { apart = 0; const pv = Math.hypot(peer.vx, peer.vz), d = gap(); if (d > 6) setHold(false, true); else if (me.seat >= 0) { if (d > 2.2 && !peer.sit) { stand(); trail = true; } } else {
    const later = id > peer.id; if (peer.sit) trail = false; else if (peer.walk === 1) trail = true; else if (trail && peer.walk === 2 && !later) trail = false; else if (!trail && peer.walk === 0 && later && (d > 1.1 || d < 0.4)) trail = true; /* both may think the other one leads: the one who came first gives way */
    if (trail) walk = 2; if (trail && ((peer.walk === 1 && pv > 0.3) || d > 0.72 || d < 0.4)) { const rel = (me.x - peer.x) * Math.cos(peer.r) - (me.z - peer.z) * Math.sin(peer.r); if (Math.abs(rel) > 0.22) handSide = Math.sign(rel); const side = handSide, tx = peer.x + Math.cos(peer.r) * 0.56 * side, tz = peer.z - Math.sin(peer.r) * 0.56 * side, ex = tx - me.x, ez = tz - me.z, el = Math.hypot(ex, ez); if (el > 0.05) { const v = Math.min(4.4, el * 6); wx = ex / el * v; wz = ez / el * v; led = true; } if (pv > 0.3) me.r = turn(me.r, peer.r, Math.min(1, dt * 7)); } } }
  if (dawnCine && !mag && !led && me.seat < 0 && Math.hypot(me.vx, me.vz) < 0.2) me.r = turn(me.r, SUN_R, Math.min(1, dt * 1.8));
  if (me.seat >= 0) { if (together() && peer.seat === me.seat && id > peer.id && !sit(seatOf(me).b)) stand(); return; } // both chose the same seat
  const ice = world.onIce(me.x, me.z), grip = Math.min(1, dt * (ice ? (mag ? 1.5 : 0.55) : led ? 14 : 11)); me.vx += (wx - me.vx) * grip; me.vz += (wz - me.vz) * grip;
  const p = { x: me.x + me.vx * dt, z: me.z + me.vz * dt }; world.collide(p, me);
  if (together() && !holding) { const dx = p.x - peer.x, dz = p.z - peer.z, d = Math.hypot(dx, dz); if (d < 0.46 && d > 1e-3) { p.x = peer.x + dx / d * 0.46; p.z = peer.z + dz / d * 0.46; } }
  me.x = p.x; me.z = p.z; if (mag) { me.r = turn(me.r, Math.atan2(wx, wz), Math.min(1, dt * 10)); if (performance.now() - camTouched > 1600 && stick.id !== null) { const d = Math.sin(me.r + Math.PI - cam.yaw); cam.yaw += d * dt * 0.75 * mag * (Math.cos(me.r + Math.PI - cam.yaw) > -0.55 ? 1 : 0); } }
}
function walkOver(dt) { // steers to the other person and slips around whatever is in between
  if (!together()) { goal = null; return; } const d = gap(); goal.t += dt; goal.check += dt; if (d < 1.0) { me.vx = me.vz = 0; return go(goal.k); }
  if (goal.check > 0.5) { goal.veer = goal.best - d < 0.35 ? (goal.veer || 0.5) * (Math.abs(goal.veer) > 1.6 ? -0.6 : 1.45) : goal.veer * 0.35; goal.best = d; goal.check = 0; } if (goal.t > 14) { goal = null; return toast('조금 더 가까이 가서 다시 눌러 주세요'); }
  const a = Math.atan2(peer.x - me.x, peer.z - me.z) + goal.veer, v = Math.min(2.8, 0.9 + d), k = Math.min(1, dt * 9); me.vx += (Math.sin(a) * v - me.vx) * k; me.vz += (Math.cos(a) * v - me.vz) * k; const p = { x: me.x + me.vx * dt, z: me.z + me.vz * dt }; world.collide(p, me); me.x = p.x; me.z = p.z; me.r = turn(me.r, a, Math.min(1, dt * 9));
}
function movePeer(dt) { if (!peer) return; if (peer.gone && performance.now() - peer.gone > 45000) { scene.remove(peer.av.root); peer = null; tags.peer.el.hidden = true; if (holding) holding = false; partnerLine(); return; }
  const t = peer.to, ox = peer.x, oz = peer.z; if (t) { const far = Math.hypot(t.x - peer.x, t.z - peer.z) > 5, k = far ? 1 : Math.min(1, dt * 9); peer.x += (t.x - peer.x) * k; peer.z += (t.z - peer.z) * k; peer.r = turn(peer.r, t.r, Math.min(1, dt * 11)); if (!far) { const s = Math.min(1, dt * 10); peer.vx += ((peer.x - ox) / dt - peer.vx) * s; peer.vz += ((peer.z - oz) / dt - peer.vz) * s; } peer.av.seated = !!peer.sit; } }
// For a photo the two are turned towards the camera; a pose turns as one.
const near2 = () => together() && gap() < 4.5, facing = p => posed(p).r;
function posed(p) {
  if (!shooting || (p === me ? me.seat >= 0 : p.sit) || me.seat >= 0 || (p !== me && !near2())) return p; if (!pair) return { x: p.x, z: p.z, r: 0 };
  const d = (pair.k === 'hug' ? Math.PI / 2 : 0) - pair.r, c = Math.cos(d), s = Math.sin(d), mx = (me.x + peer.x) / 2, mz = (me.z + peer.z) / 2, x = p.x - mx, z = p.z - mz; return { x: mx + x * c + z * s, z: mz - x * s + z * c, r: p.r + d };
}
const spotOf = p => { const at = posed(p), q = seatOf(p); return { x: at.x, y: groundH(p.x, p.z) + (q?.dy || 0), z: at.z + (q?.dz || 0), r: at.r, tilt: q?.tilt || 0 }; }; // seats can move: the swing
// The side from which both faces can be seen: in front of them, or over a shoulder while they hug.
const facesFrom = d => !pair || pair.seated ? d : pair.k !== 'hug' ? pair.r : pair.r + 0.65 + (Math.cos(pair.r + 0.65 + Math.PI / 2 - d) > 0 ? 1 : -1) * Math.PI / 2;
function place(p, dt, now) { const ice = world.onIce(p.x, p.z), at = spotOf(p); p.av.root.position.set(at.x, at.y + (ice ? 0.02 : 0), at.z); p.av.root.rotation.set(at.tilt, at.r, 0); p.av.drop = seatOf(p)?.dy || 0; const v = Math.hypot(p.vx, p.vz); p.av.speed = ice && p === me && !(stick.id !== null || keys.size) ? 0 : v; p.foot += v * dt; if (p.foot > 0.52) { p.foot = 0; p.side = -(p.side || 1); world.footprint(p.x + Math.cos(p.r) * 0.085 * p.side, p.z - Math.sin(p.r) * 0.085 * p.side, p.r); const k = world.place.step; if (p === me || gap() < 7) sound.step(ice || (typeof k === 'function' ? k(p.x, p.z) : k)); } p.av.update(dt, now); }

const camPos = new THREE.Vector3(0, 2, 12), camAt = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), hm = new THREE.Vector3(); let snap = true, lastShot = '';
function placeCamera(dt) {
  const s = since(), dress = body.classList.contains('dressing'), g = groundH(me.x, me.z), narrow = W < H; let k = 9; const close = peer && !peer.gone && gap() < 4.5;
  const mx = close ? (me.x + peer.x) / 2 : me.x, mz = close ? (me.z + peer.z) / 2 : me.z; let ox = 0, oy = 0;
  const from = showFrom(); if (s < from - 1 || (from < -12 && s > -12 && s < -11.2)) cineOff = false; const wasCine = cine || dawnCine; { const T = dawnOn() ? dawnT() : -1; if (T > 0 && (keys.size || stick.id !== null)) dawnStill = true; dawnCine = entered && !dress && !shooting && !dawnStill && T > 0.2 && T < RISE; } cine = entered && !dress && !shooting && !cineOff && !keys.size && stick.id === null && s > from && s < 44; if ((keys.size || stick.id !== null) && s > from && s < 44 && entered) cineOff = true;
  if (scoping && (cine || dress)) scope(false); if (scoping) { const Q = scoping, L = world.place.lookout, c = Math.cos(Q.pitch); A.set(L.x, L.y, L.z); B.set(L.x + Math.sin(Q.yaw) * c * 10, L.y + Math.sin(Q.pitch) * 10, L.z + Math.cos(Q.yaw) * c * 10); camPos.copy(A); snap ? camAt.copy(B) : camAt.lerp(B, 1 - Math.exp(-dt * 14)); snap = false; camera.position.copy(camPos); camera.lookAt(camAt); camera.setViewOffset(W, H, 0, H * 0.06, W, H); lastShot = 'scope'; return; }
  const shot = dress ? 'dress' : shooting ? 'selfie' : cine ? (s < 31 ? 'sky' : 'faces') : dawnCine ? (dawnT() < 57 ? 'dawn' : 'lit') : 'walk'; if (shot !== lastShot && (shot === 'faces' || lastShot === 'faces' || shot === 'lit' || lastShot === 'lit' || shot === 'selfie' || lastShot === 'selfie')) snap = true; lastShot = shot;
  if (dress) { const phone = W <= 760; const d = phone ? 2.95 : 3.2; A.set(me.x, g + 1.2, me.z + d); B.set(me.x, g + 0.94, me.z); if (phone) oy = H * 0.27; else ox = Math.min(410, W) / 2; k = 7; }
  else if (shooting) { const both = close ? gap() : 0, seated = me.seat >= 0, d = seated ? 1.7 + both * (narrow ? 1.1 : 0.4) : 1.9 + both * (narrow ? 1.7 : 0.6); A.set(mx, g + (seated ? 1.5 : 1.28), mz + (seated ? -d : d)); B.set(mx, g + (seated ? 0.90 : 1.15), mz); k = 12; }
  else if (cine && s < 31) { skyShot(A, B, mx, mz, Math.sin(s * 0.11) * (world.place.inside && song.ready ? 0.05 : 0.16), g); k = 1.8; }
  else if (cine) { const a = 0.35 * Math.sin((s - 31) * 0.22); const far = 2.5 + (close ? gap() : 0) * (narrow ? 1.7 : 0.6); const q = facesFrom(Math.PI) - a; A.set(mx + Math.sin(q) * far, g + 1.24, mz + Math.cos(q) * far); B.set(mx, g + 1.20, mz); k = 2.4; }
  else if (dawnCine) { // from behind with the sun rising between the two, then their faces in the first light
    const T = dawnT(), sx = Math.sin(SUN_R), sz = Math.cos(SUN_R), seated = me.seat >= 0; k = 1.6;
    if (T < 57) { const back = (narrow ? 5.4 : 4.7) - T * 0.016, up = seated ? 1.62 : 1.86, drift = 0.05 * Math.cos(T * 0.055); A.set(mx - sx * back + drift, g + up, mz - sz * back); B.set(mx + sx * 8, g + up + (narrow ? 0.35 : 0.1), mz + sz * 8); }
    else { const far = 2.3 + (close ? gap() : 0) * (narrow ? 1.7 : 0.7), a = facesFrom(SUN_R) + 0.28 - (T - 57) * 0.03; A.set(mx + Math.sin(a) * far, g + (seated ? 0.98 : 1.26), mz + Math.cos(a) * far); B.set(mx, g + (seated ? 0.90 : 1.16), mz); } }
  else { if (wasCine) { cam.yaw = dawnP > 0.3 ? -SUN_AZ : 0; cam.pitch = 0.1; }
    if (camAim) { camAim.t += dt; const q = 1 - Math.exp(-dt * 3.2); cam.yaw = turn(cam.yaw, camAim.yaw, q); cam.pitch += (camAim.pitch - cam.pitch) * q; cam.dist += (camAim.dist - cam.dist) * q; if (camAim.t > 1.8) camAim = null; } const w = close && gap() < 3 ? 0.35 : 0, tx = me.x + (mx - me.x) * w * 2, tz = me.z + (mz - me.z) * w * 2, low = Math.max(cam.pitch, -0.08), cp = Math.cos(low), up = Math.cos(cam.pitch); B.set(tx, g + (me.seat >= 0 ? 0.98 : 1.2), tz); A.set(tx + Math.sin(cam.yaw) * cp * cam.dist, B.y + Math.sin(low) * cam.dist, tz + Math.cos(cam.yaw) * cp * cam.dist); if (cam.pitch < low) B.set(A.x - Math.sin(cam.yaw) * up * cam.dist, A.y - Math.sin(cam.pitch) * cam.dist, A.z - Math.cos(cam.yaw) * up * cam.dist); /* the camera stays off the snow and lifts its head instead */ k = 13; }
  body.classList.toggle('cine', cine && s > -10.5 && s < 31); body.classList.toggle('hush', cine && s > -10.5 && s < 10); body.classList.toggle('dawning', dawnCine); body.classList.toggle('paired', !!pair && (cine || dawnCine)); if (!dress && !shooting && !(cine && s < 31)) oy = H * 0.06;
  world.place.cam?.(A); const floor = groundH(A.x, A.z) + 0.28; if (A.y < floor) A.y = floor; if (snap) { camPos.copy(A); camAt.copy(B); snap = false; } const e = 1 - Math.exp(-dt * k); camPos.lerp(A, e); camAt.lerp(B, e); camera.position.copy(camPos); camera.lookAt(camAt);
  if (ox || oy) camera.setViewOffset(W, H, ox, oy, W, H); else if (camera.view?.enabled) camera.clearViewOffset();
}
// Low behind the two, looking up at the northern sky.
function skyShot(A, B, x, z, a, g = groundH(me.x, me.z)) { const n = W < H, i = world.place.inside; A.set(x + Math.sin(a) * 4.6, g + (i ? 1.5 : 0.95), z + Math.cos(a) * (n ? 5.4 : 4.8)); B.set(x, g + (i ? 3 : n ? 5.6 : 4.4), z - 8); }
let lastTag = null;
function drawTag(t, p, dt) { const show = p && entered; if (t.el.hidden === !!show) t.el.hidden = !show; if (!show) return; if (t.until && performance.now() > t.until) { t.until = 0; t.say.textContent = ''; }
  hm.set(p.x, p.av.root.position.y + p.av.size.top + 0.12 + p.av.body.position.y, p.z).project(camera); const w = t.el.offsetWidth, h = t.el.offsetHeight; let x = (hm.x * 0.5 + 0.5) * W, y = (-hm.y * 0.5 + 0.5) * H; const out = hm.z > 1; if (out) { x = W - x; y = H * 0.6; }
  if (out && p === me) { t.el.style.opacity = 0; lastTag = null; return; } t.el.style.opacity = 1; x = clamp(x, w / 2 + 8, W - w / 2 - 8); y = clamp(y, h + 130, H - 175);
  if (p === peer) { const q = lastTag; if (q && Math.abs(q.x - x) < (q.w + w) / 2 + 6 && Math.abs(q.y - y) < Math.max(q.h, h)) y = q.y - q.h - 4; } else lastTag = { x, y, w, h }; t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; }

// Little rings over the things that can be used.
const markTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.shadowColor = '#0a1130'; g.shadowBlur = 6; g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 19, 0, TAU); g.stroke(); g.beginPath(); g.arc(32, 32, 8, 0, TAU); g.fill(); return new THREE.CanvasTexture(c); })();
const rings = Array.from({ length: 9 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTex, transparent: true, opacity: 0, depthWrite: false, fog: false })); s.renderOrder = 6; scene.add(s); return s; });
function marks(now, dt) { const T = world.place.things, off = !entered || cine || dawnCine || shooting || scoping || traveling || !!pair || me.seat >= 0; rings.forEach((s, i) => { const t = T[i], d = t ? distTo(t) : 99, show = t && !off && d < 7.5 && !(t.if && !t.if((k, v) => world.value(k, v))) && T.findIndex(q => q.x === t.x && q.z === t.z && !(q.if && !q.if((k, v) => world.value(k, v)))) === i, near = t === around[0]; if (t && s.userData.t !== t) { s.userData.t = t; s.material.opacity = 0; } if (t) s.position.set(t.x, t.y + (world.place.uneven ? groundH(t.x, t.z) : 0) + Math.sin(now * 2.2 + i) * 0.04, t.z); s.material.opacity += ((show ? near ? 0.95 : 0.5 * clamp((7.5 - d) / 2, 0, 1) : 0) - s.material.opacity) * Math.min(1, dt * 7); s.visible = s.material.opacity > 0.02; s.material.color.set(near ? '#ffd27a' : '#ffffff'); s.scale.setScalar(near ? 0.22 : 0.16); }); }
// Sparks from hand-held sparklers.
const SP = 260, spP = new Float32Array(SP * 3).fill(-999), spV = new Float32Array(SP * 3), spL = new Float32Array(SP), spG = new THREE.BufferGeometry(); spG.setAttribute('position', new THREE.BufferAttribute(spP, 3)); const spC = new Float32Array(SP * 3); spG.setAttribute('color', new THREE.BufferAttribute(spC, 3)); const spDot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), a = g.createRadialGradient(16, 16, 0, 16, 16, 16); a.addColorStop(0, '#fff'); a.addColorStop(0.4, 'rgba(255,255,255,.7)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })(), spM = new THREE.PointsMaterial({ size: 0.05, map: spDot, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), spO = new THREE.Points(spG, spM); spO.frustumCulled = false; spO.visible = false; scene.add(spO); const halo = [0, 1].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: spDot, color: '#ffb74f', opacity: 0.8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.visible = false; scene.add(s); return s; }); let spI = 0, spOn = 0;
function sparkle(dt, now) {
  [me, peer].forEach((p, i) => { const on = p && p.av.item === 'spark' && p.av.prop?.visible && (p === me || together()) && p.av.itemT > 0.3; halo[i].visible = !!on; if (!on) return; spOn = 1; const T = p.av.tip; halo[i].position.copy(T); halo[i].scale.setScalar(0.17 + Math.random() * 0.12); for (let n = Math.min(9, Math.ceil(dt * 260)); n--;) { const j = spI = (spI + 1) % SP, u = Math.random() * 2 - 1, a = Math.random() * TAU, c = Math.sqrt(1 - u * u), v = 0.7 + Math.random() * 1.5; spP.set([T.x, T.y, T.z], j * 3); spV.set([c * Math.cos(a) * v, u * v + 0.35, c * Math.sin(a) * v], j * 3); spL[j] = 0.28 + Math.random() * 0.34; } if (Math.random() < dt * 12) sound.sizzle(); });
  if (!spOn) { spO.visible = false; return; } spO.visible = true; spOn = 0; for (let j = 0; j < SP; j++) { if (spL[j] <= 0) { spP[j * 3 + 1] = -999; continue; } spOn = 1; spL[j] -= dt; spV[j * 3 + 1] -= 2.6 * dt; for (let q = 0; q < 3; q++) spP[j * 3 + q] += spV[j * 3 + q] * dt; const k = clamp(spL[j] * 4, 0, 1); spC.set([k, k * (0.45 + 0.45 * k), k * 0.55 * k], j * 3); } spG.attributes.position.needsUpdate = spG.attributes.color.needsUpdate = true;
}

// Keeps the picture smooth: draws fewer pixels as soon as frames come late, and a little sharper again when there is room.
const FULL = ratio, PACE = [1, 0.85, 0.72, 0.6, 0.5, 0.42].map((k, i) => ({ ratio: Math.max(0.7, FULL * k), every: [touch ? 2 : 1, 2, 3, 4, 6, 8][i] })), FIXED = new URLSearchParams(location.search).has('fixed'); renderer.shadowMap.autoUpdate = false;
let level = 0, shadowTick = 9, times = [], calm = 0, ceiling = 0, capped = 0, lastDrop = -1e9, wasAvg = 0;
function setLevel(i) { level = i; ratio = PACE[i].ratio; resize(); if (scoping) { camera.fov = 17; camera.updateProjectionMatrix(); } times = []; calm = 0; }
function pace(raw) {
  if (FIXED || raw > 0.4 || traveling || document.visibilityState !== 'visible') { times = []; return; } times.push(raw * 1000); if (times.length < 45) return;
  const avg = [...times].sort((a, b) => a - b).slice(4, -8).reduce((a, b) => a + b, 0) / (times.length - 12), t = performance.now(), aim = capped ? 36.5 : 20.5; times = []; // the few slowest frames are hiccups, not the pace
  if (avg > aim && level < PACE.length - 1 && !capped) { if (level >= 3 && wasAvg && avg > wasAvg * 0.93 && avg > 30 && avg < 36.5) { capped = 1; setLevel(1); ceiling = 1; return; } /* fewer pixels change nothing: the phone itself holds 30 a second */ wasAvg = avg; ceiling = Math.max(ceiling, t - lastDrop < 25000 ? level + 1 : 0); lastDrop = t; setLevel(Math.min(PACE.length - 1, level + (avg > 34 ? 2 : 1))); }
  else if (avg < aim * 0.86 && level > ceiling && ++calm >= 8 && t - lastDrop > 15000 && !(since() > -15 && since() < 70)) setLevel(level - 1); else if (avg >= aim * 0.86) calm = 0;
}
let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; const dt = clamp(raw, 0.001, 0.05), now = t / 1000;
  pace(raw); if (++shadowTick >= PACE[level].every) { shadowTick = 0; renderer.shadowMap.needsUpdate = true; }
  tickClock(); if (entered) runShow(); tickDawn(dt); works.update(clamp(raw, 0.001, 0.6), pixelH());
  moveMe(dt); movePeer(dt); tickItem(); const near = together(); if (peer) peer.av.root.visible = peer.place === me.place; world.place.busy = !!(seatOf(me)?.swing || seatOf(peer)?.swing);
  if (gaze && performance.now() > gaze.until) { if (gaze.tilt && camTouched < gaze.at && stick.id === null && !keys.size && !cine && !dawnCine) camAim = { yaw: cam.yaw, pitch: 0.13, dist: cam.dist, t: 0 }; gaze = null; } const up = p => new THREE.Vector3(p.x + Math.sin(gaze.a) * 6, groundH(p.x, p.z) + 4.2, p.z + Math.cos(gaze.a) * 6);
  const lit = dawnCine && dawnT() >= 57, looking = shooting || body.classList.contains('dressing') || (cine && since() >= 31) || lit, s = since(), sky = entered && s > showFrom() && s < 31 && cine;
  // watching the sunrise, with one glance at each other on the way
  const T = dawnCine ? dawnT() : 0, sunny = (dawnCine && !(T > 33 && T < 38)) || (dawnP > 0.3 && dawnOn() && pair && pair.k !== 'hug'), atSun = p => { const v = sunDir(dawnP, new THREE.Vector3()); return new THREE.Vector3(p.x + v.x * 6, groundH(p.x, p.z) + 1.35 + Math.max(0, v.y) * 6, p.z + v.z * 6); };
  me.av.lookAt = looking ? camPos.clone() : sky ? new THREE.Vector3(me.x, groundH(me.x, me.z) + 5.2, me.z - 7) : gaze ? up(me) : sunny ? atSun(me) : near && gap() < 7 ? new THREE.Vector3(peer.x, peer.av.eyeY(), peer.z) : null;
  if (peer) peer.av.lookAt = shooting || (cine && s >= 31) || lit ? camPos.clone() : sky ? new THREE.Vector3(peer.x, groundH(me.x, me.z) + 5.2, peer.z - 7) : gaze ? up(peer) : sunny ? atSun(peer) : gap() < 7 ? new THREE.Vector3(me.x, me.av.eyeY(), me.z) : null;
  const sideOf = (p, q) => { const a = posed(p), b = posed(q); return (b.x - a.x) * Math.cos(a.r) - (b.z - a.z) * Math.sin(a.r) > 0 ? 1 : -1; };
  if ((holding || pair?.k === 'lean') && near && gap() < 1.05) { const a = spotOf(me), b = spotOf(peer), sat = me.seat >= 0, m = new THREE.Vector3((a.x + b.x) / 2 + (sat ? Math.sin(a.r) * 0.17 : 0), a.y + (sat ? 0.5 : 0.62), (a.z + b.z) / 2 + (sat ? Math.cos(a.r) * 0.17 : 0)); me.av.handAt = { side: sideOf(me, peer), p: m }; peer.av.handAt = { side: sideOf(peer, me), p: m }; } else { me.av.handAt = null; if (peer) peer.av.handAt = null; }
  me.av.seated = me.seat >= 0; me.av.pose = pair ? ROLE[pair.k][pair.lead ? 0 : 1] : ''; if (peer) { peer.av.pose = pair ? ROLE[pair.k][pair.lead ? 1 : 0] : ''; me.av.partner = sideOf(me, peer); peer.av.partner = sideOf(peer, me); }
  place(me, dt, now); if (near || (peer?.gone && peer.place === me.place)) place(peer, dt, now + (pair ? 0 : 0.7));
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; if (f.t < 0) continue; if (f.t > 2.2) { scene.remove(f.s); f.s.material.dispose(); floats.splice(i, 1); continue; } f.s.visible = true; const a = f.a + f.t; f.s.position.set(f.p.x + Math.cos(a) * f.r, groundH(f.p.x, f.p.z) + 1.45 + f.t * 0.42, f.p.z + Math.sin(a) * f.r); f.s.scale.setScalar(f.z * Math.min(1, f.t * 5)); f.s.material.opacity = Math.min(1, (2.2 - f.t) * 1.6); }
  placeCamera(dt); world.update(dt, now, base + s * 1000, me, camera, pixelH()); marks(now, dt); sparkle(dt, now);
  if (entered) { if (now - checked > 0.12) { checked = now; nearButtons(); } sendState(); const disc = world.place.inside && (s < -10.5 || s > 150) ? [null, 'calm', 'waltz', 'slow'][world.value('home.music', 1)] : undefined; sound.playMusic(song.running && song.k > 0 ? null : song.ready && s > SONG_START - 1.5 && s < 0 ? null : disc !== undefined ? disc : dawnP > 0.12 && dawnOn() ? 'dawn' : s < -10.5 ? 'calm' : s > 21 ? 'auld' : null); sound.ambient(me.place, world.fireNear(me.x, me.z), dt); }
  drawTag(tags.me, me, dt); drawTag(tags.peer, peer?.place === me.place ? peer : null, dt);
  songFrame(dt, now); song.draw(dt, now, camera, W, H, shooting || !!capture || scoping, (cine && s >= 31) || dawnCine);
  renderer.render(scene, camera); if (capture) takeShot();
}

// ---------- start
drawPanel(); me.r = 0; if (!room) noKey(); me.av.ready.then(() => preload(OUTFITS[look.sex === 'm' ? 'f' : 'm'])).catch(() => {}); // the other one of the two will be needed soon
document.fonts?.load?.('700 90px "Hahmlet"', '2027새해복많이받아').catch(() => {});
setInterval(() => { tickClock(); if (document.visibilityState !== 'visible') sendState(); }, 1000);
requestAnimationFrame(frame); setTimeout(warm, 300);
if (!look.photo) setTimeout(() => prepare().catch(() => {}), 1800); // warm up face detection while people read the panel
if (new URLSearchParams(location.search).has('debug')) window.__ny = { me, song, get peer() { return peer; }, since, cam, setTarget, world, works, renderer, get net() { return net; }, get holding() { return holding; }, get pair() { return pair; }, get dawnP() { return dawnP; }, want, setDawn, sit, stand, goTo, travel, shoot, take, useThing, scope, tray, marks: rings, get cam2() { return cam; }, get place() { return me.place; }, get traveling() { return traveling; }, get level() { return level; }, get goal() { return goal; }, get ratio() { return ratio; }, scene, camera, thing: k => world.place.things.find(t => t.id === k), still(v) { dawnStill = v; } };
