import React, { useEffect, useRef } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { renderLatexToCanvas } from '../../utils/mathRender';
import { Trash2, Download, Undo2, StickyNote, Grid3X3, Sun, Moon, Sigma, ZoomIn, ZoomOut, X, Minus, Plus } from 'lucide-react';
import { useBoardStore, type MathItem, type NoteStroke, type StickyItem } from '../../store/useBoardStore';
import { useTouchViewportGestures } from '../../hooks/useTouchViewportGestures';
import { useIsTouchDevice } from '../../utils/device';
import { recognizeClosedShape, snapLineEndpoint } from '../../utils/shapeRecognition';
import { getColoredToolCursor } from '../../utils/cursors';
import { hitTestPolygon, hitTestStrokes, isClosedPolygon } from '../../utils/strokeHitTest';
import { drawShape3DOnCanvas, getStrokeBounds } from '../../utils/shapes3d';
import { generateWavePoints } from '../../utils/waveGenerator';
import { drawAxisOnCanvas } from '../../utils/axes';
import {
  DEFAULT_LINE_STYLE,
  drawPhysicsShapeOnCanvas,
  drawStyledStrokeOnCanvas,
  getPhysicsInteractionMode,
  hasCustomLineStyle,
} from '../../utils/physicsShapes';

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
    shapeRecognition,
    pencilOnlyMode,
    activeShape3D,
    activeShape3DView,
    waveType,
    waveCycles,
    activeAxisConfig,
    lineStyle,
    activePhysicsConfig,
    noteBg: bg,
    noteStrokes: strokes,
    noteStickies: stickies,
    noteMathItems: mathItems,
    noteSnapshot: snapshotImg,
    setNoteBg: setBg,
    setNoteStrokes: setStrokes,
    setNoteStickies: setStickies,
    setNoteMathItems: setMathItems,
    setNoteSnapshot: setSnapshotImg,
    pendingMathLatex,
    setPendingMathLatex,
  } = useBoardStore();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef<NoteStroke | null>(null);
  const shape3DStartRef = useRef<{ x: number; y: number } | null>(null);
  const angleDraftRef = useRef<
    | { step: 'dragRay1'; vertex: { x: number; y: number } }
    | { step: 'waitingRay2'; vertex: { x: number; y: number }; ray1: { x: number; y: number } }
    | null
  >(null);
  const [selectedIndices, setSelectedIndices] = React.useState<number[]>([]);
  const [marqueeBox, setMarqueeBox] = React.useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [hoveredStrokeIdx, setHoveredStrokeIdx] = React.useState<number | null>(null);
  const [blinkOn, setBlinkOn] = React.useState(true);
  const [shiftHeld, setShiftHeld] = React.useState(false);
  const [spaceHeld, setSpaceHeld] = React.useState(false);
  const [isPanning, setIsPanning] = React.useState(false);
  const panRef = useRef<{ startX: number; startY: number; scrollLeft: number; scrollTop: number } | null>(null);
  const [showGrid, setShowGrid] = React.useState(true);
  const [noteScale, setNoteScale] = React.useState(1);
  const A4_WIDTH = 794;
  const A4_HEIGHT = 1123;

  // Compute required A4 pages (rows & cols) based on objects' max X/Y
  const { pageCount, pageCols } = React.useMemo(() => {
    let maxX = A4_WIDTH;
    let maxY = A4_HEIGHT;
    for (const s of strokes) {
      for (const p of s.points) {
        if (p.x + 80 > maxX) maxX = p.x + 80;
        if (p.y + 150 > maxY) maxY = p.y + 150;
      }
    }
    for (const st of stickies) {
      const sw = st.width || 224;
      if (st.x + sw + 40 > maxX) maxX = st.x + sw + 40;
      if (st.y + 260 > maxY) maxY = st.y + 260;
    }
    for (const m of mathItems) {
      if (m.x + 240 > maxX) maxX = m.x + 240;
      if (m.y + 180 > maxY) maxY = m.y + 180;
    }
    return {
      pageCols: Math.max(1, Math.ceil(maxX / A4_WIDTH)),
      pageCount: Math.max(1, Math.ceil(maxY / A4_HEIGHT)),
    };
  }, [strokes, stickies, mathItems]);
  const boardWidth = pageCols * A4_WIDTH;
  const boardHeight = pageCount * A4_HEIGHT;
  const [mathModalOpen, setMathModalOpen] = React.useState(false);
  const [editingMathId, setEditingMathId] = React.useState<string | null>(null);
  const [mathInput, setMathInput] = React.useState<string>('\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
  const mathDragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const strokesRef = useRef(strokes);
  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);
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
  const activeHoveredIdx = shiftHeld || isEraserMode ? hoveredStrokeIdx : null;

  useTouchViewportGestures({
    containerRef,
    scale: noteScale,
    minScale: 0.4,
    maxScale: 2.5,
    onScaleChange: setNoteScale,
    onUndo: () => setStrokes((prev) => prev.slice(0, -1)),
    onTwoFingerStart: () => {
      if (isDrawingRef.current) {
        isDrawingRef.current = false;
        currentStrokeRef.current = null;
        shape3DStartRef.current = null;
        angleDraftRef.current = null;
        setStrokes((prev) => prev.slice(0, -1));
      }
      setMarqueeBox(null);
      strokeTransformRef.current = null;
    },
  });

  const selectionBounds = React.useMemo(() => {
    if (selectedIndices.length === 0) return null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const i of selectedIndices) {
      const s = strokes[i];
      if (!s) continue;
      for (const p of s.points) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
    }
    if (minX === Infinity) return null;
    return { minX, maxX, minY, maxY };
  }, [selectedIndices, strokes]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const nextShift = e.shiftKey;
      setShiftHeld(nextShift);
      if (e.type === 'keydown' && e.key === 'Escape' && angleDraftRef.current) {
        e.preventDefault();
        setStrokes((prev) => prev.slice(0, -1));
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
          setStrokes((prev) => prev.filter((_, i) => !delSet.has(i)));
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
        const hit = hitTestStrokes(
          strokesRef.current.map((s) => s.points),
          lastPointerRef.current,
          16
        );
        setHoveredStrokeIdx(hit === -1 ? null : hit);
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
  }, [selectedIndices, setStrokes]);

  // Continuous blinking while hovering a line or polygon in Shift / Ctrl mode
  useEffect(() => {
    if (activeHoveredIdx === null) return;
    const timer = window.setInterval(() => {
      setBlinkOn((prev) => !prev);
    }, 220);
    return () => window.clearInterval(timer);
  }, [activeHoveredIdx]);

  // Dragging state for sticky notes
  const [draggingStickyId, setDraggingStickyId] = React.useState<string | null>(null);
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

  // Keep canvas sized to A4 pages
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = boardWidth;
    canvas.height = boardHeight;
    redraw();
  }, [boardWidth, boardHeight, strokes, bg, snapshotImg]);

  const redraw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let idx = 0; idx < strokes.length; idx++) {
      const s = strokes[idx];
      if (s.points.length < 2) continue;
      const isHoveredBlinking = activeHoveredIdx === idx;
      const baseWidth = s.isHighlighter ? s.width * 3 : s.width;
      const baseAlpha = s.isHighlighter ? 0.35 : 1;

      if (s.shape3D) {
        drawShape3DOnCanvas(ctx, s.shape3D, getStrokeBounds(s.points), {
          color: s.color,
          width: 2,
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
        drawAxisOnCanvas(ctx, s.axisConfig, getStrokeBounds(s.points), {
          color: s.color,
          width: 2,
          alpha: baseAlpha,
          isHoveredBlinking,
          blinkOn,
          isEraserMode,
        });
        continue;
      }

      if (s.physicsShape) {
        drawPhysicsShapeOnCanvas(ctx, s.physicsShape, s.points, {
          color: s.color,
          width: 2,
          alpha: baseAlpha,
          isHoveredBlinking,
          blinkOn,
          isEraserMode,
        });
        continue;
      }

      const isClosed = isClosedPolygon(s.points);

      if (hasCustomLineStyle(s.lineStyle)) {
        drawStyledStrokeOnCanvas(ctx, s.points, {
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
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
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

    // Draw center handles for all strokes & group selection bounding box when Shift is held
    if (shiftHeld) {
      let gMinX = Infinity, gMaxX = -Infinity, gMinY = Infinity, gMaxY = -Infinity;
      for (let idx = 0; idx < strokes.length; idx++) {
        const pts = strokes[idx].points;
        if (pts.length === 0) continue;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pts) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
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
        const mx = Math.min(marqueeBox.x1, marqueeBox.x2);
        const my = Math.min(marqueeBox.y1, marqueeBox.y2);
        const mw = Math.abs(marqueeBox.x2 - marqueeBox.x1);
        const mh = Math.abs(marqueeBox.y2 - marqueeBox.y1);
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

    // Draw red X delete button at center of all strokes when Ctrl/Cmd is held
    if (isEraserMode) {
      for (let idx = 0; idx < strokes.length; idx++) {
        const pts = strokes[idx].points;
        if (pts.length === 0) continue;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pts) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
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
  };

  useEffect(() => {
    redraw();
  }, [strokes, shiftHeld, isEraserMode, selectedIndices, marqueeBox, activeHoveredIdx, blinkOn]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / noteScale,
      y: (e.clientY - rect.top) / noteScale,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'pen') {
      lastPenActiveAtRef.current = Date.now();
    } else if (
      e.pointerType === 'touch' &&
      (pencilOnlyMode || Date.now() - lastPenActiveAtRef.current < 350)
    ) {
      // Palm rejection / Pencil-only mode: let touch bubble to viewport pan handler
      return;
    }

    const pt = getPoint(e);
    if (pendingMathLatex) {
      setMathItems((prev) => [
        ...prev,
        {
          id: `math-${Date.now()}`,
          x: pt.x,
          y: pt.y,
          latex: pendingMathLatex,
          fontSize: 20,
        },
      ]);
      setPendingMathLatex(null);
      return;
    }
    
    // Shift held (PC) or direct touch in Select mode (iPad): Multi-select, Marquee, Move or Resize
    if (e.shiftKey || (tool === 'select' && e.pointerType !== 'mouse' && !pencilOnlyMode)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const getGroupBox = (indices: number[]) => {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const i of indices) {
          const s = strokes[i];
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

      // Check resize handle of current group selection
      if (selectedIndices.length > 0) {
        const { minX, maxX, minY, maxY } = getGroupBox(selectedIndices);
        if (Math.abs(pt.x - (maxX + 7)) < 14 && Math.abs(pt.y - (maxY + 7)) < 14) {
          const origStrokes: Record<number, { x: number; y: number }[]> = {};
          for (const i of selectedIndices) {
            if (strokes[i]) origStrokes[i] = strokes[i].points.map((p) => ({ ...p }));
          }
          strokeTransformRef.current = {
            mode: 'resize',
            indices: selectedIndices,
            startX: pt.x,
            startY: pt.y,
            origStrokes,
            origBox: { minX, minY, width: Math.max(10, maxX - minX), height: Math.max(10, maxY - minY) },
          };
          return;
        }
      }

      // Hit-test center handle -> line/polygon edge -> polygon interior
      const hitIdx = hitTestStrokes(
        strokes.map((s) => s.points),
        pt,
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
          if (strokes[i]) origStrokes[i] = strokes[i].points.map((p) => ({ ...p }));
        }
        strokeTransformRef.current = {
          mode: 'move',
          indices: nextSelected,
          startX: pt.x,
          startY: pt.y,
          origStrokes,
          origBox: { minX, minY, width: Math.max(10, maxX - minX), height: Math.max(10, maxY - minY) },
        };
      } else {
        // Start marquee selection box
        setMarqueeBox({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      }
      return;
    }

    if (isEraserMode) {
      const hitIdx = hitTestStrokes(
        strokes.map((s) => s.points),
        pt,
        16
      );
      if (hitIdx !== -1) {
        setStrokes((prev) => prev.filter((_, i) => i !== hitIdx));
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
      const hitIdx = hitTestPolygon(
        strokes.map((s) => s.points),
        pt,
        12
      );
      if (hitIdx !== -1) {
        setStrokes((prev) =>
          prev.map((s, i) =>
            i === hitIdx
              ? { ...s, fillColor: s.fillColor === color ? undefined : color }
              : s
          )
        );
      }
      return;
    }

    if (tool === 'physics' && angleDraftRef.current?.step === 'waitingRay2' && currentStrokeRef.current) {
      const draft = angleDraftRef.current;
      const finalPts = [draft.vertex, draft.ray1, snapLineEndpoint(draft.vertex, pt, e.altKey)];
      const finalized = { ...currentStrokeRef.current, points: finalPts };
      setStrokes((prev) => [...prev.slice(0, -1), finalized]);
      angleDraftRef.current = null;
      currentStrokeRef.current = null;
      isDrawingRef.current = false;
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    isDrawingRef.current = true;
    const strokeColor = bg === 'black' && color === '#0f172a' ? '#ffffff' : color;
    if (tool === 'physics') {
      const mode = getPhysicsInteractionMode(activePhysicsConfig);
      if (mode === '3point') {
        angleDraftRef.current = { step: 'dragRay1', vertex: pt };
        const newStroke: NoteStroke = {
          points: [pt, pt],
          color: strokeColor,
          width: strokeWidth,
          isHighlighter: false,
          physicsShape: { ...activePhysicsConfig },
        };
        currentStrokeRef.current = newStroke;
        setStrokes((prev) => [...prev, newStroke]);
        return;
      }
      shape3DStartRef.current = pt;
      const newStroke: NoteStroke = {
        points: mode === '2point' ? [pt, pt] : [pt, pt, pt, pt, pt],
        color: strokeColor,
        width: strokeWidth,
        isHighlighter: false,
        physicsShape: { ...activePhysicsConfig },
      };
      currentStrokeRef.current = newStroke;
      setStrokes((prev) => [...prev, newStroke]);
      return;
    }

    if (tool === 'shape3d') {
      shape3DStartRef.current = pt;
      const newStroke: NoteStroke = {
        points: [pt, pt, pt, pt, pt],
        color: strokeColor,
        width: strokeWidth,
        isHighlighter: false,
        shape3D: activeShape3D,
        shape3DView: activeShape3DView,
      };
      currentStrokeRef.current = newStroke;
      setStrokes((prev) => [...prev, newStroke]);
      return;
    }

    if (tool === 'wave') {
      shape3DStartRef.current = pt;
      const newStroke: NoteStroke =
        waveType === 'standing'
          ? {
              points: [pt, pt, pt, pt, pt],
              color: strokeColor,
              width: strokeWidth,
              isHighlighter: false,
              physicsShape: { ...activePhysicsConfig, kind: 'standing_wave' },
            }
          : {
              points: [pt, pt],
              color: strokeColor,
              width: 2,
              isHighlighter: false,
            };
      currentStrokeRef.current = newStroke;
      setStrokes((prev) => [...prev, newStroke]);
      return;
    }

    if (tool === 'axis') {
      shape3DStartRef.current = pt;
      const newStroke: NoteStroke = {
        points: [pt, pt, pt, pt, pt],
        color: strokeColor,
        width: strokeWidth,
        isHighlighter: false,
        axisConfig: { ...activeAxisConfig },
      };
      currentStrokeRef.current = newStroke;
      setStrokes((prev) => [...prev, newStroke]);
      return;
    }

    const newStroke: NoteStroke = {
      points: [pt],
      color: strokeColor,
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
    setStrokes((prev) => [...prev, newStroke]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPoint(e);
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
      setStrokes((prev) =>
        prev.map((s, i) => {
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
        })
      );
      return;
    }

    if (angleDraftRef.current?.step === 'waitingRay2' && currentStrokeRef.current) {
      const draft = angleDraftRef.current;
      currentStrokeRef.current.points = [
        draft.vertex,
        draft.ray1,
        snapLineEndpoint(draft.vertex, pt, e.altKey),
      ];
      setStrokes((prev) => [...prev.slice(0, -1), { ...currentStrokeRef.current! }]);
      return;
    }

    if (!isDrawingRef.current) {
      if (e.shiftKey || shiftHeld || isEraserMode) {
        const hit = hitTestStrokes(
          strokes.map((s) => s.points),
          pt,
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
          Math.max(4, maxX - minX),
          Math.max(4, maxY - minY)
        );
      }
    } else if (tool === 'line') {
      const start = currentStrokeRef.current.points[0];
      currentStrokeRef.current.points = [start, snapLineEndpoint(start, pt, e.altKey)];
    } else {
      currentStrokeRef.current.points.push(pt);
    }
    setStrokes((prev) => [...prev.slice(0, -1), { ...currentStrokeRef.current! }]);
  };

  const handlePointerUp = () => {
    if (marqueeBox) {
      const mx1 = Math.min(marqueeBox.x1, marqueeBox.x2);
      const mx2 = Math.max(marqueeBox.x1, marqueeBox.x2);
      const my1 = Math.min(marqueeBox.y1, marqueeBox.y2);
      const my2 = Math.max(marqueeBox.y1, marqueeBox.y2);
      if (mx2 - mx1 < 6 && my2 - my1 < 6) {
        setSelectedIndices([]);
      } else {
        const picked: number[] = [];
        strokes.forEach((s, i) => {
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
      if (Math.hypot(r1.x - v.x, r1.y - v.y) >= 8) {
        angleDraftRef.current = { step: 'waitingRay2', vertex: v, ray1: r1 };
        isDrawingRef.current = false;
        return;
      }
      // Too short -> cancel draft
      setStrokes((prev) => prev.slice(0, -1));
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
      if (b.width < 10 && b.height < 10) {
        const cx = b.minX + b.width / 2;
        const cy = b.minY + b.height / 2;
        const half = 18;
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
        setStrokes((prev) => [...prev.slice(0, -1), expanded]);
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
        setStrokes((prev) => [...prev.slice(0, -1), updated]);
      }
    }
    shape3DStartRef.current = null;
    isDrawingRef.current = false;
    currentStrokeRef.current = null;
  };

  const handleAddSticky = () => {
    const offset = (stickies.length % 5) * 25;
    setStickies((prev) => [
      ...prev,
      {
        id: `sticky-${Date.now()}`,
        x: 30 + offset,
        y: 30 + offset,
        width: 225,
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
    setDraggingStickyId(sticky.id);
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
    const dx = (e.clientX - startX) / noteScale;
    const dy = (e.clientY - startY) / noteScale;
    const snappedX = Math.max(0, Math.round((origX + dx) / 5) * 5);
    const snappedY = Math.max(0, Math.round((origY + dy) / 5) * 5);
    setStickies((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, x: snappedX, y: snappedY } : s
      )
    );
  };

  const handleStickyDragEnd = () => {
    dragRef.current = null;
    setDraggingStickyId(null);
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
    const rawWidth = origWidth + (e.clientX - startX) / noteScale;
    const nextWidth = Math.min(600, Math.max(165, Math.round(rawWidth / 15) * 15));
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

    ctx.fillStyle = bg === 'black' ? '#0f172a' : '#ffffff';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    const drawRoundedRect = (
      c: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number,
      r: number
    ) => {
      const radius = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + radius, y);
      c.arcTo(x + w, y, x + w, y + h, radius);
      c.arcTo(x + w, y + h, x, y + h, radius);
      c.arcTo(x, y + h, x, y, radius);
      c.arcTo(x, y, x + w, y, radius);
      c.closePath();
    };

    const wrapStickyLines = (
      c: CanvasRenderingContext2D,
      text: string,
      maxWidth: number
    ): string[] => {
      const lines: string[] = [];
      const paragraphs = text.split('\n');

      for (const paragraph of paragraphs) {
        if (paragraph === '') {
          lines.push('');
          continue;
        }
        const words = paragraph.split(/(\s+)/);
        let currentLine = '';

        for (const token of words) {
          if (!token) continue;
          const testLine = currentLine + token;
          if (c.measureText(testLine).width <= maxWidth) {
            currentLine = testLine;
          } else if (currentLine === '') {
            // Token đơn lẻ dài hơn maxWidth -> ngắt theo ký tự
            let chunk = '';
            for (const ch of token) {
              if (c.measureText(chunk + ch).width <= maxWidth || chunk === '') {
                chunk += ch;
              } else {
                lines.push(chunk);
                chunk = ch;
              }
            }
            currentLine = chunk;
          } else {
            lines.push(currentLine.trimEnd());
            const trimmed = token.trimStart();
            if (trimmed === '') {
              currentLine = '';
            } else if (c.measureText(trimmed).width <= maxWidth) {
              currentLine = trimmed;
            } else {
              let chunk = '';
              for (const ch of trimmed) {
                if (c.measureText(chunk + ch).width <= maxWidth || chunk === '') {
                  chunk += ch;
                } else {
                  lines.push(chunk);
                  chunk = ch;
                }
              }
              currentLine = chunk;
            }
          }
        }
        lines.push(currentLine);
      }

      return lines;
    };

    const drawStickies = () => {
      const fontFamily =
        window.getComputedStyle(document.body).fontFamily || 'sans-serif';

      for (const sticky of stickies) {
        const pattern =
          STICKY_PATTERNS.find((p) => p.id === sticky.patternId) ||
          STICKY_PATTERNS[0];
        const x = sticky.x;
        const y = sticky.y;
        const w = sticky.width || 224;
        const borderWidth = 0.75;
        const padding = 10; // Tailwind p-2.5
        const fontSize = sticky.fontSize || 14;
        const lineHeight = fontSize * 1.375; // Tailwind leading-snug
        const maxTextWidth = Math.max(10, w - (padding + borderWidth) * 2);

        ctx.save();
        ctx.font = `${fontSize}px ${fontFamily}`;
        ctx.textBaseline = 'top';

        const wrappedLines = sticky.text
          ? wrapStickyLines(ctx, sticky.text, maxTextWidth)
          : [];
        const contentHeight = Math.max(
          80,
          wrappedLines.length * lineHeight + padding * 2
        );
        const h = contentHeight + borderWidth * 2;

        const isNoBg = Boolean(sticky.noBg);

        if (!isNoBg) {
          // Nền sticky + đổ bóng (shadow-md)
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.14)';
          ctx.shadowBlur = 8;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 4;
          ctx.fillStyle = pattern.bg;
          drawRoundedRect(ctx, x, y, w, h, 8);
          ctx.fill();
          ctx.restore();

          // Viền sticky
          ctx.strokeStyle = pattern.border;
          ctx.lineWidth = borderWidth;
          drawRoundedRect(
            ctx,
            x + borderWidth / 2,
            y + borderWidth / 2,
            w - borderWidth,
            h - borderWidth,
            8
          );
          ctx.stroke();
        }

        // Clip nội dung chữ bên trong khung sticky
        drawRoundedRect(ctx, x + borderWidth, y + borderWidth, w - borderWidth * 2, h - borderWidth * 2, 6);
        ctx.clip();

        ctx.fillStyle = isNoBg ? pattern.border : pattern.text;
        const textStartX = x + borderWidth + padding;
        let textY = y + borderWidth + padding;
        for (const line of wrappedLines) {
          ctx.fillText(line, textStartX, textY);
          textY += lineHeight;
        }

        ctx.restore();
      }
    };

    const drawMathItems = async () => {
      for (const m of mathItems) {
        const rendered = await renderLatexToCanvas(
          m.latex,
          m.fontSize,
          m.color || (bg === 'black' ? '#ffffff' : '#0f172a')
        );
        if (!rendered) continue;
        ctx.drawImage(rendered.canvas, m.x, m.y, rendered.width, rendered.height);
      }
    };

    const finishExport = async () => {
      ctx.drawImage(canvas, 0, 0);
      drawStickies();
      await drawMathItems();

      // Compute content bounding box to fit with 50px padding
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const s of strokes) {
        for (const p of s.points) {
          if (p.x < minX) minX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.x > maxX) maxX = p.x;
          if (p.y > maxY) maxY = p.y;
        }
      }
      for (const st of stickies) {
        const sw = st.width || 224;
        if (st.x < minX) minX = st.x;
        if (st.y < minY) minY = st.y;
        if (st.x + sw > maxX) maxX = st.x + sw;
        if (st.y + 140 > maxY) maxY = st.y + 140;
      }
      for (const m of mathItems) {
        if (m.x < minX) minX = m.x;
        if (m.y < minY) minY = m.y;
        if (m.x + 200 > maxX) maxX = m.x + 200;
        if (m.y + 80 > maxY) maxY = m.y + 80;
      }

      let finalCanvas = exportCanvas;
      if (minX !== Infinity && !snapshotImg) {
        const pad = 50;
        const sx = Math.max(0, Math.floor(minX - pad));
        const sy = Math.max(0, Math.floor(minY - pad));
        const ex = Math.min(exportCanvas.width, Math.ceil(maxX + pad));
        const ey = Math.min(exportCanvas.height, Math.ceil(maxY + pad));
        const cw = Math.max(100, ex - sx);
        const ch = Math.max(100, ey - sy);
        const cropped = document.createElement('canvas');
        cropped.width = cw;
        cropped.height = ch;
        const cctx = cropped.getContext('2d');
        if (cctx) {
          cctx.drawImage(exportCanvas, sx, sy, cw, ch, 0, 0, cw, ch);
          finalCanvas = cropped;
        }
      }

      const link = document.createElement('a');
      link.download = `blue-board-note-${Date.now()}.png`;
      link.href = finalCanvas.toDataURL('image/png');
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

  const bgStyle: React.CSSProperties = {
    backgroundColor: bg === 'black' ? '#0f172a' : '#ffffff',
    ...(showGrid
      ? {
          backgroundImage:
            bg === 'black'
              ? 'linear-gradient(to right, rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.1) 1px, transparent 1px)'
              : 'linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }
      : {}),
  };

  return (
    <div className="h-full w-full flex flex-col bg-white min-h-0">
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
          <div className="flex items-center gap-0.5 border-r border-slate-200 pr-1.5 mr-0.5">
            <button
              onClick={() => setNoteScale((s) => Math.max(0.4, Number((s - 0.1).toFixed(2))))}
              className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
              title="Thu nhỏ Note"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="w-9 text-center text-[11px] font-medium text-slate-600">
              {Math.round(noteScale * 100)}%
            </span>
            <button
              onClick={() => setNoteScale((s) => Math.min(2.5, Number((s + 0.1).toFixed(2))))}
              className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer"
              title="Phóng to Note"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            onClick={() => setShowGrid((g) => !g)}
            className={`p-1.5 rounded-md cursor-pointer ${
              showGrid
                ? 'bg-blue-100 text-blue-700'
                : 'text-slate-600 hover:bg-slate-200'
            }`}
            title={showGrid ? 'Ẩn lưới ô vuông' : 'Hiện lưới ô vuông'}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setBg(bg === 'white' ? 'black' : 'white')}
            className="p-1.5 rounded-md text-slate-600 hover:bg-slate-200 cursor-pointer"
            title={bg === 'white' ? 'Đổi nền sang Đen' : 'Đổi nền sang Trắng'}
          >
            {bg === 'white' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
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

      {/* Main A4 Scrollable Board Area */}
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          const allowPan =
            e.isPrimary && (isHandPan || (pencilOnlyMode && e.pointerType === 'touch'));
          if (!allowPan || !containerRef.current) return;
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setIsPanning(true);
          panRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            scrollLeft: containerRef.current.scrollLeft,
            scrollTop: containerRef.current.scrollTop,
          };
        }}
        onPointerMove={(e) => {
          if (!panRef.current || !containerRef.current) return;
          containerRef.current.scrollLeft = panRef.current.scrollLeft - (e.clientX - panRef.current.startX);
          containerRef.current.scrollTop = panRef.current.scrollTop - (e.clientY - panRef.current.startY);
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
        className={`relative flex-1 min-h-0 overflow-auto bg-slate-200 p-4 ${
          isHandPan ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
      >
        <div
          style={{
            width: boardWidth * noteScale,
            height: boardHeight * noteScale,
          }}
          className="relative shrink-0 shadow-lg mx-auto"
        >
          <div
            style={{
              ...bgStyle,
              width: boardWidth,
              height: boardHeight,
              transform: `scale(${noteScale})`,
              transformOrigin: 'top left',
            }}
            className="relative overflow-hidden"
          >
            {/* A4 Page Break Guides */}
            {Array.from({ length: pageCount - 1 }).map((_, idx) => (
              <div
                key={`row-${idx}`}
                style={{ top: (idx + 1) * A4_HEIGHT }}
                className="absolute left-0 right-0 border-t-2 border-dashed border-blue-400/50 pointer-events-none z-10"
              />
            ))}
            {Array.from({ length: pageCols - 1 }).map((_, idx) => (
              <div
                key={`col-${idx}`}
                style={{ left: (idx + 1) * A4_WIDTH }}
                className="absolute top-0 bottom-0 border-l-2 border-dashed border-blue-400/50 pointer-events-none z-10"
              />
            ))}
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
          onPointerLeave={() => {
            lastPointerRef.current = null;
            setHoveredStrokeIdx(null);
          }}
          style={{
            cursor:
              !isHandPan && !shiftHeld && !isEraserMode && (tool === 'pen' || tool === 'line' || tool === 'fill')
                ? getColoredToolCursor(tool, color)
                : undefined,
          }}
          className={`w-full h-full touch-none ${
            isHandPan
              ? 'pointer-events-none'
              : shiftHeld
              ? 'cursor-move'
              : isEraserMode
              ? 'cursor-eraser'
              : tool === 'select'
              ? isTouchDevice
                ? 'cursor-move'
                : 'cursor-default'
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
              left: Math.max(8, Math.min(boardWidth - 8, (selectionBounds.minX + selectionBounds.maxX) / 2)),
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
                setStrokes((prev) => prev.filter((_, i) => !delSet.has(i)));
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

        {/* Sticky Notes Layer */}
        {stickies.map((sticky) => {
          const pattern =
            STICKY_PATTERNS.find((p) => p.id === sticky.patternId) ||
            STICKY_PATTERNS[0];
          const isDragging = draggingStickyId === sticky.id;
          const isNoBg = Boolean(sticky.noBg);

          return (
            <div
              key={sticky.id}
              style={{
                left: sticky.x,
                top: sticky.y,
                width: sticky.width || 224,
                ['--sticky-bg' as string]: pattern.bg,
                ['--sticky-border' as string]: pattern.border,
                ['--sticky-text' as string]: pattern.text,
                ['--no-bg-text' as string]: pattern.border,
              }}
              className={`group absolute rounded-lg flex flex-col overflow-hidden transition-colors border-[0.5px] ${
                isNoBg
                  ? isDragging
                    ? 'bg-[var(--sticky-bg)] border-[var(--sticky-border)] text-[var(--sticky-text)] shadow-md'
                    : 'bg-transparent border-transparent text-[var(--no-bg-text)] shadow-none hover:bg-[var(--sticky-bg)] hover:border-[var(--sticky-border)] hover:text-[var(--sticky-text)] hover:shadow-md focus-within:bg-[var(--sticky-bg)] focus-within:border-[var(--sticky-border)] focus-within:text-[var(--sticky-text)] focus-within:shadow-md'
                  : 'bg-[var(--sticky-bg)] border-[var(--sticky-border)] text-[var(--sticky-text)] shadow-md'
              }`}
            >
              {/* Drag Handle & Controls */}
              <div
                onPointerDown={(e) => handleStickyDragStart(e, sticky)}
                onPointerMove={handleStickyDragMove}
                onPointerUp={handleStickyDragEnd}
                onPointerCancel={handleStickyDragEnd}
                className={`px-2 flex items-center justify-between cursor-grab active:cursor-grabbing border-black/10 select-none overflow-hidden transition-all duration-150 ${
                  isDragging
                    ? 'h-7 opacity-100 border-b pointer-events-auto'
                    : 'h-0 opacity-0 border-b-0 pointer-events-none group-hover:h-7 group-hover:opacity-100 group-hover:border-b group-hover:pointer-events-auto'
                }`}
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
                  {/* Toggle No-Background mode */}
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      setStickies((prev) =>
                        prev.map((item) =>
                          item.id === sticky.id ? { ...item, noBg: !item.noBg } : item
                        )
                      )
                    }
                    title={isNoBg ? 'Tắt chế độ ẩn nền' : 'Ẩn nền khi không focus'}
                    className={`w-3.5 h-3.5 rounded-full border cursor-pointer ml-0.5 ${
                      isNoBg
                        ? 'ring-2 ring-blue-500 scale-110 border-red-500'
                        : 'border-slate-400 opacity-75 hover:opacity-100'
                    }`}
                    style={{
                      backgroundColor: '#ffffff',
                      backgroundImage:
                        'linear-gradient(135deg, transparent 45%, #ef4444 45%, #ef4444 55%, transparent 55%)',
                    }}
                  />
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
                style={{ fontSize: `${sticky.fontSize}px`, color: 'inherit' }}
                className="w-full p-2.5 bg-transparent resize-none overflow-hidden outline-none leading-snug placeholder:opacity-50"
              />

              {/* Right-edge Width Resize Handle */}
              <div
                onPointerDown={(e) => handleStickyResizeStart(e, sticky)}
                onPointerMove={handleStickyResizeMove}
                onPointerUp={handleStickyResizeEnd}
                onPointerCancel={handleStickyResizeEnd}
                title="Kéo để thay đổi chiều rộng"
                className={`absolute right-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-black/15 transition-all duration-150 ${
                  isDragging ? 'top-7' : 'top-0 group-hover:top-7'
                }`}
              />
            </div>
          );
        })}

        {/* Math Formulas Layer */}
        {mathItems.map((m: MathItem) => {
          let html = '';
          try {
            html = katex.renderToString(m.latex, { throwOnError: false, displayMode: true });
          } catch {
            html = m.latex;
          }
          return (
            <div
              key={m.id}
              data-math-id={m.id}
              style={{
                left: m.x,
                top: m.y,
                fontSize: `${m.fontSize}px`,
                color: m.color || (bg === 'black' ? '#ffffff' : '#0f172a'),
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                mathDragRef.current = {
                  id: m.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: m.x,
                  origY: m.y,
                };
              }}
              onPointerMove={(e) => {
                if (!mathDragRef.current || mathDragRef.current.id !== m.id) return;
                const dx = e.clientX - mathDragRef.current.startX;
                const dy = e.clientY - mathDragRef.current.startY;
                setMathItems((prev) =>
                  prev.map((item) =>
                    item.id === m.id
                      ? { ...item, x: Math.max(0, mathDragRef.current!.origX + dx), y: Math.max(0, mathDragRef.current!.origY + dy) }
                      : item
                  )
                );
              }}
              onPointerUp={() => {
                mathDragRef.current = null;
              }}
              onDoubleClick={() => {
                setEditingMathId(m.id);
                setMathInput(m.latex);
                setMathModalOpen(true);
              }}
              title="Kéo để di chuyển • Nhấn đúp để sửa"
              className="group absolute px-3 py-1.5 rounded-lg border border-transparent hover:border-indigo-400/70 hover:bg-indigo-500/10 cursor-grab active:cursor-grabbing select-none"
            >
              <div
                className="pointer-events-none"
                dangerouslySetInnerHTML={{ __html: html }}
              />
              <div className="absolute -top-4 right-0 hidden group-hover:flex items-center gap-1 bg-slate-800 text-white rounded-md px-1.5 py-0.5 shadow text-[10px]">
                {['#0f172a', '#ffffff', '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#ec4899'].map((c) => (
                  <button
                    key={c}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      setMathItems((prev) =>
                        prev.map((item) => (item.id === m.id ? { ...item, color: c } : item))
                      )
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
                    setMathItems((prev) =>
                      prev.map((item) =>
                        item.id === m.id
                          ? { ...item, fontSize: Math.max(12, item.fontSize - 2) }
                          : item
                      )
                    )
                  }
                  className="p-0.5 hover:bg-slate-700 rounded cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() =>
                    setMathItems((prev) =>
                      prev.map((item) =>
                        item.id === m.id
                          ? { ...item, fontSize: Math.min(42, item.fontSize + 2) }
                          : item
                      )
                    )
                  }
                  className="p-0.5 hover:bg-slate-700 rounded cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() =>
                    setMathItems((prev) => prev.filter((item) => item.id !== m.id))
                  }
                  className="p-0.5 hover:bg-red-600 rounded cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}

        {/* Math Formula Editor Modal */}
        {mathModalOpen && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute inset-0 z-30 bg-black/40 flex items-center justify-center p-4"
          >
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
                    if (editingMathId) {
                      setMathItems((prev) =>
                        prev.map((item) =>
                          item.id === editingMathId ? { ...item, latex: mathInput } : item
                        )
                      );
                    } else {
                      setMathItems((prev) => [
                        ...prev,
                        {
                          id: `math-${Date.now()}`,
                          x: 60 + (prev.length % 5) * 20,
                          y: 60 + (prev.length % 5) * 20,
                          latex: mathInput,
                          fontSize: 20,
                        },
                      ]);
                    }
                    setMathModalOpen(false);
                  }}
                  className="px-3 py-1.5 text-xs rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 font-medium cursor-pointer"
                >
                  {editingMathId ? 'Cập nhật' : 'Chèn vào bảng'}
                </button>
              </div>
            </div>
          </div>
        )}
          </div>
        </div>
      </div>
    </div>
  );
};
