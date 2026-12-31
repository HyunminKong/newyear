// Connection between the two, without a server of our own.
// Everything is encrypted with the secret after # in the link. It travels straight from phone to phone when the
// networks allow it (WebRTC), and through several free public message relays at once when they do not.
const HOUSE = '0ed8e87785e8d2c944a0e861'; // fingerprint of our own secret: a link that was cut short is noticed instead of leading to an empty world
const LOCAL = ['127.0.0.1', 'localhost'].includes(location.hostname), Q = new URLSearchParams(location.search);
const RELAYS = LOCAL && Q.has('relay') ? Q.get('relay').split(',') : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const GONE = 11000, PART = 11000; // ms of silence until the other one counts as gone; longest piece of one message
const enc = new TextEncoder(), dec = new TextDecoder();
const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join('');
const hexOf = b => Array.from(new Uint8Array(b), v => v.toString(16).padStart(2, '0')).join('');

// ---- what the other side may send, checked and cut to size
const text = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : 0;
const place = v => ['hill', 'sea', 'peak', 'home'].includes(v) ? v : 'hill';
const thing = k => /^[a-z]+\.[a-z]+$/.test(k) && k.length <= 24, value = v => typeof v === 'string' ? text(v, 120) : num(v);
const picture = d => typeof d === 'string' && d.length < 260000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d) ? d : '';
const stateOf = m => m && ({ p: place(m.p), x: num(m.x), z: num(m.z), r: num(m.r), a: text(m.a, 12), h: m.h === true, s: Number.isInteger(m.s) ? m.s : -1, i: text(m.i, 8), w: m.w === 1 || m.w === 2 ? m.w : 0 });
const CLEAN = {
  state: stateOf, look: m => ({ name: text(m.name, 12) || '손님', avatar: m.avatar || null }),
  chat: m => text(m.s, 80) && { s: text(m.s, 80) }, lantern: m => ({ s: text(m.s, 40), p: place(m.p), x: num(m.x), z: num(m.z) }),
  emote: m => ({ k: text(m.k, 12) }), pair: m => ({ k: text(m.k, 8), x: num(m.x), z: num(m.z), r: num(m.r), g: m.g < 0 ? -1 : 1 }),
  sun: m => ({ at: num(m.at), w: num(m.w) }), hand: m => ({ on: m.on === true }),
  go: m => ({ p: place(m.p), f: place(m.f), d: m.d === true, w: m.w === true }), use: m => thing(m.k) && { k: m.k, v: value(m.v), e: m.e === true, w: num(m.w) },
  fire: m => ({ p: place(m.p), x: num(m.x), z: num(m.z), a: num(m.a), k: text(m.k, 8), n: num(m.n), s: text(m.s, 16) }),
  pic: m => picture(m.d) && { d: m.d, w: num(m.w) }, photo: () => ({}),
};

// ---- midnight in Korea (UTC+9, no daylight saving)
const KST = 9 * 3600e3;
function newYear(now) { const y = new Date(now + KST).getUTCFullYear(), t = Date.UTC(y, 0, 1) - KST; return now - t < 7 * 86400e3 ? t : Date.UTC(y + 1, 0, 1) - KST; } // the party of this week is still "the" new year

// ---- one public relay: the few parts of MQTT 3.1.1 that are needed, over a WebSocket
const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, head, body) { let n = head.length + (body ? body.length : 0); const L = []; do { let b = n % 128; n = Math.floor(n / 128); L.push(n ? b | 128 : b); } while (n); const o = new Uint8Array(1 + L.length + head.length + (body ? body.length : 0)); o[0] = type; o.set(L, 1); o.set(head, 1 + L.length); if (body) o.set(body, 1 + L.length + head.length); return o; }
class Relay {
  constructor(url, topic, got, change) { this.url = url; this.topic = topic; this.got = got; this.change = change; this.up = false; this.wait = 800; this.closed = false; this.heard = 0; this.mate = 0; this.lag = 400; this.head = str(topic); this.open(); }
  open() {
    clearTimeout(this.timer); if (this.closed) return; let ws; try { ws = new WebSocket(this.url, 'mqtt'); } catch { return; } this.ws = ws; ws.binaryType = 'arraybuffer'; let buf = new Uint8Array(0);
    const slow = setTimeout(() => this.drop(ws), 9000);
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('ny' + rand())]));
    ws.onmessage = e => { if (ws !== this.ws) return; this.heard = Date.now(); const d = new Uint8Array(e.data); if (buf.length) { const j = new Uint8Array(buf.length + d.length); j.set(buf); j.set(d, buf.length); buf = j; } else buf = d;
      for (;;) { if (buf.length < 2) return; let n = 0, k = 1, m = 1, b; do { if (k >= buf.length) return; b = buf[k++]; n += (b & 127) * m; m *= 128; } while (b & 128 && k < 5); if (buf.length < k + n) return; const type = buf[0] >> 4, qos = buf[0] >> 1 & 3, p = buf.subarray(k, k + n); buf = buf.subarray(k + n);
        if (type === 2) { if (p[1]) return this.drop(ws); ws.send(packet(0x82, [0, 1, ...this.head, 0])); }
        else if (type === 9) { clearTimeout(slow); if (p[2] > 2) return this.drop(ws); this.up = true; this.wait = 800; this.change(); }
        else if (type === 3) this.got(p.slice(2 + (p[0] << 8 | p[1]) + (qos ? 2 : 0)), this); } };
    ws.onerror = () => {}; ws.onclose = () => { clearTimeout(slow); this.drop(ws); };
  }
  drop(ws = this.ws, now) { if (ws !== this.ws || !ws) return; this.ws = null; const was = this.up; this.up = false; try { ws.close(); } catch { /* already gone */ } if (was) this.change(); if (!this.closed) { clearTimeout(this.timer); this.timer = setTimeout(() => this.open(), now ? 0 : this.wait); this.wait = Math.min(8000, this.wait * 1.7); } }
  send(bytes) { if (this.up && this.ws.readyState === 1) this.ws.send(packet(0x30, this.head, bytes)); }
  tick(now) { if (!this.up) return; const quiet = now - this.heard; if (quiet > 9000) this.drop(this.ws, true); else if (quiet > 3000) this.ws.send(packet(0xc0, [])); }
  close() { this.closed = true; clearTimeout(this.timer); this.drop(); }
}

export class Net {
  constructor({ room, id, me, on }) { Object.assign(this, { room, id, me, on, rehearsal: /-test$/.test(room), offset: 0, ready: false, stopped: false, relays: [], mate: null, things: {}, sun: { at: 0, w: 0 }, pic: { d: '', w: 0 }, state: null, target: 0, seq: 0, out: Promise.resolve(), inn: Promise.resolve(), parts: new Map(), tries: 0 }); addEventListener('pagehide', () => this.bye && this.shout(this.bye)); }
  now() { return Date.now() + this.offset; }
  emit(m) { try { this.on(m); } catch (e) { console.error(e); } }

  async open() {
    const hash = async s => hexOf(await crypto.subtle.digest('SHA-256', enc.encode(s))), key = this.room.replace(/-test$/, '');
    if ((await hash(key)).slice(0, 24) !== HOUSE) { this.stopped = true; return this.emit({ t: 'denied', why: 'key' }); }
    this.key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('seal:' + this.room)), 'AES-GCM', false, ['encrypt', 'decrypt']); this.topic = 'ny27/' + (await hash('meet:' + this.room)).slice(0, 32);
    if (this.stopped) return; this.sid = rand(); this.born = this.now(); this.seq = 0; this.bye = null; this.full = this.turn = 0; this.busy = 0; this.last = Date.now(); if (!this.target) this.target = this.rehearsal ? this.born + (LOCAL && +Q.get('wait') || 60) * 1000 : newYear(this.now()); this.recall(); this.clock();
    this.seal({ t: 'bye' }).then(b => { this.bye = b; });
    this.relays = RELAYS.map(u => new Relay(u, this.topic, (b, r) => this.take(b, r), () => this.lines())); clearInterval(this.timer); this.timer = setInterval(() => this.beat(), 1000);
    this.welcome();
  }
  welcome() { const T = {}; for (const k in this.things) T[k] = this.things[k][0]; this.emit({ t: 'welcome', target: this.target, rehearsal: this.rehearsal, sun: this.sun.at, things: T, pic: this.pic.d, peers: this.mate ? [this.card()] : [] }); }
  card() { const { id, name, avatar, state } = this.mate; return { id, name, avatar, state }; }
  // The things the two wrote and built stay on both phones; the rehearsal always starts afresh.
  recall() { if (this.rehearsal || this.known) return; this.known = true; try { const s = JSON.parse(localStorage.getItem('newyear.world') || '{}'); this.merge(s.things); if (picture(s.pic?.d)) this.pic = { d: s.pic.d, w: num(s.pic.w) }; } catch { /* nothing kept */ } }
  keep() { if (this.rehearsal) return; clearTimeout(this.keeper); this.keeper = setTimeout(() => { try { localStorage.setItem('newyear.world', JSON.stringify({ things: this.things, pic: this.pic })); } catch { /* full or private */ } }, 400); }
  merge(T) { const news = {}; for (const k in T || {}) { if (!thing(k) || !Array.isArray(T[k])) continue; const w = num(T[k][1]); if (k in this.things ? w <= this.things[k][1] : Object.keys(this.things).length >= 60) continue; this.things[k] = [value(T[k][0]), w]; news[k] = this.things[k][0]; } return news; }

  // ---- sending
  send(m) {
    if (m.t === 'state') { this.state = stateOf(m); }
    else if (m.t === 'use') { if (!m.e) { m = { ...m, w: this.now() }; this.things[m.k] = [m.v, m.w]; this.keep(); } }
    else if (m.t === 'pic') { m = { ...m, w: this.now() }; this.pic = { d: m.d, w: m.w }; this.keep(); }
    else if (m.t === 'sun') { const w = this.now(); this.sun = { at: m.on ? w : 0, w }; m = { t: 'sun', ...this.sun }; this.emit({ t: 'sun', id: this.id, at: this.sun.at }); }
    if (!this.ready || !this.mate) return false;
    if (m.t !== 'state') return this.post(m), true;
    const gap = this.direct() ? 0 : 110, n = Date.now(); if (n - (this.moved || 0) >= gap) { this.moved = n; this.post({ t: 'state', ...this.state }, 'one'); } else if (!this.later) this.later = setTimeout(() => { this.later = 0; this.moved = Date.now(); if (this.mate) this.post({ t: 'state', ...this.state }, 'one'); }, gap - (n - this.moved));
    return true;
  }
  async seal(m) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, enc.encode(JSON.stringify([this.id, this.sid, ++this.seq, m])))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
  // how: 'one' = the quickest single way (often repeated or big), otherwise every way at once (the first to arrive counts)
  post(m, how) {
    const s = JSON.stringify(m); if (s.length > PART && m.t !== 'part') { const c = rand(), n = Math.ceil(s.length / PART); for (let i = 0; i < n; i++) this.post({ t: 'part', c, i, n, d: s.slice(i * PART, (i + 1) * PART) }, 'one'); return; }
    this.out = this.out.then(() => this.seal(m)).then(b => { if (this.stopped) return; if (how === 'one') { if (this.direct()) return this.chan.send(b); const w = this.way(); if (w) return w.send(b); } else if (this.chan?.readyState === 'open') this.chan.send(b); /* also when it has been quiet: that is how it comes back */ if (m.t === 'beat' || m.t === 'hi') this.sent = [this.seq, Date.now()]; this.shout(b); }).catch(() => {});
  }
  shout(b) { for (const r of this.relays) r.send(b); }
  direct() { return this.chan?.readyState === 'open' && Date.now() - this.chanHeard < 4500; }
  way() { const n = Date.now(); return this.relays.filter(r => r.up && n - r.mate < 5500).sort((a, b) => a.lag - b.lag)[0]; } // a relay on which the other one was heard just now
  hello(full) { const n = Date.now(); if (full) { if (n - this.full < 900) return; this.full = n; } this.post({ t: 'hi', born: this.born, mate: this.mate?.id || '', ...(full ? { full: true, ...this.me(), state: this.state, target: this.target, sun: this.sun, things: this.things, picw: this.pic.w } : {}) }); }

  // ---- once a second
  beat() {
    const n = Date.now(), slept = n - this.last > 6000; this.last = n; this.turn = (this.turn || 0) + 1; if (slept) { if (this.mate) this.mate.heard = Math.max(this.mate.heard, n - GONE + 5000); for (const r of this.relays) r.heard = Math.max(r.heard, n - 5000); } // the phone was asleep: ask first, judge later
    for (const r of this.relays) r.tick(n); this.lines();
    if (this.mate && n - this.mate.heard > GONE) this.lose();
    if (this.mate) { if (this.turn % 2 === 0 || slept) this.post({ t: 'beat', mate: this.mate.id }); if (this.id < this.mate.id && n > (this.nextTry || 0) && !(this.chan?.readyState === 'open' && n - this.chanHeard < 9000) && this.relays.some(r => r.up)) this.call(); } // a line that is only quiet for a moment is not hung up, least of all when there is no relay to dial through
    else if (this.turn < 20 || this.turn % 2 === 0) this.hello();
    if (this.busy && n - this.busy > 15000 && !this.mate) { this.quit(); this.emit({ t: 'denied', why: 'full' }); }
  }
  lines() { const up = this.relays.some(r => r.up) || this.direct(); if (up) { this.downAt = 0; if (!this.ready) { this.ready = true; this.hello(); this.emit(this.mate ? { t: 'join', ...this.card() } : { t: 'online' }); } } else if (this.ready) { this.downAt ||= Date.now(); if (Date.now() - this.downAt > 2500) { this.ready = false; this.emit({ t: 'offline' }); } } }
  lose() { const id = this.mate.id; this.mate = null; this.full = 0; this.hang(); this.emit({ t: 'leave', id }); }

  // ---- receiving
  take(bytes, from) { this.inn = this.inn.then(async () => { if (this.stopped) return; let e; try { e = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, this.key, bytes.subarray(12)))); } catch { return; } this.read(e, from); }).catch(e => console.error(e)); }
  read([id, sid, n, m], from) {
    const now = Date.now(); if (!m || typeof id !== 'string') return;
    if (sid === this.sid) { if (this.sent && n === this.sent[0]) from.lag += (now - this.sent[1] - from.lag) * 0.4; return; } // our own words coming back tell how quick a relay is
    if (id === this.id) { if (m.t === 'hi' && num(m.born) > this.born) { this.quit(); this.emit({ t: 'denied', why: 'elsewhere' }); } return; }
    const mate = this.mate, mine = mate && mate.sid === sid;
    if (mine) { mate.heard = now; if (from === 'chan') this.chanHeard = now; else from.mate = now; if (mate.seen.has(n)) return; mate.seen.add(n); if (n > mate.top) mate.top = n; if (mate.seen.size > 3000) for (const k of mate.seen) if (k < mate.top - 1500) mate.seen.delete(k); }
    if (m.t === 'part') { if (!mine && mate && mate.id !== id) return; const c = String(m.c); let p = this.parts.get(c); if (!p) { if (!(m.n > 0 && m.n < 60)) return; p = { a: [], k: 0 }; this.parts.set(c, p); if (this.parts.size > 6) this.parts.delete(this.parts.keys().next().value); } if (p.a[m.i] === undefined) { p.a[m.i] = String(m.d); p.k++; } if (p.k === m.n) { this.parts.delete(c); let w; try { w = JSON.parse(p.a.join('')); } catch { return; } if (w.t !== 'part') this.handle(id, sid, n, w, mine); } return; }
    this.handle(id, sid, n, m, mine);
  }
  handle(id, sid, n, m, mine) {
    const mate = this.mate;
    if (m.t === 'hi' || m.t === 'beat') {
      if (!mine) { if (mate && mate.id !== id) return; if (m.mate && m.mate !== this.id) { this.busy ||= Date.now(); return; } } // only two fit in here
      if (m.t === 'beat') return; if (!mine && mate && num(m.born) < mate.born) return; // an older window of the same person
      if (!m.full) { if (!mine || !m.mate) this.hello(true); return; }
      this.pair(id, sid, n, m, mine); return;
    }
    if (!mine) return;
    if (m.t === 'bye') return this.lose(); if (m.t === 'rtc') return void this.signal(m); if (m.t === 'want') { if (this.pic.d) this.post({ t: 'pic', ...this.pic }); return; }
    if (m.t === 'state') { if (n < mate.stateN) return; mate.stateN = n; }
    const c = CLEAN[m.t]?.(m); if (!c) return;
    if (m.t === 'state') mate.state = c; else if (m.t === 'look') { mate.name = c.name; mate.avatar = c.avatar; }
    else if (m.t === 'use' && !c.e) { if (this.things[c.k]?.[1] > c.w) return; this.things[c.k] = [c.v, c.w]; this.keep(); } else if (m.t === 'pic') { if (c.w < this.pic.w) return; this.pic = c; this.keep(); } else if (m.t === 'sun') { if (c.w < this.sun.w) return; this.sun = c; }
    this.emit({ t: m.t, id, ...c });
  }
  pair(id, sid, n, m, mine) {
    const now = Date.now(), born = num(m.born), first = born < this.born || (born === this.born && id < this.id), known = mine ? this.mate : { id, sid, seen: new Set([n]), top: n, stateN: 0 }, back = now - this.full > 900 && !m.mate; this.busy = 0;
    Object.assign(known, { born, name: text(m.name, 12) || '손님', avatar: m.avatar || null, heard: now }); if (!mine || !known.state) known.state = stateOf(m.state); this.mate = known;
    const news = this.merge(m.things); this.keep(); if (num(m.sun?.w) > this.sun.w) { this.sun = { at: num(m.sun.at), w: num(m.sun.w) }; if (mine || !first) this.emit({ t: 'sun', id: this.id, at: this.sun.at }); }
    if (first && this.rehearsal && num(m.target)) this.target = num(m.target); if (num(m.picw) > this.pic.w) this.post({ t: 'want' });
    if (!mine) { this.tries = 0; this.nextTry = now + 300; this.hang(); this.ready = true; if (first) this.welcome(); else { this.emit({ t: 'join', ...this.card() }); this.emit({ t: 'things', things: news }); } }
    else if (Object.keys(news).length) this.emit({ t: 'things', things: news });
    if (back) this.hello(true);
  }

  // ---- straight from phone to phone
  hang() { const p = this.pc; this.pc = this.chan = null; this.chanHeard = 0; if (p) { p.onicecandidate = p.onconnectionstatechange = p.ondatachannel = null; try { p.close(); } catch { /* already closed */ } } }
  dial(a) { this.hang(); const pc = this.pc = new RTCPeerConnection({ iceServers: ICE }); this.attempt = a; this.ice = []; pc.onicecandidate = e => { if (e.candidate && pc === this.pc) this.post({ t: 'rtc', a, c: e.candidate.toJSON() }); }; pc.ondatachannel = e => this.wire(e.channel, pc); return pc; }
  wire(ch, pc) { if (pc !== this.pc) return; ch.binaryType = 'arraybuffer'; ch.onmessage = e => { if (this.chan === ch) this.take(new Uint8Array(e.data), 'chan'); }; ch.onopen = () => { if (pc !== this.pc) return; this.chan = ch; this.chanHeard = Date.now(); this.tries = 0; }; if (ch.readyState === 'open') ch.onopen(); }
  async call() { if (Q.has('relayonly') || !window.RTCPeerConnection) { this.nextTry = Infinity; return; } this.nextTry = Date.now() + Math.min(60000, 9000 * 1.6 ** this.tries++); try { const a = rand(), pc = this.dial(a); this.wire(pc.createDataChannel('ny'), pc); await pc.setLocalDescription(await pc.createOffer()); if (pc === this.pc) this.post({ t: 'rtc', a, d: { type: 'offer', sdp: pc.localDescription.sdp } }); } catch (e) { console.warn(e); } }
  async signal(m) { if (Q.has('relayonly') || !window.RTCPeerConnection) return; try {
    if (m.d?.type === 'offer') { if (this.id < this.mate.id) return; const pc = this.dial(m.a); await pc.setRemoteDescription(m.d); await pc.setLocalDescription(await pc.createAnswer()); if (pc !== this.pc) return; this.post({ t: 'rtc', a: m.a, d: { type: 'answer', sdp: pc.localDescription.sdp } }); }
    else if (m.a !== this.attempt || !this.pc) return; else if (m.d) await this.pc.setRemoteDescription(m.d); else if (!this.pc.remoteDescription) { this.ice.push(m.c); return; } else { await this.pc.addIceCandidate(m.c); return; }
    const pc = this.pc; for (const c of this.ice.splice(0)) if (pc) await pc.addIceCandidate(c); } catch (e) { console.warn(e); } }

  // ---- the right time: a phone's own clock is trusted unless two public clocks (whole seconds) prove it wrong
  async clock() {
    if (this.timed) return; this.timed = true; let lo = -Infinity, hi = Infinity, n = 0; const ask = [async () => +/ts=(\d+)/.exec(await (await fetch('https://cloudflare.com/cdn-cgi/trace', { cache: 'no-store' })).text())[1] * 1000, async () => Date.parse((await fetch(location.pathname + '?t=' + rand(), { method: 'HEAD', cache: 'no-store' })).headers.get('date'))];
    for (let i = 0, k = 0; i < 9 && k < 2; i++) { const a = Date.now(); let s = NaN; try { s = await ask[k](); } catch { /* blocked */ } const b = Date.now(); if (!(s > 0)) { if (!n) k++; } else if (b - a < 2500) { const l = Math.max(lo, s - b), h = Math.min(hi, s + 1000 - a); if (l <= h) { lo = l; hi = h; n++; } } await new Promise(r => setTimeout(r, 1130 - Math.min(900, b - a))); }
    if (n > 1) { const was = this.offset; this.offset = Math.max(lo, Math.min(hi, 0)); this.spread = [lo, hi]; if (!this.rehearsal && Math.abs(this.offset - was) > 60000) { this.target = newYear(this.now()); this.welcome(); } }
  }

  // After a phone wakes up its connections are often dead without saying so.
  wake() { if (this.stopped || !this.key) return; const n = Date.now(); for (const r of this.relays) { if (r.up) { r.heard = Math.min(r.heard, n - 5500); r.tick(n); } else if (!r.ws) { r.wait = 800; r.open(); } } this.beat(); if (this.mate) this.post({ t: 'beat', mate: this.mate.id }); }
  quit() { this.stopped = true; this.ready = false; clearInterval(this.timer); this.hang(); for (const r of this.relays) r.close(); this.relays = []; this.mate = null; }
  retry() { this.stopped = false; this.open(); }
}
