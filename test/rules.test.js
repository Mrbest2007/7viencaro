// Kiểm thử luật thắng (máy chủ) + so khớp với bản trong HTML + AI tự đấu
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { checkWin, N } = require('../server.js');

function board(rows) { // rows: [[r, c, p], ...]
  const b = new Array(N * N).fill(0);
  rows.forEach(([r, c, p]) => { b[r * N + c] = p; });
  return b;
}
function line(r, c0, len, p, dr = 0, dc = 1) { const out = []; for (let i = 0; i < len; i++) out.push([r + dr * i, c0 + dc * i, p]); return out; }
let pass = 0;
function t(name, fn) { fn(); pass++; console.log('  ✓', name); }

console.log('Luật thắng');
t('7 quân ngang không bị chặn → thắng', () => { const b = board(line(10, 5, 7, 1)); assert(checkWin(b, 10, 8, 1)); });
t('6 quân → chưa thắng', () => { const b = board(line(10, 5, 6, 1)); assert(!checkWin(b, 10, 8, 1)); });
t('O X X X X X X X O → chưa thắng (chặn 2 đầu)', () => { const b = board([...line(10, 5, 7, 1), [10, 4, 2], [10, 12, 2]]); assert(!checkWin(b, 10, 8, 1)); });
t('Chặn 1 đầu → thắng', () => { const b = board([...line(10, 5, 7, 1), [10, 4, 2]]); assert(checkWin(b, 10, 8, 1)); });
t('O _ X X X X X X X O → thắng (ô trống xen giữa)', () => { const b = board([...line(10, 5, 7, 1), [10, 3, 2], [10, 12, 2]]); assert(checkWin(b, 10, 8, 1)); });
t('8 quân liên tiếp → thắng', () => { const b = board(line(10, 5, 8, 1)); const w = checkWin(b, 10, 8, 1); assert(w && w.length === 8); });
t('Sát mép trái + đầu kia bị chặn → chưa thắng (mép tính là chặn)', () => { const b = board([...line(3, 0, 7, 1), [3, 7, 2]]); assert(!checkWin(b, 3, 3, 1)); });
t('Sát mép trái, đầu kia trống → thắng', () => { const b = board(line(3, 0, 7, 1)); assert(checkWin(b, 3, 0, 1)); });
t('Hàng 25 quân kín từ mép tới mép → chưa thắng (2 đầu là mép)', () => { const b = board(line(0, 0, 25, 1)); assert(!checkWin(b, 0, 12, 1)); });
t('Dọc 7 quân → thắng', () => { const b = board(line(4, 9, 7, 2, 1, 0)); assert(checkWin(b, 7, 9, 2)); });
t('Chéo xuôi 7 quân → thắng', () => { const b = board(line(2, 2, 7, 1, 1, 1)); assert(checkWin(b, 5, 5, 1)); });
t('Chéo ngược 7 quân bị chặn 2 đầu → chưa thắng', () => { const b = board([...line(2, 15, 7, 1, 1, -1), [1, 16, 2], [9, 8, 2]]); assert(!checkWin(b, 5, 12, 1)); });
t('Bị cắt ngang bởi quân đối phương → chưa thắng', () => { const b = board([...line(10, 5, 3, 1), [10, 8, 2], ...line(10, 9, 4, 1)]); assert(!checkWin(b, 10, 9, 1)); });

console.log('Bản luật trong HTML trùng với máy chủ');
const html = fs.readFileSync(path.join(__dirname, '..', 'dist', 'bay-vien-ngoc-caro-v1.2.0.html'), 'utf8');
const app = html.split('<script>').pop().split('</script>')[0];
const cw = app.slice(app.indexOf('function checkWin'), app.indexOf('/* ================= Máy (AI)'));
const clientCheck = new Function('N', 'WIN', cw + '; return checkWin;')(25, 7);
t('1000 bàn cờ ngẫu nhiên cho cùng kết quả', () => {
  for (let k = 0; k < 1000; k++) {
    const b = new Array(N * N).fill(0);
    for (let i = 0; i < 400; i++) b[Math.floor(Math.random() * N * N)] = 1 + (Math.random() < 0.5 ? 0 : 1);
    const r = Math.floor(Math.random() * N), c = Math.floor(Math.random() * N); b[r * N + c] = 1;
    assert.deepStrictEqual(!!clientCheck(b, r, c, 1), !!checkWin(b, r, c, 1));
  }
});

console.log('Máy (AI)');
const aiSrc = app.slice(app.indexOf('var AI = (function'), app.indexOf('/* ================= Âm thanh'));
const AI = new Function('N', 'WIN', aiSrc + '; return AI;')(25, 7);
t('Máy thấy nước thắng ngay', () => { const b = board(line(12, 5, 6, 2)); const m = AI.pick(b, 2, 'de'); assert(checkWin((b[m[0] * N + m[1]] = 2, b), m[0], m[1], 2)); });
t('Máy (Trung bình) chặn nước thắng của người', () => { const b = board([...line(12, 5, 6, 1), [11, 11, 2]]); const m = AI.pick(b, 2, 'tb'); assert(m[0] === 12 && (m[1] === 4 || m[1] === 11)); });
function selfPlay(a, bLevel) {
  const b = new Array(N * N).fill(0); let turn = 1;
  for (let mv = 0; mv < N * N; mv++) {
    const lv = turn === 1 ? a : bLevel;
    const [r, c] = AI.pick(b, turn, lv);
    assert(b[r * N + c] === 0, 'Máy đặt vào ô đã có quân');
    b[r * N + c] = turn;
    if (checkWin(b, r, c, turn)) return turn;
    turn = turn === 1 ? 2 : 1;
  }
  return 0;
}
t('Máy tự đấu không lỗi & Khó thắng Dễ đa số', () => {
  let hardWins = 0; const games = 10;
  for (let g = 0; g < games; g++) { const w = g % 2 ? selfPlay('kho', 'de') : selfPlay('de', 'kho'); if ((g % 2 && w === 1) || (!(g % 2) && w === 2)) hardWins++; }
  console.log('     Khó thắng Dễ', hardWins + '/' + games);
  assert(hardWins >= 7);
});
t('Tốc độ nghĩ của máy Khó < 150ms/nước', () => {
  const b = new Array(N * N).fill(0); for (let i = 0; i < 60; i++) b[(8 + (i % 9)) * N + 8 + Math.floor(i / 9)] = 1 + (i % 2);
  const t0 = Date.now(); for (let i = 0; i < 5; i++) AI.pick(b, 1, 'kho'); const per = (Date.now() - t0) / 5;
  console.log('     ' + per.toFixed(0) + 'ms/nước'); assert(per < 150);
});
console.log('\nĐạt ' + pass + ' bài kiểm thử');
process.exit(0);
