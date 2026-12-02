import React from 'react';
import { MousePointer2, Pen, Highlighter, PaintBucket, Eraser } from 'lucide-react';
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

export const FloatingToolbar: React.FC = () => {
  const { tool, color, strokeWidth, setTool, setColor, setStrokeWidth } =
    useBoardStore();

  const tools: { id: DrawTool; icon: React.ReactNode; label: string }[] = [
    { id: 'select', icon: <MousePointer2 className="w-4 h-4" />, label: 'Chọn / Cuộn' },
    { id: 'pen', icon: <Pen className="w-4 h-4" />, label: 'Bút viết' },
    { id: 'highlighter', icon: <Highlighter className="w-4 h-4" />, label: 'Bút nhớ' },
    { id: 'fill', icon: <PaintBucket className="w-4 h-4" />, label: 'Tô màu hình (Fill)' },
    { id: 'eraser', icon: <Eraser className="w-4 h-4" />, label: 'Tẩy nét' },
  ];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3 py-2 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-lg">
      {/* Tool selection */}
      <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
        {tools.map((t) => (
          <button
            key={t.id}
            onClick={() => setTool(t.id)}
            title={t.label}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              tool === t.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.icon}
          </button>
        ))}
      </div>

      {/* Color selection */}
      <div className="flex items-center gap-1.5 px-2 border-r border-slate-200">
        {COLORS.map((c) => (
          <button
            key={c.value}
            onClick={() => {
              setColor(c.value);
              if (tool === 'select' || tool === 'eraser') setTool('pen');
            }}
            title={c.name}
            className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
              color === c.value
                ? 'scale-125 ring-2 ring-blue-500 ring-offset-1 border-slate-400'
                : 'border-slate-300 hover:scale-110'
            }`}
            style={{ backgroundColor: c.value }}
          />
        ))}
      </div>

      {/* Stroke width */}
      <div className="flex items-center gap-1 pl-1">
        {WIDTHS.map((w) => (
          <button
            key={w.value}
            onClick={() => setStrokeWidth(w.value)}
            title={w.label}
            className={`px-2 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              strokeWidth === w.value
                ? 'bg-slate-800 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {w.label}
          </button>
        ))}
      </div>
    </div>
  );
};
