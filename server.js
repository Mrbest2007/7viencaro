'use strict';
/*
 * Bảy Viên Ngọc Caro — máy chủ phiên bản 1.2.0
 * Node.js thuần, không cần cài thư viện. Chạy: node server.js
 * - Phục vụ file game (bay-vien-ngoc-caro-v1.2.0.html) tại "/"
 * - Đồng bộ phòng bằng Server-Sent Events (GET /events) + POST /api
 * - Chỉ giữ phòng trong bộ nhớ; không lưu tên thật, email hay dữ liệu cá nhân nào.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VERSION = '1.2.0';
const PORT = Number(process.env.PORT) || 3000;
const HTML_FILE = path.join(__dirname, 'bay-vien-ngoc-caro-v1.2.0.html');

const N = 25;                 // bàn cờ 25×25
const WIN = 7;                // 7 quân liên tiếp
const CLOCK_MS = 3 * 60 * 1000;
const SPIN_MS = 7500;         // thời gian diễn hoạt gieo quẻ (tính từ lúc bấm lắc)
const AUTO_SHAKE_MS = 30000;  // không ai bấm thì tự lắc để ván không bị treo
const FORTUNE_COUNT = 12;
const COUNT_MS = 3000;        // đếm ngược 3 giây
const GRACE_MS = 60 * 1000;   // người chơi mất kết nối quá 60 giây thì đóng phòng
const MAX_ROOMS = 1000;
const MAX_SPECTATORS = 50;
const ROOM_MAX_AGE = 12 * 60 * 60 * 1000;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const rooms = new Map();

/* ---------- Luật chơi (giống hệt bản trong file HTML) ---------- */
// Trả về mảng ô thắng nếu nước vừa đặt tạo hàng >= 7 quân không bị chặn cả 2 đầu.
// Mép bàn cờ tính là bị chặn; chỉ xét ô liền kề hai đầu hàng.
function checkWin(board, r, c, p) {
  const opp = p === 1 ? 2 : 1;
  const inside = (y, x) => y >= 0 && y < N && x >= 0 && x < N;
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (const [dr, dc] of dirs) {
    const line = [[r, c]];
    let y = r + dr, x = c + dc;
    while (inside(y, x) && board[y * N + x] === p) { line.push([y, x]); y += dr; x += dc; }
    const blockedA = !inside(y, x) || board[y * N + x] === opp;
    y = r - dr; x = c - dc;
    while (inside(y, x) && board[y * N + x] === p) { line.unshift([y, x]); y -= dr; x -= dc; }
    const blockedB = !inside(y, x) || board[y * N + x] === opp;
    if (line.length >= WIN && !(blockedA && blockedB)) return line;
  }
  return null;
}

/* ---------- Tiện ích ---------- */
const now = () => Date.now();
const newToken = () => crypto.randomBytes(16).toString('hex');
function cleanName(name) {
  const s = String(name || '').replace(/[\u0000-\u001f\u007f<>"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return s || 'Khách';
}
function newCode() {
  for (let i = 0; i < 200; i++) {
    let code = '';
    for (let j = 0; j < 4; j++) code += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!rooms.has(code)) return code;
  }
  return null;
}
function emptyBoard() { return new Array(N * N).fill(0); }

function makeRoom(code, hostToken, hostName) {
  return {
    code, createdAt: now(),
    players: [{ token: hostToken, name: hostName, clients: new Set(), offSince: now() }],
    spectators: new Map(),
    phase: 'lobby', board: emptyBoard(), xSeat: null, turn: 1,
    clocks: { 1: CLOCK_MS, 2: CLOCK_MS }, turnStart: 0,
    score: [0, 0], round: 0, matchId: null, moveCount: 0, lastMove: null,
    winLine: null, result: null, phaseEndsAt: 0, timers: [], cheerAt: new Map()
  };
}

function seatOf(room, token) { return room.players.findIndex((p) => p.token === token); }
function remaining(room, p) {
  if (room.phase === 'play' && room.turn === p) return Math.max(0, room.clocks[p] - (now() - room.turnStart));
  return room.clocks[p];
}

function publicState(room, token) {
  const seat = seatOf(room, token);
  const role = seat >= 0 ? 'player' : (room.spectators.has(token) ? 'spectator' : 'none');
  return {
    v: VERSION, code: room.code, phase: room.phase,
    players: room.players.map((p, i) => ({ seat: i, name: p.name, online: p.clients.size > 0 })),
    spectators: [...room.spectators.values()].map((s) => s.name),
    xSeat: room.xSeat, turn: room.turn,
    waitShake: !!room.waitShake, autoAt: room.autoAt || 0, fortune: room.fortune, spinMs: SPIN_MS,
    clocks: { 1: remaining(room, 1), 2: remaining(room, 2) },
    serverNow: now(), score: room.score, round: room.round, matchId: room.matchId,
    board: room.board.join(''), moveCount: room.moveCount, lastMove: room.lastMove,
    winLine: room.winLine, result: room.result, phaseEndsAt: room.phaseEndsAt,
    you: { role, seat }
  };
}

/* ---------- SSE ---------- */
function send(res, type, data) {
  try { res.write('event: ' + type + '\ndata: ' + JSON.stringify(data) + '\n\n'); } catch (e) { /* bỏ qua */ }
}
function eachClient(room, fn) {
  room.players.forEach((p) => p.clients.forEach((res) => fn(res, p.token)));
  room.spectators.forEach((s, token) => s.clients.forEach((res) => fn(res, token)));
}
function broadcast(room) {
  if (!rooms.has(room.code)) return;
  eachClient(room, (res, token) => send(res, 'state', publicState(room, token)));
}
function dissolve(room, reason, name) {
  room.timers.forEach(clearTimeout);
  eachClient(room, (res) => { send(res, 'closed', { reason, name: name || '' }); try { res.end(); } catch (e) { /* */ } });
  rooms.delete(room.code);
}

/* ---------- Diễn biến ván ---------- */
function startRound(room) {
  room.timers.forEach(clearTimeout); room.timers = [];
  room.board = emptyBoard(); room.moveCount = 0; room.lastMove = null;
  room.winLine = null; room.result = null; room.round += 1;
  room.matchId = crypto.randomBytes(16).toString('hex');
  room.xSeat = null; room.fortune = null;    // chưa lắc thì chưa có kết quả
  room.turn = 1; room.clocks = { 1: CLOCK_MS, 2: CLOCK_MS };
  room.phase = 'spin'; room.phaseEndsAt = 0; room.waitShake = true; room.autoAt = now() + AUTO_SHAKE_MS;
  broadcast(room);
  room.timers.push(setTimeout(() => shake(room), AUTO_SHAKE_MS));
}

function shake(room) {
  if (!rooms.has(room.code) || room.phase !== 'spin' || !room.waitShake) return;
  room.timers.forEach(clearTimeout); room.timers = [];
  room.waitShake = false; room.autoAt = 0;
  room.xSeat = crypto.randomInt(2);          // ai trúng thì cầm X (Hoa Mai) và đi trước
  room.fortune = crypto.randomInt(FORTUNE_COUNT);
  room.phaseEndsAt = now() + SPIN_MS;
  broadcast(room);
  room.timers.push(setTimeout(() => {
    if (!rooms.has(room.code)) return;
    room.phase = 'countdown'; room.phaseEndsAt = now() + COUNT_MS; broadcast(room);
    room.timers.push(setTimeout(() => {
      if (!rooms.has(room.code)) return;
      room.phase = 'play'; room.turnStart = now(); room.phaseEndsAt = 0; broadcast(room);
    }, COUNT_MS));
  }, SPIN_MS));
}

function finish(room, winnerSeat, reason) {
  room.phase = 'over';
  room.result = { winnerSeat, reason };
  if (winnerSeat !== null) room.score[winnerSeat] += 1;
  broadcast(room);
}

function playMove(room, seat, r, c) {
  if (room.phase !== 'play') return 'Ván chưa bắt đầu';
  const sym = seat === room.xSeat ? 1 : 2;
  if (sym !== room.turn) return 'Chưa tới lượt bạn';
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= N || c < 0 || c >= N) return 'Ô không hợp lệ';
  if (room.board[r * N + c] !== 0) return 'Ô đã có quân';
  const left = remaining(room, sym);
  if (left <= 0) { room.clocks[sym] = 0; finish(room, 1 - seat, 'timeout'); return null; }
  room.clocks[sym] = left;
  room.board[r * N + c] = sym; room.moveCount += 1; room.lastMove = [r, c];
  const line = checkWin(room.board, r, c, sym);
  if (line) { room.winLine = line; finish(room, seat, 'line'); return null; }
  if (room.moveCount >= N * N) { finish(room, null, 'draw'); return null; }
  room.turn = sym === 1 ? 2 : 1; room.turnStart = now();
  broadcast(room);
  return null;
}

/* ---------- API ---------- */
function handleApi(body) {
  const action = String(body.action || '');
  if (action === 'create') {
    if (rooms.size >= MAX_ROOMS) return { ok: false, error: 'Máy chủ đang quá tải, thử lại sau' };
    const code = newCode(); if (!code) return { ok: false, error: 'Không tạo được mã phòng' };
    const token = newToken();
    rooms.set(code, makeRoom(code, token, cleanName(body.name)));
    return { ok: true, code, token, role: 'player', seat: 0 };
  }
  const code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  const room = rooms.get(code);
  if (!room) return { ok: false, error: 'Không tìm thấy phòng ' + (code || '') };
  const token = String(body.token || '');
  const seat = token ? seatOf(room, token) : -1;
  const spec = token ? room.spectators.get(token) : null;

  if (action === 'join') {
    if (seat >= 0) return { ok: true, code, token, role: 'player', seat };
    if (spec) return { ok: true, code, token, role: 'spectator', seat: -1 };
    const t = newToken(); const name = cleanName(body.name);
    if (room.players.length < 2 && room.phase === 'lobby') {
      room.players.push({ token: t, name, clients: new Set(), offSince: now() });
      broadcast(room);
      return { ok: true, code, token: t, role: 'player', seat: room.players.length - 1 };
    }
    if (room.spectators.size >= MAX_SPECTATORS) return { ok: false, error: 'Phòng đã quá đông người xem' };
    room.spectators.set(t, { name, clients: new Set(), offSince: now() });
    broadcast(room);
    return { ok: true, code, token: t, role: 'spectator', seat: -1 };
  }
  if (seat < 0 && !spec) return { ok: false, error: 'Bạn không ở trong phòng này' };

  switch (action) {
    case 'rename': {
      const name = cleanName(body.name);
      if (seat >= 0) room.players[seat].name = name; else spec.name = name;
      broadcast(room); return { ok: true };
    }
    case 'start': {
      if (seat !== 0) return { ok: false, error: 'Chỉ chủ phòng mới bắt đầu được ván' };
      if (room.players.length < 2) return { ok: false, error: 'Cần đủ 2 người chơi' };
      if (room.phase !== 'lobby' && room.phase !== 'over') return { ok: false, error: 'Ván đang diễn ra' };
      startRound(room); return { ok: true };
    }
    case 'newRound': {
      if (seat < 0) return { ok: false, error: 'Chỉ người chơi mới bắt đầu ván mới được' };
      if (room.phase !== 'over') return { ok: false, error: 'Ván chưa kết thúc' };
      startRound(room); return { ok: true };
    }
    case 'shake': {
      if (seat < 0) return { ok: false, error: 'Chỉ người chơi mới lắc ống xăm được' };
      if (body.matchId && body.matchId !== room.matchId) return { ok: false, error: 'Ván đó đã kết thúc' };
      shake(room); return { ok: true };
    }
    case 'move': {
      if (seat < 0) return { ok: false, error: 'Khán giả không đặt quân được' };
      if (body.matchId && body.matchId !== room.matchId) return { ok: false, error: 'Ván đó đã kết thúc' };
      const err = playMove(room, seat, Number(body.r), Number(body.c));
      return err ? { ok: false, error: err } : { ok: true };
    }
    case 'cheer': {
      const kind = body.kind === 'fire' ? 'fire' : 'clap';
      const last = room.cheerAt.get(token) || 0;
      if (now() - last < 400) return { ok: true };
      room.cheerAt.set(token, now());
      const name = seat >= 0 ? room.players[seat].name : spec.name;
      eachClient(room, (res) => send(res, 'cheer', { kind, name }));
      return { ok: true };
    }
    case 'leave': {
      if (seat >= 0) dissolve(room, 'left', room.players[seat].name);
      else { room.spectators.get(token).clients.forEach((res) => { try { res.end(); } catch (e) { /* */ } }); room.spectators.delete(token); broadcast(room); }
      return { ok: true };
    }
    default: return { ok: false, error: 'Yêu cầu không hợp lệ' };
  }
}

/* ---------- Dọn dẹp & hết giờ ---------- */
setInterval(() => {
  const t = now();
  for (const room of [...rooms.values()]) {
    if (room.phase === 'play') {
      const p = room.turn;
      if (remaining(room, p) <= 0) {
        room.clocks[p] = 0;
        const loserSeat = p === 1 ? room.xSeat : 1 - room.xSeat;
        finish(room, 1 - loserSeat, 'timeout');
      }
    }
    const gone = room.players.find((p) => p.clients.size === 0 && t - p.offSince > GRACE_MS);
    if (gone) { dissolve(room, 'disconnected', gone.name); continue; }
    if (t - room.createdAt > ROOM_MAX_AGE) { dissolve(room, 'expired'); continue; }
    let changed = false;
    room.spectators.forEach((s, tok) => { if (s.clients.size === 0 && t - s.offSince > GRACE_MS) { room.spectators.delete(tok); changed = true; } });
    if (changed) broadcast(room);
  }
}, 200);

setInterval(() => {
  rooms.forEach((room) => eachClient(room, (res) => { try { res.write(': ping\n\n'); } catch (e) { /* */ } }));
}, 20000);

/* ---------- HTTP ---------- */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    fs.readFile(HTML_FILE, (err, data) => {
      if (err) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Thiếu file bay-vien-ngoc-caro-v1.2.0.html cạnh server.js'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
    return;
  }
  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json' }, CORS));
    return res.end(JSON.stringify({ ok: true, version: VERSION, rooms: rooms.size }));
  }
  if (req.method === 'GET' && url.pathname === '/events') {
    const room = rooms.get(String(url.searchParams.get('code') || '').toUpperCase());
    const token = String(url.searchParams.get('token') || '');
    const member = room && (room.players.find((p) => p.token === token) || room.spectators.get(token));
    if (!member) { res.writeHead(404, CORS); return res.end(); }
    res.writeHead(200, Object.assign({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    }, CORS));
    res.write('retry: 2000\n\n');
    member.clients.add(res);
    broadcast(room);
    req.on('close', () => {
      member.clients.delete(res);
      if (member.clients.size === 0) member.offSince = now();
      if (rooms.has(room.code)) broadcast(room);
    });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api') {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; if (raw.length > 4096) req.destroy(); });
    req.on('end', () => {
      let out;
      try { out = handleApi(JSON.parse(raw || '{}')); } catch (e) { out = { ok: false, error: 'Dữ liệu không hợp lệ' }; }
      res.writeHead(out.ok ? 200 : 400, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, CORS));
      res.end(JSON.stringify(out));
    });
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Không tìm thấy');
});

if (require.main === module) {
  server.listen(PORT, () => console.log('Bảy Viên Ngọc Caro v' + VERSION + ' đang chạy tại http://localhost:' + PORT));
}
module.exports = { checkWin, server, rooms, N, WIN };
