import React from 'react';
import { MousePointer2, Pen, Minus, PaintBucket, Eraser, Sigma } from 'lucide-react';
import { useBoardStore, type DrawTool } from '../../store/useBoardStore';

const COLORS = [
  { name: 'Đen', value: '#0f172a' },
  { name: 'Xanh dương', value: '#1d4ed8' },
  { name: 'Đỏ', value: '#dc2626' },
  { name: 'Xanh lá', value: '#16a34a' },
  { name: 'Vàng', value: '#eab308' },
  { name: 'Trắng', value: '#ffffff' },
];

const WIDTHS = [
  { label: 'Mảnh', value: 2 },
  { label: 'Vừa', value: 4 },
  { label: 'Đậm', value: 8 },
];

export const TopDrawToolbar: React.FC = () => {
  const { tool, color, strokeWidth, setTool, setColor, setStrokeWidth, setMathModalOpen } =
    useBoardStore();

  const tools: { id: DrawTool; icon: React.ReactNode; label: string }[] = [
    { id: 'select', icon: <MousePointer2 className="w-3.5 h-3.5" />, label: 'Chọn / Cuộn' },
    { id: 'pen', icon: <Pen className="w-3.5 h-3.5" />, label: 'Bút viết' },
    { id: 'line', icon: <Minus className="w-3.5 h-3.5 -rotate-45" />, label: 'Kẻ đường thẳng' },
    { id: 'fill', icon: <PaintBucket className="w-3.5 h-3.5" />, label: 'Tô màu hình (Fill)' },
    { id: 'eraser', icon: <Eraser className="w-3.5 h-3.5" />, label: 'Tẩy nét' },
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
          onClick={() => setMathModalOpen(true)}
          title="Chèn công thức toán học (LaTeX)"
          className="p-1.5 rounded-lg text-indigo-300 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
        >
          <Sigma className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Color selection */}
      <div className="flex items-center gap-1.5 px-1.5 border-r border-slate-700">
        {COLORS.map((c) => (
          <button
            key={c.value}
            onClick={() => {
              setColor(c.value);
              if (tool === 'select' || tool === 'eraser') setTool('pen');
            }}
            title={c.name}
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
