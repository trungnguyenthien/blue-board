# Tổng quan Dự án: Blue-Board (Bảng Giảng Dạy Đa Năng)

## 1. Mục tiêu sản phẩm
**Blue-Board** là một ứng dụng web chạy trực tiếp trên trình duyệt (ưu tiên **Offline-first / Local-first**), đóng vai trò như một **bảng giảng dạy tương tác đa năng** dành cho giáo viên. Ứng dụng hợp nhất 3 công cụ cốt lõi trên cùng một màn hình duy nhất để giảm thiểu việc chuyển đổi qua lại giữa nhiều cửa sổ phần mềm khi đang giảng bài:
1. **Viết Note** (Bảng trắng & Ghi chú nhanh)
2. **View & Vẽ PDF** (Trình chiếu giáo trình, đề bài và viết lời giải trực tiếp)
3. **Camera Thí Nghiệm** (Quay trực tiếp thí nghiệm offline, đóng băng khung hình để chú thích và chụp ảnh đưa sang Note)

## 2. Nguyên tắc thiết kế cốt lõi
- **Zero-latency / Local-first:** Mọi thao tác mở PDF, kết nối Camera, viết Note diễn ra tức thì trên trình duyệt, không phụ thuộc vào tốc độ mạng hay server.
- **Single-screen Workspace:** Toàn bộ không gian giảng dạy nằm trên 1 trang ứng dụng chính, hỗ trợ chia khung linh hoạt (Split-pane) và phóng to tức thì (Spotlight/Focus mode).
- **Stylus & Mouse Friendly:** Hỗ trợ tốt cả chuột máy tính lẫn bút cảm ứng (Wacom, iPad/Apple Pencil, màn hình cảm ứng) với cơ chế lọc lòng bàn tay (Palm Rejection) cơ bản qua Pointer Events.
- **Export-ready:** Dễ dàng xuất kết quả buổi học (PDF đã chú thích, ảnh bảng Note, video thí nghiệm) về máy để gửi cho học sinh.

## 3. Danh sách tài liệu Spec chi tiết
- [01-layout-workspace.md](./01-layout-workspace.md) — Bố cục tổng thể, chia khung, chế độ Spotlight và thanh công cụ chung.
- [02-note-module.md](./02-note-module.md) — Phân hệ Viết Note (Text + Canvas vẽ tự do).
- [03-pdf-module.md](./03-pdf-module.md) — Phân hệ View và Vẽ đè lên PDF.
- [04-camera-module.md](./04-camera-module.md) — Phân hệ Camera quay thí nghiệm offline.
- [05-tech-stack-architecture.md](./05-tech-stack-architecture.md) — Đề xuất công nghệ, cấu trúc thư mục và lưu trữ cục bộ.
- [06-physics-drawing-tools-plan.md](./06-physics-drawing-tools-plan.md) — Kế hoạch chi tiết bộ công cụ vẽ Vật lý (Nhóm 1 đến Nhóm 5).
