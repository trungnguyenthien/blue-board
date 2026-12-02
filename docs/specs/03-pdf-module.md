# Spec 03: Phân hệ View và Vẽ PDF

## 1. Mục tiêu
Hiển thị tài liệu giảng dạy (giáo trình, slide, đề thi PDF) và cho phép giáo viên viết, vẽ, highlight trực tiếp lên tài liệu mà không làm hỏng file gốc.

## 2. Tính năng hiển thị (PDF Viewer)
- **Mở file cục bộ (Local File):** Kéo thả file `.pdf` vào khung hoặc bấm nút `Mở PDF` (đọc trực tiếp bằng FileReader trên trình duyệt, không cần upload lên server).
- **Điều hướng:**
  - Cuộn liên tục (Continuous scroll) hoặc xem từng trang.
  - Nhập số trang để nhảy nhanh, xem thumbnail các trang ở sidebar (có thể thu gọn).
  - Zoom: Fit Width (vừa chiều ngang khung), Fit Page, hoặc Zoom tùy chỉnh (50% - 300%).

## 3. Lớp vẽ đè (Annotation Layer)
- **Đồng bộ tọa độ tuyệt đối:** Mỗi trang PDF có một lớp vẽ (Canvas/SVG) riêng gắn theo hệ tọa độ chuẩn hóa của trang đó (ví dụ tỷ lệ `0.0 -> 1.0`). Khi giáo viên zoom to/nhỏ hoặc thay đổi kích thước khung Split-pane, nét vẽ tự động scale theo, **không bao giờ bị lệch vị trí** so với chữ trong PDF.
- **Công cụ hỗ trợ:**
  - Bút viết lời giải, khoanh tròn đáp án.
  - Bút Highlight (tô sáng đoạn văn bản quan trọng).
  - Thêm Text Box (gõ chú thích ngắn vào lề PDF).
  - Tẩy nét vẽ (chỉ xóa nét vẽ của giáo viên, không ảnh hưởng nội dung PDF gốc).

## 4. Xuất file (Export Annotated PDF)
- Nút **Lưu / Xuất PDF**: Gộp file PDF gốc và toàn bộ lớp nét vẽ/chú thích thành một file `.pdf` mới tải về máy để giáo viên gửi cho học sinh sau buổi học.
