import React, { useEffect } from 'react';
import { MousePointer2, Pen, Minus, PaintBucket, Eraser, Sigma, Shapes } from 'lucide-react';
import { useBoardStore, type DrawTool } from '../../store/useBoardStore';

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
    setTool,
    setColor,
    setStrokeWidth,
    toggleShapeRecognition,
    setMathModalOpen,
  } = useBoardStore();

  // Hold-key tool switching: W=pen, E=line, R=fill, T=eraser; release -> select (Q)
  useEffect(() => {
    const keyMap: Record<string, DrawTool> = {
      q: 'select',
      w: 'pen',
      e: 'line',
      r: 'fill',
      t: 'eraser',
    };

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
      const mapped = keyMap[e.key.toLowerCase()];
      if (mapped) {
        setTool(mapped);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'e' || k === 'r' || k === 't') {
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

  return (
    <div className="flex items-center gap-2 px-2.5 py-1 bg-slate-800 border border-slate-700 rounded-xl">
      {/* Tool selection */}
      <div className="flex items-center gap-1 pr-2 border-r border-slate-700">
        {tools.map((t) => (
          <button
            key={t.id}
            onClick={() => setTool(t.id)}
            title={t.label}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              tool === t.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            {t.icon}
          </button>
        ))}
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
