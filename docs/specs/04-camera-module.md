# Spec 04: Phân hệ Camera (Quay Thí Nghiệm Offline)

## 1. Mục tiêu
Biến webcam, camera gắn giá đỡ (document camera) hoặc điện thoại kết nối cáp thành kính hiển vi/máy chiếu vật thể trực tiếp trên bảng giảng dạy, phục vụ quay thí nghiệm offline.

## 2. Kết nối & Quản lý thiết bị
- **Tự động nhận diện:** Liệt kê tất cả thiết bị camera đang kết nối (`Webcam`, `USB Camera`, `OBS Virtual Camera`, v.v.) qua dropdown chọn nhanh.
- **Tùy chọn độ phân giải:** Chọn nhanh `720p`, `1080p` (nếu camera hỗ trợ) để cân bằng giữa độ nét và độ mượt.
- **Xử lý khi chưa có quyền/không có cam:** Hiển thị thông báo hướng dẫn cấp quyền Camera rõ ràng, thân thiện.

## 3. Công cụ điều chỉnh hình ảnh (Live Controls)
- **Xoay & Lật (Rotate & Flip):**
  - Xoay `90°`, `180°`, `270°` (cực kỳ quan trọng khi gắn camera lên giá đỡ ngược chiều).
  - Lật ngang (Mirror) / Lật dọc.
- **Zoom số (Digital Zoom) & Pan:** Phóng to vào một chi tiết nhỏ của thí nghiệm (ví dụ: vạch chia ống nghiệm, linh kiện điện tử) và kéo khung hình để căn giữa.

## 4. Tương tác giảng dạy (Teaching Features)
- **Đóng băng khung hình (Freeze Frame):**
  - Bấm nút `Freeze` (hoặc phím tắt `Space` khi focus vào Camera) để giữ nguyên hình ảnh tại thời điểm hiện tại.
  - Khi đang Freeze, giáo viên có thể dùng **Bút vẽ từ Thanh công cụ chung** để vẽ, khoanh tròn, ghi chú trực tiếp lên hình ảnh thí nghiệm đang đứng yên đó.
  - Bấm `Unfreeze` để quay lại luồng video trực tiếp (có tùy chọn giữ hoặc xóa nét vẽ).
- **Chụp ảnh gửi sang Note (Snapshot to Note):**
  - Bấm 1 nút để chụp lại khung hình hiện tại (bao gồm cả nét vẽ nếu đang Freeze) và **tự động dán thẳng vào phân hệ Viết Note** bên cạnh để lưu lại làm tư liệu phân tích.
- **Quay video Offline (Record):**
  - Nút `Record` bắt đầu ghi lại luồng video thí nghiệm (kèm âm thanh micro nếu muốn), hiển thị đồng hồ đếm thời gian đang quay.
  - Khi bấm `Stop`, tự động tải file video (`.webm` / `.mp4`) về máy tính.
