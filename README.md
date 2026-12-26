# Sổ Ghi Nợ Cửa Hàng (Android — Offline)

Ứng dụng quản lý công nợ bán chịu **100% offline** trên Android bằng **React Native (Expo SDK 58 + TypeScript)** và **SQLite (`expo-sqlite`)**.

## Tính năng chính
- **Quản lý khách hàng bán chịu (1 chiều):** Tên, SĐT Việt Nam 10 số bắt đầu bằng `0` (tùy chọn), ghi chú, hạn hẹn trả; chọn từ Danh bạ, nút **Gọi** và **Mở Zalo** (`zalo.me/<SĐT>`).
- **Sổ chạy theo khách hàng:**
  - **Ghi nợ:** bàn phím cộng nhanh (`+10k`, `+50k`, `+100k`, `+500k`, tối đa 12 chữ số), chọn **Ngày nợ**, ghi chú mặt hàng (chủ đề giặt là), chụp thêm & chọn **nhiều ảnh hóa đơn** (tự động nén ≤ `960px`, JPEG `0.7`), hỗ trợ xem nhiều ảnh, **Lưu về máy** và **Chia sẻ ảnh**.
  - **Trả hết:** tất toán toàn bộ dư nợ hiện tại bằng 1 chạm (không trả lẻ/trả thừa), khóa các khoản nợ đã tất toán, tự động xóa hạn hẹn trả và hỗ trợ **Hoàn tác** giao dịch *Trả hết* gần nhất.
- **Tìm kiếm, lọc & sắp xếp:** Tìm không dấu theo tên/SĐT/ghi chú; lọc *Đang nợ / Quá hạn / Sắp đến hạn / Đã trả hết / Tất cả*; dropdown sắp xếp theo nợ nhiều nhất, gần hạn, mới cập nhật, A–Z.
- **Nhắc nợ cục bộ lúc 21:00:** Tự động lập lịch thông báo ngày đến hạn (bật/tắt trong Cài đặt).
- **Nhắc nợ & VietQR Offline:** Tự sinh mã VietQR chuẩn NAPAS 247 bằng `vietnam-qr-pay` (tự điền đúng số tiền & nội dung CK), có nút **Quét thử ngay**, kèm tùy chọn **Ảnh QR cố định dự phòng** và copy nhanh ảnh QR + tin nhắn khi mở Zalo.
- **Sao lưu & Khôi phục 1 file duy nhất:** Xuất 1 file `.json` kèm đầy đủ ảnh nén để lưu lên **Google Drive** qua menu Chia sẻ Android; khôi phục có xem trước và cho chọn **Gộp dữ liệu (An toàn)** hoặc **Ghi đè toàn bộ**.
- **Giao diện Tiếng Việt:** Đơn vị `VND`, bật/tắt nhanh chế độ **Sáng / Tối** (Dark Mode nền đen/xám trung tính).

## Chạy thử trên điện thoại Android (Expo Go)
```bash
npm install
npx expo start
```
Mở ứng dụng **Expo Go** trên Android và quét mã QR hiển thị trên terminal.

> **Lưu ý:** Trên `package.json`, dự án hiện dùng React `19.3.0` (theo Expo SDK 58). Nếu `npm install` báo xung đột peer dep tùy chọn của `react-dom`, hãy dùng `npm install --legacy-peer-deps`.

## Lệnh kiểm tra chất lượng
```bash
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint
npm test            # Vitest (domain logic + SQLite thật qua node:sqlite)
npx expo export --platform android   # Kiểm tra đóng gói bundle Android
```

## Build file cài đặt Android (`.apk`)
Dự án đã cấu hình sẵn `eas.json` với profile `preview` xuất `.apk`:
```bash
npx eas-cli build -p android --profile preview
```
