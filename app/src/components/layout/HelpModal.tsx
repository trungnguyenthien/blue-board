import React, { useEffect, useState } from 'react';
import {
  X,
  Keyboard,
  LayoutPanelLeft,
  Atom,
  FileText,
  PenTool,
  Camera,
  FolderOpen,
  Sigma,
  Minus,
  Hand,
  MousePointer2,
  Trash2,
  Undo2,
  ZoomIn,
  Columns2,
  PaintBucket,
  Eraser,
} from 'lucide-react';
import { useIsTouchDevice } from '../../utils/device';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

type HelpTab = 'shortcuts' | 'modules' | 'tips';

const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="inline-flex items-center justify-center min-w-[26px] px-1.5 py-0.5 text-[11px] font-mono font-semibold text-slate-700 bg-white border border-slate-300 rounded-md shadow-[0_2px_0_0_rgba(148,163,184,0.45)]">
    {children}
  </kbd>
);

const Badge: React.FC<{ icon: React.ReactNode; label: string }> = ({ icon, label }) => (
  <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg">
    {icon}
    <span>{label}</span>
  </span>
);

// ===== PC-ONLY SHORTCUTS =====
const PC_TOOL_SHORTCUTS: { keys: string[]; label: string; desc: string }[] = [
  { keys: ['Q'], label: 'Chọn / Cuộn (Mặc định)', desc: 'Thả các phím công cụ sẽ tự quay về chế độ này.' },
  { keys: ['W'], label: 'Bút viết tay (Giữ)', desc: 'Tự nhận diện hình khép kín (nếu đang bật nút hình học).' },
  { keys: ['E'], label: 'Đường thẳng / Vectơ (Giữ)', desc: 'Tự hít 0° / 90° (±5°). Click nút trên thanh để đổi mũi tên, nét đứt.' },
  { keys: ['R'], label: 'Tô màu vùng kín (Giữ)', desc: 'Click vào bên trong hình khép kín để tô/bỏ tô màu.' },
  { keys: ['T'], label: 'Tẩy nét (Giữ)', desc: 'Hiện dấu × ở tâm hình để click xoá chính xác hoặc quét xoá.' },
];

const PC_ACTION_SHORTCUTS: { keys: string[]; label: string; desc: string }[] = [
  { keys: ['1', '→', '9'], label: 'Chọn nhanh 9 màu', desc: 'Tất cả 7 màu nổi bật đều rõ trên cả nền trắng và nền đen.' },
  { keys: ['Space', '+', 'Kéo'], label: 'Bàn tay kéo khung nhìn', desc: 'Di chuyển vùng nhìn trên cả PDF View và Note View.' },
  { keys: ['Shift', '+', 'Click'], label: 'Chọn / Di chuyển / Resize', desc: 'Chọn 1 hoặc nhiều object, kéo để dời, kéo góc dưới phải để co giãn.' },
  { keys: ['Delete'], label: 'Xoá object đang chọn', desc: 'Hỗ trợ cả phím Backspace khi đang chọn nét/hình.' },
  { keys: ['Alt'], label: 'Hít 45° / Ép khung vuông', desc: 'Giữ khi kẻ đường thẳng hoặc kéo khung hình Vật lý.' },
  { keys: ['←', '→'], label: 'Đổi tỉ lệ 2 khung', desc: 'Chuyển qua các mức chuẩn: 0/10, 3/7, 4/6, 5/5, 6/4, 7/3, 10/0.' },
  { keys: ['Esc'], label: 'Thoát / Huỷ nhanh', desc: 'Thoát chế độ Spotlight, đóng modal, hoặc huỷ vẽ góc đang dở.' },
  { keys: ['?'], label: 'Mở nhanh Hướng dẫn', desc: 'Nhấn bất kỳ lúc nào (khi không đang nhập liệu).' },
];

// ===== IPAD-ONLY TOUCH & APPLE PENCIL GUIDE =====
const IPAD_TOOL_ITEMS: { icon: React.ReactNode; badge: string; label: string; desc: string }[] = [
  {
    icon: <MousePointer2 className="w-3.5 h-3.5" />,
    badge: 'Chọn',
    label: 'Chạm chọn / Kéo / Resize trực tiếp',
    desc: 'Ở chế độ Chọn, chạm vào hình để chọn, kéo để di chuyển, kéo góc dưới phải để co giãn, hoặc kéo vùng trống để khoanh chọn nhiều hình.',
  },
  {
    icon: <PenTool className="w-3.5 h-3.5" />,
    badge: 'Pencil',
    label: 'Chỉ vẽ bằng Apple Pencil',
    desc: 'Bật biểu tượng cây bút trên thanh công cụ: đặt bút xuống là vẽ ngay, ngón tay dùng để kéo/cuộn trang và tự chống chạm lòng bàn tay.',
  },
  {
    icon: <Hand className="w-3.5 h-3.5" />,
    badge: 'Bàn tay',
    label: 'Khóa công cụ (Chạm 1 lần)',
    desc: 'Mọi công cụ (Bàn tay, Bút, Thước, Tô màu, Tẩy) khi chạm sẽ tự khóa để bạn vẽ liên tục mà không cần giữ gì.',
  },
  {
    icon: <PaintBucket className="w-3.5 h-3.5" />,
    badge: 'Tô màu',
    label: 'Tô màu vùng kín',
    desc: 'Chạm vào bên trong hình khép kín để tô hoặc bỏ tô màu nhanh chóng.',
  },
  {
    icon: <Eraser className="w-3.5 h-3.5" />,
    badge: 'Tẩy',
    label: 'Tẩy nét chính xác',
    desc: 'Chạm trực tiếp vào nét vẽ hoặc dấu × ở tâm hình để xoá ngay.',
  },
];

const IPAD_GESTURE_ITEMS: { icon: React.ReactNode; badge: string; label: string; desc: string }[] = [
  {
    icon: <Hand className="w-3.5 h-3.5" />,
    badge: '2 ngón kéo',
    label: 'Di chuyển khung nhìn (Pan)',
    desc: 'Kéo bằng 2 ngón tay trên cả PDF View và Note View, hoặc dùng công cụ Bàn tay để kéo bằng 1 ngón.',
  },
  {
    icon: <ZoomIn className="w-3.5 h-3.5" />,
    badge: 'Chụm/Mở',
    label: 'Phóng to / Thu nhỏ (Pinch)',
    desc: 'Chụm hoặc mở 2 ngón tay để phóng to / thu nhỏ mượt mà trên cả PDF và Note.',
  },
  {
    icon: <Undo2 className="w-3.5 h-3.5" />,
    badge: 'Chạm 2 ngón',
    label: 'Hoàn tác nhanh (Undo)',
    desc: 'Chạm nhanh 2 ngón tay cùng lúc lên bảng để quay lại nét vẽ trước đó.',
  },
  {
    icon: <Trash2 className="w-3.5 h-3.5" />,
    badge: 'Thanh nổi',
    label: 'Xoá object đang chọn',
    desc: 'Khi chọn 1 hoặc nhiều hình, thanh nổi sẽ hiện ngay phía trên để bạn chạm nút Xoá hoặc Bỏ chọn.',
  },
  {
    icon: <Columns2 className="w-3.5 h-3.5" />,
    badge: '< 5/5 >',
    label: 'Đổi tỉ lệ chia 2 khung',
    desc: 'Chạm nút mũi tên < / > cạnh tỉ lệ ở góc trên bên phải để chuyển nhanh 0/10 · 3/7 · 4/6 · 5/5 · 6/4 · 7/3 · 10/0.',
  },
];

export const HelpModal: React.FC<HelpModalProps> = ({ open, onClose }) => {
  const isTouchDevice = useIsTouchDevice();
  const [tab, setTab] = useState<HelpTab>('shortcuts');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-[92vw] max-w-4xl max-h-[84vh] bg-white text-slate-800 border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isTouchDevice
                ? 'Hướng dẫn sử dụng trên iPad'
                : 'Hướng dẫn sử dụng & Phím tắt'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              [Lớp học Vật lý] Cô Thảo - Thầy Sang
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Đóng hướng dẫn"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
            title={isTouchDevice ? 'Đóng' : 'Đóng (Esc)'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 border-b border-slate-200 bg-white shrink-0 overflow-x-auto">
          {[
            {
              id: 'shortcuts' as const,
              label: isTouchDevice ? 'Cảm ứng & Apple Pencil' : 'Phím tắt nhanh',
              icon: isTouchDevice ? (
                <Hand className="w-3.5 h-3.5" />
              ) : (
                <Keyboard className="w-3.5 h-3.5" />
              ),
            },
            {
              id: 'modules' as const,
              label: '3 Phân hệ & Lưu phiên',
              icon: <LayoutPanelLeft className="w-3.5 h-3.5" />,
            },
            {
              id: 'tips' as const,
              label: 'Mẹo vẽ bài giảng Vật lý',
              icon: <Atom className="w-3.5 h-3.5" />,
            },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-white">
          {tab === 'shortcuts' &&
            (isTouchDevice ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                    Công cụ &amp; Apple Pencil
                  </h3>
                  <div className="space-y-1.5">
                    {IPAD_TOOL_ITEMS.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                      >
                        <div className="shrink-0 pt-0.5 min-w-[84px]">
                          <Badge icon={item.icon} label={item.badge} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                            {item.desc}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
                    Cử chỉ đa điểm &amp; Bố cục
                  </h3>
                  <div className="space-y-1.5">
                    {IPAD_GESTURE_ITEMS.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                      >
                        <div className="shrink-0 pt-0.5 min-w-[104px]">
                          <Badge icon={item.icon} label={item.badge} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                            {item.desc}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                    Công cụ vẽ (Giữ phím để dùng)
                  </h3>
                  <div className="space-y-1.5">
                    {PC_TOOL_SHORTCUTS.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                      >
                        <div className="flex items-center gap-1 shrink-0 pt-0.5 min-w-[66px]">
                          {item.keys.map((k, idx) => (
                            <React.Fragment key={k}>
                              {idx > 0 && <span className="text-slate-400 text-[10px]">/</span>}
                              <Kbd>{k}</Kbd>
                            </React.Fragment>
                          ))}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                            {item.desc}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
                    Màu sắc &amp; Thao tác bảng
                  </h3>
                  <div className="space-y-1.5">
                    {PC_ACTION_SHORTCUTS.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                      >
                        <div className="flex items-center gap-1 shrink-0 pt-0.5 min-w-[96px] flex-wrap">
                          {item.keys.map((k, idx) =>
                            k === '+' || k === '→' ? (
                              <span key={idx} className="text-slate-500 text-[11px] font-semibold">
                                {k}
                              </span>
                            ) : (
                              <Kbd key={idx}>{k}</Kbd>
                            )
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                            {item.desc}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            ))}

          {tab === 'modules' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-blue-600 font-semibold text-sm">
                  <FileText className="w-4 h-4" />
                  <span>Phân hệ PDF View</span>
                </div>
                <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                  <li>
                    {isTouchDevice
                      ? 'Mở đề bài / giáo trình PDF trực tiếp trên iPad (không cần upload lên mạng).'
                      : 'Mở đề bài / giáo trình PDF trực tiếp trên máy (không cần upload lên server).'}
                  </li>
                  <li>Vẽ tay, chèn hình Vật lý và công thức LaTeX ngay trên từng trang PDF.</li>
                  <li>Xuất file PDF đã giải bài giữ nguyên nét vector sắc nét và công thức toán học.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-emerald-600 font-semibold text-sm">
                  <PenTool className="w-4 h-4" />
                  <span>Phân hệ Note View (Bảng viết)</span>
                </div>
                <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                  <li>Đổi nhanh nền <strong>Trắng / Đen</strong> (tự động đảo màu đen ↔ trắng của nét vẽ &amp; công thức).</li>
                  <li>Khung giấy thiết kế theo chuẩn <strong>A4</strong>, tự mở rộng thêm trang khi vẽ ra ngoài lề.</li>
                  <li>Hỗ trợ <strong>Sticky Notes</strong> tự co giãn chiều cao, có chế độ <em>No Background</em> trong suốt.</li>
                  <li>Xuất ảnh <strong>PNG</strong> chất lượng cao tự cắt gọn theo nội dung kèm đệm 50px.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-amber-600 font-semibold text-sm">
                  <Camera className="w-4 h-4" />
                  <span>Phân hệ Camera Thí nghiệm</span>
                </div>
                <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                  <li>
                    {isTouchDevice
                      ? 'Kết nối camera iPad để quay thí nghiệm trực tiếp ngay cả khi offline.'
                      : 'Kết nối webcam / camera ngoài để quay thí nghiệm trực tiếp offline.'}
                  </li>
                  <li>Hỗ trợ đóng băng khung hình, ghi video và chụp ảnh gửi thẳng sang Note View.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-violet-600 font-semibold text-sm">
                  <FolderOpen className="w-4 h-4" />
                  <span>Phiên học &amp; Chia màn hình</span>
                </div>
                <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                  <li>Tất cả nét vẽ, ghi chú, công thức và file PDF được tự động lưu trong <strong>IndexedDB</strong> (hoạt động offline với PWA).</li>
                  <li>Tải lại trang vẫn khôi phục đúng phiên học; có thể đặt tên khi tạo phiên mới và đổi tên bất kỳ lúc nào.</li>
                  <li>
                    {isTouchDevice ? (
                      <>
                        Hiển thị tối đa 2 khung cùng lúc; chạm nút <strong>&lt; 5/5 &gt;</strong> ở thanh trên cùng để đổi tỉ lệ chia khung.
                      </>
                    ) : (
                      <>
                        Hiển thị tối đa 2 khung cùng lúc (không trùng loại view); nhấn <Kbd>←</Kbd> <Kbd>→</Kbd> hoặc nút <strong>&lt; 5/5 &gt;</strong> để đổi tỉ lệ.
                      </>
                    )}
                  </li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'tips' && (
            <div className="space-y-3.5">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex gap-3">
                <div className="p-2 rounded-lg bg-blue-100 text-blue-700 h-fit">
                  <Minus className="w-4 h-4 -rotate-45" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-slate-900">Vẽ Vectơ, Tia sáng &amp; Đường nét đứt</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isTouchDevice
                      ? 'Chạm vào nút kẻ đường thẳng trên thanh công cụ để chọn đầu mũi tên (1 đầu cho vectơ lực/vận tốc, 2 đầu cho khoảng cách, ở giữa cho tia sáng/dòng điện) và kiểu nét đứt hoặc nét mảnh 50%. Khi kéo gần ngang/dọc (±5°), đường tự hít thẳng tuyệt đối.'
                      : 'Click vào nút kẻ đường thẳng trên thanh công cụ (hoặc giữ E) để chọn đầu mũi tên (1 đầu cho vectơ lực/vận tốc, 2 đầu cho khoảng cách, ở giữa cho tia sáng/dòng điện) và kiểu nét đứt hoặc nét mảnh 50%. Khi kéo gần ngang/dọc (±5°), đường tự hít thẳng tuyệt đối.'}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex gap-3">
                <div className="p-2 rounded-lg bg-sky-100 text-sky-700 h-fit">
                  <Atom className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-slate-900">Thư viện Hình thể 3D, Đồ thị, Sóng &amp; Vật lý</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isTouchDevice ? (
                      <>
                        Chạm biểu tượng <strong>Nguyên tử</strong> trên thanh công cụ để mở modal 9 chuyên đề: <strong>Khối 3D</strong> (6 góc nhìn), <strong>Hệ trục XY / Oxyz &amp; Đường cong mẫu</strong>, <strong>Sóng &amp; Con lắc</strong>, <strong>Góc &amp; Cơ học</strong>, <strong>23 linh kiện mạch điện &amp; Điện/Từ trường</strong>, <strong>Quang học</strong>, <strong>Nhiệt &amp; Hạt nhân</strong>, <strong>14 tư thế người &amp; 9 phương tiện</strong>, và <strong>16 mẫu cảnh vật</strong>. Mọi hình thể đều vẽ theo cỡ <strong>Mảnh chuẩn</strong>; chuyển về chế độ <strong>Chọn</strong> để chạm di chuyển, co giãn hoặc xoá.
                      </>
                    ) : (
                      <>
                        Nhấn biểu tượng <strong>Nguyên tử</strong> trên thanh top để mở modal 9 chuyên đề: <strong>Khối 3D</strong> (6 góc nhìn khác nhau), <strong>Hệ trục XY / Oxyz &amp; Đường cong mẫu</strong>, <strong>Sóng &amp; Con lắc</strong>, <strong>Góc &amp; Cơ học</strong>, <strong>23 linh kiện mạch điện &amp; Điện/Từ trường</strong>, <strong>Quang học</strong>, <strong>Nhiệt &amp; Hạt nhân</strong>, <strong>14 tư thế người &amp; 9 phương tiện</strong>, và <strong>16 mẫu cảnh vật</strong>. Mọi hình thể đều tự vẽ theo <strong>cỡ Mảnh chuẩn</strong> và hỗ trợ kéo/resize bằng <Kbd>Shift</Kbd>.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex gap-3">
                <div className="p-2 rounded-lg bg-indigo-100 text-indigo-700 h-fit">
                  <Sigma className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-slate-900">Chèn công thức Toán / Vật lý (Σ)</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isTouchDevice
                      ? 'Bạn có thể nhập mã LaTeX hoặc vẽ tay công thức bằng Apple Pencil / ngón tay trong modal để AI tự chuyển sang LaTeX. Sau khi bấm Chèn vào bảng, chạm vào vị trí mong muốn trên Note View hoặc PDF View để đặt; chạm vào công thức để đổi màu, cỡ chữ hoặc xoá.'
                      : 'Bạn có thể nhập mã LaTeX trực tiếp hoặc vẽ tay công thức trong modal để AI tự chuyển sang LaTeX. Sau khi bấm Chèn vào bảng, di chuột đến vị trí mong muốn trên Note View hoặc PDF View rồi click để đặt; rê chuột lên công thức để đổi màu, cỡ chữ hoặc xoá.'}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <h4 className="text-sm font-semibold text-slate-900 mb-1">Cách vẽ Ký hiệu Góc (3 điểm)</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isTouchDevice
                    ? 'Trong mục Góc & Cơ học, chọn Ký hiệu Góc & Góc vuông: đặt bút kéo từ đỉnh góc → tia 1 rồi nhấc bút; chạm chọn hướng tia 2 để chốt góc. Nếu vẽ nhầm, chạm nhanh 2 ngón tay để hoàn tác.'
                    : (
                      <>
                        Trong mục <strong>Góc &amp; Cơ học</strong>, chọn <em>Ký hiệu Góc &amp; Góc vuông</em>: nhấn và kéo từ <strong>đỉnh góc → tia 1</strong> rồi thả chuột; di chuột chọn hướng <strong>tia 2</strong> (có preview trực tiếp) rồi nhấn chốt. Nhấn <Kbd>Esc</Kbd> nếu muốn huỷ nét đang vẽ dở.
                      </>
                    )}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 bg-slate-50 shrink-0">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            {isTouchDevice ? (
              <span>Chạm nút ? ở góc trên bên phải bất kỳ lúc nào để mở lại hướng dẫn.</span>
            ) : (
              <>
                <span>Nhấn phím</span>
                <Kbd>?</Kbd>
                <span>bất kỳ lúc nào để mở nhanh màn hình này.</span>
              </>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
};
