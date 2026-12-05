// Ghép src/ (giao diện, CSS, mã game, thư viện QR MIT) thành 1 file HTML duy nhất.
// Chạy: node build.js  → kết quả nằm trong thư mục dist/
const fs = require('fs');
const path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const qr = src('vendor/qrcode.js');

// Ghép phần luật phòng của server.js vào game, để máy chủ phòng chạy ngay trong trình duyệt
const server = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
const a = server.indexOf('const N = 25;'), b = server.indexOf('/* ---------- HTTP ---------- */');
if (a < 0 || b < 0) throw new Error('Không tìm thấy phần luật phòng trong server.js');
const engine = `window.BVN_Engine = (function () {
'use strict';
const VERSION = '1.2.0';
const crypto = {
  randomInt: (n) => window.crypto.getRandomValues(new Uint32Array(1))[0] % n,
  randomBytes: (n) => { const u = window.crypto.getRandomValues(new Uint8Array(n)); return { toString: () => Array.from(u, (x) => x.toString(16).padStart(2, '0')).join('') }; }
};
${server.slice(a, b)}
return { rooms, handleApi, broadcast, dissolve };
})();`;

const music = fs.readFileSync(path.join(__dirname, 'src', 'lobby-music.mp3')).toString('base64');

const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="version" content="1.2.0">
<meta name="description" content="7 Viên Ngọc Caro – game caro 7 quân ngày Tết, chơi online với bạn bè hoặc chơi với máy. Phiên bản 1.2.0">
<meta name="theme-color" content="#B3100E">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 40 40%27%3E%3Cg transform=%27translate(20 21)%27 fill=%27%23FFD23F%27 stroke=%27%23C26A00%27%3E%3Cellipse cy=%27-9.5%27 rx=%277%27 ry=%279.5%27/%3E%3Cellipse cy=%27-9.5%27 rx=%277%27 ry=%279.5%27 transform=%27rotate(72)%27/%3E%3Cellipse cy=%27-9.5%27 rx=%277%27 ry=%279.5%27 transform=%27rotate(144)%27/%3E%3Cellipse cy=%27-9.5%27 rx=%277%27 ry=%279.5%27 transform=%27rotate(216)%27/%3E%3Cellipse cy=%27-9.5%27 rx=%277%27 ry=%279.5%27 transform=%27rotate(288)%27/%3E%3Ccircle r=%275%27 fill=%27%23E8741A%27/%3E%3C/g%3E%3C/svg%3E">
<title>7 Viên Ngọc Caro · Phiên bản 1.2.0</title>
<!--
  7 Viên Ngọc Caro — phiên bản 1.2.0
  - Chơi với máy: mở thẳng file này trong trình duyệt.
  - Chơi online: chạy "node server.js" (file này nằm cùng thư mục), rồi mở http://localhost:3000
  - Nếu đặt file HTML ở chỗ khác với máy chủ, khai báo địa chỉ máy chủ:
      <script>window.BVN_SERVER = "https://ten-may-chu.onrender.com";</script>
-->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
${src('style.css')}
</style>
</head>
<body>
${src('body.html')}
<script type="text/plain" id="lobby-music-b64">${music}</script>
<script>
${qr}
</script>
<script src="https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js"></script>
<script>
${engine}
</script>
<script>
${src('p2p.js')}
</script>
<script>
${src('app.js')}
</script>
</body>
</html>
`;
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'bay-vien-ngoc-caro-v1.2.0.html'), html);
fs.writeFileSync(path.join(__dirname, 'dist', 'index.html'), html);
fs.copyFileSync(path.join(__dirname, 'server.js'), path.join(__dirname, 'dist', 'server.js'));
console.log('OK', (html.length / 1024).toFixed(1) + ' KB');
