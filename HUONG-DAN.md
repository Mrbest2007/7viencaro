# 7 Viên Ngọc Caro · Phiên bản 1.2.0

Game caro 7 quân ngày Tết, chạy ngay trong trình duyệt và không cần cài đặt.

## Các file

| File | Dùng để |
|---|---|
| `bay-vien-ngoc-caro-v1.2.0.html` | Toàn bộ game: giao diện, hiệu ứng, âm thanh, máy (AI) và mã QR. |
| `server.js` | Máy chủ cho chế độ online: tạo phòng, đồng bộ bàn cờ, tính đồng hồ. Không cần cài thêm thư viện nào. |
| `package.json` | Thông tin để dịch vụ đám mây biết cách chạy máy chủ. |

## Chơi với máy (không cần máy chủ)

Mở thẳng file `bay-vien-ngoc-caro-v1.2.0.html` bằng trình duyệt. Chọn độ khó Dễ, Trung bình hoặc Khó, rồi bấm **Chơi với máy**.

## Đưa lên GitHub Pages (chơi online, không cần máy chủ)

1. Tạo một kho GitHub và tải file `index.html` lên thư mục gốc.
2. Vào **Settings → Pages**, chọn **Deploy from a branch**, nhánh `main`, thư mục `/ (root)`, rồi **Save**.
3. Đợi vài phút, mở địa chỉ `https://ten-cua-ban.github.io/ten-kho/` và bấm **Tạo phòng chơi online**.

Cách hoạt động: máy người tạo phòng đóng vai máy chủ. PeerJS Cloud giúp các máy tìm thấy nhau, TURN của Metered chuyển tiếp khi không nối thẳng được.

- Chủ phòng phải giữ trang đang mở. Đóng hoặc tải lại trang là phòng mất. Trên điện thoại, chuyển sang ứng dụng khác lâu cũng có thể làm rớt kết nối.
- Tài khoản TURN nằm trong file công khai, ai cũng đọc được và dùng được. Nếu thấy dung lượng bị dùng lạ, đổi tài khoản trong trang quản lý Metered rồi sửa lại (`src/p2p.js`).
- Muốn dùng `server.js` như trước, thêm `<script>window.BVN_SERVER = "https://dia-chi-may-chu";</script>` vào `<head>`.

## Dùng máy chủ riêng (không bắt buộc)

Các mục dưới đây chỉ áp dụng khi đã khai báo `window.BVN_SERVER`.

## Chơi online trên máy của bạn

1. Cài Node.js bản 18 trở lên.
2. Để 3 file trong cùng một thư mục, mở cửa sổ dòng lệnh tại thư mục đó và chạy:

   ```
   node server.js
   ```

3. Mở `http://localhost:3000`.

Muốn điện thoại quét mã QR được, điện thoại phải cùng mạng Wi-Fi với máy tính. Khi đó hãy mở game bằng địa chỉ IP của máy tính, ví dụ `http://192.168.1.10:3000`, thay vì `localhost`.

## Đưa lên mạng miễn phí (Render)

1. Đưa 3 file lên một kho GitHub.
2. Trên render.com, chọn **New → Web Service** rồi chọn kho đó.
3. Điền như sau:
   - Runtime: **Node**
   - Build command: để trống
   - Start command: `node server.js`
4. Render sẽ cấp một địa chỉ dạng `https://ten-game.onrender.com`. Gửi địa chỉ này cho bạn bè là chơi được.

Railway làm tương tự, chỉ cần chọn kho GitHub và dùng lệnh `node server.js`.

**Lưu ý:** gói miễn phí của Render sẽ "ngủ" khi không có ai dùng. Lần mở đầu tiên có thể mất khoảng 30–60 giây.

### Nếu đặt file HTML ở chỗ khác máy chủ

Ví dụ bạn để file HTML trên GitHub Pages. Khi đó thêm dòng sau vào trong thẻ `<head>` của file HTML:

```html
<script>window.BVN_SERVER = "https://ten-game.onrender.com";</script>
```

## Luật đã áp dụng

- Bàn cờ 25×25. Người trúng quẻ cầm quân Hoa Mai (X) và đi trước, người còn lại cầm Lì Xì (O).
- Mỗi người có tổng 3 phút cho cả ván. Ai hết giờ trước thì thua.
- Có từ 7 quân liên tiếp trở lên (ngang, dọc hoặc chéo) là thắng, kể cả hàng 8 quân trở lên.
- Hàng bị chặn cả 2 đầu thì không tính thắng.
  - Mép bàn cờ cũng tính là bị chặn.
  - Chỉ xét ô nằm sát hai đầu hàng. Ví dụ `O _ X X X X X X X O` vẫn tính là thắng.
- Bàn cờ kín ô mà chưa ai thắng thì hoà.

## Phòng chơi và quyền riêng tư

- Người thứ 3 trở đi vào phòng sẽ thành **Khán giả**: chỉ được xem và gửi Vỗ tay hoặc Pháo hoa.
- Game chỉ hỏi biệt danh. Không thu thập tên thật, email hay thông tin cá nhân nào.
- Phòng chỉ nằm trong bộ nhớ của máy chủ và tự xoá khi:
  - một người chơi bấm **Rời phòng**, hoặc
  - một người chơi mất kết nối quá 60 giây.
- Nếu chỉ lỡ tải lại trang, bạn vẫn vào lại đúng chỗ của mình trong thời gian đó.
- Font chữ lấy từ Google Fonts. Hiệu ứng âm thanh do game tự tạo bằng code. Nhạc nền sảnh là bản piano của Trí Nhật Piano (không thuộc giấy phép MIT).

## Lịch sử phiên bản

- **1.2.0**: người chơi tự bấm lắc ống xăm để gieo quẻ (quá 30 giây thì tự lắc), nhạc nền Tết và hiệu ứng mới.
- **1.0.1**
  - Sửa nút loa: bấm bật tiếng sẽ nghe tiếng chuông xác nhận và hiện thông báo "Đã bật âm thanh" hoặc "Đã tắt âm thanh".
  - Icon đổi rõ trạng thái: nút đỏ có sóng âm là đang bật, nút trắng có dấu ✕ là đang tắt.
  - iPhone/iPad vẫn nghe tiếng game khi đang gạt nút im lặng.
- **1.0**: bản đầu tiên.
