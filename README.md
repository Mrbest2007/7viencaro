# Bảy Viên Ngọc Caro · Phiên bản 1.0.1

Game caro 7 quân ngày Tết, chạy ngay trong trình duyệt. Chơi online qua WebRTC hoặc chơi với máy.

Hướng dẫn cài đặt và luật chơi: [HUONG-DAN.md](HUONG-DAN.md)

## Cấu trúc

- `index.html`: bản game đã đóng gói, dùng cho GitHub Pages.
- `src/`: mã nguồn giao diện, luật chơi, kết nối (`p2p.js`) và thư viện QR.
- `server.js`: luật phòng chơi (được ghép vào game khi build) và máy chủ tuỳ chọn.
- `build.js`: ghép thành một file HTML trong `dist/`.
- `test/`: kiểm thử.

## Lệnh

```
node build.js                 # đóng gói ra dist/
cp dist/index.html .          # cập nhật bản trên GitHub Pages
npm test                      # kiểm thử (build trước; phần P2P cần Playwright)
```

## Giấy phép

[MIT](LICENSE). `src/vendor/qrcode.js` thuộc bản quyền Kazuhiko Arase (MIT).
