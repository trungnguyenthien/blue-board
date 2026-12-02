import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, rgb } from 'pdf-lib';
import {
  FileUp,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Download,
  Undo2,
} from 'lucide-react';
import { useBoardStore, type NormalizedStroke } from '../../store/useBoardStore';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) / 255;
  const g = parseInt(clean.substring(2, 4), 16) / 255;
  const b = parseInt(clean.substring(4, 6), 16) / 255;
  return rgb(isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b);
}

export const PdfPanel: React.FC = () => {
  const {
    tool,
    color,
    strokeWidth,
    pdfBytes,
    pdfFileName: fileName,
    pdfPageNum: pageNum,
    pdfScale: scale,
    pdfAnnotations: annotations,
    setPdfDocumentData,
    setPdfPageNum: setPageNum,
    setPdfScale: setScale,
    setPdfAnnotations: setAnnotations,
  } = useBoardStore();

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [pageSize, setPageSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef<NormalizedStroke | null>(null);

  // Load PDF document whenever pdfBytes changes (e.g. session restore or switch)
  useEffect(() => {
    let cancelled = false;
    if (!pdfBytes) {
      setPdfDoc(null);
      setNumPages(0);
      return;
    }
    pdfjsLib
      .getDocument({ data: pdfBytes.slice(0) })
      .promise.then((doc) => {
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      })
      .catch(() => {
        if (!cancelled) {
          setPdfDoc(null);
          setNumPages(0);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [pdfBytes]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    setPdfDocumentData(file.name, buffer);
  };

  // Render current PDF page
  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;

    const renderPage = async () => {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      if (cancelled) return;

      const canvas = pdfCanvasRef.current;
      const drawCanvas = drawCanvasRef.current;
      if (!canvas || !drawCanvas) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      drawCanvas.width = viewport.width;
      drawCanvas.height = viewport.height;
      setPageSize({ width: viewport.width, height: viewport.height });

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    };

    renderPage();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNum, scale]);

  // Redraw annotations whenever pageSize or annotations change
  useEffect(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas || pageSize.width === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pageStrokes = annotations[pageNum] || [];

    for (const s of pageStrokes) {
      if (s.points.length < 2) continue;
      ctx.save();
      ctx.beginPath();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = s.color;
      const scaledWidth = (s.width / 800) * pageSize.width;
      ctx.lineWidth = s.isHighlighter ? scaledWidth * 3 : scaledWidth;
      ctx.globalAlpha = s.isHighlighter ? 0.35 : 1;

      ctx.moveTo(s.points[0].x * pageSize.width, s.points[0].y * pageSize.height);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * pageSize.width, s.points[i].y * pageSize.height);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [annotations, pageNum, pageSize]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'select' || !pdfDoc) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);

    if (tool === 'eraser') {
      setAnnotations((prev) => {
        const list = prev[pageNum] || [];
        return {
          ...prev,
          [pageNum]: list.filter(
            (s) => !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.025)
          ),
        };
      });
      isDrawingRef.current = true;
      return;
    }

    isDrawingRef.current = true;
    const newStroke: NormalizedStroke = {
      points: [pt],
      color,
      width: strokeWidth,
      isHighlighter: tool === 'highlighter',
    };
    currentStrokeRef.current = newStroke;
    setAnnotations((prev) => ({
      ...prev,
      [pageNum]: [...(prev[pageNum] || []), newStroke],
    }));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const pt = getNormPoint(e);

    if (tool === 'eraser') {
      setAnnotations((prev) => {
        const list = prev[pageNum] || [];
        return {
          ...prev,
          [pageNum]: list.filter(
            (s) => !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.025)
          ),
        };
      });
      return;
    }

    if (!currentStrokeRef.current) return;
    currentStrokeRef.current.points.push(pt);
    setAnnotations((prev) => {
      const list = prev[pageNum] || [];
      return {
        ...prev,
        [pageNum]: [...list.slice(0, -1), { ...currentStrokeRef.current! }],
      };
    });
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    currentStrokeRef.current = null;
  };

  const handleUndo = () => {
    setAnnotations((prev) => {
      const list = prev[pageNum] || [];
      if (list.length === 0) return prev;
      return { ...prev, [pageNum]: list.slice(0, -1) };
    });
  };

  const handleExportPdf = async () => {
    if (!pdfBytes) return;
    const outDoc = await PDFDocument.load(pdfBytes);
    const pages = outDoc.getPages();

    for (const [pStr, strokes] of Object.entries(annotations)) {
      const pIdx = Number(pStr) - 1;
      const page = pages[pIdx];
      if (!page) continue;
      const { width, height } = page.getSize();

      for (const s of strokes) {
        if (s.points.length < 2) continue;
        const c = hexToRgb(s.color);
        const thickness = (s.width / 800) * width * (s.isHighlighter ? 3 : 1);
        const opacity = s.isHighlighter ? 0.35 : 1;

        for (let i = 1; i < s.points.length; i++) {
          const p1 = s.points[i - 1];
          const p2 = s.points[i];
          page.drawLine({
            start: { x: p1.x * width, y: height - p1.y * height },
            end: { x: p2.x * width, y: height - p2.y * height },
            thickness,
            color: c,
            opacity,
          });
        }
      }
    }

    const saved = await outDoc.save();
    const blob = new Blob([new Uint8Array(saved)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `annotated-${fileName}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full w-full flex flex-col bg-slate-200">
      {/* Sub-toolbar */}
      <div className="h-9 px-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs shrink-0">
        <label
          title="Mở file PDF"
          className="p-1.5 rounded-md bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
        >
          <FileUp className="w-3.5 h-3.5" />
          <input
            type="file"
            accept="application/pdf"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {pdfDoc && (
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                disabled={pageNum <= 1}
                className="p-1 rounded hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-medium text-slate-700">
                {pageNum} / {numPages}
              </span>
              <button
                onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
                disabled={pageNum >= numPages}
                className="p-1 rounded hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
              <button
                onClick={() => setScale((s) => Math.max(0.5, s - 0.2))}
                className="p-1 rounded hover:bg-slate-200 cursor-pointer"
                title="Thu nhỏ"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="w-10 text-center text-slate-600">
                {Math.round(scale * 100)}%
              </span>
              <button
                onClick={() => setScale((s) => Math.min(3, s + 0.2))}
                className="p-1 rounded hover:bg-slate-200 cursor-pointer"
                title="Phóng to"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={handleUndo}
              disabled={(annotations[pageNum]?.length || 0) === 0}
              className="p-1 rounded hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
              title="Hoàn tác nét vẽ trên trang này"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleExportPdf}
              className="p-1.5 rounded-md bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
              title="Xuất PDF kèm nét vẽ"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* PDF Viewport */}
      <div className="flex-1 overflow-auto flex justify-center p-4">
        {!pdfDoc ? (
          <div className="self-center text-center text-slate-500 max-w-xs">
            <FileUp className="w-10 h-10 mx-auto mb-2 text-slate-400" />
            <p className="text-sm font-medium text-slate-700">
              Chưa có tài liệu PDF nào được mở
            </p>
            <p className="text-xs mt-1">
              Nhấn nút <strong>Mở PDF</strong> ở góc trên bên trái để tải giáo trình hoặc đề bài từ máy tính.
            </p>
          </div>
        ) : (
          <div className="relative shadow-lg bg-white h-fit">
            <canvas ref={pdfCanvasRef} className="block" />
            <canvas
              ref={drawCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`absolute inset-0 touch-none ${
                tool === 'select' ? 'pointer-events-none' : 'cursor-crosshair'
              }`}
            />
          </div>
        )}
      </div>
    </div>
  );
};
