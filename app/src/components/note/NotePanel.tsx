import React, { useEffect, useRef } from 'react';
import { Trash2, Download, Undo2, StickyNote, Grid3X3, X, Minus, Plus } from 'lucide-react';
import { useBoardStore, type NoteStroke, type StickyItem } from '../../store/useBoardStore';

interface StickyPattern {
  id: string;
  name: string;
  bg: string;
  text: string;
  border: string;
}

const STICKY_PATTERNS: StickyPattern[] = [
  { id: 'sunny', name: 'Vàng nắng', bg: '#fef08a', text: '#1e293b', border: '#eab308' },
  { id: 'navy', name: 'Xanh đậm', bg: '#1e3a8a', text: '#ffffff', border: '#1d4ed8' },
  { id: 'mint', name: 'Xanh bạc hà', bg: '#bbf7d0', text: '#14532d', border: '#22c55e' },
  { id: 'rose', name: 'Hồng phấn', bg: '#fecdd3', text: '#881337', border: '#f43f5e' },
  { id: 'slate', name: 'Than chì', bg: '#1e293b', text: '#f8fafc', border: '#475569' },
];

export const NotePanel: React.FC = () => {
  const {
    tool,
    color,
    strokeWidth,
    noteBg: bg,
    noteStrokes: strokes,
    noteStickies: stickies,
    noteSnapshot: snapshotImg,
    setNoteBg: setBg,
    setNoteStrokes: setStrokes,
    setNoteStickies: setStickies,
    setNoteSnapshot: setSnapshotImg,
  } = useBoardStore();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef<NoteStroke | null>(null);

  // Dragging state for sticky notes
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Resizing width state for sticky notes
  const resizeRef = useRef<{
    id: string;
    startX: number;
    origWidth: number;
  } | null>(null);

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
    if (tool === 'select') return;
    e.currentTarget.setPointerCapture(e.pointerId);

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
      isDrawingRef.current = true;
      return;
    }

    isDrawingRef.current = true;
    const newStroke: NoteStroke = {
      points: [pt],
      color: bg === 'chalkboard' && color === '#0f172a' ? '#ffffff' : color,
      width: strokeWidth,
      isHighlighter: tool === 'highlighter',
    };
    currentStrokeRef.current = newStroke;
    setStrokes((prev) => [...prev, newStroke]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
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

  const handleAddSticky = () => {
    const offset = (stickies.length % 5) * 24;
    setStickies((prev) => [
      ...prev,
      {
        id: `sticky-${Date.now()}`,
        x: 32 + offset,
        y: 32 + offset,
        width: 224,
        text: '',
        fontSize: 14,
        patternId: STICKY_PATTERNS[prev.length % STICKY_PATTERNS.length].id,
      },
    ]);
  };

  const handleStickyDragStart = (
    e: React.PointerEvent<HTMLDivElement>,
    sticky: StickyItem
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      id: sticky.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: sticky.x,
      origY: sticky.y,
    };
  };

  const handleStickyDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const { id, startX, startY, origX, origY } = dragRef.current;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    setStickies((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, x: Math.max(0, origX + dx), y: Math.max(0, origY + dy) } : s
      )
    );
  };

  const handleStickyDragEnd = () => {
    dragRef.current = null;
  };

  const handleStickyResizeStart = (
    e: React.PointerEvent<HTMLDivElement>,
    sticky: StickyItem
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = {
      id: sticky.id,
      startX: e.clientX,
      origWidth: sticky.width || 224,
    };
  };

  const handleStickyResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    const { id, startX, origWidth } = resizeRef.current;
    const nextWidth = Math.min(600, Math.max(160, origWidth + (e.clientX - startX)));
    setStickies((prev) =>
      prev.map((s) => (s.id === id ? { ...s, width: nextWidth } : s))
    );
  };

  const handleStickyResizeEnd = () => {
    resizeRef.current = null;
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setStrokes([]);
    setStickies([]);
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
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleAddSticky}
            title="Thêm Sticky Note"
            className="p-1.5 rounded-md bg-amber-400 text-slate-900 hover:bg-amber-300 cursor-pointer shadow-xs"
          >
            <StickyNote className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() =>
              setBg(
                bg === 'grid'
                  ? 'ruled'
                  : bg === 'ruled'
                  ? 'chalkboard'
                  : bg === 'chalkboard'
                  ? 'plain'
                  : 'grid'
              )
            }
            className="p-1.5 rounded-md text-slate-600 hover:bg-slate-200 cursor-pointer"
            title={`Đổi nền bảng (hiện tại: ${bg})`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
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
            className="p-1.5 rounded-md bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
            title="Lưu bảng thành ảnh PNG"
          >
            <Download className="w-3.5 h-3.5" />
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

        {/* Freehand Drawing Canvas */}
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

        {/* Sticky Notes Layer */}
        {stickies.map((sticky) => {
          const pattern =
            STICKY_PATTERNS.find((p) => p.id === sticky.patternId) ||
            STICKY_PATTERNS[0];

          return (
            <div
              key={sticky.id}
              style={{
                left: sticky.x,
                top: sticky.y,
                width: sticky.width || 224,
                backgroundColor: pattern.bg,
                color: pattern.text,
                borderColor: pattern.border,
              }}
              className="absolute rounded-lg border-2 shadow-md flex flex-col overflow-hidden"
            >
              {/* Drag Handle & Controls */}
              <div
                onPointerDown={(e) => handleStickyDragStart(e, sticky)}
                onPointerMove={handleStickyDragMove}
                onPointerUp={handleStickyDragEnd}
                onPointerCancel={handleStickyDragEnd}
                className="h-7 px-2 flex items-center justify-between cursor-grab active:cursor-grabbing border-b border-black/10 select-none"
              >
                {/* Contrast-safe Pattern Picker */}
                <div className="flex items-center gap-1">
                  {STICKY_PATTERNS.map((p) => (
                    <button
                      key={p.id}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() =>
                        setStickies((prev) =>
                          prev.map((item) =>
                            item.id === sticky.id ? { ...item, patternId: p.id } : item
                          )
                        )
                      }
                      title={p.name}
                      className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                        sticky.patternId === p.id
                          ? 'ring-2 ring-blue-500 scale-110'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: p.bg, borderColor: p.border }}
                    />
                  ))}
                </div>

                {/* Font Size & Delete */}
                <div
                  className="flex items-center gap-0.5"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() =>
                      setStickies((prev) =>
                        prev.map((item) =>
                          item.id === sticky.id
                            ? { ...item, fontSize: Math.max(11, item.fontSize - 2) }
                            : item
                        )
                      )
                    }
                    className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                    title="Giảm cỡ chữ"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() =>
                      setStickies((prev) =>
                        prev.map((item) =>
                          item.id === sticky.id
                            ? { ...item, fontSize: Math.min(28, item.fontSize + 2) }
                            : item
                        )
                      )
                    }
                    className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                    title="Tăng cỡ chữ"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() =>
                      setStickies((prev) => prev.filter((item) => item.id !== sticky.id))
                    }
                    className="p-0.5 rounded hover:bg-black/10 cursor-pointer ml-0.5"
                    title="Xóa sticky"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Sticky Textarea (Auto-fit height) */}
              <textarea
                ref={(el) => {
                  if (el) {
                    el.style.height = 'auto';
                    el.style.height = `${Math.max(80, el.scrollHeight)}px`;
                  }
                }}
                value={sticky.text}
                onChange={(e) =>
                  setStickies((prev) =>
                    prev.map((item) =>
                      item.id === sticky.id ? { ...item, text: e.target.value } : item
                    )
                  )
                }
                placeholder="Ghi chú..."
                style={{ fontSize: `${sticky.fontSize}px`, color: pattern.text }}
                className="w-full p-2.5 bg-transparent resize-none overflow-hidden outline-none leading-snug placeholder:opacity-50"
              />

              {/* Right-edge Width Resize Handle */}
              <div
                onPointerDown={(e) => handleStickyResizeStart(e, sticky)}
                onPointerMove={handleStickyResizeMove}
                onPointerUp={handleStickyResizeEnd}
                onPointerCancel={handleStickyResizeEnd}
                title="Kéo để thay đổi chiều rộng"
                className="absolute top-7 right-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-black/15 transition-colors"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
