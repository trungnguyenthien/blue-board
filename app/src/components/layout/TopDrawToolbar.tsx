import React, { useEffect, useRef, useState } from 'react';
import { Atom, MousePointer2, Pen, Minus, PaintBucket, Eraser, Sigma, Shapes } from 'lucide-react';
import { useBoardStore, type DrawTool } from '../../store/useBoardStore';
import {
  type ArrowHeadStyle,
  type ArrowSize,
  type LineDashStyle,
} from '../../utils/physicsShapes';

const LineStylePreviewIcon: React.FC<{ arrow: ArrowHeadStyle; dash: LineDashStyle; size?: number }> = ({
  arrow,
  dash,
  size = 16,
}) => {
  const dashArr =
    dash === 'dashed'
      ? '3 2'
      : dash === 'dotted'
      ? '1 2'
      : dash === 'dashdot'
      ? '3.5 1.5 1 1.5'
      : undefined;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <line x1="2.5" y1="14.5" x2="15.5" y2="3.5" strokeDasharray={dashArr} />
      {(arrow === 'end' || arrow === 'both') && <path d="M11 3.2 L15.5 3.5 L14.5 8" />}
      {arrow === 'both' && <path d="M7 14.8 L2.5 14.5 L3.5 10" />}
      {arrow === 'middle' && <path d="M7 6.8 L11 7.2 L9.8 11" />}
    </svg>
  );
};

const COLORS = [
  { name: 'Đen', value: '#0f172a' },
  { name: 'Trắng', value: '#ffffff' },
  { name: 'Đỏ', value: '#ef4444' },
  { name: 'Cam', value: '#f97316' },
  { name: 'Vàng', value: '#eab308' },
  { name: 'Xanh lá', value: '#22c55e' },
  { name: 'Xanh ngọc', value: '#06b6d4' },
  { name: 'Xanh dương', value: '#3b82f6' },
  { name: 'Hồng', value: '#ec4899' },
];

const WIDTHS = [
  { label: 'Mảnh', value: 2 },
  { label: 'Vừa', value: 4 },
  { label: 'Đậm', value: 8 },
];

export const TopDrawToolbar: React.FC = () => {
  const {
    tool,
    color,
    strokeWidth,
    shapeRecognition,
    lineStyle,
    lastShapeTool,
    setTool,
    setColor,
    setStrokeWidth,
    toggleShapeRecognition,
    setLineStyle,
    setMathModalOpen,
    setShapesModalOpen,
  } = useBoardStore();

  const [showLineMenu, setShowLineMenu] = useState(false);
  const menuLineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showLineMenu) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (menuLineRef.current && !menuLineRef.current.contains(e.target as Node)) {
        setShowLineMenu(false);
      }
    };
    window.addEventListener('mousedown', onOutsideClick);
    return () => window.removeEventListener('mousedown', onOutsideClick);
  }, [showLineMenu]);

  // Hold-key tool switching: W=pen, E=line, R=fill, T=eraser, Y/O=last shape tool, U=wave, I=axis; release -> select (Q)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!e.shiftKey && e.key >= '1' && e.key <= '9') {
        const colorIndex = Number(e.key) - 1;
        if (COLORS[colorIndex]) {
          setColor(COLORS[colorIndex].value);
        }
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'q') setTool('select');
      else if (k === 'w') setTool('pen');
      else if (k === 'e') setTool('line');
      else if (k === 'r') setTool('fill');
      else if (k === 't') setTool('eraser');
      else if (k === 'y' || k === 'o') setTool(useBoardStore.getState().lastShapeTool);
      else if (k === 'u') setTool('wave');
      else if (k === 'i') setTool('axis');
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'e' || k === 'r' || k === 't' || k === 'y' || k === 'u' || k === 'i' || k === 'o') {
        setTool('select');
      }
    };

    const onBlur = () => setTool('select');

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [setTool, setColor]);

  const tools: { id: DrawTool; icon: React.ReactNode; label: string }[] = [
    { id: 'select', icon: <MousePointer2 className="w-3.5 h-3.5" />, label: 'Chọn / Cuộn (Q - Mặc định)' },
    { id: 'pen', icon: <Pen className="w-3.5 h-3.5" />, label: 'Bút viết (Giữ W)' },
    { id: 'line', icon: <Minus className="w-3.5 h-3.5 -rotate-45" />, label: 'Kẻ đường thẳng (Giữ E)' },
    { id: 'fill', icon: <PaintBucket className="w-3.5 h-3.5" />, label: 'Tô màu hình (Giữ R)' },
    { id: 'eraser', icon: <Eraser className="w-3.5 h-3.5" />, label: 'Tẩy nét (Giữ T)' },
  ];

  const isLibraryToolActive =
    tool === 'shape3d' || tool === 'wave' || tool === 'axis' || tool === 'physics';

  const lastToolName =
    lastShapeTool === 'shape3d'
      ? 'Khối 3D'
      : lastShapeTool === 'axis'
      ? 'Hệ trục / Đồ thị'
      : lastShapeTool === 'wave'
      ? 'Sóng'
      : 'Vật thể Vật lý';

  return (
    <div className="flex items-center gap-2 px-2.5 py-1 bg-slate-800 border border-slate-700 rounded-xl">
      {/* Tool selection */}
      <div className="flex items-center gap-1 pr-2 border-r border-slate-700">
        {tools.map((t) =>
          t.id === 'line' ? (
            <div key={t.id} className="relative" ref={menuLineRef}>
              <button
                onClick={() => {
                  setShowLineMenu((prev) => !prev);
                  setTool('line');
                }}
                title="Đường thẳng / Vectơ / Nét đứt (Giữ E)"
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  tool === 'line'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                {lineStyle.arrow === 'none' && lineStyle.dash === 'solid' ? (
                  <Minus className="w-3.5 h-3.5 -rotate-45" />
                ) : (
                  <LineStylePreviewIcon arrow={lineStyle.arrow} dash={lineStyle.dash} size={14} />
                )}
              </button>

              {showLineMenu && (
                <div className="absolute left-0 top-9 z-50 w-56 p-2.5 bg-slate-800 border border-slate-700 rounded-xl shadow-xl space-y-2.5 text-xs text-slate-200">
                  <div>
                    <div className="text-[10px] text-slate-400 mb-1">Đầu mũi tên / Vectơ</div>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'none', label: 'Đoạn thẳng' },
                          { id: 'end', label: '1 đầu (Vectơ)' },
                          { id: 'both', label: '2 đầu (Kích thước)' },
                          { id: 'middle', label: 'Ở giữa (Tia sáng)' },
                        ] as { id: ArrowHeadStyle; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          title={opt.label}
                          onClick={() => {
                            setLineStyle({ arrow: opt.id });
                            setTool('line');
                          }}
                          className={`py-1 rounded flex items-center justify-center transition-colors cursor-pointer ${
                            lineStyle.arrow === opt.id
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                          }`}
                        >
                          <LineStylePreviewIcon arrow={opt.id} dash="solid" size={16} />
                        </button>
                      ))}
                    </div>
                  </div>

                  {lineStyle.arrow !== 'none' && (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          title="Mũi nhọn mở (V)"
                          onClick={() => setLineStyle({ arrowFilled: false })}
                          className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                            !lineStyle.arrowFilled ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          V
                        </button>
                        <button
                          title="Tam giác đặc (▶)"
                          onClick={() => setLineStyle({ arrowFilled: true })}
                          className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                            lineStyle.arrowFilled ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          ▶
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        {(['sm', 'md', 'lg'] as ArrowSize[]).map((sz) => (
                          <button
                            key={sz}
                            title={`Cỡ mũi tên ${sz.toUpperCase()}`}
                            onClick={() => setLineStyle({ arrowSize: sz })}
                            className={`px-1.5 py-0.5 rounded text-[10px] uppercase cursor-pointer ${
                              lineStyle.arrowSize === sz ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300'
                            }`}
                          >
                            {sz === 'sm' ? 'S' : sz === 'md' ? 'M' : 'L'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="text-[10px] text-slate-400 mb-1">Kiểu nét</div>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'solid', label: 'Nét liền' },
                          { id: 'dashed', label: 'Đứt dài' },
                          { id: 'dotted', label: 'Đứt ngắn' },
                          { id: 'dashdot', label: 'Chấm gạch' },
                        ] as { id: LineDashStyle; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          title={opt.label}
                          onClick={() => setLineStyle({ dash: opt.id })}
                          className={`py-1 rounded flex items-center justify-center transition-colors cursor-pointer ${
                            lineStyle.dash === opt.id
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                          }`}
                        >
                          <LineStylePreviewIcon arrow="none" dash={opt.id} size={16} />
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer pt-0.5">
                    <span>Nét mảnh 50% (đường gióng)</span>
                    <input
                      type="checkbox"
                      checked={lineStyle.thin}
                      onChange={(e) => setLineStyle({ thin: e.target.checked })}
                      className="accent-blue-500 cursor-pointer"
                    />
                  </label>
                </div>
              )}
            </div>
          ) : (
            <button
              key={t.id}
              onClick={() => {
                setShowLineMenu(false);
                setTool(t.id);
              }}
              title={t.label}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                tool === t.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t.icon}
            </button>
          )
        )}

        {/* Single Unified Button: 3D Shapes, Graphs/Axes, Waves & Physics Library */}
        <button
          onClick={() => {
            setShowLineMenu(false);
            setShapesModalOpen(true);
          }}
          title={`Thư viện Hình 3D, Đồ thị, Sóng & Vật lý — Giữ Y/O vẽ nhanh: ${lastToolName}`}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isLibraryToolActive
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-sky-300 hover:bg-slate-700 hover:text-white'
          }`}
        >
          <Atom className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={toggleShapeRecognition}
          title={
            shapeRecognition
              ? 'Tắt tự nhận diện hình học (để viết chữ)'
              : 'Bật tự nhận diện hình học (tròn, tam giác, chữ nhật...)'
          }
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            shapeRecognition
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-400 hover:bg-slate-700'
          }`}
        >
          <Shapes className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setMathModalOpen(true)}
          title="Chèn công thức toán học (LaTeX)"
          className="p-1.5 rounded-lg text-indigo-300 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
        >
          <Sigma className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Color selection */}
      <div className="flex items-center gap-1.5 px-1.5 border-r border-slate-700">
        {COLORS.map((c, idx) => (
          <button
            key={c.value}
            onClick={() => {
              setColor(c.value);
              if (tool === 'select' || tool === 'eraser') setTool('pen');
            }}
            title={`${c.name} (${idx + 1})`}
            className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
              color === c.value
                ? 'scale-125 ring-2 ring-blue-400 ring-offset-1 ring-offset-slate-800 border-white'
                : 'border-slate-500 hover:scale-110'
            }`}
            style={{ backgroundColor: c.value }}
          />
        ))}
      </div>

      {/* Stroke width */}
      <div className="flex items-center gap-1">
        {WIDTHS.map((w) => (
          <button
            key={w.value}
            onClick={() => setStrokeWidth(w.value)}
            title={w.label}
            className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
              strokeWidth === w.value
                ? 'bg-slate-600 text-white'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <span
              className="rounded-full bg-current"
              style={{ width: w.value + 3, height: w.value + 3 }}
            />
          </button>
        ))}
      </div>
    </div>
  );
};
