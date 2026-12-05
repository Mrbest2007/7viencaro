// Chơi P2P trên trình duyệt thật, PeerJS được GIẢ LẬP bằng BroadcastChannel (không cần mạng)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const FAKE = `
(() => {
  const bus = () => new BroadcastChannel('fake-peer');
  class Em { constructor() { this.h = {}; } on(e, f) { (this.h[e] = this.h[e] || []).push(f); } emit(e, a) { (this.h[e] || []).forEach((f) => f(a)); } }
  class Conn extends Em {
    constructor(peer, remote, cid) { super(); this.p = peer; this.remote = remote; this.cid = cid; this.open = false; }
    send(d) { this.p.post({ k: 'data', to: this.remote, cid: this.cid, d: JSON.parse(JSON.stringify(d)) }); }
    close() { if (!this.open) return; this.open = false; this.p.post({ k: 'close', to: this.remote, cid: this.cid }); this.emit('close'); }
  }
  window.Peer = class extends Em {
    constructor(id, o) {
      super(); if (typeof id !== 'string') { o = id; id = 'g' + Math.random().toString(36).slice(2); }
      window.__ice = o.config.iceServers; this.id = id; this.conns = {}; this.ch = bus();
      this.ch.onmessage = (e) => this.recv(e.data); setTimeout(() => this.emit('open', id), 20);
    }
    post(m) { if (!this.destroyed) this.ch.postMessage(m); }
    recv(m) {
      if (m.to !== this.id) return; const c = this.conns[m.cid];
      if (m.k === 'connect') { const n = this.conns[m.cid] = new Conn(this, m.from, m.cid); this.emit('connection', n); n.open = true; this.post({ k: 'ack', to: m.from, cid: m.cid }); }
      else if (!c) return;
      else if (m.k === 'ack') { clearTimeout(c.t); c.open = true; c.emit('open'); }
      else if (m.k === 'data') c.emit('data', m.d);
      else if (m.k === 'close') { c.open = false; c.emit('close'); }
    }
    connect(to) { const cid = Math.random().toString(36).slice(2), c = this.conns[cid] = new Conn(this, to, cid);
      this.post({ k: 'connect', to, from: this.id, cid }); c.t = setTimeout(() => this.emit('error', { type: 'peer-unavailable' }), 400); return c; }
    reconnect() {}
    destroy() { Object.values(this.conns).forEach((c) => c.close()); this.destroyed = true; this.ch.close(); }
  };
})();`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'dist', 'index.html'));
  const srv = http.createServer((q, s) => { s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); s.end(html); }).listen(3124);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.route(/unpkg\.com|fonts\.(googleapis|gstatic)/, (r) => r.fulfill({ contentType: /unpkg/.test(r.request().url()) ? 'text/javascript' : 'text/css', body: /unpkg/.test(r.request().url()) ? FAKE : '' }));
  const errors = [];
  const URL = 'http://localhost:3124/';
  async function page() { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); return p; }
  const state = (p) => p.evaluate(() => window.BVN.state());
  const A = await page(); await A.goto(URL);
  await A.click('#btn-create'); await A.fill('#m-name-i', 'Chủ'); await A.click('#m-name-ok');
  await A.waitForSelector('#scr-lobby.on'); const code = await A.textContent('#code-sm');
  const ice = await A.evaluate(() => window.__ice); assert(JSON.stringify(ice).includes('global.relay.metered.ca'));
  console.log('  ✓ Tạo phòng', code, 'với cấu hình TURN');
  async function join(name) { const p = await page(); await p.goto(URL + '?room=' + code); await p.fill('#m-name-i', name); await p.click('#m-name-ok'); await wait(500); return p; }
  const B = await join('Khách 1'), C = await join('Khán giả');
  assert.strictEqual((await state(B)).you.role, 'player'); assert.strictEqual((await state(C)).you.role, 'spectator');
  console.log('  ✓ Người chơi 2 và khán giả vào được');
  await A.click('#btn-start');
  for (const [n, p] of [['A', A], ['B', B], ['C', C]]) await p.waitForSelector('#scr-game.on', { timeout: 10000 }).catch(async (e) => { console.log('KẸT', n, JSON.stringify(await p.evaluate(() => ({ s: window.BVN.state() && window.BVN.state().phase, you: window.BVN.state() && window.BVN.state().you, scr: document.querySelector('.screen.on').id, vis: document.visibilityState, players: window.BVN.state() && window.BVN.state().players })))); throw e; });
  await wait(500);
  const x = (await state(A)).xSeat, X = x === 0 ? A : B, O = x === 0 ? B : A;
  async function play(p, r, c) {
    await p.bringToFront();
    for (let i = 0; i < 2; i++) {
      const pt = await p.evaluate(([r, c]) => { const b = document.getElementById('board').getBoundingClientRect(); return { x: b.left + (c + 0.5) * b.width / 25, y: b.top + (r + 0.5) * b.height / 25 }; }, [r, c]);
      await p.mouse.click(pt.x, pt.y); await wait(100);
    }
    await wait(400);
  }
  for (let i = 0; i < 7; i++) {
    await play(X, 12, 9 + i);
    if (i === 3 && O === B) { await O.reload(); await O.waitForSelector('#scr-game.on'); await wait(600); assert.strictEqual((await state(O)).you.role, 'player'); console.log('  ✓ Khách tải lại trang vẫn vào đúng chỗ'); }
    if (i < 6) await play(O, 10, 9 + i);
  }
  for (const p of [A, B, C]) { const s = await state(p); assert.strictEqual(s.phase, 'over'); assert.strictEqual(s.result.winnerSeat, x); }
  console.log('  ✓ Đánh hết ván, cả 3 máy cùng kết quả');
  await C.dispatchEvent('[data-cheer="fire"]', 'click'); await wait(300); assert((await A.textContent('#feed')).includes('pháo hoa')); console.log('  ✓ Cổ vũ tới chủ phòng');
  await B.click('#scr-game [data-act="leave"]'); await B.click('#m-confirm-ok'); await wait(1500);
  for (const p of [A, C]) assert.strictEqual(await p.evaluate(() => document.querySelector('.screen.on').id), 'scr-home');
  console.log('  ✓ Khách rời phòng → phòng đóng ở mọi máy');
  await A.click('#btn-create'); await A.fill('#m-name-i', 'Chủ'); await A.click('#m-name-ok'); await A.waitForSelector('#scr-lobby.on');
  const code2 = await A.textContent('#code-sm');
  const D = await page(); await D.goto(URL + '?room=' + code2); await D.fill('#m-name-i', 'D'); await D.click('#m-name-ok'); await D.waitForSelector('#scr-lobby.on');
  await A.click('#scr-lobby [data-act="leave"]'); await A.click('#m-confirm-ok'); await wait(1500);
  assert.strictEqual(await D.evaluate(() => document.querySelector('.screen.on').id), 'scr-home'); console.log('  ✓ Chủ phòng rời → khách về sảnh');
  const F = await page(); await F.goto(URL + '?room=ZZZZ'); await F.fill('#m-name-i', 'F'); await F.click('#m-name-ok'); await wait(900);
  assert((await F.textContent('#toast')).includes('Không tìm thấy phòng')); console.log('  ✓ Mã sai báo lỗi');
  assert.deepStrictEqual(errors, []);
  await browser.close(); srv.close(); console.log('P2P (giả lập): đạt');
})().catch((e) => { console.error(e); process.exit(1); });
