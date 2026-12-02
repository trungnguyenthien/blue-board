# Spec 02: Phân hệ Viết Note (Bảng Trắng & Ghi Chú)

## 1. Mục tiêu
Cung cấp không gian ghi chép tự do kết hợp giữa **gõ văn bản nhanh** và **viết/vẽ tay** (như một tấm bảng phụ hoặc giấy nháp điện tử), đồng thời nhận ảnh chụp trực tiếp từ Camera thí nghiệm.

## 2. Hai chế độ hoạt động song song
1. **Chế độ Vẽ tự do (Canvas Mode - Mặc định cho dạy học):**
   - Bảng vẽ vô hạn hoặc theo từng trang (Page-based) để dễ xuất ảnh/PDF.
   - Hỗ trợ lực nhấn (Pressure sensitivity) nếu dùng bút cảm ứng/Wacom.
   - Cho phép chèn ảnh (kéo thả từ máy tính, `Ctrl+V` từ clipboard, hoặc nhận trực tiếp từ nút **Snapshot** của phân hệ Camera).
   - Có thể di chuyển, phóng to/thu nhỏ ảnh chụp thí nghiệm và viết chú thích đè lên ảnh đó.
2. **Chế độ Gõ văn bản (Rich Text / Markdown Mode):**
   - Dùng để gõ tóm tắt lý thuyết, đề bài, danh sách gạch đầu dòng.
   - Hỗ trợ định dạng cơ bản (In đậm, nghiêng, tiêu đề, danh sách, code block/công thức).

## 3. Tùy chỉnh nền bảng (Background Presets)
- **Trắng trơn (Plain White)**
- **Ô vuông / Lưới (Grid)** — hỗ trợ vẽ đồ thị, hình học, căn thẳng hàng chữ viết.
- **Dòng kẻ ngang (Ruled)**
- **Bảng xanh / Bảng đen (Chalkboard)** — tự động đổi màu bút mặc định sang trắng/vàng phấn.

## 4. Quản lý & Xuất dữ liệu
- **Nhiều trang Note (Tabs/Pages):** Dễ dàng tạo trang Note mới cho bài mới mà không cần xóa bài cũ.
- **Xóa nhanh (Clear Page):** Có xác nhận nhẹ để tránh xóa nhầm.
- **Xuất (Export):** Xuất trang Note hiện tại ra file ảnh `.png` hoặc `.pdf`.
