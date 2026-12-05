/* ================= Online không cần máy chủ riêng (WebRTC) =================
   Máy người tạo phòng đóng vai máy chủ (chạy BVN_Engine, ghép từ server.js).
   PeerJS Cloud giúp 2 máy tìm thấy nhau; TURN chuyển tiếp khi không nối thẳng được. */
window.BVN_P2PNet = function (hooks) {
  'use strict';
  // LƯU Ý: file này công khai, ai mở game cũng đọc được tài khoản TURN.
  var ICE = [
    { urls: 'stun:stun.relay.metered.ca:80' },
    { urls: [
        'turn:global.relay.metered.ca:80',
        'turn:global.relay.metered.ca:80?transport=tcp',
        'turn:global.relay.metered.ca:443',
        'turns:global.relay.metered.ca:443?transport=tcp'
      ], username: '040eb74c8bc6cf8cbd7b5af7', credential: 'sdrd1ZjilwZSg98e' }
  ];
  var PREFIX = 'bvn-caro-110-', BEAT = 3000, DEAD = 15000, WAIT = 15000;
  var E = window.BVN_Engine;
  var link = null;     // kết nối hiện tại: chủ phòng hoặc khách
  var gen = 0;         // tăng mỗi lần đóng / tạo phòng

  function newPeer(id) { var o = { config: { iceServers: ICE } }; return id ? new window.Peer(id, o) : new window.Peer(o); }
  function safeSend(conn, msg) { try { if (conn.open) conn.send(msg); } catch (e) { /* */ } }
  function fail(error) { return { ok: false, error: error || 'Không kết nối được. Kiểm tra mạng rồi thử lại' }; }
  // Chuyển chuỗi "event: x\ndata: {...}" của máy chủ thành lời gọi vào giao diện
  function dispatch(L, chunk) {
    var m = /^event: (\w+)\ndata: (.*)\n\n$/.exec(chunk);
    if (!m || L.dead) return;
    var d = JSON.parse(m[2]);
    if (m[1] === 'state') hooks.state(d); else if (m[1] === 'cheer') hooks.cheer(d); else if (m[1] === 'closed') hooks.closed(d, L.code);
  }
  function shut(L) {
    if (!L || L.dead) return;
    L.dead = true; clearInterval(L.timer); clearTimeout(L.retryTimer);
    if (L.host) { var room = E.rooms.get(L.code); if (room) E.dissolve(room, 'left', room.players[0].name); }
    setTimeout(function () { if (L.peer) L.peer.destroy(); }, 800);   // chờ gửi xong tin cuối
  }

  /* ---------- Chủ phòng ---------- */
  function host(body) {
    return new Promise(function (resolve) {
      var tries = 0, my = gen;
      (function attempt() {
        var out = E.handleApi(body);
        if (!out.ok) return resolve(out);
        var L = { host: true, code: out.code, token: out.token, guests: [] };
        var done = false;
        var giveUp = setTimeout(function () { end(fail()); }, WAIT);
        function end(result) {
          if (done) return; done = true; clearTimeout(giveUp);
          if (!result.ok) { E.rooms.delete(L.code); if (L.peer) L.peer.destroy(); }
          resolve(result);
        }
        L.peer = newPeer(PREFIX + out.code);
        L.peer.on('open', function () {
          if (done) return;
          if (my !== gen) return end(fail('Đã huỷ'));
          link = L; L.timer = setInterval(function () { beatHost(L); }, BEAT); end(out);
        });
        L.peer.on('connection', function (conn) { accept(L, conn); });
        L.peer.on('error', function (err) {
          if (done) return;
          if (err.type === 'unavailable-id' && ++tries < 5) {     // trùng mã phòng: đổi mã khác
            done = true; clearTimeout(giveUp); E.rooms.delete(L.code); L.peer.destroy(); return attempt();
          }
          end(fail());
        });
        // Mất đường tới máy chủ báo hiệu: nối lại để người mới còn vào được
        L.peer.on('disconnected', function () { setTimeout(function () { if (!L.dead && !L.peer.destroyed) L.peer.reconnect(); }, 2000); });
      })();
    });
  }
  function drop(L, g) {
    var i = L.guests.indexOf(g); if (i < 0) return;
    L.guests.splice(i, 1);
    var room = E.rooms.get(L.code);
    if (room && g.member) {
      g.member.clients.delete(g.client);
      if (!g.member.clients.size) g.member.offSince = Date.now();
      E.broadcast(room);
    }
    try { g.conn.close(); } catch (e) { /* */ }
  }
  function accept(L, conn) {
    var g = { conn: conn, seen: Date.now(), member: null };
    g.client = { write: function (chunk) { safeSend(conn, { t: 'sse', chunk: chunk }); }, end: function () { /* */ } };
    L.guests.push(g);
    conn.on('data', function (msg) {
      var room = E.rooms.get(L.code);
      g.seen = Date.now();
      if (!msg || L.dead) return;
      if (msg.t === 'api') {
        var body = msg.body || {}, out;
        body.code = L.code;
        try { out = body.action === 'create' ? fail('Yêu cầu không hợp lệ') : E.handleApi(body); } catch (e) { out = fail('Dữ liệu không hợp lệ'); }
        safeSend(conn, { t: 'res', id: msg.id, out: out });
      } else if (msg.t === 'sub' && room) {
        var member = room.players.find(function (p) { return p.token === msg.token; }) || room.spectators.get(msg.token);
        if (!member) return;
        if (g.member) g.member.clients.delete(g.client);
        g.member = member; member.clients.add(g.client); E.broadcast(room);
      }
    });
    conn.on('close', function () { drop(L, g); });
    conn.on('error', function () { drop(L, g); });
  }
  function beatHost(L) {
    L.guests.slice().forEach(function (g) {
      if (Date.now() - g.seen > DEAD) drop(L, g); else safeSend(g.conn, { t: 'ping' });
    });
  }

  /* ---------- Khách ---------- */
  function guest(code) {
    var L = { host: false, code: code, token: null, pend: {}, seq: 0, seen: Date.now() };
    L.ready = new Promise(function (resolve) {
      var done = false;
      var giveUp = setTimeout(function () { end(fail()); }, WAIT);
      function end(r) { if (done) return; done = true; clearTimeout(giveUp); if (!r.ok) L.broken = true; resolve(r); }
      L.peer = newPeer();
      L.peer.on('error', function (err) { end(fail(err.type === 'peer-unavailable' ? 'Không tìm thấy phòng ' + code : '')); });
      L.peer.on('open', function () {
        var conn = L.conn = L.peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
        conn.on('open', function () { L.seen = Date.now(); end({ ok: true }); });
        conn.on('data', function (msg) {
          L.seen = Date.now();
          if (!msg) return;
          if (msg.t === 'res' && L.pend[msg.id]) { L.pend[msg.id](msg.out); delete L.pend[msg.id]; }
          else if (msg.t === 'sse') { hooks.online(true); dispatch(L, msg.chunk); }
        });
        conn.on('close', function () { lost(L); });
      });
    });
    L.timer = setInterval(function () {
      if (!L.conn) return;
      safeSend(L.conn, { t: 'ping' });
      if (L.token && Date.now() - L.seen > DEAD) lost(L);
    }, BEAT);
    return L;
  }
  function ask(L, body) {
    return L.ready.then(function (r) {
      if (!r.ok) return r;
      return new Promise(function (resolve) {
        var id = ++L.seq, t = setTimeout(function () { delete L.pend[id]; resolve(fail()); }, WAIT);
        L.pend[id] = function (out) { clearTimeout(t); resolve(out); };
        safeSend(L.conn, { t: 'api', id: id, body: body });
      });
    });
  }
  // Khách bị rớt kết nối: thử vào lại đúng chỗ của mình trong khoảng 60 giây
  function lost(L) {
    if (L.dead || link !== L || !L.token) return;
    var code = L.code, token = L.token, since = Date.now();
    shut(L); hooks.online(false);
    var wait = link = { host: false, code: code, token: token, waiting: true };
    (function again() {
      if (wait.dead || link !== wait) return;
      var next = guest(code);
      ask(next, { action: 'join', code: code, token: token }).then(function (j) {
        if (wait.dead || link !== wait) return shut(next);
        if (j.ok && j.token === token) { link = next; return subscribe(next, token); }
        shut(next);
        if (j.ok || Date.now() - since > 60000) { link = null; hooks.online(true); return hooks.closed({ reason: 'gone' }, code); }
        wait.retryTimer = setTimeout(again, 3000);
      });
    })();
  }
  function subscribe(L, token) { L.token = token; safeSend(L.conn, { t: 'sub', token: token }); }

  addEventListener('pagehide', function () { if (link && link.host) shut(link); });
  addEventListener('beforeunload', function (e) { if (link && link.host && link.guests.length) { e.preventDefault(); e.returnValue = ''; } });

  return {
    code: null, token: null,
    api: function (body) {
      if (body.action === 'create') { gen++; shut(link); link = null; return host(body); }
      var code = body.code;
      if (link && link.code === code && link.host) return Promise.resolve(E.handleApi(body));
      if (!link || link.code !== code || link.broken || link.waiting) { shut(link); link = guest(code); }
      return ask(link, body);
    },
    connect: function (code, token) {
      this.code = code; this.token = token; hooks.save(code, token);
      var L = link; if (!L) return;
      if (!L.host) return L.ready.then(function () { subscribe(L, token); });
      var room = E.rooms.get(code); if (!room) return;
      room.players[0].clients.add({ write: function (chunk) { setTimeout(function () { dispatch(L, chunk); }, 0); }, end: function () { /* */ } });
      E.broadcast(room);
    },
    close: function () { gen++; shut(link); link = null; hooks.online(true); },
    send: function (action, extra) {
      var b = { action: action, code: this.code, token: this.token };
      for (var k in extra || {}) b[k] = extra[k];
      if (!link || link.waiting) return Promise.resolve(fail('Đang kết nối lại…'));
      return this.api(b);
    }
  };
};
