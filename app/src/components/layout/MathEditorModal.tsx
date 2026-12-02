import React, { useEffect, useState } from 'react';
import katex from 'katex';
import { Sigma, X } from 'lucide-react';
import { useBoardStore } from '../../store/useBoardStore';

export const MathEditorModal: React.FC = () => {
  const {
    mathModalOpen,
    pendingMathLatex,
    setMathModalOpen,
    setPendingMathLatex,
  } = useBoardStore();

  const [mathInput, setMathInput] = useState('\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);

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

  return (
    <>
      {/* Centered Full-Screen Modal */}
      {mathModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 p-4 space-y-3">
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
