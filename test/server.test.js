// Kiểm thử máy chủ: 2 người chơi + 1 khán giả, gieo quẻ, đánh tới thắng, cổ vũ, hết giờ, rời phòng
const assert = require('assert');
const { server, rooms } = require('../dist/server.js');
const PORT = 3999, BASE = 'http://localhost:' + PORT;
const api = (b) => fetch(BASE + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
function listen(code, token) {
  const c = { states: [], cheers: [], closed: null, last: null };
  const ctrl = new AbortController(); c.stop = () => ctrl.abort();
  fetch(BASE + '/events?code=' + code + '&token=' + token, { signal: ctrl.signal }).then(async (res) => {
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = /event: (\w+)/.exec(chunk), da = /data: (.*)/.exec(chunk);
        if (!ev || !da) continue; const d = JSON.parse(da[1]);
        if (ev[1] === 'state') { c.states.push(d); c.last = d; } else if (ev[1] === 'cheer') c.cheers.push(d); else if (ev[1] === 'closed') c.closed = d;
      }
    }
  }).catch(() => {});
  return c;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 9000) { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return; await wait(30); } throw new Error('Hết thời gian chờ'); }

server.listen(PORT, async () => {
  try {
    const page = await fetch(BASE + '/'); assert.strictEqual(page.status, 200); assert((await page.text()).includes('Phiên bản 1.2.0')); console.log('  ✓ Máy chủ phục vụ file game v1.0');
    const h = await api({ action: 'create', name: 'Mứt Dừa<script>' }); assert(h.ok && /^[A-Z0-9]{4}$/.test(h.code)); console.log('  ✓ Tạo phòng, mã', h.code);
    const A = listen(h.code, h.token);
    const g = await api({ action: 'join', code: h.code, name: 'Bánh Chưng' }); assert(g.ok && g.role === 'player' && g.seat === 1);
    const B = listen(h.code, g.token);
    const s = await api({ action: 'join', code: h.code.toLowerCase(), name: 'Mứt Gừng' }); assert(s.ok && s.role === 'spectator'); console.log('  ✓ Người thứ 3 vào với vai Khán giả');
    const C = listen(h.code, s.token);
    await until(() => A.last && A.last.players.length === 2 && A.last.spectators.length === 1 && A.last.players.every((p) => p.online));
    assert.strictEqual(A.last.players[0].name, 'Mứt Dừascript'); console.log('  ✓ Biệt danh được làm sạch, không lộ token:', !JSON.stringify(A.last).includes(h.token));
    assert.strictEqual((await api({ action: 'start', code: h.code, token: g.token })).ok, false); console.log('  ✓ Chỉ chủ phòng bắt đầu được');
    assert.strictEqual((await api({ action: 'start', code: h.code, token: h.token })).ok, true);
    await until(() => C.last && C.last.phase === 'spin' && C.last.waitShake); assert.strictEqual(C.last.xSeat, null);
    assert(!(await api({ action: 'shake', code: h.code, token: s.token })).ok); console.log('  ✓ Khán giả không lắc ống xăm được');
    assert((await api({ action: 'shake', code: h.code, token: g.token })).ok);
    await until(() => !C.last.waitShake); const xSeat = C.last.xSeat; console.log('  ✓ Gieo quẻ: ghế', xSeat, 'đi trước (X)');
    await until(() => C.last.phase === 'countdown', 12000); await until(() => C.last.phase === 'play'); console.log('  ✓ Đếm ngược 3 giây rồi vào ván');
    const tokX = xSeat === 0 ? h.token : g.token, tokO = xSeat === 0 ? g.token : h.token;
    const bad = await api({ action: 'move', code: h.code, token: tokO, r: 0, c: 0 }); assert(!bad.ok); console.log('  ✓ Không cho đi sai lượt:', bad.error);
    assert(!(await api({ action: 'move', code: h.code, token: s.token, r: 0, c: 0 })).ok); console.log('  ✓ Khán giả không đặt quân được');
    // X: hàng 12, cột 5..11 ; O chặn trái ở (12,4) rồi đi linh tinh
    const xs = [5, 6, 7, 8, 9, 10, 11], os = [[12, 4], [0, 0], [0, 2], [0, 4], [0, 6], [0, 8]];
    for (let i = 0; i < 7; i++) {
      const r1 = await api({ action: 'move', code: h.code, token: tokX, r: 12, c: xs[i] }); assert(r1.ok, r1.error);
      if (i < 6) { const r2 = await api({ action: 'move', code: h.code, token: tokO, r: os[i][0], c: os[i][1] }); assert(r2.ok, r2.error); }
    }
    assert(!(await api({ action: 'move', code: h.code, token: tokX, r: 12, c: 5 })).ok);
    await until(() => B.last.phase === 'over');
    assert.strictEqual(B.last.result.winnerSeat, xSeat); assert.strictEqual(B.last.result.reason, 'line'); assert.strictEqual(B.last.winLine.length, 7); assert.strictEqual(B.last.score[xSeat], 1);
    console.log('  ✓ Hàng 7 chặn 1 đầu → thắng, tỷ số', B.last.score.join('-'));
    await api({ action: 'cheer', code: h.code, token: s.token, kind: 'fire' });
    await until(() => A.cheers.length && B.cheers.length && C.cheers.length); assert.strictEqual(A.cheers[0].kind, 'fire'); console.log('  ✓ Pháo hoa của khán giả tới mọi màn hình');
    assert((await api({ action: 'newRound', code: h.code, token: g.token })).ok);
    await until(() => A.last.waitShake && A.last.round === 2); assert((await api({ action: 'shake', code: h.code, token: h.token })).ok);
    await until(() => A.last.phase === 'play' && A.last.round === 2, 15000); console.log('  ✓ Ván mới: giữ tỷ số', A.last.score.join('-'), ', gieo quẻ lại');
    const room = rooms.get(h.code); room.turnStart -= 181000; // giả lập hết 3 phút
    await until(() => A.last.phase === 'over'); assert.strictEqual(A.last.result.reason, 'timeout');
    const loser = A.last.turn === 1 ? A.last.xSeat : 1 - A.last.xSeat; assert.strictEqual(A.last.result.winnerSeat, 1 - loser); console.log('  ✓ Hết 3 phút → thua');
    await api({ action: 'leave', code: h.code, token: g.token });
    await until(() => A.closed && C.closed); assert(!rooms.has(h.code)); console.log('  ✓ Người chơi rời phòng → phòng đóng, dữ liệu xoá:', A.closed.reason, A.closed.name);
    console.log('\nMáy chủ: đạt toàn bộ'); [A, B, C].forEach((x) => x.stop()); process.exit(0);
  } catch (e) { console.error('LỖI', e); process.exit(1); }
});
