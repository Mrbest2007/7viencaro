// Cần: npm install playwright  (và có Chrome/Chromium). Đặt CHROME_PATH nếu muốn dùng Chrome có sẵn.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
require('fs').mkdirSync(path.join(__dirname, '..', 'shots'), { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '..', 'dist'), env: Object.assign({}, process.env, { PORT: '3123' }) });
  await wait(600);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true };
  async function page(opts) { const ctx = await browser.newContext(opts); await ctx.addInitScript(() => { if (location.protocol === 'http:') window.BVN_SERVER = location.origin; }); const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); return p; }
  const URL = 'http://localhost:3123/';
  const A = await page(phone);
  await A.goto(URL); await wait(800);
  await A.screenshot({ path: path.join(__dirname, '..', 'shots') + '/1-home.png' });
  await A.click('#btn-create'); await A.fill('#m-name-i', 'Mứt Dừa'); await A.click('#m-name-ok');
  await A.waitForSelector('#scr-lobby.on'); await wait(400);
  const code = await A.textContent('#code-sm');
  await A.screenshot({ path: path.join(__dirname, '..', 'shots') + '/2-lobby-1.png' });
  const B = await page(phone);
  await B.goto(URL + '?room=' + code); await B.fill('#m-name-i', 'Bánh Chưng'); await B.click('#m-name-ok');
  await B.waitForSelector('#scr-lobby.on');
  const C = await page(phone);
  await C.goto(URL); await C.fill('#join-code', code.toLowerCase()); await C.click('#join-form button'); await C.fill('#m-name-i', 'Mứt Gừng'); await C.click('#m-name-ok');
  const T = await page({ viewport: { width: 1280, height: 720 } });
  await T.goto(URL + '?room=' + code); await T.fill('#m-name-i', 'TV phòng khách'); await T.click('#m-name-ok');
  await wait(900);
  await A.screenshot({ path: path.join(__dirname, '..', 'shots') + '/2-lobby-2.png' });
  await T.screenshot({ path: path.join(__dirname, '..', 'shots') + '/7-tv-lobby.png' });
  await A.click('#btn-start');
  await wait(1200); await A.screenshot({ path: path.join(__dirname, '..', 'shots') + '/3-spin-shake.png' });
  await wait(1800); await B.screenshot({ path: path.join(__dirname, '..', 'shots') + '/3-spin-reveal.png' });
  await wait(1200); await C.screenshot({ path: path.join(__dirname, '..', 'shots') + '/3-spin-count.png' });
  await A.waitForSelector('#scr-game.on', { timeout: 8000 }); await wait(500);
  const st = await A.evaluate(() => window.BVN.state());
  const X = st.xSeat === 0 ? A : B, O = st.xSeat === 0 ? B : A;
  async function tap(p, r, c) {
    const box = await p.evaluate(([r, c]) => { const b = document.getElementById('board').getBoundingClientRect(); return { x: b.left + (c + 0.5) * b.width / 25, y: b.top + (r + 0.5) * b.height / 25 }; }, [r, c]);
    await p.mouse.click(box.x, box.y); await wait(120);
  }
  async function play(p, r, c) { await tap(p, r, c); await tap(p, r, c); await wait(250); }
  const xs = [8, 9, 10, 11, 12, 13, 14], os = [[12, 7], [10, 10], [10, 12], [14, 10], [14, 12], [11, 9]];
  for (let i = 0; i < 6; i++) { await play(X, 12, xs[i]); if (i === 2) { await play(O, os[i][0], os[i][1]); continue; } await play(O, os[i][0], os[i][1]); }
  await tap(X, 12, 14); await wait(300);
  await X.screenshot({ path: path.join(__dirname, '..', 'shots') + '/4-game-select.png' });
  await C.click('[data-cheer="fire"]'); await wait(500);
  await C.screenshot({ path: path.join(__dirname, '..', 'shots') + '/6-spectator.png' });
  await T.screenshot({ path: path.join(__dirname, '..', 'shots') + '/8-tv-game.png' });
  await tap(X, 12, 14); await wait(1300);
  await X.screenshot({ path: path.join(__dirname, '..', 'shots') + '/5-result-win.png' });
  await O.screenshot({ path: path.join(__dirname, '..', 'shots') + '/5-result-lose.png' });
  await T.screenshot({ path: path.join(__dirname, '..', 'shots') + '/8-tv-result.png' });
  const fin = await A.evaluate(() => window.BVN.state());
  console.log('Kết quả:', JSON.stringify(fin.result), 'tỷ số', fin.score, 'hàng', fin.winLine && fin.winLine.length);
  // Chơi với máy (mở file trực tiếp, không cần máy chủ)
  const D = await page(phone);
  await D.goto('file://' + path.join(__dirname, '..', 'dist', 'bay-vien-ngoc-caro-v1.0.1.html'));
  await D.click('.chip[data-level="kho"]'); await D.click('#btn-ai'); await D.fill('#m-name-i', 'Hạt Dưa'); await D.click('#m-name-ok');
  await D.waitForSelector('#scr-game.on', { timeout: 9000 }); await wait(400);
  let moves = 0;
  for (let k = 0; k < 40; k++) {
    const s = await D.evaluate(() => window.BVN.state());
    if (s.phase === 'over') break;
    const mySym = s.xSeat === 0 ? 1 : 2;
    if (s.turn === mySym) {
      const b = s.board; let cell = null;
      for (let d = 0; d < 300 && !cell; d++) { const r = Math.floor(Math.random() * 9) + 8, c = Math.floor(Math.random() * 9) + 8; if (b[r * 25 + c] === '0') cell = [r, c]; }
      await play(D, cell[0], cell[1]); moves++;
    } else await wait(300);
  }
  const ds = await D.evaluate(() => window.BVN.state());
  console.log('Chơi với máy (Khó): người đi', moves, 'nước, trạng thái', ds.phase, JSON.stringify(ds.result), 'số quân', ds.moveCount);
  await D.screenshot({ path: path.join(__dirname, '..', 'shots') + '/9-ai.png' });
  // Rời phòng
  await B.click('#scr-game [data-act="leave"]'); await B.click('#m-confirm-ok'); await wait(800);
  console.log('A sau khi B rời phòng: màn', await A.evaluate(() => document.querySelector('.screen.on').id), '| thông báo:', await A.evaluate(() => document.getElementById('toast').innerText));
  console.log('Lỗi JS:', errors.length ? errors : 'không có');
  await browser.close(); srv.kill(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
