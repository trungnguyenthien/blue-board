# Kế hoạch Chi tiết: Bộ Công cụ Vẽ Vật lý (Nhóm 1 – Nhóm 5)

> Tài liệu này đặc tả chi tiết tính năng, thao tác vẽ, tuỳ biến và hướng tích hợp kỹ thuật cho **5 nhóm công cụ vẽ chuyên dụng môn Vật lý** trong **Blue-Board**.  
> **Phạm vi:** Nhóm 1 → Nhóm 5 (không bao gồm Nhóm 6).  
> **Trạng thái:** Đang lên kế hoạch (chưa triển khai code).

---

## 1. Mục tiêu & Nguyên tắc tích hợp chung

### 1.1. Tương thích hoàn toàn với kiến trúc hiện có
Mọi công cụ vẽ mới được thiết kế bám sát mô hình hiện tại trong [useBoardStore.ts](../../app/src/store/useBoardStore.ts) (`NoteStroke` cho **Note View** và `NormalizedStroke` cho **PDF View**):
- Hoạt động đồng nhất trên cả **Note View** và **PDF View** (dùng chung thanh công cụ trên cùng).
- Tự động kế thừa toàn bộ thao tác chuẩn của bảng:
  - Chọn, di chuyển, co giãn (resize) nhóm đối tượng khi giữ `Shift`.
  - Xoá chính xác bằng biểu tượng `×` khi giữ `T` hoặc nhấn phím `Delete`.
  - Chọn nhanh 9 màu bằng phím `1`–`9` và tự động đảo đen ↔ trắng khi đổi nền Note.
  - Lưu trữ tự động vào **IndexedDB** theo phiên học (tương thích ngược với các phiên cũ).
  - Tự động mở rộng trang A4 trong Note View khi đối tượng vượt biên.
  - Xuất ảnh **PNG** (đệm 50px) và xuất **PDF vector** (`pdf-lib`).

### 1.2. Nguyên tắc giao diện (UI)
- **Ưu tiên Icon + Tooltip:** Hạn chế chữ tối đa trên thanh công cụ; mỗi nút hiển thị icon trực quan kèm `title` tiếng Việt.
- **Không làm rối `TopDrawToolbar`:** Các công cụ mới được gom vào popover/menu hiện có hoặc 1 nút **Bộ công cụ Vật lý** phân tab gọn theo chuyên đề.
- **Đồng bộ màu công cụ:** Biểu tượng nét vẽ phản ánh màu đang chọn (1–9).

### 1.3. Ba quy ước thao tác vẽ chuẩn
1. **Kéo 2 điểm (2-point drag):** Nhấn điểm đầu → kéo tới điểm cuối. Tự động hít `0° / 90°` khi lệch trong `±5°`, giữ `Alt` để hít theo bội `45°` (hoặc `15°`). Dùng cho: *Mũi tên/Vectơ, Đường nét đứt, Lò xo, Bề mặt gạch chéo, Ký hiệu mạch điện, Gương phẳng*.
2. **Kéo khung chữ nhật (Bounding-box drag):** Lưu 5 điểm khung `[TL, TR, BR, BL, TL]` (giống `shape3d` và `axisConfig`). Giữ `Alt` để giữ tỉ lệ chuẩn (hình vuông / tỉ lệ cân đối). Dùng cho: *Ròng rọc, Mặt phẳng nghiêng, Vùng từ trường lưới, Thấu kính, Gương cầu, Lăng kính, Vòng tròn lượng giác, Sóng dừng*.
3. **Nhấn 3 điểm / kéo cung (3-point / drag-arc):** Đặt đỉnh góc và 2 hướng tia để vẽ chính xác góc giữa 2 đoạn thẳng bất kỳ. Dùng cho: *Ký hiệu Góc & Góc vuông*.

---

## 2. Chi tiết từng nhóm công cụ (Nhóm 1 → Nhóm 5)

### Nhóm 1 — Công cụ cốt lõi (dùng trong mọi chuyên đề)

#### 1.1. Mũi tên & Vectơ (`vector` / mở rộng từ công cụ Line `E`)
- **(a) Mục đích dạy học:** Vẽ vectơ lực ($\vec{P}, \vec{N}, \vec{F}_{ms}, \vec{T}$), vận tốc ($\vec{v}$), gia tốc ($\vec{a}$), điện trường/từ trường ($\vec{E}, \vec{B}$), khoảng cách/kích thước, tia sáng Quang học và chiều dòng điện $I$.
- **(b) Cách thao tác vẽ:** Kéo 2 điểm (gốc → ngọn). Hỗ trợ tự động hít `0° / 90°` (`±5°`) và giữ `Alt` để hít `45°`. Khi resize bằng `Shift`, mũi tên giữ nguyên tỉ lệ đầu và hướng chính xác.
- **(c) Tính năng cốt lõi:**
  - Kích thước đầu mũi tên tự động tỉ lệ theo độ dày nét đang chọn.
  - Đầu mũi tên luôn xoay đúng góc vector của đoạn thẳng.
  - Hỗ trợ vẽ nét liền hoặc nét đứt ngay trên cùng 1 thao tác.
  - Xuất PDF vector sắc nét (đường thẳng + 2 cánh/tam giác đầu mũi tên).
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Kiểu đầu mũi tên:** `1 đầu (→)` (vectơ), `2 đầu (↔)` (kích thước/khoảng cách), `Mũi tên ở giữa (—>—)` (tia sáng / chiều dòng điện), `Không đầu (—)` (đoạn thẳng thường).
  - **Kiểu nét:** `Nét liền` / `Nét đứt`.
  - **Hình dạng đầu mũi tên:** `Mũi nhọn mở (V)` / `Tam giác đặc (▶)`.
  - **Độ lớn đầu mũi tên:** `Nhỏ` / `Vừa` (mặc định) / `Lớn`.

#### 1.2. Đường nét đứt (`lineStyle` tích hợp trong Line `E` & Pen `W`)
- **(a) Mục đích dạy học:** Vẽ đường gióng toạ độ, pháp tuyến, đường kéo dài tia sáng ảo, trục đối xứng, đường giới hạn và quỹ đạo tham chiếu.
- **(b) Cách thao tác vẽ:** Chọn kiểu nét trực tiếp trong popover của công cụ **Line (`E`)** (và tuỳ chọn cho **Pen (`W`)**), sau đó kéo 2 điểm hoặc vẽ tự do như bình thường.
- **(c) Tính năng cốt lõi:**
  - Khoảng cách nét đứt ổn định, không bị kéo giãn biến dạng khi đường dài/ngắn.
  - Hỗ trợ xuất PDF vector chuẩn bằng thuộc tính `dashArray` của `pdf-lib`.
  - Tuỳ chọn nét mảnh 50% (giống quy ước trục toạ độ) để đường gióng thanh mảnh hơn nét vẽ chính.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Kiểu nét:** `Nét liền (———)`, `Đứt dài (— — —)`, `Đứt ngắn (- - - -)`, `Chấm gạch (— · — ·)`.
  - **Độ dày nét:** `100%` (theo nét hiện tại) / `50%` (nét mảnh cho đường gióng, pháp tuyến).

#### 1.3. Ký hiệu Góc & Góc vuông (`angle`)
- **(a) Mục đích dạy học:** Đánh dấu góc nghiêng mặt phẳng $\alpha$, góc tới $i$, góc khúc xạ $r$, góc lệch pha $\varphi$, góc hợp bởi hai vectơ lực và góc vuông $90°$.
- **(b) Cách thao tác vẽ:**
  - *Chế độ 3 điểm (mặc định):* Nhấn điểm `Đỉnh góc` → kéo/nhấn `Tia 1` → kéo/nhấn `Tia 2`. Tự động lấy cung góc nhỏ hơn ($0°$–$180°$) hoặc kéo qua vùng mong muốn.
  - *Hỗ trợ nhanh:* Với ký hiệu góc vuông (`∟`), tự động nhận hướng 2 tia vuông góc gần nhất (`0°/90°` hoặc theo tia 1).
- **(c) Tính năng cốt lõi:**
  - Vẽ cung tròn mượt hoặc ô vuông góc vuông chuẩn sách giáo khoa.
  - Nhãn góc (nếu bật) tự đặt ở vị trí đường phân giác bên ngoài cung, không đè lên cạnh.
  - Nét cung mảnh hơn nét chính (`~60%`–`75%`) để hình rõ ràng, dễ nhìn.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Loại ký hiệu:** `Cung tròn 1 vạch`, `Cung tròn 2 vạch` (phân biệt nhiều góc trên cùng hình), `Cung có mũi tên chiều góc` (góc lượng giác / góc lệch), `Ô vuông góc vuông (∟)`.
  - **Nhãn góc nhanh:** `Ẩn`, `α`, `β`, `θ`, `φ`, `i`, `r`, `90°`, hoặc ô nhập ký tự ngắn tuỳ chỉnh.
  - **Bán kính cung:** `Nhỏ` / `Vừa` (mặc định) / `Lớn` (hoặc điều chỉnh bằng thao tác kéo).

---

### Nhóm 2 — Cơ học (Mechanics)

#### 2.1. Lò xo (`spring`)
- **(a) Mục đích dạy học:** Minh hoạ con lắc lò xo ngang, thẳng đứng, treo trên mặt phẳng nghiêng, bài toán biến dạng đàn hồi (định luật Hooke).
- **(b) Cách thao tác vẽ:** Kéo 2 điểm từ đầu gắn cố định đến vị trí gắn vật. Tự động xoay theo mọi góc (hít `0° / 90°` khi lệch `±5°`, `Alt` hít `45°`).
- **(c) Tính năng cốt lõi:**
  - Tự động chia đều các vòng lò xo theo chiều dài kéo, tạo cảm giác co giãn tự nhiên.
  - Chừa 2 đoạn chân thẳng ở hai đầu để gắn gọn vào tường/giá treo và khối vật.
  - Giữ đúng số vòng khi resize kéo dài hoặc nén lại bằng `Shift`.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Kiểu vẽ:** `Ziczac chuẩn SGK` / `Xoắn ốc 3D`.
  - **Số vòng xoắn:** `4` – `16` (mặc định `8`).
  - **Độ rộng thân lò xo (biên độ):** `Hẹp` / `Vừa` (mặc định) / `Rộng`.
  - **Đoạn móc thẳng hai đầu:** `Bật` (mặc định) / `Tắt`.

#### 2.2. Bề mặt cố định / Tường / Sàn có gạch chéo (`support`)
- **(a) Mục đích dạy học:** Vẽ sàn ngang, trần nhà treo con lắc/ròng rọc, tường gắn lò xo, hoặc mặt tựa cố định.
- **(b) Cách thao tác vẽ:** Kéo 2 điểm để xác định đường bề mặt (tự hít `0° / 90°`). Hệ thống tự động sinh các nét gạch chéo đều dọc theo một phía của đoạn thẳng.
- **(c) Tính năng cốt lõi:**
  - Đường bề mặt vẽ đúng độ dày nét đang chọn; các nét gạch chéo vẽ mảnh hơn (`~50%`) đúng quy ước kỹ thuật/SGK.
  - Khoảng cách các gạch chéo tự tính theo độ dài đoạn để không bị dày đặc hay quá thưa.
  - Nút đảo mặt nhanh giúp xoay gạch chéo sang phía trên/dưới hoặc trái/phải mà không cần vẽ lại.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Hướng gạch chéo:** `Bên trái` / `Bên phải` đường kéo (nút đảo mặt nhanh).
  - **Mật độ & độ dài gạch chéo:** `Thưa` / `Vừa` (mặc định) / `Dày`.
  - **Góc gạch:** `45°` (mặc định chuẩn SGK) / `-45°`.

#### 2.3. Ròng rọc (`pulley`)
- **(a) Mục đích dạy học:** Minh hoạ bài toán ròng rọc cố định, ròng rọc động, hệ ròng rọc – dây nối – vật nặng.
- **(b) Cách thao tác vẽ:** Kéo khung vuông (tự căn tròn đều theo cạnh nhỏ hơn) hoặc nhấn giữ đặt nhanh kích thước mặc định.
- **(c) Tính năng cốt lõi:**
  - Vẽ bánh xe tròn kèm chấm tâm trục rõ ràng ở giữa.
  - Có sẵn móc treo/giá đỡ (gắn trần cho ròng rọc cố định hoặc móc dưới cho ròng rọc động).
  - Tuỳ chọn sinh luôn 2 sợi dây thả dọc tiếp tuyến hai bên ròng rọc để nối vật nhanh khi giảng bài.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Loại ròng rọc:** `Cố định (giá gắn trên)`, `Động (móc treo dưới)`, `Chỉ bánh xe tròn + tâm`.
  - **Dây thả dọc tiếp tuyến:** `Bật` / `Tắt` (kèm tuỳ chọn ngắn/dài tương đối).
  - **Kiểu giá đỡ:** `Móc đơn` / `Giá treo có gạch chéo trần`.

#### 2.4. Mặt phẳng nghiêng (`inclined_plane`)
- **(a) Mục đích dạy học:** Vẽ nêm/dốc cố định trong các bài toán phân tích lực ($\vec{P}_x, \vec{P}_y, \vec{N}, \vec{F}_{ms}$), chuyển động trên dốc, bảo toàn cơ năng.
- **(b) Cách thao tác vẽ:** Kéo khung chữ nhật; ứng dụng tự tạo tam giác vuông nội tiếp theo chiều rộng và chiều cao của khung kéo.
- **(c) Tính năng cốt lõi:**
  - Tam giác vuông sắc nét với cạnh huyền làm mặt dốc chính.
  - Tự động tính đúng góc nghiêng thực tế $\alpha$ theo tỉ lệ khung kéo để đặt cung góc và (nếu bật) xoay khối vật nằm khít trên mặt dốc.
  - Tích hợp tuỳ chọn gạch chéo mặt đáy thể hiện gắn cố định với sàn.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Hướng dốc:** `Dốc phải (◣)` / `Dốc trái (◢)`.
  - **Ký hiệu góc nghiêng `α`:** `Bật` / `Tắt`.
  - **Ký hiệu góc vuông (`∟`):** `Bật` / `Tắt`.
  - **Gạch chéo mặt đáy (cố định trên sàn):** `Bật` / `Tắt`.
  - **Khối vật hình hộp đặt sẵn trên dốc:** `Tắt` (mặc định) / `Bật` (tự xoay nghiêng đúng góc mặt dốc, vị trí gần đỉnh/giữa).

---

### Nhóm 3 — Điện học & Từ trường (Electricity & Magnetism)

#### 3.1. Thư viện ký hiệu mạch điện chuẩn SGK Việt Nam (`circuit`)
- **(a) Mục đích dạy học:** Lắp ghép nhanh sơ đồ mạch điện một chiều, xoay chiều $RLC$, mạch cầu, thí nghiệm đo cường độ dòng điện / hiệu điện thế.
- **(b) Cách thao tác vẽ:** Kéo 2 điểm (`Cực 1` → `Cực 2`). Linh kiện tự căn giữa đoạn nối, tự xoay theo hướng kéo (ưu tiên hít `0° / 90°`) và **tự chừa 2 đoạn dây dẫn ở hai đầu**, giúp ghép kín mạch hình chữ nhật cực nhanh.
- **(c) Tính năng cốt lõi — 11 linh kiện chuẩn:**
  1. **Điện trở (`R`):** Hình chữ nhật chuẩn IEC/SGK VN (có tuỳ chọn kiểu ziczac IEEE).
  2. **Biến trở (`Rb`):** Điện trở kèm mũi tên con chạy `C` hoặc mũi tên chéo.
  3. **Tụ điện (`C`):** 2 bản cực song song bằng nhau, độ hở cân đối.
  4. **Cuộn cảm (`L`):** Chuỗi vòng cung nối tiếp (có tuỳ chọn lõi sắt từ 2 vạch song song).
  5. **Nguồn điện 1 chiều (`E, r`):** 1 vạch dài (`+`) và 1 vạch ngắn dày (`-`), tuỳ chọn 1 pin hoặc bộ pin (2 cặp).
  6. **Nguồn điện xoay chiều (`~`):** Hình tròn chứa dấu ngã sin.
  7. **Khóa `K`:** Hỗ trợ cả 2 trạng thái `Mở` và `Đóng`.
  8. **Bóng đèn (`Đ`):** Hình tròn chứa dấu `×` bên trong.
  9. **Ampe kế (`A`):** Hình tròn chứa chữ `A`.
  10. **Vôn kế (`V`):** Hình tròn chứa chữ `V`.
  11. **Đi-ốt (`D`):** Tam giác + vạch chắn (có tuỳ chọn `LED` thêm 2 mũi tên phát sáng).
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Chọn linh kiện:** Lưới icon trực quan cho 11 linh kiện.
  - **Trạng thái đặc thù theo linh kiện:** Khóa K (`Mở` / `Đóng`), Nguồn 1 chiều (`1 pin` / `Bộ pin`), Cuộn cảm (`Không lõi` / `Có lõi sắt`), Đi-ốt (`Thường` / `LED`).
  - **Chuẩn điện trở:** `SGK / IEC (hình chữ nhật)` (mặc định) vs `IEEE (ziczac)`.
  - **Đảo cực (`Flip`):** Đảo chiều `+ / -` cho Nguồn điện, chiều dẫn cho Đi-ốt, hoặc phía mũi tên cho Biến trở.
  - **Nhãn ký hiệu (`R`, `C`, `L`, `K`, `A`, `V`, `E, r`, `+ / -`):** `Bật` / `Tắt`, kèm vị trí nhãn (`Trên` / `Dưới` / `Ẩn`).

#### 3.2. Ký hiệu vectơ từ trường / dòng điện vuông góc mặt phẳng (`bfield`)
- **(a) Mục đích dạy học:** Biểu diễn đường sức từ $\vec{B}$ hoặc dòng điện $I$ đi vào mặt phẳng bảng (`⊗`) và đi ra khỏi mặt phẳng bảng (`⊙`) trong bài toán lực Lorentz, lực từ, cảm ứng điện từ.
- **(b) Cách thao tác vẽ:**
  - *Chế độ đơn lẻ:* Click đặt nhanh kích thước chuẩn hoặc kéo để tuỳ chỉnh bán kính vòng tròn.
  - *Chế độ mảng lưới (Grid Stamp):* Kéo 1 khung chữ nhật để rải đều toàn bộ vùng từ trường đều $\vec{B}$ theo lưới $M \times N$ chỉ trong 1 thao tác.
- **(c) Tính năng cốt lõi:**
  - Vòng tròn cân đối chứa dấu `×` sắc nét (`⊗`) hoặc chấm tròn đặc ở tâm (`⊙`).
  - Khi ở chế độ lưới, các ký hiệu tự căn đều theo khoảng cách khung kéo, dễ dàng bao quanh khung dây chữ nhật hoặc đoạn dòng điện.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Chiều vectơ:** `⊗ Đi vào mặt phẳng` / `⊙ Đi ra mặt phẳng`.
  - **Chế độ vẽ:** `Đơn lẻ` / `Vùng từ trường đều dạng lưới (M×N)`.
  - **Số hàng × cột (khi ở chế độ lưới):** Chọn nhanh hoặc nhập (vd `2×3`, `3×3`, `3×4`, tối đa `8×8`).
  - **Viền vùng từ trường:** `Bật` (khung nét đứt mảnh bao quanh) / `Tắt`.

---

### Nhóm 4 — Quang học (Optics)

#### 4.1. Thấu kính hội tụ & Thấu kính phân kỳ (`lens`)
- **(a) Mục đích dạy học:** Vẽ sơ đồ dựng ảnh qua thấu kính mỏng, bài toán thấu kính hội tụ/phân kỳ, mắt và các dụng cụ quang học.
- **(b) Cách thao tác vẽ:** Kéo khung chữ nhật (tự đặt thấu kính đứng ở giữa và trục chính nằm ngang) hoặc kéo 2 điểm để đặt trục chính nghiêng (tuỳ chọn nâng cao).
- **(c) Tính năng cốt lõi:**
  - Ký hiệu chuẩn SGK: mũi tên 2 đầu hướng ra (`⇕`) cho **thấu kính hội tụ**, mũi tên ngược hướng vào (`><`) cho **thấu kính phân kỳ**.
  - Tự động vẽ trục chính (nét mảnh `50%`), quang tâm `O`, và cặp tiêu điểm `F`, `F'` (tuỳ chọn `2F`, `2F'`) đối xứng tuyệt đối qua `O`.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Loại thấu kính:** `Hội tụ` / `Phân kỳ`.
  - **Trục chính:** `Bật` (mặc định) / `Tắt`, kèm độ dài (`Ngắn` / `Vừa` / `Dài`).
  - **Tiêu điểm:** `Ẩn` / `F, F'` (mặc định) / `F, F' và 2F, 2F'`.
  - **Tỉ lệ tiêu cự `f`:** Điều chỉnh khoảng cách tương đối từ `O` tới `F` (`Nhỏ` / `Vừa` / `Lớn`).
  - **Nhãn điểm (`O`, `F`, `F'`):** `Bật` / `Tắt`.

#### 4.2. Gương phẳng & Gương cầu (`mirror`)
- **(a) Mục đích dạy học:** Vẽ bài toán phản xạ ánh sáng trên gương phẳng, hệ gương, gương cầu lõm và gương cầu lồi.
- **(b) Cách thao tác vẽ:**
  - *Gương phẳng:* Kéo 2 điểm (hít `0° / 90°` hoặc nghiêng góc bất kỳ).
  - *Gương cầu:* Kéo khung chữ nhật để xác định độ cao và độ cong mặt gương.
- **(c) Tính năng cốt lõi:**
  - Mặt phản xạ vẽ nét liền đậm; mặt sau tự động vẽ gạch chéo đều (nét mảnh `50%`) đúng quy ước SGK.
  - Gương cầu tự động vẽ kèm trục chính, tâm cong `C`, tiêu điểm `F = C/2` và đỉnh gương `O`.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Loại gương:** `Gương phẳng`, `Gương cầu lõm`, `Gương cầu lồi`.
  - **Đảo mặt phản xạ:** `Trái ↔ Phải` (hoặc trên/dưới với gương phẳng nằm ngang).
  - **Độ cong (cho gương cầu):** `Nhẹ` / `Vừa` (mặc định) / `Mạnh`.
  - **Trục chính & điểm `C, F, O` (cho gương cầu):** `Bật` / `Tắt`.

#### 4.3. Lăng kính (`prism`)
- **(a) Mục đích dạy học:** Minh hoạ đường truyền tia sáng qua lăng kính, hiện tượng tán sắc ánh sáng, góc lệch cực tiểu và phản xạ toàn phần trong lăng kính vuông cân.
- **(b) Cách thao tác vẽ:** Kéo khung chữ nhật để tạo tiết diện thẳng hình tam giác của lăng kính.
- **(c) Tính năng cốt lõi:**
  - Vẽ tam giác lăng kính sắc nét với góc chiết quang `A` ở đỉnh trên.
  - Hỗ trợ tự dựng sẵn 2 đường pháp tuyến nét đứt vuông góc tuyệt đối với 2 mặt bên để giáo viên vẽ tia tới/tia khúc xạ chính xác ngay lập tức.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Kiểu tam giác / Góc chiết quang `A`:** `Tam giác đều (60°)` (mặc định), `Tam giác vuông cân (45°-90°-45°)`, `Tự do theo khung kéo`.
  - **Ký hiệu góc `A`:** `Bật` / `Tắt` (cung góc + nhãn `A`).
  - **Hai đường pháp tuyến nét đứt tại mặt bên:** `Bật` / `Tắt`.

---

### Nhóm 5 — Dao động & Sóng (Oscillations & Waves)

#### 5.1. Vòng tròn lượng giác / Giản đồ vectơ Fresnel (`phasor`)
- **(a) Mục đích dạy học:** Giải nhanh bài toán dao động điều hoà (thời gian ngắn nhất, quãng đường, pha ban đầu $\varphi$) và mạch điện xoay chiều $RLC$ (giản đồ vectơ Fresnel, độ lệch pha $\Delta\varphi$).
- **(b) Cách thao tác vẽ:** Kéo khung vuông (giữ đường tròn đều theo cạnh nhỏ hơn để không bị méo thành ellipse).
- **(c) Tính năng cốt lõi:**
  - Vẽ đường tròn tâm `O`, trục nằm ngang `Ox` có mũi tên (nét mảnh `50%`), tuỳ chọn trục thẳng đứng `Oy` (trục vận tốc / trục $\sin$).
  - Hỗ trợ vẽ sẵn 1 hoặc 2 vectơ quay xuất phát từ tâm `O` với góc pha chính xác, kèm đường gióng nét đứt xuống trục `Ox` và mũi tên chiều quay $\omega$ ngược chiều kim đồng hồ.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Trục toạ độ:** `Chỉ trục Ox`, `Cả Ox và Oy` (mặc định), `Ẩn trục`.
  - **Nhãn biên độ:** `Bật (-A, O, +A)` / `Tắt` / **Tuỳ chọn ký hiệu biên** (`A`, `U₀`, `I₀`, `x`).
  - **Đánh dấu góc đặc biệt:** `Ẩn` (mặc định) / `Hiện vạch ±A/2, ±A√2/2, ±A√3/2`.
  - **Vectơ pha tích hợp:**
    - Số lượng: `0` (chỉ vòng tròn trống để tự vẽ tay), `1` vectơ, hoặc `2` vectơ (minh hoạ độ lệch pha $\Delta\varphi$).
    - Góc pha theo độ (vd `30°`, `60°`, `-45°`, chọn nhanh các góc đặc biệt hoặc nhập số).
    - Bật/tắt đường gióng nét đứt xuống trục `Ox`.
    - Bật/tắt ký hiệu chiều quay ngược chiều kim đồng hồ (`ω`).

#### 5.2. Sóng dừng (`standing_wave` — mở rộng từ công cụ Wave `U`)
- **(a) Mục đích dạy học:** Minh hoạ sóng dừng trên dây đàn hồi (2 đầu cố định hoặc 1 đầu cố định – 1 đầu tự do), xác định nhanh số nút sóng, số bụng sóng và số bó sóng.
- **(b) Cách thao tác vẽ:** Kéo khung chữ nhật giống công cụ vẽ sóng `Sin / Cos` hiện tại.
- **(c) Tính năng cốt lõi:**
  - Vẽ cặp sóng đối xứng (1 sóng nét liền + 1 sóng phản chiếu nét đứt) quanh trục cân bằng mảnh `50%`.
  - Đánh dấu chính xác các điểm nút sóng (biên độ 0) bằng chấm tròn.
  - Hỗ trợ cả hai trường hợp điều kiện biên kinh điển trong SGK Vật lý.
- **(d) Các tuỳ biến (Popover / Settings):**
  - **Điều kiện 2 đầu:** `2 đầu cố định (Nút – Nút)` (mặc định) / `1 đầu cố định – 1 đầu tự do (Nút – Bụng)`.
  - **Số bó sóng / số bụng `k`:** `1` – `10` (mặc định `3`).
  - **Trục cân bằng:** `Bật` (nét mảnh/nét đứt) / `Tắt`.
  - **Chấm tròn đánh dấu nút sóng:** `Bật` / `Tắt`.
  - **Kiểu đường sóng phụ đối xứng:** `Nét đứt` (mặc định) / `Nét mảnh mờ` / `Cả 2 nét liền`.

---

## 3. Tổ chức UI trên `TopDrawToolbar` & Phím tắt

Hiện tại thanh công cụ đã có các phím tắt giữ nhanh: `Q` (Chọn), `W` (Bút), `E` (Đường thẳng), `R` (Tô màu), `T` (Tẩy), `Y` (Hình 3D), `U` (Sóng Sin/Cos), `I` (Hệ trục XY/XYZ).

Để tránh làm thanh công cụ bị dài hoặc rối mắt, đề xuất tổ chức gọn theo 3 điểm:
1. **Tích hợp vào công cụ Line (`E`):** Thêm popover nhỏ chứa tuỳ chọn **Đầu mũi tên** (`—`, `→`, `↔`, `—>—`) và **Kiểu nét** (`Liền`, `Đứt dài`, `Đứt ngắn`, `Chấm gạch`, mảnh `50%`). Không tốn thêm nút trên thanh chính.
2. **Tích hợp vào công cụ Wave (`U`):** Bổ sung chế độ **Sóng dừng** ngay cạnh `Sin` và `Cos`, kèm ô chọn điều kiện biên và số bó sóng `k`.
3. **Thêm 1 nút duy nhất "Bộ công cụ Vật lý" (phím tắt gợi ý `O` hoặc `P`):** Mở popover phân **4 tab bằng icon**:
   - **Tab 1 — Góc & Cơ học:** Góc / Góc vuông, Lò xo, Bề mặt gạch chéo, Ròng rọc, Mặt phẳng nghiêng.
   - **Tab 2 — Mạch điện & Từ:** 11 ký hiệu mạch điện chuẩn SGK, Ký hiệu từ trường `⊗` / `⊙` (đơn & lưới).
   - **Tab 3 — Quang học:** Thấu kính hội tụ/phân kỳ, Gương phẳng/cầu, Lăng kính.
   - **Tab 4 — Dao động:** Vòng tròn lượng giác / Giản đồ Fresnel.
   - **Nhớ công cụ gần nhất:** Nút chính lưu và hiển thị icon của công cụ Vật lý vừa dùng để giáo viên kích hoạt lại ngay bằng 1 lần nhấn phím tắt.

---

## 4. Kiến trúc dữ liệu, Render & Export

### 4.1. Mở rộng model dữ liệu (tương thích ngược 100%)
Trong [useBoardStore.ts](../../app/src/store/useBoardStore.ts), bổ sung các trường tuỳ chọn (optional) vào cả `NoteStroke` và `NormalizedStroke` để không làm lỗi các phiên học cũ đã lưu trong IndexedDB:

```ts
export type LineDashStyle = 'solid' | 'dashed' | 'dotted' | 'dashdot';
export type ArrowHeadStyle = 'none' | 'end' | 'both' | 'middle';

export interface LineStyleConfig {
  dash?: LineDashStyle;
  arrow?: ArrowHeadStyle;
  arrowFilled?: boolean;
  arrowSize?: 'sm' | 'md' | 'lg';
  thin?: boolean; // true = 50% độ dày nét hiện tại
}

export interface PhysicsShapeConfig {
  kind:
    | 'angle'
    | 'spring'
    | 'support'
    | 'pulley'
    | 'inclined_plane'
    | 'circuit'
    | 'bfield'
    | 'lens'
    | 'mirror'
    | 'prism'
    | 'phasor'
    | 'standing_wave';
  // Mỗi kind đi kèm sub-config typed tương ứng (vd: springTurns, circuitType, lensType...)
  options: Record<string, unknown>;
}
```
> Khi lưu `physicsShape`, `points` vẫn tuân theo chuẩn hiện có:
> - `[start, end]` cho công cụ kéo 2 điểm.
> - `[TL, TR, BR, BL, TL]` cho công cụ kéo khung chữ nhật.
> - `[vertex, ray1, ray2]` cho công cụ vẽ góc 3 điểm.

### 4.2. Một nguồn sinh hình duy nhất (Single Source of Truth)
Đề xuất tạo bộ utility thuần (tương tự `src/utils/shapes3d.ts` và `src/utils/axes.ts`) ví dụ `src/utils/physicsShapes.ts` trả về danh sách hình học cơ bản:

```ts
export interface RenderPrimitives {
  segments: Array<{
    x1: number; y1: number; x2: number; y2: number;
    dash?: number[]; widthFactor?: number;
  }>;
  arcs: Array<{
    cx: number; cy: number; r: number;
    startAngle: number; endAngle: number; anticlockwise?: boolean;
    dash?: number[]; widthFactor?: number;
  }>;
  circles: Array<{
    cx: number; cy: number; r: number;
    filled?: boolean; dash?: number[]; widthFactor?: number;
  }>;
  polygons: Array<{
    points: { x: number; y: number }[];
    filled?: boolean; widthFactor?: number;
  }>;
  labels: Array<{
    x: number; y: number; text: string;
    sizeFactor?: number; align?: 'left' | 'center' | 'right';
  }>;
}
```
Lợi ích:
- Dùng chung 100% cho **Canvas 2D** (Note View, PDF Overlay, Note PNG Export) và **pdf-lib** (PDF Vector Export).
- Đảm bảo hình vẽ trên màn hình giảng dạy và file PDF/PNG xuất cho học sinh giống hệt nhau từng nét đứt, mũi tên và nhãn điểm.
- Dễ kiểm tra bounding box và hit-test khi chọn/xoá bằng `Shift` / `T`.

---

## 5. Lộ trình triển khai đề xuất (3 Phase)

| Phase | Phạm vi công cụ | Giá trị sử dụng | Ước lượng độ phức tạp |
| :--- | :--- | :--- | :--- |
| **Phase 1 — Nền tảng** | Nhóm 1 (`Vectơ/Mũi tên`, `Đường nét đứt`, `Ký hiệu góc & góc vuông`) + `Sóng dừng` (mở rộng Wave) | Dùng được ngay trong **mọi** bài giảng Vật lý, mở rộng trực tiếp từ `Line` và `Wave` sẵn có | Thấp – Trung bình |
| **Phase 2 — Cơ học & Dao động** | Nhóm 2 (`Lò xo`, `Bề mặt gạch chéo`, `Ròng rọc`, `Mặt phẳng nghiêng`) + `Vòng tròn lượng giác / Fresnel` | Phủ trọn chương trình Cơ học & Dao động điều hoà | Trung bình |
| **Phase 3 — Điện – Từ & Quang học** | Nhóm 3 (`11 ký hiệu mạch điện SGK`, `⊗/⊙ đơn & lưới`) + Nhóm 4 (`Thấu kính`, `Gương phẳng/cầu`, `Lăng kính`) | Hoàn thiện trọn bộ công cụ cho chương trình Vật lý THCS & THPT | Trung bình – Cao |

---

## 6. Ghi chú kiểm thử khi triển khai sau này
- Với mỗi công cụ mới, kiểm tra đầy đủ 6 hạng mục:
  1. Vẽ đúng trên cả **Note View** (nền trắng & nền đen) và **PDF View** (khi zoom/scroll).
  2. Tự động đổi màu đen ↔ trắng khi chuyển nền Note.
  3. Chọn/di chuyển/resize bằng `Shift` không bị biến dạng góc, mũi tên hay tỉ lệ nhãn.
  4. Xoá chính xác bằng `T` (nút `×` tâm) và `Delete`.
  5. Reload trình duyệt vẫn giữ nguyên hình và cấu hình từ **IndexedDB**.
  6. Xuất ảnh **PNG** và xuất **PDF** khớp với hiển thị trên màn hình.
