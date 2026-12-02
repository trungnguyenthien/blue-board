import React, { useEffect, useRef, useState } from 'react';
import { Trash2, Download, Undo2, Type, PenTool, Grid3X3 } from 'lucide-react';
import { useBoardStore } from '../../store/useBoardStore';

type NoteBg = 'plain' | 'grid' | 'ruled' | 'chalkboard';
type NoteMode = 'draw' | 'text';

interface Stroke {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  isHighlighter: boolean;
}

export const NotePanel: React.FC = () => {
  const { tool, color, strokeWidth, pendingSnapshot, consumeSnapshot } =
    useBoardStore();

  const [mode, setMode] = useState<NoteMode>('draw');
  const [bg, setBg] = useState<NoteBg>('grid');
  const [text, setText] = useState<string>('');
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [snapshotImg, setSnapshotImg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef<Stroke | null>(null);

  // Consume snapshot sent from Camera module
  useEffect(() => {
    if (pendingSnapshot) {
      setSnapshotImg(pendingSnapshot);
      consumeSnapshot();
    }
  }, [pendingSnapshot, consumeSnapshot]);

  // Resize canvas to match container
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      canvas.width = rect.width;
      canvas.height = rect.height;
      redraw();
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [strokes, bg, snapshotImg]);

  const redraw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const s of strokes) {
      if (s.points.length < 2) continue;
      ctx.save();
      ctx.beginPath();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.isHighlighter ? s.width * 3 : s.width;
      ctx.globalAlpha = s.isHighlighter ? 0.35 : 1;

      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  };

  useEffect(() => {
    redraw();
  }, [strokes]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'draw' || tool === 'select') return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const pt = getPoint(e);

    if (tool === 'eraser') {
      // Remove strokes near pointer
      setStrokes((prev) =>
        prev.filter(
          (s) =>
            !s.points.some(
              (p) => Math.hypot(p.x - pt.x, p.y - pt.y) < Math.max(12, strokeWidth * 2)
            )
        )
      );
      isDrawingRef.current = true;
      return;
    }

    isDrawingRef.current = true;
    const newStroke: Stroke = {
      points: [pt],
      color: bg === 'chalkboard' && color === '#0f172a' ? '#ffffff' : color,
      width: strokeWidth,
      isHighlighter: tool === 'highlighter',
    };
    currentStrokeRef.current = newStroke;
    setStrokes((prev) => [...prev, newStroke]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || mode !== 'draw') return;
    const pt = getPoint(e);

    if (tool === 'eraser') {
      setStrokes((prev) =>
        prev.filter(
          (s) =>
            !s.points.some(
              (p) => Math.hypot(p.x - pt.x, p.y - pt.y) < Math.max(12, strokeWidth * 2)
            )
        )
      );
      return;
    }

    if (!currentStrokeRef.current) return;
    currentStrokeRef.current.points.push(pt);
    setStrokes((prev) => [...prev.slice(0, -1), { ...currentStrokeRef.current! }]);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    currentStrokeRef.current = null;
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setStrokes([]);
    setSnapshotImg(null);
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = canvas.width;
    exportCanvas.height = canvas.height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = bg === 'chalkboard' ? '#14532d' : '#ffffff';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    const finishExport = () => {
      ctx.drawImage(canvas, 0, 0);
      const link = document.createElement('a');
      link.download = `blue-board-note-${Date.now()}.png`;
      link.href = exportCanvas.toDataURL('image/png');
      link.click();
    };

    if (snapshotImg) {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(
          (exportCanvas.width * 0.8) / img.width,
          (exportCanvas.height * 0.8) / img.height,
          1
        );
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (exportCanvas.width - w) / 2, 20, w, h);
        finishExport();
      };
      img.src = snapshotImg;
    } else {
      finishExport();
    }
  };

  const bgStyle: React.CSSProperties =
    bg === 'grid'
      ? {
          backgroundImage:
            'linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          backgroundColor: '#ffffff',
        }
      : bg === 'ruled'
      ? {
          backgroundImage: 'linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)',
          backgroundSize: '100% 32px',
          backgroundColor: '#ffffff',
        }
      : bg === 'chalkboard'
      ? { backgroundColor: '#14532d' }
      : { backgroundColor: '#ffffff' };

  return (
    <div className="h-full w-full flex flex-col bg-white">
      {/* Sub-toolbar */}
      <div className="h-9 px-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setMode('draw')}
            className={`flex items-center gap-1 px-2 py-1 rounded-md cursor-pointer ${
              mode === 'draw'
                ? 'bg-blue-100 text-blue-700 font-medium'
                : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span>Vẽ tay</span>
          </button>
          <button
            onClick={() => setMode('text')}
            className={`flex items-center gap-1 px-2 py-1 rounded-md cursor-pointer ${
              mode === 'text'
                ? 'bg-blue-100 text-blue-700 font-medium'
                : 'text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Gõ chữ</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() =>
              setBg((prev) =>
                prev === 'grid'
                  ? 'ruled'
                  : prev === 'ruled'
                  ? 'chalkboard'
                  : prev === 'chalkboard'
                  ? 'plain'
                  : 'grid'
              )
            }
            className="flex items-center gap-1 px-2 py-1 rounded-md text-slate-600 hover:bg-slate-200 cursor-pointer"
            title="Đổi nền bảng"
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span className="capitalize">{bg}</span>
          </button>

          <button
            onClick={handleUndo}
            disabled={strokes.length === 0}
            className="p-1 rounded-md text-slate-600 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
            title="Hoàn tác nét vẽ"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleClear}
            className="p-1 rounded-md text-red-600 hover:bg-red-50 cursor-pointer"
            title="Xóa bảng"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleExportPng}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
            title="Lưu bảng thành ảnh PNG"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {/* Main Board Area */}
      <div
        ref={containerRef}
        className="relative flex-1 overflow-hidden"
        style={bgStyle}
      >
        {snapshotImg && (
          <img
            src={snapshotImg}
            alt="Snapshot từ Camera"
            className="absolute top-4 left-1/2 -translate-x-1/2 max-w-[80%] max-h-[75%] rounded-lg shadow-md border border-slate-300 pointer-events-none object-contain"
          />
        )}

        {mode === 'text' ? (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Gõ ghi chú, công thức hoặc tóm tắt bài giảng tại đây..."
            className={`w-full h-full p-5 bg-transparent resize-none outline-none text-base leading-relaxed font-sans ${
              bg === 'chalkboard' ? 'text-white placeholder:text-emerald-200/60' : 'text-slate-800'
            }`}
          />
        ) : (
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`w-full h-full touch-none ${
              tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
            }`}
          />
        )}
      </div>
    </div>
  );
};
