# Kiến trúc & Đề xuất Công nghệ (Tech Stack)

## 1. Định hướng kiến trúc
- **Client-side Only (SPA):** Chạy hoàn toàn trên trình duyệt, không cần backend server phức tạp. Có thể đóng gói thành **PWA (Progressive Web App)** để cài đặt như ứng dụng desktop và chạy offline hoàn toàn.
- **State Management:** Lưu trạng thái workspace (kích thước khung, trang PDF đang mở, nét vẽ, nội dung Note) vào `IndexedDB` (thông qua thư viện như `idb` hoặc `Dexie.js`) để không bị mất dữ liệu nếu lỡ tay F5/refresh trình duyệt.

## 2. Đề xuất Tech Stack
- **Framework:** React + TypeScript + Vite (nhanh, nhẹ, hệ sinh thái thư viện phong phú).
- **Styling:** Tailwind CSS + Lucide Icons (giao diện sạch, tối giản, dễ tùy biến dark/light mode).
- **Layout Split-pane:** `react-resizable-panels` (hỗ trợ kéo thả chia khung mượt mà, lưu layout tự động).
- **Phân hệ Note (Canvas + Text):**
  - *Vẽ tự do:* HTML5 Canvas / `perfect-freehand` (cho nét bút mượt như viết tay) hoặc tích hợp `tldraw` / `Excalidraw` core.
  - *Gõ văn bản:* `Tiptap` hoặc `Lexical` (hỗ trợ Markdown, danh sách, công thức).
- **Phân hệ PDF:**
  - *Render PDF:* `pdfjs-dist` (PDF.js của Mozilla).
  - *Lớp vẽ đè:* SVG hoặc HTML5 Canvas đồng bộ tọa độ theo từng trang PDF.
  - *Xuất PDF kèm nét vẽ:* `pdf-lib` (nhúng trực tiếp nét vẽ vector/ảnh vào file PDF gốc để tải về).
- **Phân hệ Camera:**
  - `navigator.mediaDevices.getUserMedia` (WebRTC API) để lấy luồng video từ webcam/document camera.
  - `MediaRecorder API` để quay video thí nghiệm offline (định dạng `.webm` hoặc `.mp4`).
  - HTML5 Canvas để xử lý xoay/lật hình, zoom số, đóng băng khung hình (Freeze) và chụp ảnh (Snapshot).

## 3. Cấu trúc thư mục dự kiến
```text
src/
├── components/
│   ├── layout/          # SplitWorkspace, FloatingToolbar, SpotlightWrapper
│   ├── note/            # NotePanel, FreehandCanvas, RichTextEditor
│   ├── pdf/             # PdfPanel, PdfPageRenderer, AnnotationLayer
│   └── camera/          # CameraPanel, VideoControls, FreezeOverlay
├── hooks/               # useMediaDevices, useIndexedDB, usePointerDraw
├── store/               # Zustand store quản lý tool đang chọn, màu bút, layout
├── utils/               # pdfExporter.ts, imageCapture.ts
└── App.tsx
```
