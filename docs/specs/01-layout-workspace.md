# Spec 01: Giao diện & Không gian làm việc (Layout & Workspace)

## 1. Bố cục Split-Pane linh hoạt (Tối đa 2 View cùng lúc)
Trang ứng dụng chính chiếm `100vw x 100vh` (không có thanh cuộn thừa ở cấp độ trang).

**Ràng buộc hiển thị cốt lõi:**
- Tại mỗi thời điểm, bảng chỉ hiển thị **tối đa 2 view** (2 phân hệ) song song (chia 2 cột Trái/Phải hoặc 2 hàng Trên/Dưới có thanh kéo Resizer).
- **Tính duy nhất (Singleton per View Type):** Mỗi loại view (`PDF`, `Note`, `Camera`) chỉ được xuất hiện **tối đa 1 lần** tại một thời điểm (ví dụ: không thể mở 2 Camera hoặc 2 Note cùng lúc).

**Các cặp hiển thị (Preset) chuyển đổi nhanh:**
- **PDF + Note:** Dạy lý thuyết, giải bài tập từ giáo trình.
- **Camera + Note:** Làm thí nghiệm thực hành và ghi chú/chú thích kết quả.
- **PDF + Camera:** Đối chiếu hướng dẫn thí nghiệm/đề bài trên PDF với hình ảnh thí nghiệm trực tiếp.

**Cơ chế chuyển đổi View:**
- Trên header của mỗi khung (Pane) có dropdown/nút chọn nhanh loại view (`PDF`, `Note`, `Camera`).
- Nếu chọn một loại view đang hiển thị ở khung còn lại, hệ thống sẽ **tự động hoán đổi vị trí (Swap)** giữa 2 khung thay vì tạo ra bản sao trùng lặp.
- Trạng thái của view bị ẩn (trang PDF đang đọc, nét vẽ trên Note, kết nối Camera) vẫn được giữ nguyên trong bộ nhớ để khi bật lại không bị mất dữ liệu.

## 2. Chế độ Spotlight (Phóng to / Thu nhỏ tức thì)
Mỗi Pane đều có nút **Expand / Collapse** ở góc trên bên phải:
- Khi bấm **Spotlight** trên một Pane (ví dụ: Camera), Pane đó sẽ bung ra chiếm **100% không gian** (hoặc 85% kèm thanh dock nhỏ cho 2 Pane còn lại), giúp học sinh quan sát rõ chi tiết.
- Bấm lại một lần nữa (hoặc nhấn phím `Esc`) để quay về bố cục chia khung trước đó.

## 3. Thanh công cụ nổi dùng chung (Floating Toolbar)
Nằm gọn ở cạnh dưới hoặc cạnh trái màn hình, có thể kéo thả vị trí để không che nội dung:
- **Công cụ chọn (Select / Pan):** Di chuyển, cuộn trang PDF, chọn vật thể trên Note.
- **Bút vẽ (Pen):** Chọn màu nhanh (Đen, Đỏ, Xanh dương, Xanh lá, Vàng) và độ dày nét (Mảnh, Vừa, Đậm).
- **Bút nhớ (Highlighter):** Nét bán trong suốt để tô đậm dòng chữ trên PDF hoặc ảnh chụp Camera.
- **Tẩy (Eraser):** Xóa theo nét (Stroke eraser) để xóa nhanh toàn bộ một chữ/nét vẽ sai.
- **Chèn hình cơ bản:** Đường thẳng, mũi tên, hình chữ nhật, hình tròn (hữu ích khi vẽ mạch điện, hình học, khoanh vùng thí nghiệm).
- **Undo / Redo:** Hỗ trợ phím tắt `Ctrl+Z` / `Ctrl+Y` (hoặc `Cmd+Z` trên Mac) theo từng Pane đang focus.

## 4. Tiện ích phụ trợ (Tùy chọn mở rộng)
- **Con trỏ Laser (Laser Pointer):** Khi di chuyển chuột/bút sẽ để lại vệt sáng mờ tự biến mất sau 1.5 giây để chỉ dẫn học sinh tập trung vào điểm đang giảng.
- **Chế độ Tối/Sáng (Dark/Light Mode):** Tối ưu độ tương phản khi trình chiếu qua máy chiếu hoặc dạy qua Zoom/Meet.
