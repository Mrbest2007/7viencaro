(function () {
'use strict';

/* ================= Hằng số ================= */
var VERSION = '1.2.0';
var N = 25, WIN = 7, CLOCK_MS = 180000, SPIN_MS = 3400, COUNT_MS = 3000, CELL = 30;
var LEVELS = { de: 'Dễ', tb: 'Trung bình', kho: 'Khó' };
var NAMES = ['Bánh Chưng', 'Bánh Tét', 'Mứt Dừa', 'Mứt Gừng', 'Mứt Sen', 'Củ Kiệu', 'Dưa Hành', 'Hạt Dưa', 'Câu Đối', 'Lồng Đèn', 'Pháo Hồng', 'Nồi Bánh', 'Cành Đào', 'Chè Kho', 'Giò Lụa', 'Bánh Phu Thê'];
var SERVER = String(window.BVN_SERVER || '').replace(/\/+$/, '') || (/^https?:$/.test(location.protocol) ? location.origin : '');

var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var ss = {
  get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* */ } },
  del: function (k) { try { sessionStorage.removeItem(k); } catch (e) { /* */ } }
};
var ls = {
  get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* */ } }
};
var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
function randName() { return NAMES[Math.floor(Math.random() * NAMES.length)]; }
function cleanName(s) { s = String(s || '').replace(/[\u0000-\u001f\u007f<>"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16); return s || 'Khách'; }
function fmt(ms) { var t = Math.max(0, Math.ceil(ms / 1000)); var m = Math.floor(t / 60), s = t % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }

/* ================= Luật chơi (giống hệt máy chủ) ================= */
// Thắng khi có hàng >= 7 quân liên tiếp không bị chặn cả 2 đầu (mép bàn cờ tính là bị chặn).
function checkWin(board, r, c, p) {
  var opp = p === 1 ? 2 : 1;
  var inside = function (y, x) { return y >= 0 && y < N && x >= 0 && x < N; };
  var dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (var d = 0; d < 4; d++) {
    var dr = dirs[d][0], dc = dirs[d][1];
    var line = [[r, c]];
    var y = r + dr, x = c + dc;
    while (inside(y, x) && board[y * N + x] === p) { line.push([y, x]); y += dr; x += dc; }
    var blockedA = !inside(y, x) || board[y * N + x] === opp;
    y = r - dr; x = c - dc;
    while (inside(y, x) && board[y * N + x] === p) { line.unshift([y, x]); y -= dr; x -= dc; }
    var blockedB = !inside(y, x) || board[y * N + x] === opp;
    if (line.length >= WIN && !(blockedA && blockedB)) return line;
  }
  return null;
}

/* ================= Máy (AI) ================= */
var AI = (function () {
  var WINV = 1e9;
  var TABLE = { 1: [0, 1, 4], 2: [0, 12, 70], 3: [0, 150, 900], 4: [0, 1500, 12000], 5: [0, 30000, 250000], 6: [0, 1000000, 5000000] };
  function inside(y, x) { return y >= 0 && y < N && x >= 0 && x < N; }
  // Điểm nếu người p đặt quân vào (r,c)
  function evalCell(b, r, c, p) {
    var opp = p === 1 ? 2 : 1, total = 0;
    var dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (var d = 0; d < 4; d++) {
      var dr = dirs[d][0], dc = dirs[d][1];
      var f = 0, y = r + dr, x = c + dc;
      while (inside(y, x) && b[y * N + x] === p) { f++; y += dr; x += dc; }
      var endF = !inside(y, x) || b[y * N + x] === opp;
      var spaceF = 0;
      while (inside(y, x) && b[y * N + x] !== opp && spaceF < 7) { spaceF++; y += dr; x += dc; }
      var k = 0; y = r - dr; x = c - dc;
      while (inside(y, x) && b[y * N + x] === p) { k++; y -= dr; x -= dc; }
      var endB = !inside(y, x) || b[y * N + x] === opp;
      var spaceB = 0;
      while (inside(y, x) && b[y * N + x] !== opp && spaceB < 7) { spaceB++; y -= dr; x -= dc; }
      var len = 1 + f + k;
      var open = (endF ? 0 : 1) + (endB ? 0 : 1);
      if (len >= WIN) { if (open > 0) return WINV; continue; }
      if (len + spaceF + spaceB < WIN) continue;      // hàng chết, không thể đủ 7
      total += TABLE[len][open];
    }
    return total;
  }
  function candidates(b) {
    var list = [], seen = {}, any = false;
    for (var i = 0; i < N * N; i++) {
      if (!b[i]) continue; any = true;
      var r = (i / N) | 0, c = i % N;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
        var y = r + dy, x = c + dx;
        if (!inside(y, x) || b[y * N + x]) continue;
        var key = y * N + x; if (seen[key]) continue; seen[key] = 1; list.push([y, x]);
      }
    }
    if (!any) list.push([12 + Math.floor(Math.random() * 3) - 1, 12 + Math.floor(Math.random() * 3) - 1]);
    return list;
  }
  function scoreAll(b, me, defW) {
    var opp = me === 1 ? 2 : 1;
    return candidates(b).map(function (rc) {
      var atk = evalCell(b, rc[0], rc[1], me), def = evalCell(b, rc[0], rc[1], opp);
      var center = -(Math.abs(rc[0] - 12) + Math.abs(rc[1] - 12)) * 0.5;
      return { r: rc[0], c: rc[1], atk: atk, def: def, s: atk + def * defW + center };
    }).sort(function (a, b2) { return b2.s - a.s; });
  }
  function pick(board, me, level) {
    var b = board.slice();
    var defW = level === 'kho' ? 0.95 : level === 'tb' ? 0.85 : 0.6;
    var list = scoreAll(b, me, defW);
    if (!list.length) return [12, 12];
    var win = list.find(function (m) { return m.atk >= WINV; });
    if (win) return [win.r, win.c];
    var mustBlock = list.filter(function (m) { return m.def >= WINV; });
    if (level === 'de') {
      if (mustBlock.length && Math.random() < 0.55) return [mustBlock[0].r, mustBlock[0].c];
      var pool = list.slice(0, Math.random() < 0.3 ? 12 : 4);
      var m = pool[Math.floor(Math.random() * pool.length)];
      return [m.r, m.c];
    }
    if (mustBlock.length) { mustBlock.sort(function (a, c) { return c.atk - a.atk; }); return [mustBlock[0].r, mustBlock[0].c]; }
    if (level === 'tb') {
      var m2 = (list.length > 1 && Math.random() < 0.2) ? list[1] : list[0];
      return [m2.r, m2.c];
    }
    // Khó: nhìn trước 1 nước của đối thủ
    var opp = me === 1 ? 2 : 1, best = null, bestV = -Infinity;
    list.slice(0, 8).forEach(function (m) {
      b[m.r * N + m.c] = me;
      var reply = scoreAll(b, opp, 0.9)[0];
      b[m.r * N + m.c] = 0;
      var v = m.s - (reply ? Math.min(reply.atk, 5e6) * 0.6 : 0);
      if (v > bestV) { bestV = v; best = m; }
    });
    return [best.r, best.c];
  }
  return { pick: pick };
})();

/* ================= Âm thanh Tết tự tổng hợp (Web Audio) ================= */
/* Nhật ký âm thanh: luôn ghi bằng console.debug (bật mức Verbose trong DevTools để xem);
   thêm ?audiodebug=1 vào địa chỉ (hoặc localStorage bvn:audiodebug=1) để in bằng console.info + nhịp tim 5 giây/lần.
   Xem nhanh bất cứ lúc nào: BVN_AUDIO.status() */
var AUDIO_DEBUG = /[?&]audiodebug=1/.test(location.search) || ls.get('bvn:audiodebug') === '1';
window.__audioLog = [];
function dlog(tag) {
  try { window.__audioLog.push(((performance.now() / 1000).toFixed(1)) + 's ' + tag); if (window.__audioLog.length > 7) window.__audioLog.shift(); } catch (e) { /* */ }
  try { (AUDIO_DEBUG ? console.info : console.debug).call(console, '[BVN-audio] ' + tag, window.BVN_AUDIO ? window.BVN_AUDIO.status() : ''); } catch (e) { /* */ }
}
var Sfx = (function () {
  var ctx = null, muted = ls.get('bvn:mute') === '1', keep = null, held = false, mediaGain = null, lastSched = 0, listeners = [];
  var master = null, musicBus = null, sfxBus = null, noiseBuf = null;
  var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // iPhone/iPad: phát một đoạn âm thanh im lặng để trình duyệt chuyển sang chế độ "phát nhạc",
  // nhờ vậy tiếng game vẫn kêu khi máy đang gạt nút im lặng.
  function keepAlive(on) {
    if (!isIOS) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* */ }
    if (!keep) {
      var rate = 8000, n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
      var w = function (o, str) { for (var i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
      w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
      v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate, true);
      v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
      for (var i = 0; i < n; i++) v.setUint8(44 + i, 128);
      keep = new Audio(URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })));
      keep.loop = true; keep.setAttribute('playsinline', '');
    }
    if (on) { if (keep.paused) { var pr = keep.play(); if (pr && pr.catch) pr.catch(function () { /* */ }); } } else keep.pause();
  }
  function build() {
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return false;
    ctx = new C();
    ctx.onstatechange = function () { dlog('ctx → ' + ctx.state); if (ctx.state === 'running') ensureMusic(); listeners.forEach(function (f) { try { f(); } catch (e) { /* */ } }); };
    var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(comp);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.42; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.95; sfxBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function ac() {
    if (!ctx && !build()) return null;
    if (ctx.state !== 'running') { var r = ctx.resume(); if (r && r.catch) r.catch(function () { /* */ }); }
    keepAlive(!muted);
    return ctx;
  }

  /* ---------- Nhạc cụ cơ bản ---------- */
  function osc(bus, t, freq, dur, type, vol, o) {
    o = o || {};
    var s = ctx.createOscillator(), g = ctx.createGain(), att = o.attack || 0.006;
    s.type = type; s.frequency.setValueAtTime(freq, t);
    if (o.slide) s.frequency.exponentialRampToValueAtTime(o.slide, t + (o.slideT || dur));
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att);
    if (o.hold) g.gain.setValueAtTime(vol * 0.8, t + dur * o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (o.vib) { var l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(freq * o.vib, t + dur * 0.6); l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + dur + 0.05); }
    s.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + 0.05);
  }
  function hiss(bus, t, dur, vol, freq, q, type, slide) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = type || 'bandpass'; f.Q.value = q || 1; f.frequency.setValueAtTime(freq, t);
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function drum(bus, t, f, vol, dur) { osc(bus, t, f * 1.9, dur || 0.28, 'sine', vol, { slide: f, slideT: 0.07, attack: 0.003 }); hiss(bus, t, 0.045, vol * 0.5, 900, 0.8, 'lowpass'); }
  function wood(bus, t, f, vol) { osc(bus, t, f, 0.07, 'sine', vol, { attack: 0.002 }); hiss(bus, t, 0.025, vol * 1.1, f * 2.2, 6); }
  function gong(bus, t, base, vol, dur) {
    [[1, 1], [1.48, 0.6], [2.02, 0.5], [2.74, 0.32], [3.76, 0.2], [5.1, 0.12]].forEach(function (p, i) {
      osc(bus, t, base * p[0], dur * (1 - i * 0.11), 'sine', vol * p[1], { attack: 0.008, slide: base * p[0] * 0.985 });
      osc(bus, t, base * p[0] * 1.006, dur * 0.7 * (1 - i * 0.1), 'sine', vol * p[1] * 0.5);
    });
    hiss(bus, t, 0.5, vol * 0.7, 5200, 0.7, 'highpass');
  }
  function bell(bus, t, f, vol, dur) { osc(bus, t, f, dur, 'sine', vol); osc(bus, t, f * 2.76, dur * 0.45, 'sine', vol * 0.35); }

  /* ---------- Nhạc nền Xuân: giai điệu ngũ cung (Đô Rê Mi Son La), tự sáng tác ---------- */
  var BPM = 116, STEP = 60 / BPM / 2;
  // Mỗi ô nhịp 8 móc đơn; số = nốt MIDI, 0 = nghỉ, -1 = ngân tiếp
  var MELODY = [
    [76, 79, 81, 79, 76, -1, 74, 76], [79, -1, 81, 84, 81, -1, 79, -1], [76, 74, 72, 74, 76, 79, 76, -1], [74, -1, -1, 76, 74, -1, 0, 0],
    [76, 79, 81, 79, 76, -1, 74, 76], [79, 81, 84, 86, 84, -1, 81, -1], [79, 81, 79, 76, 74, 76, 79, 74], [72, -1, -1, -1, 72, 0, 0, 0],
    [84, -1, 81, 84, 86, -1, 84, 81], [79, -1, 76, 79, 81, -1, -1, 0], [81, 84, 81, 79, 76, -1, 79, 81], [79, -1, 76, 74, 76, -1, -1, 0],
    [72, 74, 76, 79, 76, -1, 74, 72], [74, 76, 79, 81, 79, -1, -1, 0], [84, 86, 88, 86, 84, 81, 79, 81], [84, -1, -1, -1, 84, 0, 0, 0]
  ];
  var ROOTS = [48, 45, 48, 43, 48, 45, 43, 48, 45, 48, 45, 48, 48, 43, 45, 48];
  var PENTA = [0, 2, 4, 7, 9];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  var timer = 0, nextT = 0, step = 0;
  function playStep(i, t) {
    var bar = Math.floor(i / 8) % MELODY.length, k = i % 8, m = MELODY[bar][k], round = Math.floor(i / (8 * MELODY.length));
    if (m > 0) {
      var len = 1; while (k + len < 8 && MELODY[bar][k + len] === -1) len++;
      var f = hz(m), d = len * STEP;
      // đàn tranh (gảy)
      osc(musicBus, t, f, d + 0.35, 'triangle', 0.16, { attack: 0.004 });
      osc(musicBus, t, f * 2, 0.16, 'sine', 0.05);
      hiss(musicBus, t, 0.018, 0.05, f * 4, 3);
      // sáo trúc đệm ở lượt chẵn và các nốt ngân
      if (len > 1 || round % 2 === 1) osc(musicBus, t + 0.01, f, d * 0.98, 'sine', 0.085, { attack: 0.05, hold: 0.7, vib: 0.012 });
    }
    var root = ROOTS[bar];
    if (k === 0 || k === 4) osc(musicBus, t, hz(root), STEP * 2.4, 'triangle', 0.2);
    if (k === 2 || k === 6) osc(musicBus, t, hz(root + 7), STEP * 1.5, 'triangle', 0.12);
    if (k % 2 === 1) osc(musicBus, t, hz(root + 24 + PENTA[(bar + k) % 3 === 0 ? 3 : 0]), 0.22, 'triangle', 0.045);
    // trống, mõ, chũm chọe
    if (k === 0) drum(musicBus, t, 82, 0.3);
    if (k === 4) drum(musicBus, t, 96, 0.2, 0.2);
    if (bar % 4 === 3 && (k === 5 || k === 6 || k === 7)) drum(musicBus, t, 120, 0.13 + (k - 5) * 0.05, 0.14);
    if (k === 2 || k === 6) wood(musicBus, t, 980, 0.07);
    if (k % 2 === 1) hiss(musicBus, t, 0.035, 0.035, 7500, 1, 'highpass');
    if (bar % 4 === 0 && k === 0) hiss(musicBus, t, 0.55, 0.07, 6000, 0.8, 'highpass');
  }
  function schedule() {
    if (ctx && ctx.state !== 'running') { var rr = ctx.resume(); if (rr && rr.catch) rr.catch(function () { /* */ }); }
    if (!ctx || ctx.state !== 'running') return;
    lastSched = performance.now();
    if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.08;
    while (nextT < ctx.currentTime + 0.3) { playStep(step, nextT); step++; nextT += STEP; }
  }
  function startMusic() { if (timer || muted || held || !ctx || document.hidden) return; nextT = 0; lastSched = performance.now(); timer = setInterval(schedule, 60); dlog('BGM start'); }
  function stopMusic() { if (timer) dlog('BGM stop'); clearInterval(timer); timer = 0; }
  // Một cổng duy nhất để "đảm bảo nhạc nền đang chạy": tạo/resume AudioContext trước, rồi mới lên lịch nốt.
  // Gọi từ mọi cử chỉ, đổi màn, đổi tab, sự kiện statechange và đồng hồ giám sát.
  function ensureMusic() {
    if (muted || held || document.hidden) return;
    if (!ac()) return;
    if (!timer) startMusic();
    else if (ctx.state === 'running' && performance.now() - lastSched > 1500) { dlog('BGM stalled → restart'); stopMusic(); startMusic(); }
  }
  function duck(sec) {
    var t = ctx.currentTime, g = musicBus.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.12, t + 0.15);
    g.setValueAtTime(0.12, t + sec); g.linearRampToValueAtTime(0.42, t + sec + 0.8);
  }
  document.addEventListener('visibilitychange', function () {
    dlog('tab ' + (document.hidden ? 'hidden' : 'visible'));
    if (document.hidden) { stopMusic(); keepAlive(false); } else ensureMusic();
  });

  function fx(fn) { if (muted || !ac()) return; fn(ctx.currentTime + 0.01); }
  function crackers(t, dur) {
    for (var x = 0; x < dur; x += 0.035 + Math.random() * 0.06) {
      hiss(sfxBus, t + x, 0.025 + Math.random() * 0.04, 0.28 + Math.random() * 0.5, 1400 + Math.random() * 3800, 0.8);
      if (Math.random() < 0.16) drum(sfxBus, t + x, 70 + Math.random() * 40, 0.3, 0.14);
    }
  }
  return {
    isMuted: function () { return muted; },
    holdMusic: function (h) { held = !!h; dlog('hold procedural BGM = ' + held); if (held) stopMusic(); else this.revive(); },
    ensure: function () { ensureMusic(); },
    graph: function () { return ac() ? { ctx: ctx, master: master } : null; },
    ctxState: function () { return ctx ? ctx.state : 'none'; },
    onChange: function (f) { listeners.push(f); },
    debug: function () { return { muted: muted, held: held, ctx: ctx ? ctx.state : 'none', timer: !!timer, sinceSched: lastSched ? Math.round(performance.now() - lastSched) : null, step: step, hidden: document.hidden }; },
    // Đưa một thẻ <audio> vào cùng đồ thị âm thanh với nhạc/tiếng game (một ngữ cảnh duy nhất, không giành quyền phát tiếng)
    mediaOut: function (el) {
      if (!ac()) return null;
      try {
        if (!mediaGain) {
          var src = ctx.createMediaElementSource(el);
          mediaGain = ctx.createGain(); mediaGain.gain.value = 0;
          src.connect(mediaGain); mediaGain.connect(master);
        }
      } catch (e) { return null; }
      return mediaGain;
    },
    revive: function () { if (muted || held || !ac()) return; master.gain.value = 1; ensureMusic(); },
    isPlaying: function () { return !!timer; },
    toggle: function () {
      muted = !muted; ls.set('bvn:mute', muted ? '1' : '0'); dlog('mute = ' + muted);
      if (muted) { stopMusic(); keepAlive(false); if (master) master.gain.value = 0; }
      else if (ac()) { master.gain.value = 1; startMusic(); }
      return muted;
    },
    unlock: function () { ensureMusic(); },
    click: function () { fx(function (t) { wood(sfxBus, t, 1250, 0.16); bell(sfxBus, t + 0.035, 1568, 0.09, 0.16); }); },
    chime: function () { fx(function (t) { [1047, 1319, 1568, 2093].forEach(function (f, i) { bell(sfxBus, t + i * 0.08, f, 0.14, 0.5); }); }); },
    select: function () { fx(function (t) { wood(sfxBus, t, 1500, 0.16); }); },
    // Đặt quân: tiếng lật bao lì xì + trống nhỏ
    place: function (sym) {
      fx(function (t) {
        hiss(sfxBus, t, 0.13, 0.4, 900, 1.1, 'bandpass', 4200);
        drum(sfxBus, t + 0.09, sym === 2 ? 128 : 165, 0.5, 0.2);
        wood(sfxBus, t + 0.17, sym === 2 ? 900 : 1180, 0.14);
        bell(sfxBus, t + 0.1, sym === 2 ? 1319 : 1760, 0.06, 0.25);
      });
    },
    // Xóc thẻ tre lạch cạch
    rattle: function (ms) {
      fx(function (t) {
        duck(ms / 1000 + 1.8);
        for (var x = 0; x < ms / 1000; x += 0.13) {
          for (var j = 0; j < 4; j++) { var w = t + x + j * 0.022 + Math.random() * 0.018; wood(sfxBus, w, 750 + Math.random() * 1500, 0.1 + Math.random() * 0.16); }
          hiss(sfxBus, t + x, 0.08, 0.16, 2300, 1.5);
        }
      });
    },
    drop: function () { fx(function (t) { hiss(sfxBus, t, 0.7, 0.22, 400, 1.4, 'bandpass', 3600); osc(sfxBus, t, 330, 0.75, 'triangle', 0.1, { slide: 1320 }); wood(sfxBus, t, 640, 0.25); }); },
    // Chiêng ngân khi mở lá thăm
    reveal: function (big) {
      fx(function (t) {
        duck(big ? 3 : 2);
        gong(sfxBus, t, big ? 196 : 247, 0.24, big ? 3 : 2.2);
        [1319, 1568, 1760, 2093, 2637, 3136].forEach(function (f, i) { bell(sfxBus, t + 0.06 + i * 0.075, f, 0.09, 0.9); });
        if (big) { drum(sfxBus, t, 70, 0.7, 0.5); crackers(t + 0.5, 1.4); }
      });
    },
    ting: function () { fx(function (t) { bell(sfxBus, t, 1760, 0.16, 0.7); bell(sfxBus, t + 0.12, 2349, 0.1, 0.7); }); },
    // Thắng ván: pháo nổ + trống + chiêng
    victory: function () {
      fx(function (t) {
        duck(5);
        crackers(t, 3.2);
        [0, 0.22, 0.44, 0.55, 0.66, 0.88, 1.1, 1.32, 1.43, 1.54, 1.76].forEach(function (x) { drum(sfxBus, t + x, 90, 0.6, 0.26); });
        gong(sfxBus, t + 0.1, 196, 0.2, 2.4); gong(sfxBus, t + 1.98, 262, 0.26, 3);
        [72, 76, 79, 84, 88].forEach(function (m, i) { osc(sfxBus, t + 1.98 + i * 0.11, hz(m), 0.8, 'triangle', 0.16); });
      });
    },
    boom: function () { fx(function (t) { drum(sfxBus, t, 58, 0.55, 0.45); hiss(sfxBus, t, 0.5, 0.35, 700, 0.7, 'lowpass'); crackers(t + 0.15, 0.55); }); },
    clap: function () { fx(function (t) { for (var i = 0; i < 4; i++) hiss(sfxBus, t + i * 0.13 + Math.random() * 0.03, 0.07, 0.5, 1500, 1.5); }); },
    beep: function (go) { fx(function (t) { drum(sfxBus, t, go ? 85 : 130, 0.55, go ? 0.45 : 0.2); if (go) gong(sfxBus, t, 330, 0.12, 1.2); else wood(sfxBus, t, 1100, 0.16); }); },
    lose: function () { fx(function (t) { duck(1.4); osc(sfxBus, t, 523, 0.3, 'triangle', 0.18, { slide: 440 }); osc(sfxBus, t + 0.28, 392, 0.55, 'triangle', 0.18, { slide: 294 }); drum(sfxBus, t + 0.28, 70, 0.35, 0.4); }); }
  };
})();

/* ================= Lớp hiệu ứng: hoa rơi, pháo hoa, vỗ tay, pháo giấy ================= */
var Fx = (function () {
  var cv = $('#fx'), ctx = cv.getContext('2d'), W = 0, H = 0, dpr = 1;
  var petals = [], parts = [], icons = [], last = 0, zoneFn = null;
  var sky = $('#sky'), skyCtx = sky.getContext('2d'), front = ctx, nextAmbient = 1500;
  var clap = window.Path2D ? new Path2D('M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 9.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4.3 13a1.5 1.5 0 0 1 2.4-1.8L8 13') : null;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = sky.width = Math.round(W * dpr); cv.height = sky.height = Math.round(H * dpr);
    var want = Math.max(10, Math.min(28, Math.round(W * H / 26000)));
    while (petals.length < want) petals.push(newPetal(true));
    petals.length = want;
  }
  function newPetal(any) {
    return { x: rnd(-40, W), y: any ? rnd(-20, H) : -20, s: rnd(5, 10), mai: Math.random() < 0.5, whole: Math.random() < 0.3,
      rot: rnd(0, 6.28), vr: rnd(-0.04, 0.04), vy: rnd(0.3, 0.75), drift: rnd(0.35, 0.95), ph: rnd(0, 6.28) };
  }
  function inZone(x, y, zs) {
    for (var i = 0; i < zs.length; i++) { var z = zs[i]; if (x > z.left && x < z.right && y > z.top && y < z.bottom) return true; }
    return false;
  }
  function drawPetal(p) {
    var s = p.s;
    ctx.fillStyle = p.mai ? '#FFD92E' : '#FF79BC'; ctx.strokeStyle = p.mai ? '#E89A00' : '#D9368C'; ctx.lineWidth = 0.8;
    var one = function (q) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(q * 0.9, -q * 0.4, q * 0.7, -q * 1.3, 0, -q * 1.5); ctx.bezierCurveTo(-q * 0.7, -q * 1.3, -q * 0.9, -q * 0.4, 0, 0); ctx.fill(); ctx.stroke(); };
    if (p.whole) {
      for (var i = 0; i < 5; i++) { one(s * 0.6); ctx.rotate(1.2566); }
      ctx.beginPath(); ctx.arc(0, 0, s * 0.28, 0, 6.283); ctx.fillStyle = p.mai ? '#E8741A' : '#D94A7A'; ctx.fill();
    } else {
      ctx.translate(0, s * 0.7); one(s);
      ctx.beginPath(); ctx.ellipse(-s * 0.18, -s * 0.9, s * 0.16, s * 0.35, -0.3, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
    }
  }
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(3, (ts - last) / 16.67) : 1; last = ts;
    var m = reduceMotion ? 0 : dt;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    var zs = zoneFn ? zoneFn() : [];
    var wind = 0.55 + 0.45 * Math.sin(ts / 2600);
    for (var i = 0; i < petals.length; i++) {
      var p = petals[i];
      p.y += p.vy * m; p.x += (wind * p.drift + Math.sin(ts / 900 + p.ph) * 0.5) * m; p.rot += p.vr * m;
      if (p.y > H + 20) { petals[i] = newPetal(false); continue; }
      if (p.x > W + 20) p.x = -20;
      ctx.save(); ctx.globalAlpha = inZone(p.x, p.y, zs) ? 0.12 : 0.92;
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.scale(1, Math.max(0.3, Math.abs(Math.cos(ts / 800 + p.ph))));
      drawPetal(p); ctx.restore();
    }
    skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0); skyCtx.clearRect(0, 0, W, H);
    // pháo hoa nhẹ trên nền trời ở sảnh và phòng chờ
    if (!reduceMotion && ts > nextAmbient) {
      nextAmbient = ts + rnd(1600, 3200);
      if (current === 'home' || current === 'lobby' || current === 'spin') burst(rnd(W * 0.08, W * 0.92), rnd(H * 0.08, H * 0.42), 34, 0.72, true);
    }
    parts = parts.filter(function (q) { return q.age < q.life; });
    parts.forEach(function (q) {
      if (q.wait > 0) { q.wait -= dt; return; }
      ctx = q.bg ? skyCtx : front;
      var a = 1 - q.age / q.life;
      if (q.t === 'flash') {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1;
        var g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 48);
        g.addColorStop(0, 'rgba(255,240,180,' + (a * 0.9) + ')'); g.addColorStop(1, 'rgba(255,200,80,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, 48, 0, 6.283); ctx.fill();
      } else if (q.t === 'spark') {
        q.vx *= 0.975; q.vy = q.vy * 0.975 + 0.045 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = q.c;
        ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 6.283); ctx.fill();
        ctx.globalAlpha = a * 0.35; ctx.beginPath(); ctx.arc(q.x - q.vx * 2.5, q.y - q.vy * 2.5, q.r * 0.8, 0, 6.283); ctx.fill();
      } else {
        q.vx *= 0.985; q.vy = q.vy * 0.985 + 0.22 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, a * 2);
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.scale(1, Math.cos(q.age * 0.2));
        ctx.fillStyle = q.c; ctx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h); ctx.restore();
      }
      q.age += dt;
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    });
    ctx = front; ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    icons = icons.filter(function (i2) { return i2.age < i2.life; });
    icons.forEach(function (ic) {
      ic.age += dt; ic.y += ic.vy * dt;
      var x = ic.x + Math.sin(ic.age / 12 + ic.ph) * 10;
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, (ic.life - ic.age) / 40));
      ctx.translate(x, ic.y); ctx.scale(ic.s, ic.s);
      var g = ctx.createLinearGradient(0, -18, 0, 18);
      g.addColorStop(0, '#FFF2A8'); g.addColorStop(0.5, '#FFD23F'); g.addColorStop(1, '#F59300');
      ctx.fillStyle = g; ctx.strokeStyle = '#FFF6CF'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 18, 0, 6.283); ctx.fill(); ctx.stroke();
      if (clap) { ctx.translate(-12, -12); ctx.strokeStyle = '#8A1200'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(clap); }
      ctx.restore();
    });
  }
  function burst(x, y, n, k, bg, wait) {
    var sets = [['#FFD54A', '#FFF3B0'], ['#FF4D6D', '#FFC2D1'], ['#FF9F1C', '#FFE08A'], ['#FF8FB1', '#FFFFFF'], ['#7CF2A0', '#FFF3B0']];
    var c = sets[Math.floor(Math.random() * sets.length)], w = wait || 0;
    for (var i = 0; i < n; i++) {
      var an = (i / n) * 6.283 + rnd(-0.07, 0.07), sp = (i % 3 === 0 ? rnd(1, 2.2) : rnd(2.8, 4.4)) * k;
      parts.push({ t: 'spark', bg: bg, wait: w, x: x, y: y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: rnd(55, 90), age: 0, c: c[i % 2], r: rnd(1.5, 2.7) * Math.min(1.1, k) });
    }
    parts.push({ t: 'flash', bg: bg, wait: w, x: x, y: y, life: 16, age: 0 });
  }
  addEventListener('resize', resize); resize(); requestAnimationFrame(frame);
  return {
    setZones: function (fn) { zoneFn = fn; },
    firework: function (x, y) {
      if (reduceMotion) return;
      burst(x == null ? rnd(W * 0.2, W * 0.8) : x, y == null ? rnd(H * 0.15, H * 0.45) : y, 56, 1, false);
    },
    // chùm pháo hoa nối tiếp nhau
    festival: function (n) {
      if (reduceMotion) return;
      for (var i = 0; i < n; i++) burst(rnd(W * 0.12, W * 0.88), rnd(H * 0.1, H * 0.55), 54, rnd(0.85, 1.25), false, i * 17 + rnd(0, 8));
    },
    claps: function () {
      if (reduceMotion) return;
      for (var i = 0; i < 5; i++) icons.push({ x: rnd(W * 0.15, W * 0.85), y: H + rnd(10, 80), vy: rnd(-3.2, -2.2), ph: rnd(0, 6.28), age: 0, life: 170, s: rnd(0.9, 1.3) });
    },
    confetti: function (x, y) {
      if (reduceMotion) return;
      var cols = ['#FFD23F', '#E8261C', '#FF8FB1', '#FFFFFF', '#FF9F1C'];
      for (var i = 0; i < 110; i++) parts.push({ t: 'conf', x: x, y: y, vx: rnd(-7, 7), vy: rnd(-12, -3), life: rnd(150, 230), age: 0, c: cols[i % 5], rot: rnd(0, 6.28), vr: rnd(-0.3, 0.3), w: rnd(5, 9), h: rnd(3, 5) });
    }
  };
})();

/* ================= Giao diện chung ================= */
var screens = { home: $('#scr-home'), lobby: $('#scr-lobby'), spin: $('#scr-spin'), game: $('#scr-game') };
var current = 'home';
function show(name) {
  if (current === name) return;
  current = name;
  document.body.classList.toggle('in-game', name === 'game');
  document.body.classList.toggle('at-home', name === 'home');
  Object.keys(screens).forEach(function (k) { screens[k].classList.toggle('on', k === name); });
  if (typeof audioPump === 'function') audioPump('screen → ' + name);
  if (name === 'game') requestAnimationFrame(function () { View.reset(false); });
}
function toast(msg, ms, key) {
  if (key) $$('#toast [data-k="' + key + '"]').forEach(function (o) { o.remove(); });
  var el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; if (key) el.dataset.k = key;
  $('#toast').appendChild(el);
  setTimeout(function () { el.remove(); }, ms || 2800);
}
function updateLayout() {
  var wide = innerWidth >= 1000 && innerWidth > innerHeight;
  document.body.classList.toggle('wide', wide);
}
updateLayout();
addEventListener('resize', function () { updateLayout(); if (current === 'game') View.reset(false); });

Fx.setZones(function () {
  if (current === 'game') {
    var w = $('#board-wrap').getBoundingClientRect(), b = $('#board').getBoundingClientRect();
    return [{ left: Math.max(w.left, b.left), top: Math.max(w.top, b.top), right: Math.min(w.right, b.right), bottom: Math.min(w.bottom, b.bottom) }];
  }
  if (current === 'lobby') return [$('#qr-card').getBoundingClientRect()];
  return [];
});

/* ================= Trang trí Tết: bao lì xì, cây mai, cây đào, rồng, đèn lồng ================= */
(function () {
  var seed = 7;
  function rnd(a, b) { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); }
  function f(n) { return n.toFixed(1); }

  // Bảy bao lì xì xếp vòng cung trên đầu linh vật
  var coin = '<circle cx="19" cy="31" r="9" fill="url(#g-gold)" stroke="#9A5E0C"/><circle cx="19" cy="31" r="6.4" fill="none" stroke="#B86A00" stroke-width=".8"/><rect x="16" y="28" width="6" height="6" fill="#B3100E" stroke="#9A5E0C" stroke-width=".8"/>';
  var mai = '<use href="#s-mai" x="8" y="20" width="22" height="22"/>';
  function word(w) { return '<circle cx="19" cy="31" r="12.5" fill="url(#g-gold)" stroke="#FFF6CF"/><text x="19" y="34.6" text-anchor="middle" font-family="Baloo 2, system-ui, sans-serif" font-weight="800" font-size="10.5" fill="#A80E10">' + w + '</text>'; }
  var motifs = [coin, mai, word('Phúc'), word('Lộc'), word('Thọ'), mai, coin];
  $('#gems').innerHTML = motifs.map(function (m, i) {
    var deg = 200 + i * (140 / 6), a = deg * Math.PI / 180;
    var x = 124 * Math.cos(a) - 19, y = 108 + 82 * Math.sin(a) - 27;
    return '<div class="gem" style="left:calc(50% + ' + f(x) + 'px);top:' + f(y) + 'px;--r:' + f((deg - 270) * 0.42) + 'deg;animation-delay:' + f(-(i % 2) * 0.52) + 's">' +
      '<svg viewBox="0 0 38 54"><rect x="1.5" y="1.5" width="35" height="51" rx="5" fill="url(#g-lx-b)" stroke="url(#g-gold)" stroke-width="2.4"/>' +
      '<path d="M2.5 9 Q19 24 35.500 9" fill="none" stroke="url(#g-gold)" stroke-width="1.8"/><rect x="5" y="44.500" width="28" height="3" rx="1.5" fill="url(#g-gold)" opacity=".85"/>' + m + '</svg><i></i></div>';
  }).join('');

})();

/* ================= Mây Tết nhiều lớp (trôi bằng transform) ================= */
(function () {
  function cloud(x, y, k, fill) {
    return "<g transform='translate(" + x + ' ' + y + ') scale(' + k + ")'><path d='M6 40C-4 38-3 24 9 24C7 12 23 7 30 16C32 0 60-3 66 14C76 5 94 12 90 25C104 23 108 40 94 41C80 43 24 43 6 40Z' fill='" + fill + "'/>" +
      "<path d='M30 30C20 31 19 17 30 17C39 17 40 28 32 27M66 28C54 30 51 11 66 12C79 13 79 28 68 26C62 25 63 19 68 20M-26 47H74M20 54H128' fill='none'/></g>";
  }
  function tile(w, h, list, fill, alpha) {
    var s = "<svg xmlns='http://www.w3.org/2000/svg' width='" + w + "' height='" + h + "' viewBox='0 0 " + w + ' ' + h + "' stroke='#FFE08A' opacity='" + alpha + "' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'>" +
      list.map(function (c) { return cloud(c[0], c[1], c[2], fill); }).join('') + '</svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(s) + '")';
  }
  $('.cloud-far i').style.backgroundImage = tile(340, 250, [[40, 30, 0.55], [215, 150, 0.45]], 'none', 0.13);
  $('.cloud-mid i').style.backgroundImage = tile(560, 390, [[50, 70, 0.95], [340, 255, 0.8]], 'rgba(255,196,80,.22)', 0.17);
  $('.cloud-near i').style.backgroundImage = tile(880, 620, [[90, 190, 1.55], [560, 450, 1.3]], 'rgba(255,214,110,.3)', 0.2);
})();

/* ================= Cành mai và cành đào ================= */
(function () {
  var seed = 1;
  function rnd(a, b) { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); }
  function f(n) { return n.toFixed(1); }
  function bez(p, t) { var u = 1 - t; return [0, 1].map(function (i) { return u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]; }); }
  // Cành gỗ thon dần, viền sáng phía trên, vài mắt gỗ
  function limb(p, w0, w1, peach) {
    var L = [], R = [], hi = [], knots = '';
    for (var i = 0; i <= 26; i++) {
      var t = i / 26, a = bez(p, t), b = bez(p, Math.min(1, t + 0.01)), c = bez(p, Math.max(0, t - 0.01));
      var dx = b[0] - c[0], dy = b[1] - c[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
      var w = (w0 + (w1 - w0) * t) / 2 * (1 + 0.1 * Math.sin(t * 23));
      L.push(f(a[0] + nx * w) + ' ' + f(a[1] + ny * w)); R.unshift(f(a[0] - nx * w) + ' ' + f(a[1] - ny * w));
      hi.push(f(a[0] - nx * w * 0.45) + ' ' + f(a[1] - ny * w * 0.45));
      if (w0 > 8 && i % 7 === 4) knots += '<ellipse cx="' + f(a[0] + nx * w * 0.2) + '" cy="' + f(a[1] + ny * w * 0.2) + '" rx="' + f(w * 0.5) + '" ry="' + f(w * 0.26) + '" transform="rotate(' + f(Math.atan2(dy, dx) * 180 / Math.PI) + ' ' + f(a[0]) + ' ' + f(a[1]) + ')" fill="#2E1408" opacity=".45"/>';
    }
    return '<path d="M' + L.join('L') + 'L' + R.join('L') + 'Z" fill="url(#g-wood' + (peach ? 'p' : 'm') + ')" stroke="#3A190A" stroke-width="1" stroke-linejoin="round"/>' +
      '<path d="M' + hi.join('L') + '" fill="none" stroke="#E3A26B" stroke-width="' + f(Math.max(0.7, w0 * 0.11)) + '" stroke-linecap="round" opacity=".65"/>' + knots;
  }
  function flower(x, y, s, peach) {
    var tilt = rnd(0, 1), sq = tilt < 0.3 ? rnd(0.62, 0.78) : 1;
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + f(rnd(-40, 40)) + ') scale(1 ' + f(sq) + ') rotate(' + f(rnd(0, 72)) + ')"><use href="#' + (peach ? 'b-dao' : 'b-mai') + '" x="' + f(-s / 2) + '" y="' + f(-s / 2) + '" width="' + f(s) + '" height="' + f(s) + '"/></g>';
  }
  function bud(x, y, s, ang, peach) {
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + f(ang) + ') scale(' + f(s / 20) + ')"><path d="M0 8Q1 3 0 0" stroke="#5E7A1E" stroke-width="2" fill="none"/>' +
      '<path d="M0 2C-9 0-8-13 0-17C8-13 9 0 0 2Z" fill="url(#g-' + (peach ? 'bdao' : 'bmai') + ')" stroke="' + (peach ? '#A01863' : '#C67C00') + '" stroke-width="1"/>' +
      '<path d="M0 3C-6 3-8-3-7-7C-4-3-2-2 0-5C2-2 4-3 7-7C8-3 6 3 0 3Z" fill="' + (peach ? '#7C3A22' : '#6F9A25') + '"/></g>';
  }
  function leaf(x, y, s, ang, peach) {
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') rotate(' + f(ang) + ') scale(' + f(s / 20) + ')"><path d="M0 0C5-7 15-8 22 0C15 7 5 6 0 0Z" fill="' + (peach ? '#6FA83C' : '#8DBA2E') + '" stroke="#436B16" stroke-width=".9"/><path d="M1 0H18" stroke="#DCEFA0" stroke-width=".8"/></g>';
  }
  function bloomOn(p, from, to, n, s0, s1, spread, peach) {
    var out = '';
    for (var i = 0; i < n; i++) {
      var t = from + (to - from) * ((i + rnd(0.1, 0.9)) / n), a = bez(p, t), side = i % 2 ? 1 : -1;
      var ox = rnd(-spread, spread) * 0.7, oy = side * rnd(spread * 0.25, spread);
      var x = a[0] + ox, y = a[1] + oy, ang = Math.atan2(ox, -oy) * 180 / Math.PI;
      out += '<path d="M' + f(a[0]) + ' ' + f(a[1]) + 'Q' + f(a[0] + ox * 0.3) + ' ' + f(a[1] + oy * 0.7) + ' ' + f(x) + ' ' + f(y) + '" fill="none" stroke="#4C2410" stroke-width="1.8" stroke-linecap="round"/>';
      var k = rnd(0, 1);
      if (k < 0.2) out += bud(x, y, rnd(13, 19), ang, peach);
      else { if (k > 0.78) out += leaf(x, y, rnd(13, 19), ang - 90 + rnd(-50, 50), peach); out += flower(x, y, rnd(s0, s1), peach); }
    }
    var tip = bez(p, 1);
    return out + (to >= 1 ? bud(tip[0], tip[1], 17, 65 + rnd(-20, 20), peach) : '');
  }
  function spray(el, peach) {
    seed = peach ? 5303 : 1877;
    var main = [[-24, 372], [60, 300], [96, 196], [250, 176]], low = [[56, 292], [130, 296], [190, 262], [300, 288]];
    var up = [[78, 252], [62, 190], [118, 130], [104, 62]], tip = [[198, 182], [262, 168], [300, 112], [372, 112]], twig = [[150, 192], [172, 150], [214, 128], [226, 90]];
    var base = limb(low, 11, 2, peach) + limb(up, 12, 2, peach) + limb(main, 30, 7, peach) +
      bloomOn(low, 0.3, 1, 7, 27, 40, 22, peach) + bloomOn(up, 0.3, 1, 7, 25, 38, 22, peach) + bloomOn(main, 0.3, 0.78, 5, 30, 46, 24, peach);
    var front = limb(twig, 7, 1.5, peach) + limb(tip, 9, 1.8, peach) + bloomOn(twig, 0.25, 1, 5, 24, 36, 20, peach) + bloomOn(tip, 0.1, 1, 8, 26, 42, 23, peach) +
      flower(204, 186, 52, peach) + flower(92, 214, 46, peach);
    el.innerHTML = '<svg viewBox="0 0 400 360">' + base + '</svg><svg class="tip" viewBox="0 0 400 360">' + front + '</svg>';
  }
  spray($('.spray.mai'), false); spray($('.spray.dao'), true);
})();

/* ================= Rồng vàng (vẽ trên canvas, uốn lượn theo thời gian) ================= */
(function () {
  var cv = $('#dragon'), g = cv.getContext('2d'), W = 440, H = 210, TAU = Math.PI * 2;
  var CTRL = [[112, 80], [150, 46], [208, 36], [250, 70], [266, 118], [310, 140], [352, 116], [368, 86], [398, 82], [412, 100]];
  var N = 96, YOFF = 20;
  function catmull(u) {
    var n = CTRL.length - 1, i = Math.min(n - 1, Math.floor(u * n)), t = u * n - i;
    var p0 = CTRL[Math.max(0, i - 1)], p1 = CTRL[i], p2 = CTRL[i + 1], p3 = CTRL[Math.min(n, i + 2)];
    return [0, 1].map(function (k) { return 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t); });
  }
  var REST = []; for (var i = 0; i <= N; i++) REST.push(catmull(i / N));
  function radius(u) { return u < 0.3 ? 18 + 4 * Math.sin(u / 0.3 * Math.PI / 2) : 3.5 + 18.5 * Math.pow(1 - (u - 0.3) / 0.7, 0.85); }
  var S_ = [];  // xương sống ở khung hình hiện tại
  // Sóng chạy dọc thân: mỗi đốt i lệch pha theo i (sin(t·ω − i·k)), biên độ tăng dần về phía đuôi
  var REST_ANG = Math.atan2(REST[8][1] - REST[0][1], REST[8][0] - REST[0][0]);
  function wp(i, t) {
    var p = REST[i], u = i / N, ph = t * 1.6 - u * 7.5, A = 3 + 8 * Math.pow(u, 0.85);
    return [p[0] + Math.cos(ph) * 2.6 * u, p[1] + Math.sin(ph) * A + Math.sin(t * 0.8 - u * 3.2) * 1.8 * (1 - u)];
  }
  function slopeAt(t) { var a = wp(0, t), b = wp(8, t); return Math.atan2(b[1] - a[1], b[0] - a[0]) - REST_ANG; }
  function pose(t) {
    var pts = REST.map(function (p, i) { return wp(i, t); });
    S_ = pts.map(function (p, i) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      return { x: p[0], y: p[1], tx: dx / d, ty: dy / d, nx: dy / d, ny: -dx / d, r: radius(i / N) };   // n = phía lưng
    });
  }
  function at(i, k) { var s = S_[i]; return [s.x + s.nx * s.r * k, s.y + s.ny * s.r * k]; }
  function grad(c, x0, y0, x1, y1, stops) { var gr = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); return gr; }
  function shape(c, d, fill, line, lw) { var p = new Path2D(d); if (fill) { c.fillStyle = fill; c.fill(p); } if (line) { c.strokeStyle = line; c.lineWidth = lw || 1; c.stroke(p); } }
  // ngọn lửa/bờm: gốc (x,y), hướng ang, dài len, rộng w, độ cong bend
  function flame(c, x, y, ang, len, w, bend, c0, c1) {
    c.save(); c.translate(x, y); c.rotate(ang);
    c.beginPath(); c.moveTo(0, -w / 2);
    c.bezierCurveTo(len * 0.35, -w * 0.85, len * 0.62, -w * 0.1 + bend * 0.2, len, bend);
    c.bezierCurveTo(len * 0.66, bend * 0.4 + w * 0.18, len * 0.35, w * 0.7, 0, w / 2); c.closePath();
    c.fillStyle = grad(c, 0, 0, len, bend, [[0, c0], [1, c1]]); c.fill(); c.strokeStyle = 'rgba(140,56,0,.85)'; c.lineWidth = 0.8; c.stroke();
    c.beginPath(); c.moveTo(2, 0); c.quadraticCurveTo(len * 0.45, -w * 0.22, len * 0.8, bend * 0.7); c.strokeStyle = 'rgba(255,248,200,.75)'; c.stroke();
    c.restore();
  }
  function leg(c, i, dx, dy, ex, ey, far, t) {
    var s = S_[i], hx = s.x, hy = s.y + 4, kx = hx + dx, ky = hy + dy, fx = kx + ex, fy = ky + ey + Math.sin(t * 1.5 + i) * 1.6;
    var dark = far ? '#B8690A' : '#F2A814', edge = '#7A3A00';
    flame(c, kx, ky, Math.atan2(-ey, -ex) + 0.5 + Math.sin(t * 3 + i) * 0.1, 24, 11, -7, '#F26A12', '#FFD23F');
    c.lineCap = 'round'; c.lineJoin = 'round';
    [[edge, 2.4], [dark, 0]].forEach(function (pass) {
      c.strokeStyle = pass[0];
      c.lineWidth = 15 + pass[1]; c.beginPath(); c.moveTo(hx, hy); c.quadraticCurveTo(hx + dx * 0.9, hy + dy * 0.25, kx, ky); c.stroke();
      c.lineWidth = 9 + pass[1]; c.beginPath(); c.moveTo(kx, ky); c.lineTo(fx, fy); c.stroke();
    });
    if (!far) { c.strokeStyle = 'rgba(255,240,170,.85)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(hx - 2, hy - 1); c.quadraticCurveTo(hx + dx * 0.8, hy + dy * 0.2 - 2, kx - 1, ky - 2); c.lineTo(fx - 1, fy - 2); c.stroke(); }
    var a = Math.atan2(ey, ex);
    [-0.95, -0.32, 0.32, 0.95].forEach(function (o) {
      var jx = fx + Math.cos(a + o) * 9, jy = fy + Math.sin(a + o) * 9;
      c.strokeStyle = edge; c.lineWidth = 5.6; c.beginPath(); c.moveTo(fx, fy); c.lineTo(jx, jy); c.stroke();
      c.strokeStyle = dark; c.lineWidth = 3.6; c.beginPath(); c.moveTo(fx, fy); c.lineTo(jx, jy); c.stroke();
      c.beginPath(); c.moveTo(jx, jy); c.quadraticCurveTo(jx + Math.cos(a + o) * 8, jy + Math.sin(a + o) * 8, jx + Math.cos(a + o + 0.9) * 9, jy + Math.sin(a + o + 0.9) * 9);
      c.strokeStyle = '#FFF4D0'; c.lineWidth = 2.2; c.stroke();
    });
  }
  function body(c, t) {
    var i, a, b;
    // vây lưng hình lửa
    for (i = N - 5; i >= 3; i -= 4) {
      var s = S_[i], p = at(i, 0.72), back = Math.atan2(s.ty, s.tx), up = Math.atan2(s.ny, s.nx), diff = Math.atan2(Math.sin(back - up), Math.cos(back - up));
      flame(c, p[0], p[1], up + diff * 0.42 + Math.sin(t * 3 - i * 0.35) * 0.09, s.r * 0.75 + 12, s.r * 0.62 + 3, diff > 0 ? 6 : -6, '#F4710F', '#FFE066');
    }
    c.beginPath();
    for (i = 0; i <= N; i++) { a = at(i, 1); if (i) c.lineTo(a[0], a[1]); else c.moveTo(a[0], a[1]); }
    for (i = N; i >= 0; i--) { b = at(i, -1); c.lineTo(b[0], b[1]); }
    c.closePath();
    c.fillStyle = '#F5AC12'; c.fill(); c.save(); c.clip();
    // khối tròn: nhiều dải sáng tối dọc thân
    function band(k, width, color) { c.strokeStyle = color; c.lineCap = 'round'; for (var j = 0; j < N; j += 3) { var e = Math.min(N, j + 3); c.lineWidth = S_[j].r * width; c.beginPath(); var q = at(j, k); c.moveTo(q[0], q[1]); for (var m = j + 1; m <= e; m++) { q = at(m, k); c.lineTo(q[0], q[1]); } c.stroke(); } }
    band(0.42, 0.85, '#FFC928'); band(-0.15, 0.4, '#EC960A');
    // vảy
    c.lineWidth = 1.1;
    [[0.74, 0], [0.38, 1], [0.02, 0], [-0.3, 1]].forEach(function (row) {
      for (var j = 2 + row[1]; j < N - 2; j += 2) {
        var s = S_[j], q = at(j, row[0]), r = s.r * 0.27, an = Math.atan2(s.ty, s.tx);
        c.beginPath(); c.arc(q[0], q[1], r, an - 1.5, an + 1.5); c.strokeStyle = 'rgba(150,68,0,.78)'; c.stroke();
        c.beginPath(); c.arc(q[0] - s.tx * 1.4, q[1] - s.ty * 1.4, r, an - 1, an + 1); c.strokeStyle = 'rgba(255,242,160,.75)'; c.stroke();
      }
    });
    // bụng chia đốt
    c.beginPath();
    for (i = 0; i <= N; i++) { a = at(i, -0.46); if (i) c.lineTo(a[0], a[1]); else c.moveTo(a[0], a[1]); }
    for (i = N; i >= 0; i--) { b = at(i, -1.05); c.lineTo(b[0], b[1]); }
    c.closePath(); c.fillStyle = '#FFE9A6'; c.fill(); c.strokeStyle = '#B86A00'; c.lineWidth = 1; c.stroke();
    for (i = 1; i < N - 3; i += 2) { a = at(i, -0.47); b = at(i + 1, -1.05); c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo((a[0] + b[0]) / 2 + S_[i].tx * 3, (a[1] + b[1]) / 2 + S_[i].ty * 3, b[0], b[1]); c.strokeStyle = '#D18F1C'; c.stroke(); }
    band(-0.98, 0.22, 'rgba(120,45,0,.42)'); band(0.96, 0.2, 'rgba(130,50,0,.38)'); band(0.55, 0.12, 'rgba(255,253,222,.5)');
    c.restore();
    c.strokeStyle = '#8A4300'; c.lineWidth = 1.3; c.lineJoin = 'round';
    [1, -1].forEach(function (k) { c.beginPath(); for (var j = 0; j <= N; j++) { var q = at(j, k); if (j) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); } c.stroke(); });
  }
  function tail(c, t) {
    var s = S_[N], a = Math.atan2(s.ty, s.tx);
    [[-1.7, 30, 12, -9], [-1.15, 40, 14, -12], [-0.55, 34, 13, 8], [0.05, 38, 12, 11], [0.75, 24, 10, 9]].forEach(function (v, i) {
      flame(c, s.x - s.tx * 4, s.y - s.ty * 4, a + v[0] * 0.8 - 0.25 + Math.sin(t * 1.6 - 8.4 - i * 0.55) * 0.24 + Math.sin(t * 3.2 + i * 1.3) * 0.06, v[1] * 0.92, v[2], v[3] + Math.sin(t * 2.4 + i) * 3, '#F2640E', '#FFE45C');
    });
  }
  /* ---------- Đầu rồng: vẽ sẵn một lần để nét ---------- */
  var head = document.createElement('canvas'), HK = 5, HW = 190, HH = 160, OX = 112, OY = 82;
  var mane = document.createElement('canvas');
  function paintMane() {
    mane.width = HW * HK; mane.height = HH * HK;
    var c = mane.getContext('2d'); c.scale(HK, HK); c.translate(OX, OY); c.lineJoin = 'round'; c.lineCap = 'round';
    // bờm
    [[8, -24, -1.05, 50, 17, 12], [14, -14, -0.6, 60, 19, 10], [17, -2, -0.18, 62, 19, 8], [16, 10, 0.25, 54, 18, -9], [10, 20, 0.7, 46, 16, -10], [0, 26, 1.2, 32, 13, -8]].forEach(function (m) { flame(c, m[0] - 4, m[1], m[2], m[3], m[4], m[5], '#E8480C', '#FFC226'); });
    [[8, -18, -0.82, 38, 11, 8], [12, -6, -0.38, 42, 11, 6], [12, 6, 0.06, 40, 11, -5], [6, 16, 0.5, 32, 10, -6]].forEach(function (m) { flame(c, m[0], m[1], m[2], m[3], m[4], m[5], '#FF9A12', '#FFEC7A'); });
  }
  function paintHead() {
    head.width = HW * HK; head.height = HH * HK;
    var c = head.getContext('2d'); c.scale(HK, HK); c.translate(OX, OY); c.lineJoin = 'round'; c.lineCap = 'round';
    // sừng
    function horn(d, w, col) {
      var p = new Path2D(d); c.strokeStyle = '#6E3600'; c.lineWidth = w + 2.2; c.stroke(p); c.strokeStyle = col; c.lineWidth = w; c.stroke(p);
      c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = w * 0.25; c.stroke(p);
    }
    horn('M-4 -26C2 -44 16 -52 34 -55M13 -47C12 -57 16 -64 22 -70M26 -53C34 -58 40 -60 46 -68', 4.6, '#D99016');
    horn('M-18 -28C-16 -50 -4 -63 16 -72M-11 -53C-18 -60 -19 -68 -16 -76M2 -66C4 -72 5 -76 3 -81', 6, '#FFD65A');
    // tai
    shape(c, 'M4 -20C18 -36 34 -34 40 -30C30 -26 26 -14 12 -9Z', '#F7A81A', '#7A3A00', 1.2);
    shape(c, 'M10 -20C19 -29 27 -30 33 -29C25 -24 21 -17 13 -14Z', '#C8350E');
    // hàm dưới và miệng
    shape(c, 'M-10 4C-30 12 -52 12 -72 8C-70 22 -64 30 -52 34C-34 42 -12 36 8 24C12 14 4 4 -10 4Z', '#7E0A0A', '#5A2400', 1);
    shape(c, 'M-18 19C-34 16 -48 20 -62 15C-58 26 -44 29 -22 25Z', '#E8433A', '#8A1210', 0.8);
    shape(c, 'M-66 24C-54 28 -36 28 -18 19C-8 14 2 10 10 12C14 24 2 36 -16 40C-36 45 -58 40 -66 24Z', grad(c, 0, 12, 0, 42, [[0, '#FFCE35'], [1, '#C77508']]), '#6E3600', 1.4);
    shape(c, 'M-62 25L-59 16L-55 27ZM-50 28L-47 22L-43 28ZM-38 27L-35 21L-31 25Z', '#FFFDF0', '#8A5A10', 0.6);
    // râu cằm
    [[-46, 38, 1.35, 22, 8, -7], [-32, 40, 1.05, 28, 10, -8], [-18, 39, 0.8, 28, 10, -8], [-4, 33, 0.5, 30, 11, -8]].forEach(function (m) { flame(c, m[0], m[1] - 2, m[2], m[3], m[4], m[5], '#F4710F', '#FFDD55'); });
    // hàm trên
    var up = 'M14 -8C12 -28 -4 -36 -18 -31C-26 -34 -36 -28 -40 -18C-50 -17 -60 -18 -68 -22C-80 -26 -90 -18 -88 -8C-87 0 -82 6 -76 8C-66 5 -56 10 -45 8C-33 11 -22 9 -12 4C-2 10 12 6 14 -8Z';
    shape(c, up, grad(c, -30, -32, -22, 14, [[0, '#FFF09A'], [0.4, '#FFC924'], [1, '#D9820A']]), '#6E3600', 1.5);
    shape(c, 'M-76 6L-73 19L-68 7ZM-62 8L-60 15L-56 9ZM-50 9L-48 15L-44 9ZM-30 9L-28 18L-23 8Z', '#FFFDF0', '#8A5A10', 0.6);
    c.strokeStyle = 'rgba(140,64,0,.8)'; c.lineWidth = 1.1;
    [[-62, -14], [-54, -12], [-46, -11], [-58, -6], [-50, -4], [-8, -2], [0, -9], [-2, 2], [6, -1]].forEach(function (q) { c.beginPath(); c.arc(q[0], q[1], 4, -0.9, 1.5); c.stroke(); });
    shape(c, 'M-84 -9C-70 -5 -50 -1 -22 -2', null, 'rgba(140,64,0,.75)', 1.2);
    shape(c, 'M-72 -18C-62 -13 -50 -14 -40 -15', null, 'rgba(255,250,205,.9)', 2.2);
    // mũi
    shape(c, 'M-88 -12C-92 -24 -78 -31 -70 -24C-64 -18 -70 -9 -79 -11C-84 -12 -83 -18 -78 -18', grad(c, 0, -28, 0, -9, [[0, '#FFE56E'], [1, '#E89208']]), '#6E3600', 1.4);
    // gò má và mắt
    flame(c, -8, 1, 0.12, 34, 13, -9, '#F39A10', '#FFE45C');
    shape(c, 'M-40 -17C-36 -28 -20 -29 -14 -18C-20 -9 -34 -9 -40 -17Z', '#FFFBEA', '#5A2400', 1.4);
    c.fillStyle = '#E8330F'; c.beginPath(); c.arc(-28, -18, 6, 0, TAU); c.fill();
    c.fillStyle = '#230600'; c.beginPath(); c.ellipse(-29, -18, 2, 5, 0.1, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(-31, -21, 1.8, 0, TAU); c.fill();
    // mày lửa
    [[-31, -28, -0.75, 24, 9, 9], [-25, -30, -0.4, 36, 11, 10], [-18, -28, -0.08, 34, 9, 8]].forEach(function (m) { flame(c, m[0], m[1], m[2], m[3], m[4], m[5], '#E8590C', '#FFE45C'); });
    shape(c, 'M-45 -19C-40 -34 -24 -37 -10 -27C-20 -29 -31 -28 -39 -18Z', '#FFD53A', '#6E3600', 1.2);
    // trán: bảo châu
    c.fillStyle = '#E8261C'; c.strokeStyle = '#FFF0A8'; c.lineWidth = 1.6; c.beginPath(); c.arc(-4, -24, 4.2, 0, TAU); c.fill(); c.stroke();
  }
  paintMane(); paintHead();
  function whisker(c, x, y, pts, t, ph) {
    var w = function (k) { return Math.sin((t - 0.4) * 2.1 + ph + k) * (3 + k * 2.6); };
    [['#8A4300', 3.6], ['#FFE680', 2]].forEach(function (v) {
      c.strokeStyle = v[0]; c.lineWidth = v[1]; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y);
      c.bezierCurveTo(pts[0], pts[1] + w(1), pts[2], pts[3] + w(2), pts[4], pts[5] + w(3)); c.stroke();
    });
  }
  function pearl(c, x, y, t) {
    var gr = c.createRadialGradient(x, y, 2, x, y, 28 + Math.sin(t * 3) * 3);
    gr.addColorStop(0, 'rgba(255,250,215,.95)'); gr.addColorStop(0.45, 'rgba(255,205,70,.45)'); gr.addColorStop(1, 'rgba(255,190,60,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(x, y, 32, 0, TAU); c.fill();
    for (var i = 0; i < 4; i++) flame(c, x + Math.cos(t * 1.3 + i * 1.57) * 9, y + Math.sin(t * 1.3 + i * 1.57) * 9, t * 1.3 + i * 1.57 + 0.9, 15, 7, 8, '#FF9A12', '#FFF0A0');
    var p = c.createRadialGradient(x - 3, y - 4, 1, x, y, 11);
    p.addColorStop(0, '#FFFFFF'); p.addColorStop(0.45, '#FFEFA0'); p.addColorStop(1, '#F08A0C');
    c.fillStyle = p; c.beginPath(); c.arc(x, y, 11, 0, TAU); c.fill(); c.strokeStyle = '#FFF8D8'; c.lineWidth = 1; c.stroke();
  }
  function puff(c, x, y, k, alpha) {
    c.save(); c.translate(x, y); c.scale(k, k); c.globalAlpha = alpha;
    shape(c, 'M-34 10C-46 8 -44 -6 -32 -6C-34 -18 -16 -22 -10 -12C-8 -28 20 -28 22 -10C32 -18 46 -8 40 2C52 2 50 14 38 14C20 16 -20 14 -34 10Z', grad(c, 0, -22, 0, 14, [[0, '#FFF4C8'], [1, '#FFB93C']]), '#FFF0B0', 1.4);
    shape(c, 'M-10 3C-20 4 -21 -9 -11 -9C-3 -9 -3 1 -9 0M20 2C8 4 6 -15 20 -14C32 -13 31 2 22 0', null, '#D9760C', 1.5);
    c.restore();
  }
  var k = 1;
  function fit() {
    var w = cv.clientWidth; if (!w) return false;
    var dpr = Math.min(2.5, window.devicePixelRatio || 1), pw = Math.round(w * dpr), ph = Math.round(w * H / W * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    k = pw / W; return true;
  }
  function draw(t) {
    if (!fit()) return;
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
    g.translate(0, YOFF);
    pose(t);
    puff(g, 232 + Math.sin(t * 0.5) * 9, 112 + Math.sin(t * 0.9) * 3, 0.8, 0.7); puff(g, 370 + Math.sin(t * 0.4 + 2) * 8, 150 + Math.sin(t * 0.9 + 2) * 3, 0.62, 0.8);
    leg(g, 20, 8, 27, -19, 11, true, t); leg(g, 67, 7, 22, -17, 8, true, t);
    tail(g, t); body(g, t);
    leg(g, 60, -3, 25, -19, 8, false, t);
    var bob = Math.sin(t * 1.6) * 2.6, s = S_[0];
    var sl = slopeAt(t - 0.18), slM = slopeAt(t - 0.55), slW = slopeAt(t - 0.8);   // đầu → bờm → râu: càng xa càng trễ nhịp
    g.save(); g.translate(s.x - 3, s.y + bob * 0.25); g.rotate(-0.07 + sl * 0.95); g.scale(0.9, 0.9);
    g.save(); g.translate(12, 0); g.rotate((slM - sl) * 1.5 + Math.sin(t * 3.1 - 1) * 0.05); g.translate(-12, 0);
    g.drawImage(mane, -OX, -OY, HW, HH); g.restore();
    g.drawImage(head, -OX, -OY, HW, HH);
    [[-78, -8, [-100, -26, -86, -54, -58, -58], 0], [-72, 0, [-98, 12, -92, 40, -112, 46], 2.2]].forEach(function (w) {
      g.save(); g.translate(w[0], w[1]); g.rotate((slW - sl) * 1.8); g.translate(-w[0], -w[1]);
      whisker(g, w[0], w[1], w[2], t, w[3]); g.restore();
    });
    g.restore();
    pearl(g, 40, 140 + Math.sin(t * 1.9) * 4 + Math.sin(t * 1.6 - 1.3) * 5, t);
    leg(g, 14, -13, 31, -27, 5, false, t);
    puff(g, 118 + Math.sin(t * 0.6 + 1) * 7, 160 + Math.sin(t * 0.9 + 4) * 3, 0.66, 0.9);
  }
  var lastDraw = 0, still = false;
  (function loop(ts) {
    requestAnimationFrame(loop);
    if (current !== 'home' || (still && reduceMotion)) return;
    if (ts - lastDraw < 15) return;
    lastDraw = ts; draw((ts || 0) / 1000); still = true;
  })(0);
  addEventListener('resize', function () { still = false; });
})();

// Nút loa
(function () {
  var m = $('#m-rules'), openBtn = $('#btn-rules');
  function open() { m.classList.add('on'); var ok = $('#m-rules-ok'); if (ok) ok.focus(); }
  function close() { m.classList.remove('on'); if (openBtn) openBtn.focus(); }
  openBtn.addEventListener('click', open);
  $('#m-rules-ok').addEventListener('click', close);
  m.addEventListener('click', function (e) { if (e.target === m) close(); });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && m.classList.contains('on')) close(); });
})();

/* ---------- Nhạc sảnh (piano Tết, nhúng sẵn trong file, lặp liền mạch) ---------- */
var LobbyMusic = (function () {
  var VOL = 0.5, bytes = null, mode = 'web', lastHold = true;
  var buf = null, decoding = false, src = null, gain = null;                       // Web Audio (chính): cùng AudioContext với nhạc/tiếng game
  var audio = null, gainNode = null, fadeT = 0, cur = 0;                           // thẻ <audio> (dự phòng nếu giải mã thất bại)
  function getBytes() {
    if (bytes) return bytes;
    var bin = atob(document.getElementById('lobby-music-b64').textContent.replace(/\s+/g, ''));
    bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function inLobby() { return current === 'home' || current === 'lobby'; }
  function want() { return inLobby() && !Sfx.isMuted() && !document.hidden; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* */ }

  /* --- Chính: AudioBufferSource lặp trong đồ thị chung. Rời sảnh chỉ là hạ gain rồi stop nút nguồn,
         không có thao tác pause/phiên âm thanh nào có thể làm treo AudioContext của game. --- */
  function startWeb() {
    var g = Sfx.graph(); if (!g) return;
    var ctx = g.ctx;
    if (ctx.state !== 'running') { var r = ctx.resume(); if (r && r.catch) r.catch(function () { /* */ }); }
    if (!buf) {
      if (decoding) return;
      decoding = true;
      var settled = false;
      var ok = function (ab) { if (settled) return; settled = true; decoding = false; buf = ab; dlog('nhạc sảnh: đã giải mã ' + ab.duration.toFixed(0) + 's'); if (want()) startWeb(); };
      var bad = function () { if (settled) return; settled = true; decoding = false; mode = 'html'; dlog('nhạc sảnh: giải mã lỗi → dùng thẻ audio'); if (want()) startHtml(); };
      try { var pr = ctx.decodeAudioData(getBytes().buffer.slice(0), ok, bad); if (pr && pr.catch) pr.catch(bad); } catch (e) { bad(); }
      return;
    }
    if (!src) {
      gain = ctx.createGain(); gain.gain.value = 0; gain.connect(g.master);
      src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(gain); src.start(0);
      dlog('nhạc sảnh: bắt đầu (Web Audio)');
    }
    gain.gain.setTargetAtTime(VOL, ctx.currentTime, 0.6);
  }
  function stopWeb() {
    if (!src) return;
    var s = src, gn = gain; src = null; gain = null;
    gn.gain.setTargetAtTime(0, gn.context.currentTime, 0.25);
    setTimeout(function () { try { s.stop(); } catch (e) { /* */ } try { gn.disconnect(); } catch (e) { /* */ } }, 1500);
    dlog('nhạc sảnh: dừng');
  }

  /* --- Dự phòng: thẻ <audio> đi qua cùng đồ thị --- */
  function ensureAudio() {
    if (audio) return audio;
    audio = new Audio(URL.createObjectURL(new Blob([getBytes()], { type: 'audio/mpeg' })));
    audio.loop = true; audio.preload = 'auto'; audio.volume = 0; audio.setAttribute('playsinline', '');
    gainNode = Sfx.mediaOut(audio); if (gainNode) audio.volume = 1;
    return audio;
  }
  function setVol(v) {
    cur = v;
    if (gainNode) { gainNode.gain.setTargetAtTime(v, gainNode.context.currentTime, 0.05); return; }
    try { audio.volume = v; } catch (e) { /* */ }
  }
  function fadeTo(v, done) {
    clearInterval(fadeT);
    fadeT = setInterval(function () {
      var d = v - cur;
      if (Math.abs(d) < 0.04) { setVol(v); clearInterval(fadeT); if (done) done(); }
      else setVol(Math.max(0, Math.min(1, cur + (d > 0 ? 0.025 : -0.06))));
    }, 60);
  }
  function startHtml() {
    var a = ensureAudio();
    if (gainNode) Sfx.mediaOut(a);
    if (a.paused) { var p = a.play(); if (p && p.catch) p.catch(function () { /* chờ lần chạm kế tiếp */ }); }
    if (cur < VOL) fadeTo(VOL);
  }
  function stopHtml() { if (audio && !audio.paused) fadeTo(0, function () { audio.pause(); }); }

  function sync() {
    if (inLobby() !== lastHold) { lastHold = inLobby(); Sfx.holdMusic(lastHold); }   // chỉ khi đổi màn: nhạc game bật ngay, nhạc sảnh hạ dần
    if (want()) { if (mode === 'web') startWeb(); else startHtml(); }
    else { stopWeb(); stopHtml(); }
  }
  Sfx.holdMusic(true);
  return {
    sync: sync,
    wants: function () { return want(); },
    playing: function () { return mode === 'web' ? !!(src && buf && Sfx.ctxState() === 'running') : !!(audio && !audio.paused && Sfx.ctxState() === 'running'); },
    debug: function () { return { mode: mode, decoded: !!buf, src: !!src, vol: +cur.toFixed(2) }; }
  };
})();

var soundBtn = $('#btn-sound');
/* ---------- Bộ điều khiển âm thanh trung tâm ----------
   "Đang chờ" = chưa tắt tiếng nhưng trình duyệt chưa cho phát (AudioContext chưa chạy / nhạc sảnh chưa phát).
   Cử chỉ đầu tiên ở bất kỳ đâu sẽ mở khoá và bắt đầu nhạc. */
function audioWaiting() {
  if (Sfx.isMuted()) return false;
  if (Sfx.ctxState() !== 'running') return true;
  return LobbyMusic.wants() && !LobbyMusic.playing();
}
function paintSound() {
  var m = Sfx.isMuted(), w = audioWaiting(), label = m ? 'Bật âm thanh' : (w ? 'Chạm để bật nhạc' : 'Tắt âm thanh');
  soundBtn.classList.toggle('muted', m);
  soundBtn.classList.toggle('waiting', w);
  soundBtn.setAttribute('aria-label', label); soundBtn.title = label;
}
function audioPump(tag) {
  Sfx.ensure(); LobbyMusic.sync(); paintSound();
  if (tag) dlog(tag);
}
window.BVN_AUDIO = {
  status: function () {
    var o = Sfx.debug(); o.screen = current; o.waiting = audioWaiting(); o.lobby = LobbyMusic.debug(); return o;
  }
};
Sfx.onChange(paintSound);
paintSound();
var gestured = false, firstPressAt = 0, waitTriedAt = 0;
soundBtn.addEventListener('click', function () {
  var now = performance.now();
  // Lần chạm đầu tiên (hoặc đang chờ) vào loa chỉ để mở khoá nhạc, không được coi là "tắt tiếng"
  if (!Sfx.isMuted() && ((firstPressAt && now - firstPressAt < 900) || (audioWaiting() && now - waitTriedAt > 2500))) {
    waitTriedAt = now; firstPressAt = 0; audioPump('speaker tap = unlock');
    toast('Đã bật nhạc', 1500, 'snd'); return;
  }
  var m = Sfx.toggle(); audioPump('speaker toggle');
  if (!m) Sfx.chime();
  toast(m ? 'Đã tắt âm thanh' : 'Đã bật âm thanh', 1500, 'snd');
});
['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown'].forEach(function (ev) {
  document.addEventListener(ev, function () {
    if (!gestured) {
      gestured = true;
      if (audioWaiting()) firstPressAt = performance.now();
      dlog('first gesture (' + ev + '), waiting=' + audioWaiting());
    }
    Sfx.unlock(); LobbyMusic.sync(); paintSound();
  }, { capture: true, passive: true });
});
document.addEventListener('visibilitychange', function () { audioPump('tab ' + (document.hidden ? 'hidden' : 'visible')); });
addEventListener('pageshow', function () { audioPump('pageshow'); });
addEventListener('focus', function () { audioPump('focus'); });
// Đồng hồ giám sát: nếu nhạc bị treo (tab bị throttle, context 'interrupted'…) thì tự kéo dậy lại
var audioBeat = 0;
setInterval(function () {
  if (document.hidden) return;
  Sfx.ensure(); LobbyMusic.sync(); paintSound();
  if (AUDIO_DEBUG && ++audioBeat % 5 === 0) dlog('heartbeat');
}, 1000);
if (AUDIO_DEBUG) {
  var dbg = document.createElement('pre');
  dbg.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:9999;margin:0;padding:6px 8px;max-width:calc(100vw - 12px);font:10px/1.35 ui-monospace,Menlo,monospace;color:#9fffa8;background:rgba(0,0,0,.78);border-radius:8px;pointer-events:none;white-space:pre-wrap';
  document.body.appendChild(dbg);
  setInterval(function () {
    var st = BVN_AUDIO.status();
    dbg.textContent = 'ctx=' + st.ctx + ' muted=' + st.muted + ' held=' + st.held + ' bgm=' + (st.timer ? 'ON' : 'off') + ' sched=' + st.sinceSched + 'ms\n' +
      'screen=' + st.screen + ' waiting=' + st.waiting + ' lobby=' + JSON.stringify(st.lobby) + '\n' + window.__audioLog.join('\n');
  }, 400);
}
setTimeout(function () { audioPump('boot (thử tự phát)'); }, 0);
/* Cổng vào: nếu trình duyệt chặn tự phát, hiện màn "Vào chơi"; cú chạm vào đây mở khoá và nhạc phát ngay */
(function () {
  var gate = document.getElementById('enter-gate'); if (!gate) return;
  function hide() { gate.classList.remove('on'); setTimeout(function () { gate.style.display = 'none'; }, 450); }
  function enter() { Sfx.unlock(); LobbyMusic.sync(); paintSound(); hide(); }
  gate.addEventListener('click', enter);
  gate.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(); } });
  setTimeout(function () {
    Sfx.ensure(); LobbyMusic.sync();
    if (!gestured && !Sfx.isMuted() && Sfx.ctxState() !== 'running') gate.classList.add('on'); else gate.style.display = 'none';
  }, 500);
})();
// Tiếng bấm nút
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('button');
  if (b && !b.disabled && b !== soundBtn && !b.hasAttribute('data-quiet') && !b.hasAttribute('data-cheer')) Sfx.click();
}, true);

// Hộp thoại
function askName(btnLabel) {
  return new Promise(function (resolve) {
    var m = $('#m-name'), inp = $('#m-name-i');
    inp.value = ss.get('bvn:name') || randName();
    $('#m-name-ok span').textContent = btnLabel;
    m.classList.add('on'); setTimeout(function () { inp.focus(); inp.select(); }, 50);
    function done(v) { m.classList.remove('on'); $('#m-name-f').onsubmit = null; $('#m-name-c').onclick = null; m.onkeydown = null; resolve(v); }
    $('#m-name-f').onsubmit = function (e) { e.preventDefault(); var n = cleanName(inp.value); ss.set('bvn:name', n); done(n); };
    $('#m-name-c').onclick = function () { done(null); };
    m.onkeydown = function (e) { if (e.key === 'Escape') done(null); };
  });
}
$('#m-name-r').addEventListener('click', function () { $('#m-name-i').value = randName(); $('#m-name-i').focus(); });
function confirmBox(title, text, okLabel) {
  return new Promise(function (resolve) {
    var m = $('#m-confirm');
    $('#m-confirm-t').textContent = title; $('#m-confirm-p').textContent = text; $('#m-confirm-ok span').textContent = okLabel;
    m.classList.add('on'); setTimeout(function () { $('#m-confirm-c').focus(); }, 50);
    function done(v) { m.classList.remove('on'); resolve(v); }
    $('#m-confirm-ok').onclick = function () { done(true); };
    $('#m-confirm-c').onclick = function () { done(false); };
    m.onkeydown = function (e) { if (e.key === 'Escape') done(false); };
  });
}

/* ================= Trạng thái chung ================= */
var mode = null;          // 'online' | 'ai'
var S = null;             // trạng thái mới nhất (cùng dạng cho online và chơi với máy)
var recvAt = 0;           // thời điểm nhận trạng thái (performance.now)
var level = 'tb';
var sel = null;           // ô đang chọn [r,c]
var pending = false;

function symOf(seat) { return seat === S.xSeat ? 1 : 2; }
function seatOfSym(sym) { return sym === 1 ? S.xSeat : 1 - S.xSeat; }
function isPlayer() { return S && S.you.role === 'player'; }
function myTurn() { return isPlayer() && S.phase === 'play' && symOf(S.you.seat) === S.turn; }
function nameOf(seat) { var p = S.players[seat]; return p ? p.name : '…'; }
function boardArr(s) { var a = new Array(N * N); for (var i = 0; i < N * N; i++) a[i] = s.board.charCodeAt(i) - 48; return a; }

function onState(s) {
  // Bỏ gói tin của phòng khác, hoặc của ván cũ trong cùng phòng
  if (mode === 'online' && s.code !== Net.code) return;
  if (S && S.code === s.code && s.round < S.round) return;
  var prev = S;
  if (!prev || prev.code !== s.code || prev.matchId !== s.matchId) { resetMatchUI(); prev = null; }
  S = s; recvAt = performance.now();
  if (s.phase === 'lobby') { show('lobby'); renderLobby(); }
  else if (s.phase === 'spin' || s.phase === 'countdown') { show('spin'); renderSpin(); }
  else { show('game'); renderGame(prev); }
}

// Xoá mọi thứ thuộc về ván / phòng trước (cả dữ liệu tạm lẫn hình trên màn hình)
function resetMatchUI() {
  sel = null; pending = false;
  drawn = ''; drawnMatch = null; resultShown = null;
  spinFx = freshSpin(null); clearOracle();
  ['#pieces', '#sparks', '#feed', '#r-score', '#hint'].forEach(function (q) { $(q).innerHTML = ''; });
  ['#winline', '#last', '#ghost', '#ghost-tip'].forEach(function (q) { $(q).style.display = 'none'; });
  ['#result'].forEach(function (q) { $(q).classList.remove('show'); });
  screens.game.classList.remove('over', 'spec');
  var rw = $('#r-wait'); if (rw) rw.remove();
  var mc = $('#mini-c'); mc.getContext('2d').clearRect(0, 0, mc.width, mc.height);
}
// Mỗi lần tạo / vào / rời phòng tăng số này; câu trả lời đến muộn của lần trước bị bỏ qua
var entry = 0;

/* ================= Máy chủ (online) ================= */
var Net = {
  es: null, code: null, token: null, retry: 0,
  api: function (body) {
    return fetch(SERVER + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'Không kết nối được máy chủ' }; });
  },
  connect: function (code, token) {
    var self = this;
    this.close(); this.code = code; this.token = token; ss.set('bvn:tok:' + code, token);
    var es = new EventSource(SERVER + '/events?code=' + encodeURIComponent(code) + '&token=' + encodeURIComponent(token));
    this.es = es;
    es.addEventListener('state', function (e) { if (self.es !== es) return; $('#conn').classList.remove('on'); self.retry = 0; if (mode === 'online') onState(JSON.parse(e.data)); });
    es.addEventListener('cheer', function (e) { if (self.es === es) onCheer(JSON.parse(e.data)); });
    es.addEventListener('closed', function (e) { if (self.es !== es) return; var d = JSON.parse(e.data); self.close(); ss.del('bvn:tok:' + code); onClosed(d); });
    es.onerror = function () {
      if (mode !== 'online' || self.es !== es) return;
      $('#conn').classList.add('on');
      if (es.readyState === 2) {     // máy chủ từ chối: thử vào lại bằng mã bí mật của mình
        self.retry++;
        setTimeout(function () {
          if (mode !== 'online' || self.es !== es) return;
          self.api({ action: 'join', code: code, token: token }).then(function (j) {
            if (j.ok && j.token === token) self.connect(code, token);
            else if (j.error && /Không tìm thấy/.test(j.error)) { self.close(); ss.del('bvn:tok:' + code); onClosed({ reason: 'gone' }); }
            else if (self.retry < 30) es.onerror();
          });
        }, Math.min(5000, 800 * self.retry));
      }
    };
  },
  close: function () { if (this.es) { this.es.close(); this.es = null; } $('#conn').classList.remove('on'); },
  send: function (action, extra) {
    var b = { action: action, code: this.code, token: this.token };
    for (var k in extra || {}) b[k] = extra[k];
    return this.api(b);
  }
};
// Mặc định chơi trực tiếp giữa các máy (WebRTC). Chỉ dùng server.js khi có window.BVN_SERVER.
var P2P = !window.BVN_SERVER;
if (P2P) Net = window.BVN_P2PNet({
  state: function (s) { if (mode === 'online') onState(s); },
  cheer: function (d) { onCheer(d); },
  closed: function (d, code) { Net.close(); ss.del('bvn:tok:' + code); onClosed(d); },
  save: function (code, token) { ss.set('bvn:tok:' + code, token); },
  online: function (ok) { $('#conn').classList.toggle('on', !ok); }
});
function onlineReady() {
  if (P2P) {
    if (!/^https?:$/.test(location.protocol)) { toast('Chơi online cần mở game từ địa chỉ web (ví dụ GitHub Pages). Bạn vẫn chơi với máy được.', 4200); return false; }
    if (!window.Peer || !window.RTCPeerConnection) { toast('Không tải được phần kết nối. Kiểm tra mạng rồi tải lại trang.', 4200); return false; }
    return true;
  }
  if (SERVER) return true;
  toast('Chơi online cần mở game qua máy chủ (xem hướng dẫn). Bạn vẫn chơi với máy được.', 4200);
  return false;
}
function setUrl(code) { try { history.replaceState(null, '', code ? location.pathname + '?room=' + code : location.pathname); } catch (e) { /* */ } }
function inviteLink(code) {
  var base = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : SERVER + '/';
  return base + '?room=' + code;
}

function createRoom() {
  if (!onlineReady()) return;
  var my = ++entry;
  askName('Tạo phòng').then(function (name) {
    if (!name || my !== entry) return;
    Net.close(); S = null; resetMatchUI();
    Net.api({ action: 'create', name: name }).then(function (j) {
      if (my !== entry) return;
      if (!j.ok) return toast(j.error);
      mode = 'online'; Net.connect(j.code, j.token); setUrl(j.code);
    });
  });
}
function joinRoom(code) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 4) return toast('Mã phòng gồm 4 ký tự');
  if (!onlineReady()) return;
  var my = ++entry;
  Net.close(); S = null; resetMatchUI();
  var tok = ss.get('bvn:tok:' + code);
  var fresh = function () {
    askName('Vào phòng').then(function (name) {
      if (my !== entry) return;
      if (!name) { setUrl(null); return; }
      Net.api({ action: 'join', code: code, name: name }).then(function (j) {
        if (my !== entry) return;
        if (!j.ok) { setUrl(null); return toast(j.error); }
        if (j.role === 'spectator') toast('Phòng đã đủ 2 người · bạn vào xem với vai Khán giả', 3600);
        mode = 'online'; Net.connect(code, j.token); setUrl(code);
      });
    });
  };
  if (!tok) return fresh();
  Net.api({ action: 'join', code: code, token: tok }).then(function (j) {
    if (my !== entry) return;
    if (j.ok && j.token === tok) { mode = 'online'; Net.connect(code, tok); setUrl(code); }
    else { ss.del('bvn:tok:' + code); fresh(); }
  });
}
function onClosed(d) {
  if (mode !== 'online') return;
  var msg = d.reason === 'left' ? (d.name + ' đã rời phòng · phòng đã đóng')
    : d.reason === 'disconnected' ? (d.name + ' mất kết nối quá lâu · phòng đã đóng')
    : d.reason === 'expired' ? 'Phòng đã hết hạn' : 'Phòng không còn tồn tại';
  toast(msg, 4000); goHome();
}
function goHome() {
  entry++;
  if (mode === 'ai') Local.stop();
  if (Net.code) ss.del('bvn:tok:' + Net.code);
  Net.close(); Net.code = Net.token = null; mode = null; S = null; setUrl(null);
  resetMatchUI();
  show('home');
}
function leave() {
  if (mode === 'ai') {
    if (S && S.phase === 'play') {
      confirmBox('Về sảnh?', 'Ván đang chơi với máy sẽ kết thúc.', 'Về sảnh').then(function (ok) { if (ok) goHome(); });
    } else goHome();
    return;
  }
  if (!S) return goHome();
  var player = isPlayer();
  confirmBox('Rời phòng?', player ? 'Phòng sẽ đóng và tỷ số của cả hai người bị xoá.' : 'Bạn sẽ thôi xem ván đấu này.', 'Rời phòng').then(function (ok) {
    if (!ok) return;
    Net.send('leave');
    goHome();
  });
}

/* ================= Chơi với máy (chạy ngay trong trình duyệt) ================= */
var Local = {
  st: null, timers: [], aiTimer: 0, tick: 0,
  now: function () { return performance.now(); },
  start: function (name, lv) {
    this.stop(); this.level = lv;
    this.st = { local: true, v: VERSION, code: null, phase: 'lobby', level: lv, waitShake: false, fortune: null,
      players: [{ seat: 0, name: name, online: true }, { seat: 1, name: 'Máy · ' + LEVELS[lv], online: true }],
      spectators: [], xSeat: 0, turn: 1, clocks: { 1: CLOCK_MS, 2: CLOCK_MS }, score: [0, 0], round: 0, matchId: null,
      board: new Array(N * N).fill(0), moveCount: 0, lastMove: null, winLine: null, result: null, phaseEndsAt: 0, turnStart: 0,
      you: { role: 'player', seat: 0 } };
    this.newRound();
  },
  stop: function () { this.timers.forEach(clearTimeout); this.timers = []; clearTimeout(this.aiTimer); clearInterval(this.tick); },
  rem: function (p) { var st = this.st; if (st.phase === 'play' && st.turn === p) return Math.max(0, st.clocks[p] - (this.now() - st.turnStart)); return st.clocks[p]; },
  emit: function () {
    var st = this.st, out = {};
    for (var k in st) out[k] = st[k];
    out.board = st.board.join(''); out.clocks = { 1: this.rem(1), 2: this.rem(2) }; out.serverNow = this.now();
    out.players = st.players.map(function (p) { return { seat: p.seat, name: p.name, online: true }; });
    out.score = st.score.slice();
    onState(out);
  },
  newRound: function () {
    var self = this, st = this.st;
    this.stop();
    st.board = new Array(N * N).fill(0); st.moveCount = 0; st.lastMove = null; st.winLine = null; st.result = null; st.round += 1;
    st.matchId = 'ai-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    st.xSeat = null; st.fortune = null; st.turn = 1; st.clocks = { 1: CLOCK_MS, 2: CLOCK_MS };
    st.phase = 'spin'; st.phaseEndsAt = 0; st.waitShake = true; st.spinMs = CAST_MS; this.emit();
    this.tick = setInterval(function () { self.checkTime(); }, 200);
  },
  shake: function () {
    var self = this, st = this.st; if (!st || st.phase !== 'spin' || !st.waitShake) return;
    st.waitShake = false; st.xSeat = Math.random() < 0.5 ? 0 : 1; st.fortune = Math.floor(Math.random() * FORTUNES.length);
    st.phaseEndsAt = this.now() + CAST_MS; this.emit();
    this.timers.push(setTimeout(function () {
      st.phase = 'countdown'; st.phaseEndsAt = self.now() + COUNT_MS; self.emit();
      self.timers.push(setTimeout(function () { st.phase = 'play'; st.turnStart = self.now(); st.phaseEndsAt = 0; self.emit(); self.maybeAI(); }, COUNT_MS));
    }, CAST_MS));
  },
  checkTime: function () {
    var st = this.st; if (st.phase !== 'play') return;
    var p = st.turn;
    if (this.rem(p) <= 0) { st.clocks[p] = 0; var loser = p === 1 ? st.xSeat : 1 - st.xSeat; this.finish(1 - loser, 'timeout'); }
  },
  finish: function (w, reason) {
    var st = this.st; clearTimeout(this.aiTimer);
    st.phase = 'over'; st.result = { winnerSeat: w, reason: reason };
    if (w !== null) st.score[w] += 1;
    this.emit();
  },
  move: function (seat, r, c) {
    var st = this.st; if (st.phase !== 'play') return;
    var sym = seat === st.xSeat ? 1 : 2;
    if (sym !== st.turn || st.board[r * N + c]) return;
    var left = this.rem(sym);
    if (left <= 0) { st.clocks[sym] = 0; return this.finish(1 - seat, 'timeout'); }
    st.clocks[sym] = left;
    st.board[r * N + c] = sym; st.moveCount += 1; st.lastMove = [r, c];
    var line = checkWin(st.board, r, c, sym);
    if (line) { st.winLine = line; return this.finish(seat, 'line'); }
    if (st.moveCount >= N * N) return this.finish(null, 'draw');
    st.turn = sym === 1 ? 2 : 1; st.turnStart = this.now();
    this.emit(); this.maybeAI();
  },
  maybeAI: function () {
    var self = this, st = this.st; if (st.phase !== 'play') return;
    var aiSym = st.xSeat === 1 ? 1 : 2;
    if (st.turn !== aiSym) return;
    var delay = 450 + Math.random() * (this.level === 'kho' ? 900 : 700);
    this.aiTimer = setTimeout(function () {
      if (st.phase !== 'play' || st.turn !== aiSym) return;
      var mv = AI.pick(st.board, aiSym, self.level);
      self.move(1, mv[0], mv[1]);
    }, delay);
  }
};
function playAI() {
  askName('Bắt đầu').then(function (name) {
    if (!name) return;
    entry++; Net.close(); Net.code = Net.token = null; S = null; resetMatchUI();
    mode = 'ai'; Local.start(name, level);
  });
}

/* ================= Phòng chờ ================= */
var qrFor = null;
function drawQR(code) {
  if (qrFor === code) return; qrFor = code;
  var cv = $('#qr'), g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  try {
    var Q = window.BVN_QR, qr = new Q.QRCode(-1, Q.QRErrorCorrectLevel.H);
    qr.addData(inviteLink(code)); qr.make();
    var n = qr.getModuleCount(), cell = cv.width / (n + 2);
    g.fillStyle = '#3B0B0B';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) g.fillRect(Math.floor((c + 1) * cell), Math.floor((r + 1) * cell), Math.ceil(cell), Math.ceil(cell));
  } catch (e) { g.fillStyle = '#B3100E'; g.font = '700 28px sans-serif'; g.textAlign = 'center'; g.fillText(code, cv.width / 2, cv.height / 2); }
  $('#qr').setAttribute('aria-label', 'Mã QR vào phòng ' + code);
}
function renderLobby() {
  var s = S;
  drawQR(s.code);
  $('#code-sm').textContent = s.code; $('#code-lg').textContent = s.code;
  $('#host-url').textContent = (/^https?:$/.test(location.protocol) ? location.host + location.pathname.replace(/(index\.html)?\/?$/, '') : SERVER.replace(/^https?:\/\//, ''));
  $('#pcount').textContent = s.players.length + '/2' + (s.players.length === 2 ? ' · đã đủ' : '');
  var active = document.activeElement && document.activeElement.id === 'nick';
  if (!active) {
    var html = '';
    for (var i = 0; i < 2; i++) {
      var p = s.players[i];
      if (!p) { html += '<div class="pempty">Đang chờ bạn bè vào phòng…</div>'; continue; }
      var mine = s.you.seat === i;
      if (mine) {
        html += '<div class="goldcard pcard"><div class="pnum r">' + (i + 1) + '</div><div style="flex:1;display:flex;flex-direction:column;gap:4px;min-width:0">' +
          '<label for="nick" style="font-size:12px;font-weight:700">Biệt danh của bạn' + (i === 0 ? ' · Chủ phòng' : '') + '</label>' +
          '<input id="nick" class="nick" maxlength="16" value="' + esc(p.name) + '"></div></div>';
      } else {
        html += '<div class="glass pcard"><div class="pnum p">' + (i + 1) + '</div><div class="pname">' + esc(p.name) + '</div>' +
          '<div class="pstat' + (p.online ? '' : ' off') + '">' + (p.online ? (i === 0 ? 'Chủ phòng' : 'Đã vào phòng') : 'Mất kết nối') + '</div></div>';
      }
    }
    $('#pcards').innerHTML = html;
    var nick = $('#nick');
    if (nick) {
      var commit = function () { var v = cleanName(nick.value); if (v !== nameOf(S.you.seat)) { ss.set('bvn:name', v); Net.send('rename', { name: v }); } };
      nick.addEventListener('change', commit);
      nick.addEventListener('keydown', function (e) { if (e.key === 'Enter') { nick.blur(); } });
    }
  }
  var sw = $('#spec-wrap');
  sw.style.display = s.spectators.length ? 'flex' : 'none';
  $('#spec-count').textContent = 'Khán giả (' + s.spectators.length + ')';
  $('#spec-chips').innerHTML = s.spectators.map(function (n) { return '<span class="pill pinkpill">' + esc(n) + '</span>'; }).join('');
  var bottom = $('#lb-bottom');
  if (s.you.seat === 0) {
    var ready = s.players.length === 2;
    bottom.innerHTML = '<button class="btn btn-gold" id="btn-start"' + (ready ? '' : ' disabled') + '><span>' + (ready ? 'Bắt đầu ván' : 'Chờ đủ 2 người') + '</span></button>';
    $('#btn-start').onclick = function () { Net.send('start').then(function (j) { if (!j.ok) toast(j.error); }); };
  } else {
    bottom.innerHTML = '<div class="glass waitnote st">' + (s.you.role === 'spectator' ? 'Bạn đang ở chế độ Khán giả · ' : '') + 'Chờ chủ phòng bắt đầu ván</div>';
  }
}
$('#btn-copy').addEventListener('click', function () {
  var code = S && S.code; if (!code) return;
  var ok = function () { toast('Đã sao chép mã phòng ' + code); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(ok, function () { toast('Mã phòng: ' + code); });
  else toast('Mã phòng: ' + code);
});

/* ================= Gieo quẻ đầu năm ================= */
// Thứ tự phải khớp FORTUNE_COUNT trong BVN_Engine
var FORTUNES = [
  { no: 8, rank: 'ĐẠI CÁT', name: 'Mai Vàng Khai Lộc', verse: ['Sân trước mai vàng bung nụ sớm', 'Cửa nhà lộc mới gõ đầu năm'], wish: 'Chúc bạn năm mới tiền vào như nước, việc gì khởi đầu cũng hanh thông.' },
  { no: 12, rank: 'TRUNG CÁT', name: 'Én Báo Tin Xuân', verse: ['Én liệng ngang trời mang tin tốt', 'Người xa rồi cũng sẽ về gần'], wish: 'Chúc bạn sum vầy ấm áp, tin vui tìm đến đúng lúc mong chờ.' },
  { no: 18, rank: 'ĐẠI CÁT', name: 'Rồng Vàng Cưỡi Mây', verse: ['Mây lành nâng bước rồng bay bổng', 'Chí lớn gặp thời toả sáng danh'], wish: 'Chúc bạn công danh thăng tiến, thi đâu đỗ đó, làm đâu thắng đó.' },
  { no: 23, rank: 'TIỂU CÁT', name: 'Lộc Non Đầu Cành', verse: ['Chồi biếc tuy còn đang nhỏ bé', 'Chăm đều ắt có buổi sum suê'], wish: 'Chúc bạn bền lòng vun đắp, mỗi ngày thêm một chút niềm vui.' },
  { no: 27, rank: 'THƯỢNG CÁT', name: 'Đào Hồng Đón Duyên', verse: ['Gió nhẹ đưa hương đào trước ngõ', 'Duyên lành gõ cửa lúc xuân sang'], wish: 'Chúc bạn tình thân thắm thiết, đi đâu cũng gặp người quý mến.' },
  { no: 36, rank: 'ĐẠI CÁT', name: 'Phúc Mãn Đường', verse: ['Bếp lửa bánh chưng hồng suốt tối', 'Trong nhà đầy ắp tiếng cười vui'], wish: 'Chúc gia đình bạn phúc đầy nhà, ông bà mạnh khoẻ, con cháu thảo hiền.' },
  { no: 39, rank: 'CÁT', name: 'Thuyền Xuôi Gió Thuận', verse: ['Buồm căng gió thuận ra khơi sớm', 'Chèo vững tay thì bến chẳng xa'], wish: 'Chúc bạn đi đường bình an, kế hoạch trong năm thuận buồm xuôi gió.' },
  { no: 45, rank: 'THƯỢNG CÁT', name: 'Trăng Rằm Viên Mãn', verse: ['Trăng đầu năm mới tròn như ước', 'Điều mong đã lâu sắp vẹn toàn'], wish: 'Chúc bạn tâm nguyện thành hiện thực, mọi chuyện đều tròn đầy.' },
  { no: 56, rank: 'TRUNG CÁT', name: 'Giếng Ngọt Mạch Sâu', verse: ['Mạch nước âm thầm trong lòng đất', 'Càng khơi càng mát, chẳng hề vơi'], wish: 'Chúc bạn học hành tấn tới, công sức bỏ ra đều được đền đáp.' },
  { no: 68, rank: 'ĐẠI CÁT', name: 'Lộc Phát Đầy Kho', verse: ['Lúa chín vàng đồng, kho chật chỗ', 'Bao hồng trao tặng khắp gần xa'], wish: 'Chúc bạn phát tài phát lộc, rủng rỉnh cả năm mà lòng vẫn thảnh thơi.' },
  { no: 79, rank: 'TIỂU CÁT', name: 'Mưa Xuân Nhè Nhẹ', verse: ['Mưa bụi giăng nhè trên lối cũ', 'Đợi chừng một chút nắng lên ngay'], wish: 'Chúc bạn vững tâm trước chuyện nhỏ, may mắn đến chậm mà chắc.' },
  { no: 88, rank: 'THƯỢNG CÁT', name: 'Thọ Tỷ Tùng Xanh', verse: ['Tùng đứng trên non xanh bốn tiết', 'Sức bền vượt gió, tuổi thêm dày'], wish: 'Chúc bạn và người thân dồi dào sức khoẻ, vạn sự an khang.' }
];
var CAST_MS = 7500;   // mốc thời gian chuẩn của màn gieo quẻ
var spinFx;
function freshSpin(match) { return { match: match, sent: false, rattled: false, rose: false, flown: false, opened: false, count: 0 }; }
spinFx = freshSpin(null);
function clearOracle() {
  $('#oracle').classList.remove('on'); $('#qcard').classList.remove('open'); $('#reveal').classList.remove('show');
  $('#pick').classList.remove('up', 'gone'); $('#tube').classList.remove('shake'); $('#count').style.visibility = 'hidden';
  ['#q-no', '#q-rank', '#q-name', '#q-verse', '#q-wish', '#spin-title', '#as-x', '#as-o'].forEach(function (q) { $(q).textContent = ''; });
}
function fortuneIndex(s) {
  if (typeof s.fortune === 'number') return s.fortune % FORTUNES.length;
  var h = 0, id = String(s.matchId); for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % FORTUNES.length;
}
// Chỉ đổ nội dung quẻ vào trang đúng lúc lá thăm bay ra
function fillOracle() {
  var s = S, f = FORTUNES[fortuneIndex(s)], xName = nameOf(s.xSeat);
  $('#q-no').textContent = 'THẺ XĂM SỐ ' + f.no; $('#q-rank').textContent = f.rank; $('#q-name').textContent = f.name;
  $('#q-verse').innerHTML = f.verse.map(esc).join('<br>'); $('#q-wish').textContent = f.wish;
  $('#as-x').textContent = xName; $('#as-o').textContent = nameOf(1 - s.xSeat);
  $('#spin-title').textContent = (isPlayer() && s.you.seat === s.xSeat ? 'Bạn' : xName) + ' đi trước!';
}
function renderSpin() {
  if (spinFx.match !== S.matchId) { spinFx = freshSpin(S.matchId); clearOracle(); }
  spinTick();
}
function spinTick() {
  if (!S || current !== 'spin') return;
  var s = S, since = performance.now() - recvAt, waiting = s.phase === 'spin' && !!s.waitShake;
  var btn = $('#btn-shake'), note = $('#cast-note');
  if (waiting) {
    var can = isPlayer();
    btn.style.display = can ? '' : 'none'; btn.disabled = spinFx.sent;
    $('#tube').classList.toggle('shake', spinFx.sent);
    var auto = s.autoAt ? Math.max(0, Math.ceil((s.autoAt - s.serverNow - since) / 1000)) : 0;
    note.textContent = (can ? 'Thành tâm khấn nguyện rồi bấm lắc' : 'Chờ người chơi lắc ống xăm') + (auto ? ' · tự lắc sau ' + auto + 's' : '');
    steps(1);
    return;
  }
  btn.style.display = 'none';
  var left = s.phaseEndsAt - s.serverNow - since;
  var total = s.spinMs || SPIN_MS;
  var t = s.phase === 'countdown' ? CAST_MS : (total - left) * (CAST_MS / total);
  note.textContent = t < 2000 ? 'Đang xóc ống xăm…' : 'Một thẻ xăm đang trồi lên…';
  $('#tube').classList.toggle('shake', t < 2000);
  if (t < 1700 && !spinFx.rattled) { spinFx.rattled = true; Sfx.rattle(Math.max(300, 2000 - t)); }
  if (t >= 2000 && !spinFx.rose) { spinFx.rose = true; $('#pick').classList.add('up'); if (t < 2900) Sfx.drop(); }
  if (t >= 2950 && !spinFx.flown) { spinFx.flown = true; fillOracle(); $('#pick').classList.add('gone'); $('#oracle').classList.add('on'); $('#oracle').scrollTop = 0; }
  if (t >= 3650 && !spinFx.opened) {
    spinFx.opened = true; $('#qcard').classList.add('open'); $('#reveal').classList.add('show');
    var big = FORTUNES[fortuneIndex(s)].rank === 'ĐẠI CÁT';
    Sfx.reveal(big);
    if (big) Fx.festival(7); else Fx.firework();
  }
  steps(s.phase === 'countdown' ? 3 : t < 2000 ? 1 : 2);
  if (s.phase === 'countdown') {
    var n = Math.max(1, Math.ceil(left / 1000));
    $('#count').style.visibility = 'visible';
    if (spinFx.count !== n) {
      spinFx.count = n;
      var el = $('#count-num'); el.textContent = n; $('#count-s').textContent = n;
      el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick');
      Sfx.beep(false);
    }
  }
}
function steps(k) { [1, 2, 3].forEach(function (i) { $('#st' + i).classList.toggle('on', i === k); }); }
$('#btn-shake').addEventListener('click', function () {
  if (!S || !S.waitShake || !isPlayer() || spinFx.sent) return;
  spinFx.sent = true; spinFx.rattled = true; this.disabled = true;
  $('#tube').classList.add('shake'); Sfx.rattle(2000);
  if (mode === 'ai') { Local.shake(); return; }
  var match = S.matchId;
  Net.send('shake', { matchId: match }).then(function (j) {
    if (!j.ok && S && S.matchId === match && S.waitShake) { spinFx.sent = false; spinFx.rattled = false; toast(j.error); }
  });
});

/* ================= Bàn cờ: phóng to, kéo, chạm ================= */
var wrap = $('#board-wrap'), boardEl = $('#board');
var View = {
  s: 1, tx: 0, ty: 0,
  rect: function () { return wrap.getBoundingClientRect(); },
  fitScale: function () { var r = this.rect(); return Math.min(r.width, r.height) / (N * CELL + 36); },
  minS: function () { return Math.min(1, this.fitScale() * 0.95); },
  apply: function (anim) {
    boardEl.style.transition = anim && !reduceMotion ? 'transform .35s ease' : 'none';
    boardEl.style.transform = 'translate(' + this.tx + 'px,' + this.ty + 'px) scale(' + this.s + ')';
    placeTip(); drawMini();
  },
  clamp: function () {
    var r = this.rect(), size = N * CELL * this.s, m = 60;
    if (size + 2 * m <= r.width) this.tx = (r.width - size) / 2; else this.tx = Math.min(m, Math.max(r.width - size - m, this.tx));
    if (size + 2 * m <= r.height) this.ty = (r.height - size) / 2; else this.ty = Math.min(m, Math.max(r.height - size - m, this.ty));
  },
  centerOn: function (row, col, anim) {
    var r = this.rect();
    this.tx = r.width / 2 - (col + 0.5) * CELL * this.s; this.ty = r.height / 2 - (row + 0.5) * CELL * this.s;
    this.clamp(); this.apply(anim);
  },
  reset: function (anim) {
    if (!wrap.offsetWidth) return;
    var wide = document.body.classList.contains('wide');
    this.s = wide ? this.fitScale() : Math.max(this.minS(), 1);
    var lm = S && S.lastMove;
    if (S && S.winLine) { var a = S.winLine[0], b = S.winLine[S.winLine.length - 1]; this.centerOn((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, anim); }
    else this.centerOn(lm ? lm[0] : 12, lm ? lm[1] : 12, anim);
  },
  zoomAt: function (px, py, f) {
    var ns = Math.max(this.minS(), Math.min(2.4, this.s * f));
    this.tx = px - (px - this.tx) * (ns / this.s); this.ty = py - (py - this.ty) * (ns / this.s); this.s = ns;
    this.clamp(); this.apply(false);
  },
  toCell: function (cx, cy) {
    var r = this.rect(), x = (cx - r.left - this.tx) / this.s, y = (cy - r.top - this.ty) / this.s;
    var col = Math.floor(x / CELL), row = Math.floor(y / CELL);
    return (row >= 0 && row < N && col >= 0 && col < N) ? [row, col] : null;
  },
  screenOf: function (row, col) { var r = this.rect(); return { x: r.left + this.tx + (col + 0.5) * CELL * this.s, y: r.top + this.ty + (row + 0.5) * CELL * this.s }; },
  ensureVisible: function (row, col) {
    var r = this.rect(), p = this.screenOf(row, col), m = 50;
    if (p.x < r.left + m || p.x > r.right - m || p.y < r.top + m || p.y > r.bottom - m) this.centerOn(row, col, true);
  }
};
(function () {
  var pts = {}, start = null, dragging = false, pinch = null;
  wrap.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button')) return;
    wrap.setPointerCapture(e.pointerId);
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pts);
    if (ids.length === 1) { start = { x: e.clientX, y: e.clientY, tx: View.tx, ty: View.ty, t: Date.now() }; dragging = false; }
    if (ids.length === 2) {
      var a = pts[ids[0]], b = pts[ids[1]];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: View.s }; dragging = true;
    }
  });
  wrap.addEventListener('pointermove', function (e) {
    if (!pts[e.pointerId]) return;
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    var ids = Object.keys(pts);
    if (ids.length >= 2 && pinch) {
      var a = pts[ids[0]], b = pts[ids[1]], r = View.rect();
      var d = Math.hypot(a.x - b.x, a.y - b.y);
      View.zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, (pinch.s * d / pinch.d) / View.s);
    } else if (start) {
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!dragging && Math.hypot(dx, dy) > 8) { dragging = true; wrap.classList.add('drag'); }
      if (dragging) { View.tx = start.tx + dx; View.ty = start.ty + dy; View.clamp(); View.apply(false); }
    }
  });
  function end(e) {
    if (!pts[e.pointerId]) return;
    var wasSingle = Object.keys(pts).length === 1;
    delete pts[e.pointerId];
    if (Object.keys(pts).length < 2) pinch = null;
    if (wasSingle && !dragging && start && e.type === 'pointerup' && Date.now() - start.t < 700) {
      var cell = View.toCell(e.clientX, e.clientY);
      if (cell) onCellTap(cell[0], cell[1]);
    }
    if (!Object.keys(pts).length) { start = null; dragging = false; wrap.classList.remove('drag'); }
  }
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  wrap.addEventListener('wheel', function (e) {
    e.preventDefault(); var r = View.rect();
    View.zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.15 : 1 / 1.15);
  }, { passive: false });
  $('#z-in').addEventListener('click', function () { var r = View.rect(); View.zoomAt(r.width / 2, r.height / 2, 1.25); });
  $('#z-out').addEventListener('click', function () { var r = View.rect(); View.zoomAt(r.width / 2, r.height / 2, 0.8); });
  $('#z-center').addEventListener('click', function () { var lm = S && S.lastMove; View.centerOn(lm ? lm[0] : 12, lm ? lm[1] : 12, true); });
})();

function onCellTap(r, c) {
  if (!S || S.phase !== 'play' || !isPlayer() || pending) return;
  if (!myTurn()) { toast('Chưa tới lượt bạn', 1400); return; }
  if (S.board.charCodeAt(r * N + c) !== 48) return;
  if (sel && sel[0] === r && sel[1] === c) { sel = null; drawGhost(); commitMove(r, c); }
  else { sel = [r, c]; Sfx.select(); drawGhost(); }
}
function commitMove(r, c) {
  if (mode === 'ai') { Local.move(0, r, c); return; }
  pending = true;
  var my = entry, match = S.matchId;
  Net.send('move', { r: r, c: c, matchId: match }).then(function (j) { if (my !== entry || !S || S.matchId !== match) return; pending = false; if (!j.ok) toast(j.error); });
}
function drawGhost() {
  var g = $('#ghost');
  var show = sel && S && myTurn() && S.board.charCodeAt(sel[0] * N + sel[1]) === 48;
  if (!show) { g.style.display = 'none'; $('#ghost-tip').style.display = 'none'; return; }
  g.style.display = 'block'; g.style.left = sel[1] * CELL + 'px'; g.style.top = sel[0] * CELL + 'px';
  g.querySelector('use').setAttribute('href', symOf(S.you.seat) === 1 ? '#s-mai' : '#s-lixi');
  $('#ghost-tip').style.display = 'block'; placeTip();
}
function placeTip() {
  if (!sel) return;
  var tip = $('#ghost-tip');
  tip.style.left = (View.tx + (sel[1] + 0.5) * CELL * View.s) + 'px';
  tip.style.top = (View.ty + sel[0] * CELL * View.s - 6) + 'px';
}

/* Vẽ quân */
var drawn = '', drawnMatch = null;
function pieceHTML(sym, r, c, extra) {
  return '<div class="pc' + (extra || '') + '" data-i="' + (r * N + c) + '" style="left:' + (c * CELL + 2) + 'px;top:' + (r * CELL + 2) + 'px"><svg viewBox="0 0 40 40"><use href="#' + (sym === 1 ? 's-mai' : 's-lixi') + '"/></svg></div>';
}
function renderPieces() {
  var b = S.board, box = $('#pieces');
  if (drawnMatch !== S.matchId || drawn.length !== b.length) { box.innerHTML = ''; drawn = new Array(N * N + 1).join('0'); drawnMatch = S.matchId; }
  var add = '';
  for (var i = 0; i < b.length; i++) {
    if (b[i] !== drawn[i] && b[i] !== '0') {
      var isLast = S.lastMove && S.lastMove[0] * N + S.lastMove[1] === i;
      add += pieceHTML(+b[i], (i / N) | 0, i % N, isLast ? ' new' : '');
    }
  }
  if (add) box.insertAdjacentHTML('beforeend', add);
  drawn = b;
  var last = $('#last');
  if (S.lastMove && !S.winLine) { last.style.display = 'block'; last.style.left = S.lastMove[1] * CELL + 'px'; last.style.top = S.lastMove[0] * CELL + 'px'; }
  else last.style.display = 'none';
  // Hàng thắng
  $$('.pc.win', box).forEach(function (el) { el.classList.remove('win'); });
  var wl = $('#winline'), sp = $('#sparks');
  if (S.winLine) {
    S.winLine.forEach(function (rc) { var el = box.querySelector('[data-i="' + (rc[0] * N + rc[1]) + '"]'); if (el) el.classList.add('win'); });
    var a = S.winLine[0], z = S.winLine[S.winLine.length - 1];
    var x1 = (a[1] + 0.5) * CELL, y1 = (a[0] + 0.5) * CELL, x2 = (z[1] + 0.5) * CELL, y2 = (z[0] + 0.5) * CELL;
    var ang = Math.atan2(y2 - y1, x2 - x1), ext = CELL * 0.35;
    x1 -= Math.cos(ang) * ext; y1 -= Math.sin(ang) * ext;
    var len = Math.hypot(x2 - x1, y2 - y1) + ext;
    wl.style.display = 'block'; wl.style.left = x1 + 'px'; wl.style.top = (y1 - 4) + 'px'; wl.style.width = len + 'px';
    wl.style.transform = 'rotate(' + ang + 'rad)';
    sp.innerHTML = S.winLine.map(function (rc, i) {
      return '<svg class="spark" viewBox="0 0 20 20" style="left:' + (rc[1] * CELL + (i % 2 ? 16 : -4)) + 'px;top:' + (rc[0] * CELL + (i % 2 ? -6 : 18)) + 'px;animation-delay:' + (i * 0.18).toFixed(2) + 's"><use href="#s-star"/></svg>';
    }).join('');
  } else { wl.style.display = 'none'; sp.innerHTML = ''; }
}
function drawMini() {
  var cv = $('#mini-c'); if (!cv || !S || current !== 'game') return;
  var g = cv.getContext('2d'), k = cv.width / N;
  g.clearRect(0, 0, cv.width, cv.height);
  for (var i = 0; i < S.board.length; i++) {
    var ch = S.board.charCodeAt(i); if (ch === 48) continue;
    g.fillStyle = ch === 49 ? '#F0A500' : '#E8261C';
    g.fillRect((i % N) * k + 0.5, ((i / N) | 0) * k + 0.5, k - 1, k - 1);
  }
  var r = View.rect(), sc = k / (CELL * View.s);
  g.strokeStyle = '#E8261C'; g.lineWidth = 2;
  g.strokeRect(Math.max(1, -View.tx * sc), Math.max(1, -View.ty * sc), Math.min(cv.width - 2, r.width * sc), Math.min(cv.height - 2, r.height * sc));
  var all = N * CELL * View.s <= r.width && N * CELL * View.s <= r.height;
  $('#mini').style.visibility = all ? 'hidden' : 'visible';
}

/* ================= Màn hình ván chơi ================= */
var resultShown = null;
function renderGame(prev) {
  var s = S, spec = !isPlayer(), scr = screens.game;
  scr.classList.toggle('spec', spec);
  scr.classList.toggle('over', s.phase === 'over');
  var leftSeat = spec ? s.xSeat : s.you.seat, rightSeat = 1 - leftSeat;
  var sl = s.score[leftSeat], sr = s.score[rightSeat];
  $('#g-room').textContent = s.local ? ('Chơi với máy · ' + LEVELS[s.level] + ' · Ván ' + s.round) : ('Phòng ' + s.code + ' · Ván ' + s.round);
  $('#g-score-h').textContent = 'Tỷ số ' + sl + ' – ' + sr;
  var gf = $('#g-first');
  if (s.xSeat === null || s.xSeat === undefined) gf.hidden = true;
  else {
    gf.hidden = false;
    $('#g-first-nm').textContent = (!spec && s.xSeat === s.you.seat) ? 'Bạn' : nameOf(s.xSeat);
  }
  $('#g-score').textContent = sl + ' – ' + sr;
  [['#card-l', leftSeat], ['#card-r', rightSeat]].forEach(function (pair) {
    var card = $(pair[0]), seat = pair[1], sym = symOf(seat), p = s.players[seat] || { name: '…', online: false };
    card.dataset.sym = sym;
    $('.nm', card).textContent = p.name;
    $('.you', card).textContent = (!spec && seat === s.you.seat) ? '(bạn)' : '';
    $('use', card).setAttribute('href', sym === 1 ? '#s-mai' : '#s-lixi');
  });
  // Âm thanh & theo dõi nước đi mới
  if (prev && prev.round === s.round && s.moveCount > prev.moveCount && s.lastMove) {
    Sfx.place(s.board.charCodeAt(s.lastMove[0] * N + s.lastMove[1]) - 48);
    if (!myTurn() || s.phase === 'over') { /* */ }
    View.ensureVisible(s.lastMove[0], s.lastMove[1]);
  }
  if (sel && (s.phase !== 'play' || s.board.charCodeAt(sel[0] * N + sel[1]) !== 48)) sel = null;
  renderPieces(); drawGhost(); drawMini(); updateClocks();
  // Thanh gợi ý
  var hint = $('#hint');
  if (s.phase === 'play') {
    var turnSeat = seatOfSym(s.turn);
    hint.innerHTML = myTurn()
      ? '<svg class="icon" viewBox="0 0 24 24" style="stroke:#FFE58A"><path d="M9 11V5a2 2 0 0 1 4 0v5"/><path d="M13 10a2 2 0 0 1 4 0v1a2 2 0 0 1 3 1.7V16a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.7-2.3L5 16.5a1.8 1.8 0 0 1 2.7-2.3L9 15.5"/></svg><span>Chạm 1 lần chọn ô · chạm lần nữa đặt quân</span>'
      : '<span>Đang chờ ' + esc(nameOf(turnSeat)) + ' đặt quân…</span>';
  } else hint.textContent = '';
  $('#cheer-note').textContent = (s.spectators.length || 1) + ' người đang xem · bấm để gửi cổ vũ lên màn hình';
  // Kết quả
  var res = $('#result');
  if (s.phase === 'over') {
    fillResult();
    if (resultShown !== s.matchId) {
      resultShown = s.matchId; res.classList.add('show');
      View.reset(true);
      celebrate();
    }
  } else res.classList.remove('show');
  if (prev && (prev.phase === 'spin' || prev.phase === 'countdown') && s.phase === 'play') { Sfx.beep(true); View.reset(false); }
}
function updateClocks() {
  if (!S || current !== 'game') return;
  var s = S, el = performance.now() - recvAt;
  [['#card-l'], ['#card-r']].forEach(function (pair) {
    var card = $(pair[0]), sym = +card.dataset.sym;
    var ms = s.clocks[sym] - (s.phase === 'play' && s.turn === sym ? el : 0);
    var active = s.phase === 'play' && s.turn === sym;
    $('.clock', card).textContent = fmt(ms);
    card.classList.toggle('goldcard', active); card.classList.toggle('glass', !active);
    card.classList.toggle('active', active); card.classList.toggle('low', ms < 30000 && s.phase === 'play');
    var seat = seatOfSym(sym), p = s.players[seat];
    var stat = $('.stat', card);
    if (p && !p.online && !s.local) stat.textContent = 'Mất kết nối';
    else if (active) stat.textContent = (isPlayer() && seat === s.you.seat) ? 'Đến lượt bạn' : 'Đang suy nghĩ…';
    else stat.textContent = (isPlayer() && seat === s.you.seat && !document.body.classList.contains('wide') ? 'Bạn · ' : '') + (s.phase === 'over' ? 'Ván đã kết thúc' : 'Đồng hồ đang dừng');
  });
}
function fillResult() {
  var s = S, r = s.result || {}, spec = !isPlayer(), me = s.you.seat;
  var w = r.winnerSeat, title, sub;
  var lineLen = s.winLine ? s.winLine.length : 7;
  var dirName = '';
  if (s.winLine) { var a = s.winLine[0], b = s.winLine[1]; dirName = a[0] === b[0] ? 'hàng ngang' : a[1] === b[1] ? 'hàng dọc' : 'đường chéo'; }
  var pieceName = function (seat) { return symOf(seat) === 1 ? 'Hoa Mai' : 'Lì Xì'; };
  if (r.reason === 'draw') { title = 'Hoà!'; sub = 'Bàn cờ đã kín ô mà chưa ai nối đủ 7 quân'; }
  else if (r.reason === 'timeout') {
    if (spec) { title = nameOf(w) + ' thắng!'; sub = nameOf(1 - w) + ' đã dùng hết 3 phút'; }
    else if (w === me) { title = 'Bạn thắng!'; sub = nameOf(1 - w) + ' đã dùng hết 3 phút'; }
    else { title = 'Hết giờ rồi!'; sub = 'Bạn đã dùng hết 3 phút · hẹn ván sau nhé!'; }
  } else {
    if (spec) { title = nameOf(w) + ' thắng!'; sub = 'Nối đủ ' + lineLen + ' ' + pieceName(w) + ' liên tiếp theo ' + dirName; }
    else if (w === me) { title = 'Bạn thắng!'; sub = 'Nối đủ ' + lineLen + ' ' + pieceName(w) + ' liên tiếp theo ' + dirName; }
    else { title = 'Bạn thua rồi'; sub = nameOf(w) + ' nối đủ ' + lineLen + ' ' + pieceName(w) + ' · hẹn ván sau nhé!'; }
  }
  $('#r-tag').textContent = 'Ván ' + s.round + ' kết thúc';
  $('#r-title').textContent = title; $('#r-sub').textContent = sub;
  var L = spec ? s.xSeat : me, R = 1 - L;
  var side = function (seat, right) {
    var ico = '<svg viewBox="0 0 40 40"><use href="#' + (symOf(seat) === 1 ? 's-mai' : 's-lixi') + '"/></svg>';
    var nm = '<span>' + esc(nameOf(seat)) + '</span>';
    return '<div class="side">' + ico + nm + '</div>';
  };
  $('#r-score').innerHTML = side(L, false) + '<b>' + s.score[L] + ' – ' + s.score[R] + '</b>' + side(R, true);
  var act = $('#r-actions');
  if (spec) {
    act.innerHTML = '<button class="btn btn-pink" data-act="leave"><span>Rời phòng</span></button>';
    act.insertAdjacentHTML('afterend', '');
    if (!$('#r-wait')) act.insertAdjacentHTML('beforebegin', '<div class="r-wait" id="r-wait">Chờ người chơi bắt đầu ván mới</div>');
  } else {
    var rw = $('#r-wait'); if (rw) rw.remove();
    act.innerHTML = '<button class="btn btn-pink" data-act="leave"><span>' + (s.local ? 'Về sảnh' : 'Thoát phòng') + '</span></button>' +
      '<button class="btn btn-gold" id="btn-new"><span>Ván mới</span></button>';
    $('#btn-new').onclick = function () {
      if (mode === 'ai') Local.newRound();
      else Net.send('newRound').then(function (j) { if (!j.ok) toast(j.error); });
    };
  }
}
function celebrate() {
  var s = S, r = s.result || {}, me = s.you.seat, spec = !isPlayer();
  var iWon = !spec && r.winnerSeat === me;
  var lost = !spec && r.winnerSeat !== null && r.winnerSeat !== me;
  if (r.reason === 'draw') { Sfx.ting(); return; }
  if (lost) Sfx.lose(); else Sfx.victory();
  setTimeout(function () {
    if (!S || S.matchId !== s.matchId) return;
    var p;
    if (s.winLine) { var a = s.winLine[0], b = s.winLine[s.winLine.length - 1]; p = View.screenOf((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    else { var wr = View.rect(); p = { x: wr.left + wr.width / 2, y: wr.top + wr.height / 2 }; }
    Fx.confetti(p.x, p.y);
    if (iWon || spec) {
      Fx.festival(9);
      [1400, 2700].forEach(function (ms) { setTimeout(function () { if (S && S.matchId === s.matchId && S.phase === 'over') { Fx.festival(6); Fx.confetti(innerWidth * Math.random(), innerHeight * 0.45); } }, ms); });
    }
  }, 420);
}

/* Cổ vũ */
function onCheer(d) {
  var fire = d.kind === 'fire';
  if (fire) { Fx.firework(); Sfx.boom(); } else { Fx.claps(); Sfx.clap(); }
  var el = document.createElement('div');
  el.className = 'feed-item ' + (fire ? 'fire' : 'clap');
  el.innerHTML = '<svg class="icon" style="width:18px;height:18px"><use href="#' + (fire ? 'i-fire' : 'i-clap') + '"/></svg><span></span>';
  el.querySelector('span').textContent = d.name + (fire ? ' bắn pháo hoa' : ' vỗ tay');
  var feed = $('#feed'); feed.appendChild(el);
  while (feed.children.length > 3) feed.firstChild.remove();
  setTimeout(function () { el.remove(); }, 3300);
}
$$('[data-cheer]').forEach(function (b) {
  b.addEventListener('click', function () { if (mode === 'online') Net.send('cheer', { kind: b.dataset.cheer }); });
});

/* ================= Vòng lặp & sự kiện ================= */
setInterval(function () { if (current === 'game') updateClocks(); if (current === 'spin') spinTick(); }, 100);

document.addEventListener('click', function (e) { var t = e.target.closest('[data-act="leave"]'); if (t) leave(); });
$$('.chip[data-level]').forEach(function (b) {
  b.addEventListener('click', function () {
    level = b.dataset.level;
    $$('.chip[data-level]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
  });
});
$('#btn-create').addEventListener('click', createRoom);
$('#btn-ai').addEventListener('click', playAI);
$('#join-form').addEventListener('submit', function (e) { e.preventDefault(); joinRoom($('#join-code').value); });
$('#join-code').addEventListener('input', function (e) { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });

// Khởi động
show('home'); screens.home.classList.add('on'); document.body.classList.add('at-home');
var qp = new URLSearchParams(location.search).get('room');
if (qp) joinRoom(qp);
window.BVN = { version: VERSION, checkWin: checkWin, AI: AI, state: function () { return S; } };
})();
