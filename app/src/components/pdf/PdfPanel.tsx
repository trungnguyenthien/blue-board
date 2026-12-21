import React, { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import { renderLatexToCanvas } from '../../utils/mathRender';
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
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useBoardStore, type NormalizedStroke } from '../../store/useBoardStore';
import { useTouchViewportGestures } from '../../hooks/useTouchViewportGestures';
import { useIsTouchDevice } from '../../utils/device';
import { recognizeClosedShape, snapLineEndpoint } from '../../utils/shapeRecognition';
import { getColoredToolCursor } from '../../utils/cursors';
import { hitTestPolygon, hitTestStrokes, isClosedPolygon } from '../../utils/strokeHitTest';
import { drawShape3DOnCanvas, getShape3DGeometry, getStrokeBounds } from '../../utils/shapes3d';
import { generateWavePoints } from '../../utils/waveGenerator';
import { drawAxisOnCanvas, getAxisGeometry } from '../../utils/axes';
import {
  DEFAULT_LINE_STYLE,
  drawPhysicsShapeOnCanvas,
  drawPhysicsShapeOnPdf,
  drawStyledStrokeOnCanvas,
  drawStyledStrokeOnPdf,
  getPhysicsInteractionMode,
  hasCustomLineStyle,
} from '../../utils/physicsShapes';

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
    shapeRecognition,
    pencilOnlyMode,
    activeShape3D,
    activeShape3DView,
    waveType,
    waveCycles,
    activeAxisConfig,
    lineStyle,
    activePhysicsConfig,
    pdfBytes,
    pdfFileName: fileName,
    pdfPageNum: pageNum,
    pdfScale: scale,
    pdfAnnotations: annotations,
    setPdfDocumentData,
    setPdfPageNum: setPageNum,
    setPdfScale: setScale,
    setPdfAnnotations: setAnnotations,
    pendingMathLatex,
    setPendingMathLatex,
  } = useBoardStore();

  const [pdfMathItems, setPdfMathItems] = useState<
    Record<
      number,
      { id: string; x: number; y: number; latex: string; fontSize: number; color?: string }[]
    >
  >({});
  const pdfMathDragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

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
  const shape3DStartRef = useRef<{ x: number; y: number } | null>(null);
  const angleDraftRef = useRef<
    | { step: 'dragRay1'; vertex: { x: number; y: number } }
    | { step: 'waitingRay2'; vertex: { x: number; y: number }; ray1: { x: number; y: number } }
    | null
  >(null);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [marqueeBox, setMarqueeBox] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [hoveredStrokeIdx, setHoveredStrokeIdx] = useState<number | null>(null);
  const [blinkOn, setBlinkOn] = useState(true);
  const [shiftHeld, setShiftHeld] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const panRef = useRef<{ startX: number; startY: number; scrollLeft: number; scrollTop: number } | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const pageContextRef = useRef({ annotations, pageNum, pageSize });
  useEffect(() => {
    pageContextRef.current = { annotations, pageNum, pageSize };
  }, [annotations, pageNum, pageSize]);
  const strokeTransformRef = useRef<{
    mode: 'move' | 'resize';
    indices: number[];
    startX: number;
    startY: number;
    origStrokes: Record<number, { x: number; y: number }[]>;
    origBox: { minX: number; minY: number; width: number; height: number };
  } | null>(null);

  const isEraserMode = tool === 'eraser';
  const isHandPan = spaceHeld || tool === 'hand';
  const isTouchDevice = useIsTouchDevice();
  const lastPenActiveAtRef = useRef<number>(0);

  useTouchViewportGestures({
    containerRef: viewportRef,
    scale,
    minScale: 0.5,
    maxScale: 3,
    throttleScaleMs: 120,
    onScaleChange: setScale,
    onUndo: () => {
      setAnnotations((prev) => ({
        ...prev,
        [pageNum]: (prev[pageNum] || []).slice(0, -1),
      }));
    },
    onTwoFingerStart: () => {
      if (isDrawingRef.current) {
        isDrawingRef.current = false;
        currentStrokeRef.current = null;
        shape3DStartRef.current = null;
        angleDraftRef.current = null;
        setAnnotations((prev) => ({
          ...prev,
          [pageNum]: (prev[pageNum] || []).slice(0, -1),
        }));
      }
      setMarqueeBox(null);
      strokeTransformRef.current = null;
    },
  });

  const selectionBounds = React.useMemo(() => {
    if (selectedIndices.length === 0 || pageSize.width <= 0 || pageSize.height <= 0) {
      return null;
    }
    const list = annotations[pageNum] || [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const i of selectedIndices) {
      const s = list[i];
      if (!s) continue;
      for (const p of s.points) {
        const px = p.x * pageSize.width;
        const py = p.y * pageSize.height;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
    }
    if (minX === Infinity) return null;
    return { minX, maxX, minY, maxY };
  }, [selectedIndices, annotations, pageNum, pageSize]);
  const activeHoveredIdx = shiftHeld || isEraserMode ? hoveredStrokeIdx : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const nextShift = e.shiftKey;
      setShiftHeld(nextShift);
      if (e.type === 'keydown' && e.key === 'Escape' && angleDraftRef.current) {
        e.preventDefault();
        setAnnotations((prev) => {
          const list = prev[pageNum] || [];
          return { ...prev, [pageNum]: list.slice(0, -1) };
        });
        angleDraftRef.current = null;
        currentStrokeRef.current = null;
        isDrawingRef.current = false;
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && selectedIndices.length > 0) {
          e.preventDefault();
          const delSet = new Set(selectedIndices);
          setAnnotations((prev) => ({
            ...prev,
            [pageNum]: (prev[pageNum] || []).filter((_, i) => !delSet.has(i)),
          }));
          setSelectedIndices([]);
          return;
        }
      }
      if (e.code === 'Space') {
        if (e.type === 'keydown') {
          const tag = (document.activeElement as HTMLElement | null)?.tagName;
          if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
            e.preventDefault();
            setSpaceHeld(true);
          }
        } else {
          setSpaceHeld(false);
          setIsPanning(false);
          panRef.current = null;
        }
      }
      if (!nextShift && !isEraserMode) {
        setHoveredStrokeIdx(null);
        setBlinkOn(true);
      } else if (lastPointerRef.current) {
        const { annotations: anns, pageNum: pNum, pageSize: pSize } = pageContextRef.current;
        if (pSize.width > 0 && pSize.height > 0) {
          const list = anns[pNum] || [];
          const pixelStrokes = list.map((s) =>
            s.points.map((p) => ({ x: p.x * pSize.width, y: p.y * pSize.height }))
          );
          const hit = hitTestStrokes(
            pixelStrokes,
            {
              x: lastPointerRef.current.x * pSize.width,
              y: lastPointerRef.current.y * pSize.height,
            },
            16
          );
          setHoveredStrokeIdx(hit === -1 ? null : hit);
        }
      }
    };
    const onBlur = () => {
      setShiftHeld(false);
      setHoveredStrokeIdx(null);
      setBlinkOn(true);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [selectedIndices, pageNum, setAnnotations]);

  // Continuous blinking while hovering a line or polygon in Shift / Ctrl mode
  useEffect(() => {
    if (activeHoveredIdx === null) return;
    const timer = window.setInterval(() => {
      setBlinkOn((prev) => !prev);
    }, 220);
    return () => window.clearInterval(timer);
  }, [activeHoveredIdx]);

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

    for (let idx = 0; idx < pageStrokes.length; idx++) {
      const s = pageStrokes[idx];
      if (s.points.length < 2) continue;
      const pixelPts = s.points.map((p) => ({
        x: p.x * pageSize.width,
        y: p.y * pageSize.height,
      }));
      const isHoveredBlinking = activeHoveredIdx === idx;
      const scaledWidth = (s.width / 800) * pageSize.width;
      const baseWidth = s.isHighlighter ? scaledWidth * 3 : scaledWidth;
      const baseAlpha = s.isHighlighter ? 0.35 : 1;

      const thinObjectWidth = (2 / 800) * pageSize.width;
      if (s.shape3D) {
        drawShape3DOnCanvas(ctx, s.shape3D, getStrokeBounds(pixelPts), {
          color: s.color,
          width: thinObjectWidth,
          view: s.shape3DView,
          alpha: baseAlpha,
          fillColor: s.fillColor,
          isHoveredBlinking,
          blinkOn,
          isEraserMode,
        });
        continue;
      }

      if (s.axisConfig) {
        drawAxisOnCanvas(ctx, s.axisConfig, getStrokeBounds(pixelPts), {
          color: s.color,
          width: thinObjectWidth,
          alpha: baseAlpha,
          isHoveredBlinking,
          blinkOn,
          isEraserMode,
        });
        continue;
      }

      if (s.physicsShape) {
        drawPhysicsShapeOnCanvas(ctx, s.physicsShape, pixelPts, {
          color: s.color,
          width: thinObjectWidth,
          alpha: baseAlpha,
          isHoveredBlinking,
          blinkOn,
          isEraserMode,
        });
        continue;
      }

      const isClosed = isClosedPolygon(pixelPts);

      if (hasCustomLineStyle(s.lineStyle)) {
        drawStyledStrokeOnCanvas(ctx, pixelPts, {
          color: s.color,
          width: baseWidth,
          alpha: baseAlpha,
          lineStyle: s.lineStyle!,
          fillColor: s.fillColor,
          isClosed,
          isHoveredBlinking,
          blinkOn,
          isEraserMode,
        });
        continue;
      }

      ctx.save();
      ctx.beginPath();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.moveTo(pixelPts[0].x, pixelPts[0].y);
      for (let i = 1; i < pixelPts.length; i++) {
        ctx.lineTo(pixelPts[i].x, pixelPts[i].y);
      }
      if (isClosed) {
        ctx.closePath();
      }

      // Tô màu nền polygon nếu đã fill
      if (s.fillColor && isClosed) {
        ctx.fillStyle = s.fillColor;
        ctx.globalAlpha = isHoveredBlinking && !blinkOn ? 0.08 : 0.35;
        ctx.fill();
      }

      if (isHoveredBlinking) {
        const flashColor = isEraserMode ? '#ef4444' : '#2563eb';
        if (blinkOn) {
          if (isClosed) {
            ctx.fillStyle = isEraserMode
              ? 'rgba(239, 68, 68, 0.18)'
              : 'rgba(37, 99, 235, 0.16)';
            ctx.globalAlpha = 1;
            ctx.fill();
          }
          ctx.shadowColor = flashColor;
          ctx.shadowBlur = 12;
          ctx.strokeStyle = flashColor;
          ctx.lineWidth = baseWidth + 3;
          ctx.globalAlpha = 1;
          ctx.stroke();
        } else {
          ctx.strokeStyle = s.color;
          ctx.lineWidth = baseWidth;
          ctx.globalAlpha = 0.15;
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = baseWidth;
        ctx.globalAlpha = baseAlpha;
        ctx.stroke();
      }
      ctx.restore();
    }

    if (shiftHeld) {
      let gMinX = Infinity, gMaxX = -Infinity, gMinY = Infinity, gMaxY = -Infinity;
      for (let idx = 0; idx < pageStrokes.length; idx++) {
        const pts = pageStrokes[idx].points;
        if (pts.length === 0) continue;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pts) {
          const px = p.x * pageSize.width;
          const py = p.y * pageSize.height;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        const isSelected = selectedIndices.includes(idx);

        if (isSelected) {
          if (minX < gMinX) gMinX = minX;
          if (maxX > gMaxX) gMaxX = maxX;
          if (minY < gMinY) gMinY = minY;
          if (maxY > gMaxY) gMaxY = maxY;
        }

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, isSelected ? 7 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? '#2563eb' : '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#2563eb';
        ctx.stroke();
        ctx.restore();
      }

      if (selectedIndices.length > 0 && gMinX !== Infinity) {
        ctx.save();
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(gMinX - 6, gMinY - 6, gMaxX - gMinX + 12, gMaxY - gMinY + 12);
        ctx.setLineDash([]);
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(gMaxX + 2, gMaxY + 2, 10, 10);
        ctx.restore();
      }

      if (marqueeBox) {
        const mx = Math.min(marqueeBox.x1, marqueeBox.x2) * pageSize.width;
        const my = Math.min(marqueeBox.y1, marqueeBox.y2) * pageSize.height;
        const mw = Math.abs(marqueeBox.x2 - marqueeBox.x1) * pageSize.width;
        const mh = Math.abs(marqueeBox.y2 - marqueeBox.y1) * pageSize.height;
        ctx.save();
        ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';
        ctx.fillRect(mx, my, mw, mh);
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(mx, my, mw, mh);
        ctx.restore();
      }
    }

    if (isEraserMode) {
      for (let idx = 0; idx < pageStrokes.length; idx++) {
        const pts = pageStrokes[idx].points;
        if (pts.length === 0) continue;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pts) {
          const px = p.x * pageSize.width;
          const py = p.y * pageSize.height;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#dc2626';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx - 3.5, cy - 3.5);
        ctx.lineTo(cx + 3.5, cy + 3.5);
        ctx.moveTo(cx + 3.5, cy - 3.5);
        ctx.lineTo(cx - 3.5, cy + 3.5);
        ctx.stroke();
        ctx.restore();
      }
    }
  }, [annotations, pageNum, pageSize, shiftHeld, isEraserMode, selectedIndices, marqueeBox, activeHoveredIdx, blinkOn]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pdfDoc) return;
    if (e.pointerType === 'pen') {
      lastPenActiveAtRef.current = Date.now();
    } else if (
      e.pointerType === 'touch' &&
      (pencilOnlyMode || Date.now() - lastPenActiveAtRef.current < 350)
    ) {
      // Palm rejection / Pencil-only mode: let touch bubble to viewport pan handler
      return;
    }
    const pt = getNormPoint(e);
    if (pendingMathLatex) {
      setPdfMathItems((prev) => ({
        ...prev,
        [pageNum]: [
          ...(prev[pageNum] || []),
          {
            id: `pdf-math-${Date.now()}`,
            x: pt.x,
            y: pt.y,
            latex: pendingMathLatex,
            fontSize: 18,
          },
        ],
      }));
      setPendingMathLatex(null);
      return;
    }
    
    if (e.shiftKey || (tool === 'select' && e.pointerType !== 'mouse' && !pencilOnlyMode)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const list = annotations[pageNum] || [];
      const getGroupBox = (indices: number[]) => {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const i of indices) {
          const s = list[i];
          if (!s) continue;
          for (const p of s.points) {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
          }
        }
        return { minX, maxX, minY, maxY };
      };

      if (selectedIndices.length > 0) {
        const { minX, maxX, minY, maxY } = getGroupBox(selectedIndices);
        if (Math.abs(pt.x - maxX) < 0.03 && Math.abs(pt.y - maxY) < 0.03) {
          const origStrokes: Record<number, { x: number; y: number }[]> = {};
          for (const i of selectedIndices) {
            if (list[i]) origStrokes[i] = list[i].points.map((p) => ({ ...p }));
          }
          strokeTransformRef.current = {
            mode: 'resize',
            indices: selectedIndices,
            startX: pt.x,
            startY: pt.y,
            origStrokes,
            origBox: { minX, minY, width: Math.max(0.02, maxX - minX), height: Math.max(0.02, maxY - minY) },
          };
          return;
        }
      }

      const pixelStrokes = list.map((s) =>
        s.points.map((p) => ({ x: p.x * pageSize.width, y: p.y * pageSize.height }))
      );
      const hitIdx = hitTestStrokes(
        pixelStrokes,
        { x: pt.x * pageSize.width, y: pt.y * pageSize.height },
        16
      );
      if (hitIdx !== -1) {
        const nextSelected = selectedIndices.includes(hitIdx)
          ? selectedIndices
          : [...selectedIndices, hitIdx];
        setSelectedIndices(nextSelected);
        const { minX, maxX, minY, maxY } = getGroupBox(nextSelected);
        const origStrokes: Record<number, { x: number; y: number }[]> = {};
        for (const i of nextSelected) {
          if (list[i]) origStrokes[i] = list[i].points.map((p) => ({ ...p }));
        }
        strokeTransformRef.current = {
          mode: 'move',
          indices: nextSelected,
          startX: pt.x,
          startY: pt.y,
          origStrokes,
          origBox: { minX, minY, width: Math.max(0.02, maxX - minX), height: Math.max(0.02, maxY - minY) },
        };
      } else {
        setMarqueeBox({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      }
      return;
    }

    if (isEraserMode) {
      const list = annotations[pageNum] || [];
      const pixelStrokes = list.map((s) =>
        s.points.map((p) => ({ x: p.x * pageSize.width, y: p.y * pageSize.height }))
      );
      const hitIdx = hitTestStrokes(
        pixelStrokes,
        { x: pt.x * pageSize.width, y: pt.y * pageSize.height },
        16
      );
      if (hitIdx !== -1) {
        setAnnotations((prev) => ({
          ...prev,
          [pageNum]: (prev[pageNum] || []).filter((_, i) => i !== hitIdx),
        }));
        setHoveredStrokeIdx(null);
        setSelectedIndices((prev) => prev.filter((i) => i !== hitIdx));
      }
      return;
    }

    const effectiveTool =
      pencilOnlyMode && e.pointerType === 'pen' && (tool === 'select' || tool === 'hand')
        ? 'pen'
        : tool;

    if (effectiveTool === 'select' || effectiveTool === 'hand') return;

    if (effectiveTool === 'fill') {
      if (pageSize.width > 0 && pageSize.height > 0) {
        const list = annotations[pageNum] || [];
        const pixelStrokes = list.map((s) =>
          s.points.map((p) => ({ x: p.x * pageSize.width, y: p.y * pageSize.height }))
        );
        const hitIdx = hitTestPolygon(
          pixelStrokes,
          { x: pt.x * pageSize.width, y: pt.y * pageSize.height },
          12
        );
        if (hitIdx !== -1) {
          setAnnotations((prev) => ({
            ...prev,
            [pageNum]: (prev[pageNum] || []).map((s, i) =>
              i === hitIdx
                ? { ...s, fillColor: s.fillColor === color ? undefined : color }
                : s
            ),
          }));
        }
      }
      return;
    }

    if (tool === 'physics' && angleDraftRef.current?.step === 'waitingRay2' && currentStrokeRef.current) {
      const draft = angleDraftRef.current;
      const finalPts = [draft.vertex, draft.ray1, snapLineEndpoint(draft.vertex, pt, e.altKey)];
      const finalized = { ...currentStrokeRef.current, points: finalPts };
      setAnnotations((prev) => {
        const list = prev[pageNum] || [];
        return { ...prev, [pageNum]: [...list.slice(0, -1), finalized] };
      });
      angleDraftRef.current = null;
      currentStrokeRef.current = null;
      isDrawingRef.current = false;
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    isDrawingRef.current = true;
    if (tool === 'physics') {
      const mode = getPhysicsInteractionMode(activePhysicsConfig);
      if (mode === '3point') {
        angleDraftRef.current = { step: 'dragRay1', vertex: pt };
        const newStroke: NormalizedStroke = {
          points: [pt, pt],
          color,
          width: strokeWidth,
          isHighlighter: false,
          physicsShape: { ...activePhysicsConfig },
        };
        currentStrokeRef.current = newStroke;
        setAnnotations((prev) => ({
          ...prev,
          [pageNum]: [...(prev[pageNum] || []), newStroke],
        }));
        return;
      }
      shape3DStartRef.current = pt;
      const newStroke: NormalizedStroke = {
        points: mode === '2point' ? [pt, pt] : [pt, pt, pt, pt, pt],
        color,
        width: strokeWidth,
        isHighlighter: false,
        physicsShape: { ...activePhysicsConfig },
      };
      currentStrokeRef.current = newStroke;
      setAnnotations((prev) => ({
        ...prev,
        [pageNum]: [...(prev[pageNum] || []), newStroke],
      }));
      return;
    }

    if (tool === 'shape3d') {
      shape3DStartRef.current = pt;
      const newStroke: NormalizedStroke = {
        points: [pt, pt, pt, pt, pt],
        color,
        width: strokeWidth,
        isHighlighter: false,
        shape3D: activeShape3D,
        shape3DView: activeShape3DView,
      };
      currentStrokeRef.current = newStroke;
      setAnnotations((prev) => ({
        ...prev,
        [pageNum]: [...(prev[pageNum] || []), newStroke],
      }));
      return;
    }

    if (tool === 'wave') {
      shape3DStartRef.current = pt;
      const newStroke: NormalizedStroke =
        waveType === 'standing'
          ? {
              points: [pt, pt, pt, pt, pt],
              color,
              width: strokeWidth,
              isHighlighter: false,
              physicsShape: { ...activePhysicsConfig, kind: 'standing_wave' },
            }
          : {
              points: [pt, pt],
              color,
              width: 2,
              isHighlighter: false,
            };
      currentStrokeRef.current = newStroke;
      setAnnotations((prev) => ({
        ...prev,
        [pageNum]: [...(prev[pageNum] || []), newStroke],
      }));
      return;
    }

    if (tool === 'axis') {
      shape3DStartRef.current = pt;
      const newStroke: NormalizedStroke = {
        points: [pt, pt, pt, pt, pt],
        color,
        width: strokeWidth,
        isHighlighter: false,
        axisConfig: { ...activeAxisConfig },
      };
      currentStrokeRef.current = newStroke;
      setAnnotations((prev) => ({
        ...prev,
        [pageNum]: [...(prev[pageNum] || []), newStroke],
      }));
      return;
    }

    const newStroke: NormalizedStroke = {
      points: [pt],
      color,
      width: strokeWidth,
      isHighlighter: effectiveTool === 'highlighter',
      lineStyle:
        effectiveTool === 'line'
          ? hasCustomLineStyle(lineStyle)
            ? { ...lineStyle }
            : undefined
          : effectiveTool === 'pen' && (lineStyle.dash !== 'solid' || lineStyle.thin)
          ? { ...DEFAULT_LINE_STYLE, dash: lineStyle.dash, thin: lineStyle.thin }
          : undefined,
    };
    currentStrokeRef.current = newStroke;
    setAnnotations((prev) => ({
      ...prev,
      [pageNum]: [...(prev[pageNum] || []), newStroke],
    }));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormPoint(e);
    lastPointerRef.current = pt;

    if (marqueeBox) {
      setMarqueeBox((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
      return;
    }

    if (strokeTransformRef.current) {
      const { mode, indices, startX, startY, origStrokes, origBox } = strokeTransformRef.current;
      const dx = pt.x - startX;
      const dy = pt.y - startY;
      const idxSet = new Set(indices);
      setAnnotations((prev) => {
        const list = prev[pageNum] || [];
        return {
          ...prev,
          [pageNum]: list.map((s, i) => {
            if (!idxSet.has(i) || !origStrokes[i]) return s;
            const origPoints = origStrokes[i];
            if (mode === 'move') {
              return { ...s, points: origPoints.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
            } else {
              const sx = Math.max(0.2, (origBox.width + dx) / origBox.width);
              const sy = Math.max(0.2, (origBox.height + dy) / origBox.height);
              return {
                ...s,
                points: origPoints.map((p) => ({
                  x: origBox.minX + (p.x - origBox.minX) * sx,
                  y: origBox.minY + (p.y - origBox.minY) * sy,
                })),
              };
            }
          }),
        };
      });
      return;
    }

    if (angleDraftRef.current?.step === 'waitingRay2' && currentStrokeRef.current) {
      const draft = angleDraftRef.current;
      currentStrokeRef.current.points = [
        draft.vertex,
        draft.ray1,
        snapLineEndpoint(draft.vertex, pt, e.altKey),
      ];
      setAnnotations((prev) => {
        const list = prev[pageNum] || [];
        return { ...prev, [pageNum]: [...list.slice(0, -1), { ...currentStrokeRef.current! }] };
      });
      return;
    }

    if (!isDrawingRef.current) {
      if (
        (e.shiftKey || shiftHeld || isEraserMode) &&
        pageSize.width > 0 &&
        pageSize.height > 0
      ) {
        const list = annotations[pageNum] || [];
        const pixelStrokes = list.map((s) =>
          s.points.map((p) => ({ x: p.x * pageSize.width, y: p.y * pageSize.height }))
        );
        const hit = hitTestStrokes(
          pixelStrokes,
          { x: pt.x * pageSize.width, y: pt.y * pageSize.height },
          16
        );
        const nextHovered = hit === -1 ? null : hit;
        if (nextHovered !== hoveredStrokeIdx) {
          setHoveredStrokeIdx(nextHovered);
          setBlinkOn(true);
        }
      } else if (hoveredStrokeIdx !== null) {
        setHoveredStrokeIdx(null);
      }
      return;
    }
    
    if (isEraserMode) {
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
    if (tool === 'physics' && currentStrokeRef.current.physicsShape) {
      const mode = getPhysicsInteractionMode(currentStrokeRef.current.physicsShape);
      if (mode === '3point' && angleDraftRef.current?.step === 'dragRay1') {
        const v = angleDraftRef.current.vertex;
        currentStrokeRef.current.points = [v, snapLineEndpoint(v, pt, e.altKey)];
      } else if (mode === '2point' && shape3DStartRef.current) {
        const s = shape3DStartRef.current;
        currentStrokeRef.current.points = [s, snapLineEndpoint(s, pt, e.altKey)];
      } else if (shape3DStartRef.current) {
        const s = shape3DStartRef.current;
        let dx = pt.x - s.x;
        let dy = pt.y - s.y;
        if (e.altKey) {
          const m = Math.max(Math.abs(dx), Math.abs(dy));
          dx = (dx >= 0 ? 1 : -1) * m;
          dy = (dy >= 0 ? 1 : -1) * m;
        }
        const minX = Math.min(s.x, s.x + dx);
        const maxX = Math.max(s.x, s.x + dx);
        const minY = Math.min(s.y, s.y + dy);
        const maxY = Math.max(s.y, s.y + dy);
        currentStrokeRef.current.points = [
          { x: minX, y: minY },
          { x: maxX, y: minY },
          { x: maxX, y: maxY },
          { x: minX, y: maxY },
          { x: minX, y: minY },
        ];
      }
    } else if ((tool === 'shape3d' || tool === 'axis') && shape3DStartRef.current) {
      const s = shape3DStartRef.current;
      const minX = Math.min(s.x, pt.x);
      const maxX = Math.max(s.x, pt.x);
      const minY = Math.min(s.y, pt.y);
      const maxY = Math.max(s.y, pt.y);
      currentStrokeRef.current.points = [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY },
        { x: minX, y: minY },
      ];
    } else if (tool === 'wave' && shape3DStartRef.current) {
      const s = shape3DStartRef.current;
      const minX = Math.min(s.x, pt.x);
      const maxX = Math.max(s.x, pt.x);
      const minY = Math.min(s.y, pt.y);
      const maxY = Math.max(s.y, pt.y);
      if (waveType === 'standing') {
        currentStrokeRef.current.points = [
          { x: minX, y: minY },
          { x: maxX, y: minY },
          { x: maxX, y: maxY },
          { x: minX, y: maxY },
          { x: minX, y: minY },
        ];
      } else {
        currentStrokeRef.current.points = generateWavePoints(
          waveType,
          waveCycles,
          minX,
          minY,
          Math.max(0.005, maxX - minX),
          Math.max(0.005, maxY - minY)
        );
      }
    } else if (tool === 'line') {
      const start = currentStrokeRef.current.points[0];
      currentStrokeRef.current.points = [start, snapLineEndpoint(start, pt, e.altKey)];
    } else {
      currentStrokeRef.current.points.push(pt);
    }
    setAnnotations((prev) => {
      const list = prev[pageNum] || [];
      return {
        ...prev,
        [pageNum]: [...list.slice(0, -1), { ...currentStrokeRef.current! }],
      };
    });
  };

  const handlePointerUp = () => {
    if (marqueeBox) {
      const mx1 = Math.min(marqueeBox.x1, marqueeBox.x2);
      const mx2 = Math.max(marqueeBox.x1, marqueeBox.x2);
      const my1 = Math.min(marqueeBox.y1, marqueeBox.y2);
      const my2 = Math.max(marqueeBox.y1, marqueeBox.y2);
      if (mx2 - mx1 < 0.008 && my2 - my1 < 0.008) {
        setSelectedIndices([]);
      } else {
        const list = annotations[pageNum] || [];
        const picked: number[] = [];
        list.forEach((s, i) => {
          if (s.points.some((p) => p.x >= mx1 && p.x <= mx2 && p.y >= my1 && p.y <= my2)) {
            picked.push(i);
          }
        });
        setSelectedIndices(picked);
      }
      setMarqueeBox(null);
      return;
    }
    if (strokeTransformRef.current) {
      strokeTransformRef.current = null;
      return;
    }
    if (angleDraftRef.current?.step === 'dragRay1' && currentStrokeRef.current) {
      const pts = currentStrokeRef.current.points;
      const r1 = pts[1] || pts[0];
      const v = angleDraftRef.current.vertex;
      if (Math.hypot(r1.x - v.x, r1.y - v.y) >= 0.012) {
        angleDraftRef.current = { step: 'waitingRay2', vertex: v, ray1: r1 };
        isDrawingRef.current = false;
        return;
      }
      setAnnotations((prev) => {
        const list = prev[pageNum] || [];
        return { ...prev, [pageNum]: list.slice(0, -1) };
      });
      angleDraftRef.current = null;
      currentStrokeRef.current = null;
      isDrawingRef.current = false;
      return;
    }

    if (
      currentStrokeRef.current?.physicsShape?.kind === 'bfield' &&
      currentStrokeRef.current.physicsShape.bfieldMode === 'single'
    ) {
      const b = getStrokeBounds(currentStrokeRef.current.points);
      if (b.width < 0.015 && b.height < 0.015) {
        const cx = b.minX + b.width / 2;
        const cy = b.minY + b.height / 2;
        const half = 0.025;
        const expanded = {
          ...currentStrokeRef.current,
          points: [
            { x: cx - half, y: cy - half },
            { x: cx + half, y: cy - half },
            { x: cx + half, y: cy + half },
            { x: cx - half, y: cy + half },
            { x: cx - half, y: cy - half },
          ],
        };
        setAnnotations((prev) => {
          const list = prev[pageNum] || [];
          return { ...prev, [pageNum]: [...list.slice(0, -1), expanded] };
        });
      }
    }

    if (
      shapeRecognition &&
      isDrawingRef.current &&
      currentStrokeRef.current &&
      tool !== 'eraser' &&
      tool !== 'line' &&
      tool !== 'fill' &&
      tool !== 'shape3d' &&
      tool !== 'wave' &&
      tool !== 'axis' &&
      tool !== 'physics'
    ) {
      const snapped = recognizeClosedShape(currentStrokeRef.current.points);
      if (snapped) {
        const updated = { ...currentStrokeRef.current, points: snapped };
        setAnnotations((prev) => {
          const list = prev[pageNum] || [];
          return { ...prev, [pageNum]: [...list.slice(0, -1), updated] };
        });
      }
    }
    shape3DStartRef.current = null;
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

        if (s.shape3D) {
          const bounds = getStrokeBounds(
            s.points.map((p) => ({ x: p.x * width, y: p.y * height }))
          );
          if (bounds.width < 2 || bounds.height < 2) continue;
          const geo = getShape3DGeometry(
            s.shape3D,
            bounds.minX,
            bounds.minY,
            bounds.width,
            bounds.height,
            s.shape3DView
          );
          if (s.fillColor && geo.outline.length >= 3) {
            const svgPath =
              geo.outline
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
                .join(' ') + ' Z';
            page.drawSvgPath(svgPath, {
              x: 0,
              y: height,
              color: hexToRgb(s.fillColor),
              opacity: 0.25,
            });
          }
          const s3dThickness = Math.max(0.6, (2 / 800) * width);
          for (const path of geo.paths) {
            const pts = path.closed ? [...path.points, path.points[0]] : path.points;
            for (let i = 1; i < pts.length; i++) {
              const p1 = pts[i - 1];
              const p2 = pts[i];
              page.drawLine({
                start: { x: p1.x, y: height - p1.y },
                end: { x: p2.x, y: height - p2.y },
                thickness: path.thin ? Math.max(0.25, s3dThickness * 0.65) : s3dThickness,
                color: c,
                opacity: path.dashed ? opacity * 0.72 : path.thin ? opacity * 0.85 : opacity,
                dashArray: path.dashed ? [4, 4] : undefined,
              });
            }
          }
          if (geo.dots) {
            for (const d of geo.dots) {
              page.drawCircle({
                x: d.x,
                y: height - d.y,
                size: Math.max(1.2, s3dThickness * 1.4),
                color: c,
                opacity,
              });
            }
          }
          continue;
        }

        if (s.axisConfig) {
          const bounds = getStrokeBounds(
            s.points.map((p) => ({ x: p.x * width, y: p.y * height }))
          );
          if (bounds.width < 20 || bounds.height < 20) continue;
          const geo = getAxisGeometry(
            s.axisConfig,
            bounds.minX,
            bounds.minY,
            bounds.width,
            bounds.height
          );
          const safeText = (t: string) => t.replace(/π/g, 'pi').replace(/[^\x20-\x7E]/g, '');
          const axisThickness = Math.max(0.6, (2 / 800) * width);
          const fontSize = Math.max(7, Math.min(11, Math.min(bounds.width, bounds.height) * 0.05));
          const axisFontSize = Math.max(9, fontSize + 2);

          for (const ray of geo.rays) {
            if (ray.negEnd) {
              page.drawLine({
                start: { x: ray.start.x, y: height - ray.start.y },
                end: { x: ray.negEnd.x, y: height - ray.negEnd.y },
                thickness: axisThickness,
                color: c,
                opacity: opacity * 0.65,
                dashArray: [4, 4],
              });
            }
            page.drawLine({
              start: { x: ray.start.x, y: height - ray.start.y },
              end: { x: ray.end.x, y: height - ray.end.y },
              thickness: axisThickness,
              color: c,
              opacity,
            });
            page.drawLine({
              start: { x: ray.arrowLeft.x, y: height - ray.arrowLeft.y },
              end: { x: ray.end.x, y: height - ray.end.y },
              thickness: axisThickness,
              color: c,
              opacity,
            });
            page.drawLine({
              start: { x: ray.end.x, y: height - ray.end.y },
              end: { x: ray.arrowRight.x, y: height - ray.arrowRight.y },
              thickness: axisThickness,
              color: c,
              opacity,
            });
            for (const tick of ray.ticks) {
              page.drawLine({
                start: { x: tick.p1.x, y: height - tick.p1.y },
                end: { x: tick.p2.x, y: height - tick.p2.y },
                thickness: Math.max(0.35, axisThickness * 0.65),
                color: c,
                opacity,
              });
              const txt = safeText(tick.text);
              if (txt) {
                page.drawText(txt, {
                  x: tick.labelPos.x - txt.length * fontSize * 0.25,
                  y: height - tick.labelPos.y - fontSize * 0.35,
                  size: fontSize,
                  color: c,
                  opacity,
                });
              }
            }
            const rayLabel = safeText(ray.label);
            page.drawText(rayLabel, {
              x: ray.labelPos.x - rayLabel.length * axisFontSize * 0.24,
              y: height - ray.labelPos.y - axisFontSize * 0.35,
              size: axisFontSize,
              color: c,
              opacity,
            });
          }

          page.drawCircle({
            x: geo.origin.x,
            y: height - geo.origin.y,
            size: Math.max(1.5, thickness * 0.8),
            color: c,
            opacity,
          });
          page.drawText('O', {
            x: geo.originLabelPos.x - axisFontSize * 0.3,
            y: height - geo.originLabelPos.y - axisFontSize * 0.35,
            size: axisFontSize,
            color: c,
            opacity,
          });
          continue;
        }

        if (s.physicsShape) {
          const pixelPts = s.points.map((p) => ({ x: p.x * width, y: p.y * height }));
          drawPhysicsShapeOnPdf(page, s.physicsShape, pixelPts, height, {
            color: c,
            thickness: Math.max(0.6, (2 / 800) * width),
            opacity,
          });
          continue;
        }

        if (s.fillColor && s.points.length >= 3) {
          const svgPath =
            s.points
              .map(
                (p, i) =>
                  `${i === 0 ? 'M' : 'L'} ${(p.x * width).toFixed(2)} ${(p.y * height).toFixed(2)}`
              )
              .join(' ') + ' Z';
          page.drawSvgPath(svgPath, {
            x: 0,
            y: height,
            color: hexToRgb(s.fillColor),
            opacity: 0.35,
          });
        }

        if (hasCustomLineStyle(s.lineStyle)) {
          const pixelPts = s.points.map((p) => ({ x: p.x * width, y: p.y * height }));
          drawStyledStrokeOnPdf(page, pixelPts, height, {
            color: c,
            thickness,
            opacity,
            lineStyle: s.lineStyle!,
          });
          continue;
        }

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

    // Embed math formulas into PDF pages
    for (const [pStr, items] of Object.entries(pdfMathItems)) {
      const pIdx = Number(pStr) - 1;
      const page = pages[pIdx];
      if (!page) continue;
      const { width, height } = page.getSize();

      for (const m of items) {
        const rendered = await renderLatexToCanvas(
          m.latex,
          m.fontSize,
          m.color || '#0f172a'
        );
        if (!rendered) continue;
        try {
          const pngUrl = rendered.canvas.toDataURL('image/png');
          const pngBytes = await fetch(pngUrl).then((r) => r.arrayBuffer());
          const pngImage = await outDoc.embedPng(pngBytes);
          const scaleFactor = width / Math.max(1, pageSize.width || width);
          const drawW = rendered.width * scaleFactor;
          const drawH = rendered.height * scaleFactor;
          page.drawImage(pngImage, {
            x: m.x * width,
            y: height - m.y * height - drawH,
            width: drawW,
            height: drawH,
          });
        } catch {
          // ignore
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
      <div
        ref={viewportRef}
        onPointerDown={(e) => {
          const allowPan =
            e.isPrimary && (isHandPan || (pencilOnlyMode && e.pointerType === 'touch'));
          if (!allowPan || !viewportRef.current) return;
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setIsPanning(true);
          panRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            scrollLeft: viewportRef.current.scrollLeft,
            scrollTop: viewportRef.current.scrollTop,
          };
        }}
        onPointerMove={(e) => {
          if (!panRef.current || !viewportRef.current) return;
          viewportRef.current.scrollLeft = panRef.current.scrollLeft - (e.clientX - panRef.current.startX);
          viewportRef.current.scrollTop = panRef.current.scrollTop - (e.clientY - panRef.current.startY);
        }}
        onPointerUp={() => {
          if (panRef.current) {
            panRef.current = null;
            setIsPanning(false);
          }
        }}
        onPointerCancel={() => {
          if (panRef.current) {
            panRef.current = null;
            setIsPanning(false);
          }
        }}
        className={`flex-1 overflow-auto p-4 ${
          isHandPan ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
      >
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
          <div className="relative shadow-lg bg-white h-fit w-fit mx-auto">
            <canvas ref={pdfCanvasRef} className="block" />
            <canvas
              ref={drawCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={() => {
                lastPointerRef.current = null;
                setHoveredStrokeIdx(null);
              }}
              style={{
                cursor:
                  !isHandPan && !pendingMathLatex && !shiftHeld && !isEraserMode && (tool === 'pen' || tool === 'line' || tool === 'fill')
                    ? getColoredToolCursor(tool, color)
                    : undefined,
              }}
              className={`absolute inset-0 touch-none ${
                isHandPan
                  ? 'pointer-events-none'
                  : pendingMathLatex
                  ? 'cursor-crosshair pointer-events-auto'
                  : shiftHeld
                  ? 'cursor-move pointer-events-auto'
                  : isEraserMode
                  ? 'cursor-eraser pointer-events-auto'
                  : tool === 'select'
                  ? isTouchDevice || pencilOnlyMode
                    ? 'pointer-events-auto'
                    : 'pointer-events-none'
                  : tool === 'fill'
                  ? 'cursor-fill'
                  : tool === 'line'
                  ? 'cursor-ruler'
                  : tool === 'shape3d' || tool === 'wave' || tool === 'axis' || tool === 'physics'
                  ? 'cursor-crosshair'
                  : 'cursor-pen'
              }`}
            />
            {/* Floating Selection Action Pill (replaces Delete key on iPad/Touch) */}
            {selectedIndices.length > 0 && selectionBounds && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  left: Math.max(
                    8,
                    Math.min(pageSize.width - 8, (selectionBounds.minX + selectionBounds.maxX) / 2)
                  ),
                  top: Math.max(8, selectionBounds.minY - 44),
                }}
                className="absolute -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-900/95 text-white text-xs shadow-lg border border-slate-700"
              >
                <span className="text-slate-300 font-medium whitespace-nowrap">
                  {selectedIndices.length} đã chọn
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const delSet = new Set(selectedIndices);
                    setAnnotations((prev) => ({
                      ...prev,
                      [pageNum]: (prev[pageNum] || []).filter((_, i) => !delSet.has(i)),
                    }));
                    setSelectedIndices([]);
                  }}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 hover:bg-red-500 text-white font-medium cursor-pointer"
                  title="Xoá object đang chọn"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Xoá</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIndices([])}
                  aria-label="Bỏ chọn"
                  title="Bỏ chọn"
                  className="p-0.5 rounded-full text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {/* Placed Math Formulas on PDF */}
            {(pdfMathItems[pageNum] || []).map((m) => (
              <div
                key={m.id}
                style={{
                  left: `${m.x * 100}%`,
                  top: `${m.y * 100}%`,
                  fontSize: `${m.fontSize}px`,
                  color: m.color || '#0f172a',
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  pdfMathDragRef.current = {
                    id: m.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: m.x,
                    origY: m.y,
                  };
                }}
                onPointerMove={(e) => {
                  if (!pdfMathDragRef.current || pdfMathDragRef.current.id !== m.id) return;
                  if (pageSize.width === 0 || pageSize.height === 0) return;
                  const dx = (e.clientX - pdfMathDragRef.current.startX) / pageSize.width;
                  const dy = (e.clientY - pdfMathDragRef.current.startY) / pageSize.height;
                  setPdfMathItems((prev) => ({
                    ...prev,
                    [pageNum]: (prev[pageNum] || []).map((item) =>
                      item.id === m.id
                        ? {
                            ...item,
                            x: Math.max(0, Math.min(0.95, pdfMathDragRef.current!.origX + dx)),
                            y: Math.max(0, Math.min(0.95, pdfMathDragRef.current!.origY + dy)),
                          }
                        : item
                    ),
                  }));
                }}
                onPointerUp={() => {
                  pdfMathDragRef.current = null;
                }}
                title="Kéo để di chuyển"
                className="group absolute px-3 py-1.5 rounded-lg border border-transparent hover:border-indigo-400/70 hover:bg-indigo-500/10 pointer-events-auto cursor-grab active:cursor-grabbing select-none"
              >
                <div
                  className="pointer-events-none"
                  dangerouslySetInnerHTML={{
                    __html: katex.renderToString(m.latex, { throwOnError: false, displayMode: true }),
                  }}
                />
                <div className="absolute -top-4 right-0 hidden group-hover:flex items-center gap-1 bg-slate-800 text-white rounded-md px-1.5 py-0.5 shadow text-[10px]">
                  {['#0f172a', '#ffffff', '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#ec4899'].map((c) => (
                    <button
                      key={c}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() =>
                        setPdfMathItems((prev) => ({
                          ...prev,
                          [pageNum]: (prev[pageNum] || []).map((item) =>
                            item.id === m.id ? { ...item, color: c } : item
                          ),
                        }))
                      }
                      className={`w-3 h-3 rounded-full border cursor-pointer ${
                        m.color === c ? 'ring-1 ring-blue-400 scale-110' : 'border-slate-500'
                      }`}
                      style={{ backgroundColor: c }}
                      title="Đổi màu công thức"
                    />
                  ))}
                  <div className="w-px h-3 bg-slate-600 mx-0.5" />
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      setPdfMathItems((prev) => ({
                        ...prev,
                        [pageNum]: (prev[pageNum] || []).map((item) =>
                          item.id === m.id
                            ? { ...item, fontSize: Math.max(12, item.fontSize - 2) }
                            : item
                        ),
                      }))
                    }
                    className="p-0.5 hover:bg-slate-700 rounded cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      setPdfMathItems((prev) => ({
                        ...prev,
                        [pageNum]: (prev[pageNum] || []).map((item) =>
                          item.id === m.id
                            ? { ...item, fontSize: Math.min(42, item.fontSize + 2) }
                            : item
                        ),
                      }))
                    }
                    className="p-0.5 hover:bg-slate-700 rounded cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      setPdfMathItems((prev) => ({
                        ...prev,
                        [pageNum]: (prev[pageNum] || []).filter((item) => item.id !== m.id),
                      }))
                    }
                    className="p-0.5 hover:bg-red-600 rounded cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
