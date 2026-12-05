(function () {
'use strict';

/* ================= Hằng số ================= */
var VERSION = '1.0.1';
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

/* ================= Âm thanh tự tạo ================= */
var Sfx = (function () {
  var ctx = null, muted = ls.get('bvn:mute') === '1', keep = null;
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
    if (on) { var pr = keep.play(); if (pr && pr.catch) pr.catch(function () { /* */ }); } else keep.pause();
  }
  function ac() {
    if (!ctx) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state !== 'running') { var r = ctx.resume(); if (r && r.catch) r.catch(function () { /* */ }); }
    keepAlive(!muted);
    return ctx;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) keepAlive(false); else if (ctx && !muted) ac();
  });
  function tone(freq, dur, type, vol, when, slide) {
    if (muted) return; var a = ac(); if (!a) return;
    var t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, when, freq, q, type) {
    if (muted) return; var a = ac(); if (!a) return;
    var t = a.currentTime + (when || 0), len = Math.max(1, Math.floor(a.sampleRate * dur));
    var buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    var s = a.createBufferSource(); s.buffer = buf;
    var f = a.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 2000; f.Q.value = q || 1;
    var g = a.createGain(); g.gain.value = vol || 0.3;
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t);
  }
  return {
    isMuted: function () { return muted; },
    toggle: function () { muted = !muted; ls.set('bvn:mute', muted ? '1' : '0'); if (muted) keepAlive(false); else ac(); return muted; },
    unlock: function () { if (!muted) ac(); },
    chime: function () { tone(988, 0.2, 'sine', 0.25); tone(1318, 0.3, 'sine', 0.22, 0.1); tone(1760, 0.45, 'sine', 0.14, 0.2); },
    select: function () { tone(1400, 0.06, 'triangle', 0.14); },
    place: function () { noise(0.05, 0.5, 0, 2500, 1.2); tone(520, 0.09, 'triangle', 0.18, 0, 260); },
    rattle: function (ms) { var n = Math.floor(ms / 110); for (var i = 0; i < n; i++) noise(0.04, 0.35, i * 0.11 + Math.random() * 0.04, 1800 + Math.random() * 900, 4); },
    drop: function () { noise(0.08, 0.5, 0, 1200, 2); tone(300, 0.15, 'triangle', 0.15, 0.02, 180); },
    ting: function () { tone(1318, 0.5, 'sine', 0.18); tone(1760, 0.7, 'sine', 0.14, 0.12); tone(2637, 0.6, 'sine', 0.06, 0.24); },
    boom: function () { noise(0.5, 0.6, 0, 600, 0.7, 'lowpass'); for (var i = 0; i < 8; i++) noise(0.03, 0.25, 0.15 + i * 0.05 + Math.random() * 0.05, 4000, 2); },
    clap: function () { for (var i = 0; i < 4; i++) noise(0.06, 0.45, i * 0.13 + Math.random() * 0.03, 1500, 1.5); },
    beep: function (go) { tone(go ? 990 : 660, go ? 0.3 : 0.14, 'square', 0.07); },
    lose: function () { tone(520, 0.25, 'triangle', 0.15, 0, 440); tone(440, 0.4, 'triangle', 0.15, 0.25, 330); }
  };
})();

/* ================= Lớp hiệu ứng: hoa rơi, pháo hoa, vỗ tay, pháo giấy ================= */
var Fx = (function () {
  var cv = $('#fx'), ctx = cv.getContext('2d'), W = 0, H = 0, dpr = 1;
  var petals = [], parts = [], icons = [], last = 0, zoneFn = null;
  var clap = window.Path2D ? new Path2D('M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 9.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4.3 13a1.5 1.5 0 0 1 2.4-1.8L8 13') : null;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var want = Math.max(14, Math.min(46, Math.round(W * H / 14000)));
    while (petals.length < want) petals.push(newPetal(true));
    petals.length = want;
  }
  function newPetal(any) {
    return { x: rnd(-40, W), y: any ? rnd(-20, H) : -20, s: rnd(5, 10), mai: Math.random() < 0.5, whole: Math.random() < 0.3,
      rot: rnd(0, 6.28), vr: rnd(-0.04, 0.04), vy: rnd(0.45, 1.1), drift: rnd(0.5, 1.3), ph: rnd(0, 6.28) };
  }
  function inZone(x, y, zs) {
    for (var i = 0; i < zs.length; i++) { var z = zs[i]; if (x > z.left && x < z.right && y > z.top && y < z.bottom) return true; }
    return false;
  }
  function drawPetal(p) {
    var s = p.s;
    ctx.fillStyle = p.mai ? '#FFD23F' : '#FFB3C8'; ctx.strokeStyle = p.mai ? '#E89A00' : '#F2789C'; ctx.lineWidth = 0.8;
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
    parts = parts.filter(function (q) { return q.age < q.life; });
    parts.forEach(function (q) {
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
    });
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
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
  addEventListener('resize', resize); resize(); requestAnimationFrame(frame);
  return {
    setZones: function (fn) { zoneFn = fn; },
    firework: function (x, y) {
      if (reduceMotion) return;
      x = x == null ? rnd(W * 0.2, W * 0.8) : x; y = y == null ? rnd(H * 0.15, H * 0.45) : y;
      var cols = ['#FFD54A', '#FF4D6D', '#FFFFFF', '#FF9F1C', '#FF8FB1'];
      for (var i = 0; i < 52; i++) {
        var an = (i / 52) * 6.283 + rnd(-0.05, 0.05), sp = rnd(1.8, 4.4);
        parts.push({ t: 'spark', x: x, y: y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: rnd(55, 85), age: 0, c: cols[i % 5], r: rnd(1.6, 2.8) });
      }
      parts.push({ t: 'flash', x: x, y: y, life: 16, age: 0 });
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
  Object.keys(screens).forEach(function (k) { screens[k].classList.toggle('on', k === name); });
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

// Ngọc Tết quanh linh vật
(function () {
  var cols = [['#FFC2C2', '#FF2D3D', '#A3001A', '#FF4D5E'], ['#FFE0B8', '#FF8A1F', '#B84E00', '#FF9F40'], ['#FFF6C0', '#FFC81A', '#B87A00', '#FFD84A'], ['#FFE3EC', '#FF8FB1', '#C23B6C', '#FF9DBB'], ['#C9F7DC', '#25C474', '#0E7A43', '#4CE39A'], ['#CDEFFF', '#2FA8F0', '#0B5E9A', '#5CC2FF'], ['#EADBFF', '#A066F0', '#5B2AA8', '#B98AFF']];
  $('#gems').innerHTML = cols.map(function (c, i) {
    var a = (200 + i * (140 / 6)) * Math.PI / 180;
    var x = 118 * Math.cos(a) - 16, y = 135 + 118 * Math.sin(a) - 16;
    return '<svg class="gem" viewBox="0 0 40 40" style="left:calc(50% + ' + x.toFixed(1) + 'px);top:' + y.toFixed(1) + 'px;animation-delay:' + (i * 0.2) + 's;filter:drop-shadow(0 0 7px ' + c[3] + ')">' +
      '<polygon points="10,5 30,5 38,15 20,37 2,15" fill="' + c[1] + '" stroke="' + c[2] + '" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<polygon points="10,5 30,5 26,15 14,15" fill="' + c[0] + '"/><polygon points="2,15 14,15 20,37" fill="' + c[2] + '" opacity=".5"/>' +
      '<polygon points="26,15 38,15 20,37" fill="' + c[2] + '" opacity=".25"/><path d="M12 9 l2 -3 l2 3 l-2 3 z" fill="#fff"/></svg>';
  }).join('');
})();

// Nút loa
var soundBtn = $('#btn-sound');
function paintSound() {
  var m = Sfx.isMuted(), label = m ? 'Bật âm thanh' : 'Tắt âm thanh';
  soundBtn.classList.toggle('muted', m);
  soundBtn.setAttribute('aria-label', label); soundBtn.title = label;
}
paintSound();
soundBtn.addEventListener('click', function () {
  var m = Sfx.toggle(); paintSound();
  if (!m) Sfx.chime();
  toast(m ? 'Đã tắt âm thanh' : 'Đã bật âm thanh', 1500, 'snd');
});
['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { Sfx.unlock(); }, { once: true, capture: true }); });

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
  spinFx = { match: null, rattled: false, revealed: false, count: 0 };
  ['#pieces', '#sparks', '#feed', '#r-score', '#hint'].forEach(function (q) { $(q).innerHTML = ''; });
  ['#winline', '#last', '#ghost', '#ghost-tip'].forEach(function (q) { $(q).style.display = 'none'; });
  ['#result', '#stick', '#reveal'].forEach(function (q) { $(q).classList.remove('show'); });
  $('#count').style.visibility = 'hidden';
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
    this.st = { local: true, v: VERSION, code: null, phase: 'lobby', level: lv,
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
    st.xSeat = Math.random() < 0.5 ? 0 : 1; st.turn = 1; st.clocks = { 1: CLOCK_MS, 2: CLOCK_MS };
    st.phase = 'spin'; st.phaseEndsAt = this.now() + SPIN_MS; this.emit();
    this.timers.push(setTimeout(function () {
      st.phase = 'countdown'; st.phaseEndsAt = self.now() + COUNT_MS; self.emit();
      self.timers.push(setTimeout(function () { st.phase = 'play'; st.turnStart = self.now(); st.phaseEndsAt = 0; self.emit(); self.maybeAI(); }, COUNT_MS));
    }, SPIN_MS));
    this.tick = setInterval(function () { self.checkTime(); }, 200);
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

/* ================= Gieo quẻ ================= */
var spinFx = { match: null, rattled: false, revealed: false, count: 0 };
function renderSpin() {
  var s = S;
  if (spinFx.match !== s.matchId) {
    spinFx = { match: s.matchId, rattled: false, revealed: false, count: 0 };
    $('#stick').classList.remove('show'); $('#reveal').classList.remove('show');
    $('#count').style.visibility = 'hidden';
  }
  var xName = nameOf(s.xSeat), oName = nameOf(1 - s.xSeat);
  $('#stick-name').textContent = xName;
  $('#as-x').textContent = xName; $('#as-o').textContent = oName;
  $('#spin-title').textContent = (isPlayer() && s.you.seat === s.xSeat ? 'Bạn' : xName) + ' đi trước!';
  spinTick();
}
function spinTick() {
  if (!S || current !== 'spin') return;
  var left = S.phaseEndsAt - S.serverNow - (performance.now() - recvAt);
  var phase = S.phase;
  var reveal = phase === 'countdown' || left < 1100;
  $('#tube').classList.toggle('shake', phase === 'spin' && !reveal);
  $('#st1').classList.toggle('on', phase === 'spin' && !reveal);
  $('#st2').classList.toggle('on', phase === 'spin' && reveal);
  $('#st3').classList.toggle('on', phase === 'countdown');
  if (phase === 'spin' && !spinFx.rattled && !reveal) { spinFx.rattled = true; Sfx.rattle(Math.max(300, left - 1100)); }
  if (reveal && !spinFx.revealed) {
    spinFx.revealed = true;
    $('#stick').classList.add('show'); $('#reveal').classList.add('show');
    Sfx.drop(); setTimeout(function () { Sfx.ting(); }, 250);
  }
  if (phase === 'countdown') {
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
    Sfx.place();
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
  if (lost) Sfx.lose(); else Sfx.ting();
  if (r.reason === 'draw') return;
  setTimeout(function () {
    if (!S || S.matchId !== s.matchId) return;
    var p;
    if (s.winLine) { var a = s.winLine[0], b = s.winLine[s.winLine.length - 1]; p = View.screenOf((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    else { var wr = View.rect(); p = { x: wr.left + wr.width / 2, y: wr.top + wr.height / 2 }; }
    Fx.confetti(p.x, p.y);
    if (iWon || spec) { setTimeout(function () { Fx.firework(); Sfx.boom(); }, 600); }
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
    Sfx.select();
  });
});
$('#btn-create').addEventListener('click', createRoom);
$('#btn-ai').addEventListener('click', playAI);
$('#join-form').addEventListener('submit', function (e) { e.preventDefault(); joinRoom($('#join-code').value); });
$('#join-code').addEventListener('input', function (e) { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });

// Khởi động
show('home'); screens.home.classList.add('on');
var qp = new URLSearchParams(location.search).get('room');
if (qp) joinRoom(qp);
window.BVN = { version: VERSION, checkWin: checkWin, AI: AI, state: function () { return S; } };
})();
