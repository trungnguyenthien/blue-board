import React, { useCallback, useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { Loader2, Sigma, Sparkles, Trash2, Undo2, X } from 'lucide-react';
import { useBoardStore } from '../../store/useBoardStore';
import { recognizeHandwrittenMath } from '../../utils/mathOcr';

interface Point {
  x: number;
  y: number;
}

const CANVAS_WIDTH = 560;
const CANVAS_HEIGHT = 180;

export const MathEditorModal: React.FC = () => {
  const {
    mathModalOpen,
    pendingMathLatex,
    setMathModalOpen,
    setPendingMathLatex,
  } = useBoardStore();

  const [mathInput, setMathInput] = useState('\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);

  // Handwriting canvas state
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef<Point[]>([]);

  useEffect(() => {
    if (!pendingMathLatex) {
      setCursorPos(null);
      return;
    }

    const onMove = (e: PointerEvent) => {
      setCursorPos({ x: e.clientX, y: e.clientY });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingMathLatex(null);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [pendingMathLatex, setPendingMathLatex]);

  const redrawCanvas = useCallback((strokeList: Point[][], activeStroke?: Point[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Solid white background for high-contrast OCR export
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const drawStroke = (pts: Point[]) => {
      if (pts.length === 0) return;
      ctx.beginPath();
      ctx.strokeStyle = '#0f172a';
      ctx.fillStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (pts.length === 1) {
        ctx.arc(pts[0].x, pts[0].y, 1.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    };

    for (const s of strokeList) {
      drawStroke(s);
    }
    if (activeStroke && activeStroke.length > 0) {
      drawStroke(activeStroke);
    }
  }, []);

  useEffect(() => {
    if (mathModalOpen) {
      redrawCanvas(strokes);
    }
  }, [mathModalOpen, strokes, redrawCanvas]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isRecognizing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    currentStrokeRef.current = [pt];
    setOcrError(null);
    redrawCanvas(strokes, currentStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const pt = getCanvasPoint(e);
    currentStrokeRef.current.push(pt);
    redrawCanvas(strokes, currentStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (currentStrokeRef.current.length > 0) {
      const finished = [...currentStrokeRef.current];
      currentStrokeRef.current = [];
      setStrokes((prev) => [...prev, finished]);
    }
  };

  const handleUndo = () => {
    setOcrError(null);
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setOcrError(null);
    currentStrokeRef.current = [];
    setStrokes([]);
  };

  const handleRecognize = async () => {
    const canvas = canvasRef.current;
    if (!canvas || strokes.length === 0 || isRecognizing) return;

    setIsRecognizing(true);
    setOcrError(null);
    try {
      redrawCanvas(strokes);
      const dataUrl = canvas.toDataURL('image/png');
      const latex = await recognizeHandwrittenMath(dataUrl);
      setMathInput(latex);
    } catch (err) {
      setOcrError(
        err instanceof Error ? err.message : 'Có lỗi xảy ra khi nhận diện công thức.'
      );
    } finally {
      setIsRecognizing(false);
    }
  };

  return (
    <>
      {/* Centered Full-Screen Modal */}
      {mathModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold flex items-center gap-1.5">
                <Sigma className="w-4 h-4 text-indigo-600" />
                <span>Công thức Toán học (LaTeX)</span>
              </span>
              <button
                onClick={() => setMathModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Handwritten Math OCR Canvas */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">
                  Vẽ tay công thức để AI chuyển sang LaTeX
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={handleUndo}
                    disabled={strokes.length === 0 || isRecognizing}
                    title="Hoàn tác nét vẽ"
                    className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={handleClear}
                    disabled={strokes.length === 0 || isRecognizing}
                    title="Xóa toàn bộ"
                    className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={handleRecognize}
                    disabled={strokes.length === 0 || isRecognizing}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
                  >
                    {isRecognizing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{isRecognizing ? 'Đang nhận diện...' : 'Nhận diện AI'}</span>
                  </button>
                </div>
              </div>

              <canvas
                ref={canvasRef}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full h-[160px] rounded-lg border border-slate-300 bg-white touch-none cursor-crosshair block"
              />

              {ocrError && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-md px-2.5 py-1.5">
                  {ocrError}
                </p>
              )}
            </div>

            {/* Quick Snippets */}
            <div className="flex flex-wrap gap-1 text-xs">
              {[
                { label: 'a/b', tex: '\\frac{a}{b}' },
                { label: '√x', tex: '\\sqrt{x}' },
                { label: 'xⁿ', tex: 'x^{n}' },
                { label: '∫', tex: '\\int_{a}^{b} f(x)\\,dx' },
                { label: '∑', tex: '\\sum_{i=1}^{n} x_i' },
                { label: 'lim', tex: '\\lim_{x \\to \\infty}' },
                { label: 'π', tex: '\\pi' },
              ].map((snip) => (
                <button
                  key={snip.label}
                  onClick={() => setMathInput((v) => `${v} ${snip.tex}`.trim())}
                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-medium cursor-pointer"
                >
                  {snip.label}
                </button>
              ))}
            </div>

            <textarea
              value={mathInput}
              onChange={(e) => setMathInput(e.target.value)}
              rows={3}
              className="w-full p-2 text-xs font-mono border border-slate-300 rounded-lg outline-none focus:border-indigo-500"
              placeholder="Nhập mã LaTeX..."
            />

            {/* Live Preview */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 min-h-[56px] flex items-center justify-center overflow-x-auto">
              <div
                dangerouslySetInnerHTML={{
                  __html: katex.renderToString(mathInput || '...', {
                    throwOnError: false,
                    displayMode: true,
                  }),
                }}
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setMathModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={() => {
                  if (!mathInput.trim()) return;
                  setPendingMathLatex(mathInput);
                  setMathModalOpen(false);
                }}
                className="px-3 py-1.5 text-xs rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 font-medium cursor-pointer"
              >
                Chèn vào bảng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Cursor Preview while placing */}
      {pendingMathLatex && cursorPos && (
        <div
          style={{
            left: cursorPos.x + 12,
            top: cursorPos.y + 12,
          }}
          className="fixed z-50 pointer-events-none px-2.5 py-1 rounded-lg bg-indigo-600/90 text-white shadow-lg border border-indigo-400 text-sm"
        >
          <div
            dangerouslySetInnerHTML={{
              __html: katex.renderToString(pendingMathLatex, {
                throwOnError: false,
                displayMode: false,
              }),
            }}
          />
        </div>
      )}
    </>
  );
};
