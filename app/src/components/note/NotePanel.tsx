import React, { useEffect, useRef } from 'react';
import { Trash2, Download, Undo2, StickyNote, Grid3X3, Sun, Moon, X, Minus, Plus } from 'lucide-react';
import { useBoardStore, type NoteStroke, type StickyItem } from '../../store/useBoardStore';
import { recognizeClosedShape } from '../../utils/shapeRecognition';
import { hitTestPolygon, hitTestStrokes, isClosedPolygon } from '../../utils/strokeHitTest';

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
  const [selectedStrokeIdx, setSelectedStrokeIdx] = React.useState<number | null>(null);
  const [hoveredStrokeIdx, setHoveredStrokeIdx] = React.useState<number | null>(null);
  const [blinkOn, setBlinkOn] = React.useState(true);
  const [shiftHeld, setShiftHeld] = React.useState(false);
  const [ctrlHeld, setCtrlHeld] = React.useState(false);
  const [showGrid, setShowGrid] = React.useState(true);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const strokesRef = useRef(strokes);
  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);
  const strokeTransformRef = useRef<{
    mode: 'move' | 'resize';
    idx: number;
    startX: number;
    startY: number;
    origPoints: { x: number; y: number }[];
    origBox: { minX: number; minY: number; width: number; height: number };
  } | null>(null);

  const activeHoveredIdx = shiftHeld || ctrlHeld ? hoveredStrokeIdx : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const nextShift = e.shiftKey;
      const nextCtrl = e.ctrlKey || e.metaKey;
      setShiftHeld(nextShift);
      setCtrlHeld(nextCtrl);
      if (!nextShift && !nextCtrl) {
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
      setCtrlHeld(false);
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
  }, []);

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

    for (let idx = 0; idx < strokes.length; idx++) {
      const s = strokes[idx];
      if (s.points.length < 2) continue;
      const isHoveredBlinking = activeHoveredIdx === idx;
      const baseWidth = s.isHighlighter ? s.width * 3 : s.width;
      const baseAlpha = s.isHighlighter ? 0.35 : 1;

      const isClosed = isClosedPolygon(s.points);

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
        const flashColor = ctrlHeld ? '#ef4444' : '#2563eb';
        if (blinkOn) {
          if (isClosed) {
            ctx.fillStyle = ctrlHeld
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

    // Draw center handles for all strokes & selection bounding box when Shift is held
    if (shiftHeld) {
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
        const isSelected = idx === selectedStrokeIdx;

        ctx.save();
        if (isSelected) {
          ctx.strokeStyle = '#2563eb';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(minX - 6, minY - 6, maxX - minX + 12, maxY - minY + 12);
          ctx.setLineDash([]);
          ctx.fillStyle = '#2563eb';
          ctx.fillRect(maxX + 2, maxY + 2, 10, 10);
        }

        // Center point handle
        ctx.beginPath();
        ctx.arc(cx, cy, isSelected ? 7 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? '#2563eb' : '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#2563eb';
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw red X delete button at center of all strokes when Ctrl/Cmd is held
    if (ctrlHeld) {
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
  }, [strokes, shiftHeld, ctrlHeld, selectedStrokeIdx, activeHoveredIdx, blinkOn]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPoint(e);
    const isCtrlEraser = e.ctrlKey || e.metaKey;

    // Shift held: Move or Resize strokes
    if (e.shiftKey) {
      e.currentTarget.setPointerCapture(e.pointerId);
      // Check resize handle of currently selected stroke
      if (selectedStrokeIdx !== null && strokes[selectedStrokeIdx]) {
        const pts = strokes[selectedStrokeIdx].points;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pts) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
        if (Math.abs(pt.x - (maxX + 7)) < 14 && Math.abs(pt.y - (maxY + 7)) < 14) {
          strokeTransformRef.current = {
            mode: 'resize',
            idx: selectedStrokeIdx,
            startX: pt.x,
            startY: pt.y,
            origPoints: pts.map((p) => ({ ...p })),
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
        setSelectedStrokeIdx(hitIdx);
        const pts = strokes[hitIdx].points;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pts) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
        strokeTransformRef.current = {
          mode: 'move',
          idx: hitIdx,
          startX: pt.x,
          startY: pt.y,
          origPoints: pts.map((p) => ({ ...p })),
          origBox: { minX, minY, width: Math.max(10, maxX - minX), height: Math.max(10, maxY - minY) },
        };
      } else {
        setSelectedStrokeIdx(null);
      }
      return;
    }

    if (isCtrlEraser) {
      const hitIdx = hitTestStrokes(
        strokes.map((s) => s.points),
        pt,
        16
      );
      if (hitIdx !== -1) {
        setStrokes((prev) => prev.filter((_, i) => i !== hitIdx));
        setHoveredStrokeIdx(null);
        setSelectedStrokeIdx((prev) => (prev === hitIdx ? null : prev));
      }
      return;
    }

    if (tool === 'select') return;

    if (tool === 'fill') {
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

    e.currentTarget.setPointerCapture(e.pointerId);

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
      color: bg === 'black' && color === '#0f172a' ? '#ffffff' : color,
      width: strokeWidth,
      isHighlighter: tool === 'highlighter',
    };
    currentStrokeRef.current = newStroke;
    setStrokes((prev) => [...prev, newStroke]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPoint(e);
    lastPointerRef.current = pt;

    if (strokeTransformRef.current) {
      const { mode, idx, startX, startY, origPoints, origBox } = strokeTransformRef.current;
      const dx = pt.x - startX;
      const dy = pt.y - startY;
      setStrokes((prev) =>
        prev.map((s, i) => {
          if (i !== idx) return s;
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

    if (!isDrawingRef.current) {
      if (e.shiftKey || e.ctrlKey || e.metaKey || shiftHeld || ctrlHeld) {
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
    const isCtrlEraser = e.ctrlKey || e.metaKey;

    if (tool === 'eraser' || isCtrlEraser) {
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
    if (tool === 'line') {
      currentStrokeRef.current.points = [currentStrokeRef.current.points[0], pt];
    } else {
      currentStrokeRef.current.points.push(pt);
    }
    setStrokes((prev) => [...prev.slice(0, -1), { ...currentStrokeRef.current! }]);
  };

  const handlePointerUp = () => {
    if (strokeTransformRef.current) {
      strokeTransformRef.current = null;
      return;
    }
    if (isDrawingRef.current && currentStrokeRef.current && tool !== 'eraser') {
      const snapped = recognizeClosedShape(currentStrokeRef.current.points);
      if (snapped) {
        const updated = { ...currentStrokeRef.current, points: snapped };
        setStrokes((prev) => [...prev.slice(0, -1), updated]);
      }
    }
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

    const finishExport = () => {
      ctx.drawImage(canvas, 0, 0);
      drawStickies();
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
          onPointerLeave={() => {
            lastPointerRef.current = null;
            setHoveredStrokeIdx(null);
          }}
          className={`w-full h-full touch-none ${
            shiftHeld
              ? 'cursor-move'
              : ctrlHeld || tool === 'eraser'
              ? 'cursor-eraser'
              : tool === 'select'
              ? 'cursor-default'
              : tool === 'fill'
              ? 'cursor-fill'
              : 'cursor-pen'
          }`}
        />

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
      </div>
    </div>
  );
};
