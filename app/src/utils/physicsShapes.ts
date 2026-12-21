import type { PDFPage, RGB } from 'pdf-lib';
import { getStrokeBounds } from './strokeHitTest';

export interface PhysPoint {
  x: number;
  y: number;
}

// ============================================================
// Nhóm 1: Line Style Config (Dash, Arrow, Thin)
// ============================================================

export type LineDashStyle = 'solid' | 'dashed' | 'dotted' | 'dashdot';
export type ArrowHeadStyle = 'none' | 'end' | 'both' | 'middle';
export type ArrowSize = 'sm' | 'md' | 'lg';

export interface LineStyleConfig {
  dash: LineDashStyle;
  arrow: ArrowHeadStyle;
  arrowFilled: boolean;
  arrowSize: ArrowSize;
  thin: boolean;
}

export const DEFAULT_LINE_STYLE: LineStyleConfig = {
  dash: 'solid',
  arrow: 'none',
  arrowFilled: false,
  arrowSize: 'md',
  thin: false,
};

export function hasCustomLineStyle(ls?: LineStyleConfig): boolean {
  if (!ls) return false;
  return ls.dash !== 'solid' || ls.arrow !== 'none' || ls.thin;
}

export function getDashArray(dash: LineDashStyle, width: number): number[] | undefined {
  const w = Math.max(1, width);
  switch (dash) {
    case 'dashed':
      return [w * 4.5, w * 2.8];
    case 'dotted':
      return [w * 1.4, w * 2.2];
    case 'dashdot':
      return [w * 4.5, w * 2.2, w * 1.2, w * 2.2];
    case 'solid':
    default:
      return undefined;
  }
}

function getArrowMetrics(baseWidth: number, arrowSize: ArrowSize) {
  const sizeMult = arrowSize === 'sm' ? 0.78 : arrowSize === 'lg' ? 1.35 : 1.0;
  const len = Math.max(8, baseWidth * 4.4) * sizeMult;
  const halfW = len * 0.44;
  return { len, halfW };
}

function getArrowTriangle(tip: PhysPoint, angle: number, len: number, halfW: number) {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const nx = -uy;
  const ny = ux;
  return {
    tip,
    left: { x: tip.x - ux * len + nx * halfW, y: tip.y - uy * len + ny * halfW },
    right: { x: tip.x - ux * len - nx * halfW, y: tip.y - uy * len - ny * halfW },
  };
}

function drawArrowHeadOnCanvas(
  ctx: CanvasRenderingContext2D,
  tip: PhysPoint,
  angle: number,
  strokeWidth: number,
  arrowSize: ArrowSize,
  filled: boolean,
  color: string
) {
  const { len, halfW } = getArrowMetrics(strokeWidth, arrowSize);
  const tri = getArrowTriangle(tip, angle, len, halfW);
  ctx.beginPath();
  ctx.setLineDash([]);
  if (filled) {
    ctx.moveTo(tri.tip.x, tri.tip.y);
    ctx.lineTo(tri.left.x, tri.left.y);
    ctx.lineTo(tri.right.x, tri.right.y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.moveTo(tri.left.x, tri.left.y);
    ctx.lineTo(tri.tip.x, tri.tip.y);
    ctx.lineTo(tri.right.x, tri.right.y);
    ctx.stroke();
  }
}

function drawArrowHeadOnPdf(
  page: PDFPage,
  tip: PhysPoint,
  angle: number,
  pageHeight: number,
  thickness: number,
  arrowSize: ArrowSize,
  filled: boolean,
  color: RGB,
  opacity: number
) {
  const { len, halfW } = getArrowMetrics(Math.max(1.8, thickness * 1.15), arrowSize);
  const tri = getArrowTriangle(tip, angle, len, halfW);
  if (filled) {
    const svgPath = `M ${tri.tip.x.toFixed(2)} ${tri.tip.y.toFixed(2)} L ${tri.left.x.toFixed(2)} ${tri.left.y.toFixed(2)} L ${tri.right.x.toFixed(2)} ${tri.right.y.toFixed(2)} Z`;
    page.drawSvgPath(svgPath, {
      x: 0,
      y: pageHeight,
      color,
      opacity,
    });
  } else {
    page.drawLine({
      start: { x: tri.left.x, y: pageHeight - tri.left.y },
      end: { x: tri.tip.x, y: pageHeight - tri.tip.y },
      thickness,
      color,
      opacity,
    });
    page.drawLine({
      start: { x: tri.tip.x, y: pageHeight - tri.tip.y },
      end: { x: tri.right.x, y: pageHeight - tri.right.y },
      thickness,
      color,
      opacity,
    });
  }
}

export function drawStyledStrokeOnCanvas(
  ctx: CanvasRenderingContext2D,
  points: PhysPoint[],
  opts: {
    color: string;
    width: number;
    alpha: number;
    lineStyle: LineStyleConfig;
    fillColor?: string;
    isClosed?: boolean;
    isHoveredBlinking?: boolean;
    blinkOn?: boolean;
    isEraserMode?: boolean;
  }
) {
  if (points.length < 2) return;
  const { color, width, alpha, lineStyle, fillColor, isClosed, isHoveredBlinking, blinkOn, isEraserMode } = opts;
  const effWidth = lineStyle.thin ? Math.max(0.8, width * 0.5) : width;
  const dashArr = getDashArray(lineStyle.dash, effWidth);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawMainPath = () => {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    if (isClosed) ctx.closePath();
  };

  if (fillColor && isClosed) {
    drawMainPath();
    ctx.fillStyle = fillColor;
    ctx.globalAlpha = isHoveredBlinking && !blinkOn ? 0.08 : 0.35;
    ctx.fill();
  }

  let activeColor = color;
  let activeWidth = effWidth;
  if (isHoveredBlinking) {
    const flashColor = isEraserMode ? '#ef4444' : '#2563eb';
    if (blinkOn) {
      activeColor = flashColor;
      activeWidth = effWidth + 2.5;
      ctx.shadowColor = flashColor;
      ctx.shadowBlur = 10;
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = 0.15;
    }
  } else {
    ctx.globalAlpha = alpha;
  }

  ctx.strokeStyle = activeColor;
  ctx.lineWidth = activeWidth;
  if (dashArr) ctx.setLineDash(dashArr);
  drawMainPath();
  ctx.stroke();

  if (lineStyle.arrow !== 'none') {
    const pStart = points[0];
    const pEnd = points[points.length - 1];
    const angle = Math.atan2(pEnd.y - pStart.y, pEnd.x - pStart.x);
    const segLen = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
    if (segLen > 3) {
      const arrowBaseW = lineStyle.thin ? Math.max(2, width * 0.75) : activeWidth;
      if (lineStyle.arrow === 'end' || lineStyle.arrow === 'both') {
        drawArrowHeadOnCanvas(ctx, pEnd, angle, arrowBaseW, lineStyle.arrowSize, lineStyle.arrowFilled, activeColor);
      }
      if (lineStyle.arrow === 'both') {
        drawArrowHeadOnCanvas(ctx, pStart, angle + Math.PI, arrowBaseW, lineStyle.arrowSize, lineStyle.arrowFilled, activeColor);
      }
      if (lineStyle.arrow === 'middle') {
        const mid = { x: (pStart.x + pEnd.x) / 2, y: (pStart.y + pEnd.y) / 2 };
        drawArrowHeadOnCanvas(ctx, mid, angle, arrowBaseW, lineStyle.arrowSize, lineStyle.arrowFilled, activeColor);
      }
    }
  }

  ctx.restore();
}

export function drawStyledStrokeOnPdf(
  page: PDFPage,
  points: PhysPoint[],
  pageHeight: number,
  opts: {
    color: RGB;
    thickness: number;
    opacity: number;
    lineStyle: LineStyleConfig;
  }
) {
  if (points.length < 2) return;
  const { color, thickness, opacity, lineStyle } = opts;
  const effThickness = lineStyle.thin ? Math.max(0.5, thickness * 0.5) : thickness;
  const dashArr = getDashArray(lineStyle.dash, Math.max(1.2, effThickness));

  for (let i = 1; i < points.length; i++) {
    const p1 = points[i - 1];
    const p2 = points[i];
    page.drawLine({
      start: { x: p1.x, y: pageHeight - p1.y },
      end: { x: p2.x, y: pageHeight - p2.y },
      thickness: effThickness,
      color,
      opacity,
      dashArray: dashArr,
    });
  }

  if (lineStyle.arrow !== 'none') {
    const pStart = points[0];
    const pEnd = points[points.length - 1];
    const angle = Math.atan2(pEnd.y - pStart.y, pEnd.x - pStart.x);
    if (Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y) > 2) {
      const arrowT = lineStyle.thin ? Math.max(1.2, thickness * 0.75) : effThickness;
      if (lineStyle.arrow === 'end' || lineStyle.arrow === 'both') {
        drawArrowHeadOnPdf(page, pEnd, angle, pageHeight, arrowT, lineStyle.arrowSize, lineStyle.arrowFilled, color, opacity);
      }
      if (lineStyle.arrow === 'both') {
        drawArrowHeadOnPdf(page, pStart, angle + Math.PI, pageHeight, arrowT, lineStyle.arrowSize, lineStyle.arrowFilled, color, opacity);
      }
      if (lineStyle.arrow === 'middle') {
        const mid = { x: (pStart.x + pEnd.x) / 2, y: (pStart.y + pEnd.y) / 2 };
        drawArrowHeadOnPdf(page, mid, angle, pageHeight, arrowT, lineStyle.arrowSize, lineStyle.arrowFilled, color, opacity);
      }
    }
  }
}

// ============================================================
// Nhóm 1–5: Physics Shape Config & Types
// ============================================================

export type PhysicsShapeKind =
  | 'angle'
  | 'spring'
  | 'support'
  | 'pulley'
  | 'inclined_plane'
  | 'circuit'
  | 'bfield'
  | 'lens'
  | 'mirror'
  | 'prism'
  | 'phasor'
  | 'standing_wave';

export type CircuitComponentType =
  | 'resistor'
  | 'rheostat'
  | 'capacitor'
  | 'var_capacitor'
  | 'inductor'
  | 'transformer'
  | 'dc_source'
  | 'ac_source'
  | 'switch'
  | 'switch_2way'
  | 'lamp'
  | 'ammeter'
  | 'voltmeter'
  | 'galvanometer'
  | 'ohmmeter'
  | 'diode'
  | 'motor'
  | 'fuse'
  | 'ldr'
  | 'thermistor'
  | 'ground'
  | 'wire_jump'
  | 'junction';

export interface PhysicsShapeConfig {
  kind: PhysicsShapeKind;

  // Angle
  angleStyle: 'arc1' | 'arc2' | 'arrow' | 'right';
  angleLabel: string;
  angleRadius: 'sm' | 'md' | 'lg';

  // Spring
  springStyle: 'zigzag' | 'helix';
  springTurns: number;
  springWidth: 'sm' | 'md' | 'lg';
  springHooks: boolean;

  // Support (Hatched surface)
  supportFlip: boolean;
  supportDensity: 'sparse' | 'normal' | 'dense';
  supportAngle: 45 | -45;

  // Pulley
  pulleyType: 'fixed' | 'movable' | 'wheel';
  pulleyRopes: boolean;
  pulleyMount: 'hook' | 'ceiling';

  // Inclined plane
  inclineDir: 'right' | 'left';
  inclineAngle: boolean;
  inclineRightAngle: boolean;
  inclineHatch: boolean;
  inclineBlock: boolean;

  // Circuit
  circuitType: CircuitComponentType;
  resistorStd: 'iec' | 'ieee';
  switchClosed: boolean;
  dcCells: 1 | 2;
  inductorCore: boolean;
  diodeLed: boolean;
  circuitFlip: boolean;
  circuitLabelPos: 'top' | 'bottom' | 'none';

  // Magnetic field (⊗ / ⊙)
  bfieldDir: 'in' | 'out';
  bfieldMode: 'single' | 'grid';
  bfieldRows: number;
  bfieldCols: number;
  bfieldBorder: boolean;

  // Lens
  lensType: 'converging' | 'diverging';
  lensAxis: boolean;
  lensAxisLen: 'sm' | 'md' | 'lg';
  lensFoci: 'none' | 'f' | '2f';
  lensFocalRatio: 'sm' | 'md' | 'lg';
  lensLabels: boolean;

  // Mirror
  mirrorType: 'plane' | 'concave' | 'convex';
  mirrorFlip: boolean;
  mirrorCurve: 'low' | 'med' | 'high';
  mirrorAxis: boolean;

  // Prism
  prismShape: 'equilateral' | 'right_iso' | 'free';
  prismAngleA: boolean;
  prismNormals: boolean;

  // Phasor (Vòng tròn lượng giác / Fresnel)
  phasorAxes: 'ox' | 'oxy' | 'none';
  phasorShowLabels: boolean;
  phasorAmpSymbol: 'A' | 'U0' | 'I0' | 'x';
  phasorSpecialMarks: boolean;
  phasorVectorCount: 0 | 1 | 2;
  phasorAngle1: number;
  phasorAngle2: number;
  phasorProjections: boolean;
  phasorOmega: boolean;

  // Standing wave
  standingEnds: 'fixed_fixed' | 'fixed_free';
  standingLoops: number;
  standingAxis: boolean;
  standingNodes: boolean;
  standingSecondary: 'dashed' | 'faded' | 'solid';
}

export const DEFAULT_PHYSICS_CONFIG: PhysicsShapeConfig = {
  kind: 'spring',

  angleStyle: 'arc1',
  angleLabel: 'α',
  angleRadius: 'md',

  springStyle: 'zigzag',
  springTurns: 8,
  springWidth: 'md',
  springHooks: true,

  supportFlip: false,
  supportDensity: 'normal',
  supportAngle: 45,

  pulleyType: 'fixed',
  pulleyRopes: true,
  pulleyMount: 'ceiling',

  inclineDir: 'right',
  inclineAngle: true,
  inclineRightAngle: true,
  inclineHatch: true,
  inclineBlock: false,

  circuitType: 'resistor',
  resistorStd: 'iec',
  switchClosed: false,
  dcCells: 1,
  inductorCore: false,
  diodeLed: false,
  circuitFlip: false,
  circuitLabelPos: 'top',

  bfieldDir: 'in',
  bfieldMode: 'single',
  bfieldRows: 3,
  bfieldCols: 4,
  bfieldBorder: false,

  lensType: 'converging',
  lensAxis: true,
  lensAxisLen: 'md',
  lensFoci: 'f',
  lensFocalRatio: 'md',
  lensLabels: true,

  mirrorType: 'plane',
  mirrorFlip: false,
  mirrorCurve: 'med',
  mirrorAxis: true,

  prismShape: 'equilateral',
  prismAngleA: true,
  prismNormals: false,

  phasorAxes: 'oxy',
  phasorShowLabels: true,
  phasorAmpSymbol: 'A',
  phasorSpecialMarks: false,
  phasorVectorCount: 1,
  phasorAngle1: 60,
  phasorAngle2: -30,
  phasorProjections: true,
  phasorOmega: true,

  standingEnds: 'fixed_fixed',
  standingLoops: 3,
  standingAxis: true,
  standingNodes: true,
  standingSecondary: 'dashed',
};

export function getPhysicsInteractionMode(
  config: PhysicsShapeConfig
): '2point' | 'box' | '3point' {
  if (config.kind === 'angle') return '3point';
  if (
    config.kind === 'spring' ||
    config.kind === 'support' ||
    config.kind === 'circuit' ||
    (config.kind === 'mirror' && config.mirrorType === 'plane')
  ) {
    return '2point';
  }
  return 'box';
}

export const CIRCUIT_COMPONENTS: { id: CircuitComponentType; label: string; symbol: string }[] = [
  { id: 'resistor', label: 'Điện trở (R)', symbol: 'R' },
  { id: 'rheostat', label: 'Biến trở (Rb)', symbol: 'Rb' },
  { id: 'capacitor', label: 'Tụ điện (C)', symbol: 'C' },
  { id: 'var_capacitor', label: 'Tụ xoay (Cx)', symbol: 'Cx' },
  { id: 'inductor', label: 'Cuộn cảm (L)', symbol: 'L' },
  { id: 'transformer', label: 'Máy biến áp (MBA)', symbol: 'MBA' },
  { id: 'dc_source', label: 'Nguồn 1 chiều (E, r)', symbol: 'E' },
  { id: 'ac_source', label: 'Nguồn xoay chiều (~)', symbol: '~' },
  { id: 'switch', label: 'Khóa K', symbol: 'K' },
  { id: 'switch_2way', label: 'Khóa chuyển mạch (1↔2)', symbol: 'K12' },
  { id: 'lamp', label: 'Bóng đèn (Đ)', symbol: 'Đ' },
  { id: 'ammeter', label: 'Ampe kế (A)', symbol: 'A' },
  { id: 'voltmeter', label: 'Vôn kế (V)', symbol: 'V' },
  { id: 'galvanometer', label: 'Điện kế (G)', symbol: 'G' },
  { id: 'ohmmeter', label: 'Ôm kế (Ω)', symbol: 'Ω' },
  { id: 'diode', label: 'Đi-ốt (D / LED)', symbol: 'D' },
  { id: 'motor', label: 'Động cơ điện (M)', symbol: 'M' },
  { id: 'fuse', label: 'Cầu chì (CC)', symbol: 'CC' },
  { id: 'ldr', label: 'Quang điện trở (LDR)', symbol: 'LDR' },
  { id: 'thermistor', label: 'Điện trở nhiệt (t°)', symbol: 't°' },
  { id: 'ground', label: 'Nối đất (⏚)', symbol: '⏚' },
  { id: 'wire_jump', label: 'Dây bắt chéo (⌒)', symbol: '⌒' },
  { id: 'junction', label: 'Nút nối dây (•)', symbol: '•' },
];

// ============================================================
// Primitives Data Model (Single Source of Truth)
// ============================================================

export interface RenderSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dash?: number[];
  widthFactor?: number;
  alphaFactor?: number;
}

export interface RenderArc {
  cx: number;
  cy: number;
  r: number;
  startAngle: number;
  endAngle: number;
  anticlockwise?: boolean;
  dash?: number[];
  widthFactor?: number;
  alphaFactor?: number;
}

export interface RenderCircle {
  cx: number;
  cy: number;
  r: number;
  filled?: boolean;
  dash?: number[];
  widthFactor?: number;
  alphaFactor?: number;
}

export interface RenderPolygon {
  points: PhysPoint[];
  closed?: boolean;
  filled?: boolean;
  dash?: number[];
  widthFactor?: number;
  alphaFactor?: number;
}

export interface RenderLabel {
  x: number;
  y: number;
  text: string;
  sizeFactor?: number;
  align?: 'left' | 'center' | 'right';
  alphaFactor?: number;
}

export interface RenderPrimitives {
  segments: RenderSegment[];
  arcs: RenderArc[];
  circles: RenderCircle[];
  polygons: RenderPolygon[];
  labels: RenderLabel[];
}

function emptyPrimitives(): RenderPrimitives {
  return { segments: [], arcs: [], circles: [], polygons: [], labels: [] };
}

function makeTransform(origin: PhysPoint, angle: number) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return (lx: number, ly: number): PhysPoint => ({
    x: origin.x + lx * cos - ly * sin,
    y: origin.y + lx * sin + ly * cos,
  });
}

function pushLocalLine(
  out: RenderPrimitives,
  tf: (lx: number, ly: number) => PhysPoint,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts?: { dash?: number[]; widthFactor?: number; alphaFactor?: number }
) {
  const a = tf(x1, y1);
  const b = tf(x2, y2);
  out.segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, ...opts });
}

function pushArrowLines(
  out: RenderPrimitives,
  tip: PhysPoint,
  angle: number,
  len: number,
  halfW: number,
  widthFactor = 1
) {
  const tri = getArrowTriangle(tip, angle, len, halfW);
  out.segments.push(
    { x1: tri.left.x, y1: tri.left.y, x2: tri.tip.x, y2: tri.tip.y, widthFactor },
    { x1: tri.tip.x, y1: tri.tip.y, x2: tri.right.x, y2: tri.right.y, widthFactor }
  );
}

function addHatchAlongSegment(
  out: RenderPrimitives,
  p1: PhysPoint,
  p2: PhysPoint,
  flip: boolean,
  spacing: number,
  hatchLen: number,
  hatchAngleDeg: 45 | -45
) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  if (len < 4) return;
  const ux = dx / len;
  const uy = dy / len;
  // Normal side
  const side = flip ? -1 : 1;
  const nx = -uy * side;
  const ny = ux * side;
  const slope = hatchAngleDeg === 45 ? -1 : 1;
  const count = Math.max(2, Math.floor(len / spacing));
  const step = len / count;

  for (let i = 0; i <= count; i++) {
    const t = i * step;
    const bx = p1.x + ux * t;
    const by = p1.y + uy * t;
    const tx = bx + nx * hatchLen + ux * slope * hatchLen * 0.55;
    const ty = by + ny * hatchLen + uy * slope * hatchLen * 0.55;
    out.segments.push({
      x1: bx,
      y1: by,
      x2: tx,
      y2: ty,
      widthFactor: 0.5,
      alphaFactor: 0.85,
    });
  }
}

// ============================================================
// Geometry Builders per Physics Kind
// ============================================================

function buildAngle(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[], baseWidth: number) {
  const v = points[0];
  const r1 = points[1];
  if (!v || !r1) return;
  const d1 = Math.hypot(r1.x - v.x, r1.y - v.y);
  if (d1 < 2) return;

  out.segments.push({ x1: v.x, y1: v.y, x2: r1.x, y2: r1.y, widthFactor: 0.75 });

  const r2 = points[2];
  if (!r2) {
    // Draft ray 1 preview
    out.circles.push({ cx: v.x, cy: v.y, r: Math.max(2, baseWidth * 0.9), filled: true });
    return;
  }
  const d2 = Math.hypot(r2.x - v.x, r2.y - v.y);
  if (d2 < 2) return;

  const a1 = Math.atan2(r1.y - v.y, r1.x - v.x);
  let a2 = Math.atan2(r2.y - v.y, r2.x - v.x);
  if (config.angleStyle === 'right') {
    // Snap ray2 to perpendicular nearest to cursor
    const perpA = a1 + Math.PI / 2;
    const perpB = a1 - Math.PI / 2;
    const diffA = Math.abs(Math.atan2(Math.sin(a2 - perpA), Math.cos(a2 - perpA)));
    const diffB = Math.abs(Math.atan2(Math.sin(a2 - perpB), Math.cos(a2 - perpB)));
    a2 = diffA <= diffB ? perpA : perpB;
  }

  const end2 = { x: v.x + Math.cos(a2) * d2, y: v.y + Math.sin(a2) * d2 };
  out.segments.push({ x1: v.x, y1: v.y, x2: end2.x, y2: end2.y, widthFactor: 0.75 });

  const radiusMult = config.angleRadius === 'sm' ? 0.68 : config.angleRadius === 'lg' ? 1.45 : 1;
  const maxR = Math.min(d1, d2) * 0.65;
  const baseR = Math.max(10, Math.min(maxR, Math.min(d1, d2) * 0.34 * radiusMult));

  let delta = a2 - a1;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const anticlockwise = delta < 0;
  const midAngle = a1 + delta / 2;

  if (config.angleStyle === 'right') {
    const s = Math.max(8, Math.min(baseR, 26));
    const u1x = Math.cos(a1) * s;
    const u1y = Math.sin(a1) * s;
    const u2x = Math.cos(a2) * s;
    const u2y = Math.sin(a2) * s;
    out.segments.push(
      { x1: v.x + u1x, y1: v.y + u1y, x2: v.x + u1x + u2x, y2: v.y + u1y + u2y, widthFactor: 0.65 },
      { x1: v.x + u2x, y1: v.y + u2y, x2: v.x + u1x + u2x, y2: v.y + u1y + u2y, widthFactor: 0.65 }
    );
    if (config.angleLabel.trim()) {
      out.labels.push({
        x: v.x + Math.cos(midAngle) * (s * 1.85),
        y: v.y + Math.sin(midAngle) * (s * 1.85),
        text: config.angleLabel.trim(),
        sizeFactor: 0.9,
      });
    }
    return;
  }

  out.arcs.push({
    cx: v.x,
    cy: v.y,
    r: baseR,
    startAngle: a1,
    endAngle: a2,
    anticlockwise,
    widthFactor: 0.65,
  });

  if (config.angleStyle === 'arc2') {
    out.arcs.push({
      cx: v.x,
      cy: v.y,
      r: baseR + Math.max(3.5, baseR * 0.2),
      startAngle: a1,
      endAngle: a2,
      anticlockwise,
      widthFactor: 0.6,
    });
  } else if (config.angleStyle === 'arrow') {
    const tip = { x: v.x + Math.cos(a2) * baseR, y: v.y + Math.sin(a2) * baseR };
    const tangent = a2 + (anticlockwise ? -Math.PI / 2 : Math.PI / 2);
    pushArrowLines(out, tip, tangent, Math.max(6, baseR * 0.34), Math.max(3, baseR * 0.16), 0.65);
  }

  const label = config.angleLabel.trim();
  if (label) {
    const labelDist = baseR + (config.angleStyle === 'arc2' ? Math.max(15, baseR * 0.52) : Math.max(12, baseR * 0.42));
    out.labels.push({
      x: v.x + Math.cos(midAngle) * labelDist,
      y: v.y + Math.sin(midAngle) * labelDist,
      text: label,
      sizeFactor: 0.95,
    });
  }
}

function buildSpring(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const p1 = points[0];
  const p2 = points[points.length - 1];
  if (!p1 || !p2) return;
  const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (len < 6) return;

  const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const tf = makeTransform(p1, angle);
  const turns = Math.min(16, Math.max(4, Math.round(config.springTurns || 8)));
  const ampMult = config.springWidth === 'sm' ? 0.68 : config.springWidth === 'lg' ? 1.4 : 1;
  const amp = Math.max(4, Math.min(len * 0.18, 14 * ampMult));
  const lead = config.springHooks ? Math.min(len * 0.12, 22) : 0;
  const bodyLen = len - lead * 2;
  const pts: PhysPoint[] = [tf(0, 0)];

  if (lead > 0) {
    pts.push(tf(lead, 0));
  }

  if (config.springStyle === 'helix') {
    const samples = turns * 18;
    const pitch = bodyLen / turns;
    const rx = Math.min(amp * 0.72, pitch * 0.45);
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const theta = u * turns * Math.PI * 2;
      const lx = lead + u * bodyLen + Math.sin(theta) * rx * 0.65;
      const ly = -Math.sin(theta) * amp;
      // Smooth loop: advance smoothly with cosine offset
      const cx = lead + u * bodyLen - rx * 0.45 * Math.sin(theta);
      void lx;
      pts.push(tf(cx, ly));
    }
    pts.push(tf(lead + bodyLen, 0));
  } else {
    const step = bodyLen / (turns * 2);
    for (let i = 0; i < turns; i++) {
      const xPeak = lead + (i * 2 + 0.5) * step;
      const xValley = lead + (i * 2 + 1.5) * step;
      pts.push(tf(xPeak, -amp));
      pts.push(tf(xValley, amp));
    }
    pts.push(tf(lead + bodyLen, 0));
  }

  if (lead > 0) {
    pts.push(tf(len, 0));
  }

  out.polygons.push({ points: pts, closed: false });
}

function buildSupport(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const p1 = points[0];
  const p2 = points[points.length - 1];
  if (!p1 || !p2) return;
  const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (len < 4) return;

  out.segments.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });

  const spacing = config.supportDensity === 'sparse' ? 18 : config.supportDensity === 'dense' ? 8 : 12;
  const hatchLen = config.supportDensity === 'sparse' ? 11 : config.supportDensity === 'dense' ? 7 : 9;
  addHatchAlongSegment(out, p1, p2, config.supportFlip, spacing, hatchLen, config.supportAngle);
}

function buildPulley(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 6 || b.height < 6) return;

  const size = Math.min(b.width, b.height);
  const cx = b.cx;
  const r = config.pulleyRopes ? size * 0.28 : size * 0.34;
  const cy =
    config.pulleyType === 'fixed'
      ? b.minY + size * (config.pulleyRopes ? 0.38 : 0.52)
      : config.pulleyType === 'movable'
      ? b.minY + size * 0.42
      : b.cy;

  // Wheel
  out.circles.push({ cx, cy, r });
  out.circles.push({ cx, cy, r: Math.max(2, r * 0.14), filled: true });

  // Vertical ropes
  if (config.pulleyRopes) {
    const ropeBottom = b.maxY;
    const ropeTop = b.minY;
    if (config.pulleyType === 'movable') {
      out.segments.push(
        { x1: cx - r, y1: cy, x2: cx - r, y2: ropeTop, widthFactor: 0.72 },
        { x1: cx + r, y1: cy, x2: cx + r, y2: ropeTop, widthFactor: 0.72 }
      );
    } else {
      out.segments.push(
        { x1: cx - r, y1: cy, x2: cx - r, y2: ropeBottom, widthFactor: 0.72 },
        { x1: cx + r, y1: cy, x2: cx + r, y2: ropeBottom, widthFactor: 0.72 }
      );
    }
  }

  // Mount / Hook
  if (config.pulleyType === 'fixed') {
    const topY = b.minY;
    out.segments.push({ x1: cx, y1: cy, x2: cx, y2: topY, widthFactor: 0.8 });
    if (config.pulleyMount === 'ceiling') {
      const halfBar = Math.max(r * 1.15, 16);
      const pL = { x: cx - halfBar, y: topY };
      const pR = { x: cx + halfBar, y: topY };
      out.segments.push({ x1: pL.x, y1: pL.y, x2: pR.x, y2: pR.y });
      addHatchAlongSegment(out, pL, pR, true, Math.max(6, halfBar * 0.35), Math.max(5, r * 0.3), 45);
    } else {
      out.arcs.push({ cx, cy: topY + r * 0.18, r: r * 0.22, startAngle: Math.PI * 0.2, endAngle: Math.PI * 1.5, widthFactor: 0.75 });
    }
  } else if (config.pulleyType === 'movable') {
    const botY = Math.min(b.maxY, cy + r * 1.9);
    out.segments.push({ x1: cx, y1: cy, x2: cx, y2: botY, widthFactor: 0.8 });
    out.arcs.push({ cx, cy: botY, r: r * 0.2, startAngle: -Math.PI * 0.1, endAngle: Math.PI * 1.2, widthFactor: 0.75 });
  }
}

function buildInclinedPlane(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 8 || b.height < 8) return;

  const isRight = config.inclineDir === 'right';
  // right (◣): vertical edge on left, slopes down to bottom-right
  // left (◢): vertical edge on right, slopes down to bottom-left
  const apex: PhysPoint = isRight ? { x: b.minX, y: b.minY } : { x: b.maxX, y: b.minY };
  const corner90: PhysPoint = isRight ? { x: b.minX, y: b.maxY } : { x: b.maxX, y: b.maxY };
  const foot: PhysPoint = isRight ? { x: b.maxX, y: b.maxY } : { x: b.minX, y: b.maxY };

  out.polygons.push({ points: [apex, corner90, foot], closed: true });

  if (config.inclineHatch) {
    const pL = { x: b.minX, y: b.maxY };
    const pR = { x: b.maxX, y: b.maxY };
    addHatchAlongSegment(out, pL, pR, false, Math.max(8, b.width * 0.08), Math.max(6, Math.min(12, b.height * 0.09)), 45);
  }

  if (config.inclineRightAngle) {
    const s = Math.max(6, Math.min(18, Math.min(b.width, b.height) * 0.14));
    const sx = isRight ? 1 : -1;
    out.segments.push(
      { x1: corner90.x + sx * s, y1: corner90.y, x2: corner90.x + sx * s, y2: corner90.y - s, widthFactor: 0.6 },
      { x1: corner90.x, y1: corner90.y - s, x2: corner90.x + sx * s, y2: corner90.y - s, widthFactor: 0.6 }
    );
  }

  const slopeAngle = Math.atan2(foot.y - apex.y, foot.x - apex.x);
  if (config.inclineAngle) {
    const r = Math.max(12, Math.min(34, Math.min(b.width, b.height) * 0.28));
    if (isRight) {
      const aHyp = Math.atan2(apex.y - foot.y, apex.x - foot.x);
      out.arcs.push({ cx: foot.x, cy: foot.y, r, startAngle: Math.PI, endAngle: aHyp, widthFactor: 0.65 });
      const mid = (Math.PI + aHyp) / 2;
      out.labels.push({
        x: foot.x + Math.cos(mid) * (r + 11),
        y: foot.y + Math.sin(mid) * (r + 11),
        text: 'α',
        sizeFactor: 0.9,
      });
    } else {
      const aHyp = Math.atan2(apex.y - foot.y, apex.x - foot.x);
      out.arcs.push({ cx: foot.x, cy: foot.y, r, startAngle: aHyp, endAngle: 0, widthFactor: 0.65 });
      const mid = aHyp / 2;
      out.labels.push({
        x: foot.x + Math.cos(mid) * (r + 11),
        y: foot.y + Math.sin(mid) * (r + 11),
        text: 'α',
        sizeFactor: 0.9,
      });
    }
  }

  if (config.inclineBlock) {
    const slopeLen = Math.hypot(foot.x - apex.x, foot.y - apex.y);
    const bw = Math.max(14, Math.min(48, slopeLen * 0.22));
    const bh = bw * 0.68;
    const tMid = 0.42;
    const baseMid = {
      x: apex.x + (foot.x - apex.x) * tMid,
      y: apex.y + (foot.y - apex.y) * tMid,
    };
    const ux = (foot.x - apex.x) / slopeLen;
    const uy = (foot.y - apex.y) / slopeLen;
    // Outward normal pointing UP from slope
    let nx = uy;
    let ny = -ux;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    void slopeAngle;
    const p1 = { x: baseMid.x - ux * (bw / 2), y: baseMid.y - uy * (bw / 2) };
    const p2 = { x: baseMid.x + ux * (bw / 2), y: baseMid.y + uy * (bw / 2) };
    const p3 = { x: p2.x + nx * bh, y: p2.y + ny * bh };
    const p4 = { x: p1.x + nx * bh, y: p1.y + ny * bh };
    out.polygons.push({ points: [p1, p2, p3, p4], closed: true, widthFactor: 0.9 });
  }
}

function buildCircuit(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const p1 = points[0];
  const p2 = points[points.length - 1];
  if (!p1 || !p2) return;
  const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (len < 10) return;

  const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const tf = makeTransform(p1, angle);
  const midX = len / 2;
  const bodyW = Math.min(len * 0.56, Math.max(18, len * 0.48));
  const bodyH = Math.min(bodyW * 0.44, 24);
  const leftEnd = midX - bodyW / 2;
  const rightEnd = midX + bodyW / 2;
  const dir = config.circuitFlip ? -1 : 1;

  // Lead wires (for battery/capacitor/switch we stop precisely at component ends)
  const type = config.circuitType;
  let gapL = leftEnd;
  let gapR = rightEnd;

  const drawLabel = (text: string, offsetDist?: number) => {
    if (config.circuitLabelPos === 'none' || !text) return;
    const dist = offsetDist ?? bodyH * 0.95 + 11;
    const ly = config.circuitLabelPos === 'top' ? -dist : dist;
    const pos = tf(midX, ly);
    out.labels.push({ x: pos.x, y: pos.y, text, sizeFactor: 0.92 });
  };

  if (type === 'resistor' || type === 'rheostat') {
    if (config.resistorStd === 'ieee') {
      const zPts: PhysPoint[] = [tf(leftEnd, 0)];
      const segs = 6;
      const step = bodyW / segs;
      for (let i = 0; i < segs; i++) {
        zPts.push(tf(leftEnd + (i + 0.5) * step, i % 2 === 0 ? -bodyH * 0.55 : bodyH * 0.55));
      }
      zPts.push(tf(rightEnd, 0));
      out.polygons.push({ points: zPts, closed: false });
    } else {
      out.polygons.push({
        points: [
          tf(leftEnd, -bodyH / 2),
          tf(rightEnd, -bodyH / 2),
          tf(rightEnd, bodyH / 2),
          tf(leftEnd, bodyH / 2),
        ],
        closed: true,
      });
    }
    if (type === 'rheostat') {
      const s = config.circuitFlip ? -1 : 1;
      const a1 = tf(midX - bodyW * 0.42 * s, bodyH * 0.95);
      const a2 = tf(midX + bodyW * 0.42 * s, -bodyH * 0.95);
      out.segments.push({ x1: a1.x, y1: a1.y, x2: a2.x, y2: a2.y, widthFactor: 0.8 });
      const ang = Math.atan2(a2.y - a1.y, a2.x - a1.x);
      pushArrowLines(out, a2, ang, Math.max(6, bodyH * 0.48), Math.max(3, bodyH * 0.24), 0.8);
      drawLabel('Rb', bodyH + 13);
    } else {
      drawLabel('R');
    }
  } else if (type === 'capacitor') {
    const gap = Math.max(5, Math.min(12, bodyW * 0.22));
    gapL = midX - gap / 2;
    gapR = midX + gap / 2;
    const plateH = Math.max(10, bodyH * 1.15);
    pushLocalLine(out, tf, gapL, -plateH / 2, gapL, plateH / 2);
    pushLocalLine(out, tf, gapR, -plateH / 2, gapR, plateH / 2);
    drawLabel('C', plateH * 0.5 + 12);
  } else if (type === 'var_capacitor') {
    const gap = Math.max(5, Math.min(12, bodyW * 0.22));
    gapL = midX - gap / 2;
    gapR = midX + gap / 2;
    const plateH = Math.max(10, bodyH * 1.15);
    pushLocalLine(out, tf, gapL, -plateH / 2, gapL, plateH / 2);
    pushLocalLine(out, tf, gapR, -plateH / 2, gapR, plateH / 2);
    const a1 = tf(midX - gap * 1.7 * dir, plateH * 0.62);
    const a2 = tf(midX + gap * 1.7 * dir, -plateH * 0.62);
    out.segments.push({ x1: a1.x, y1: a1.y, x2: a2.x, y2: a2.y, widthFactor: 0.78 });
    const ang = Math.atan2(a2.y - a1.y, a2.x - a1.x);
    pushArrowLines(out, a2, ang, Math.max(5, plateH * 0.26), Math.max(2.5, plateH * 0.13), 0.78);
    drawLabel('C', plateH * 0.5 + 13);
  } else if (type === 'inductor') {
    const loops = 4;
    const rLoop = bodyW / (loops * 2);
    for (let i = 0; i < loops; i++) {
      const cLocal = tf(leftEnd + rLoop * (i * 2 + 1), 0);
      out.arcs.push({
        cx: cLocal.x,
        cy: cLocal.y,
        r: rLoop,
        startAngle: angle + Math.PI,
        endAngle: angle,
      });
    }
    if (config.inductorCore) {
      pushLocalLine(out, tf, leftEnd, -rLoop - 5, rightEnd, -rLoop - 5, { widthFactor: 0.7 });
      pushLocalLine(out, tf, leftEnd, -rLoop - 9, rightEnd, -rLoop - 9, { widthFactor: 0.7 });
    }
    drawLabel('L', rLoop + (config.inductorCore ? 20 : 12));
  } else if (type === 'transformer') {
    gapL = 0;
    gapR = len;
    const coreH = Math.max(22, Math.min(bodyW * 0.9, 44));
    const loops = 3;
    const rLoop = coreH / (loops * 2);
    const coreGap = Math.max(4, Math.min(8, bodyW * 0.14));
    const leftCoilX = midX - coreGap - rLoop * 0.45;
    const rightCoilX = midX + coreGap + rLoop * 0.45;

    // Iron core (2 vertical bars)
    pushLocalLine(out, tf, midX - coreGap * 0.32, -coreH * 0.55, midX - coreGap * 0.32, coreH * 0.55, { widthFactor: 0.75 });
    pushLocalLine(out, tf, midX + coreGap * 0.32, -coreH * 0.55, midX + coreGap * 0.32, coreH * 0.55, { widthFactor: 0.75 });

    // Primary coil (arcs bulge right toward core)
    for (let i = 0; i < loops; i++) {
      const cy = -coreH / 2 + rLoop * (i * 2 + 1);
      const cLocal = tf(leftCoilX, cy);
      out.arcs.push({
        cx: cLocal.x,
        cy: cLocal.y,
        r: rLoop,
        startAngle: angle - Math.PI / 2,
        endAngle: angle + Math.PI / 2,
      });
    }
    // Secondary coil (arcs bulge left toward core)
    for (let i = 0; i < loops; i++) {
      const cy = -coreH / 2 + rLoop * (i * 2 + 1);
      const cLocal = tf(rightCoilX, cy);
      out.arcs.push({
        cx: cLocal.x,
        cy: cLocal.y,
        r: rLoop,
        startAngle: angle + Math.PI / 2,
        endAngle: angle + (Math.PI * 3) / 2,
      });
    }
    // 4 lead wires
    pushLocalLine(out, tf, 0, -coreH / 2, leftCoilX, -coreH / 2);
    pushLocalLine(out, tf, 0, coreH / 2, leftCoilX, coreH / 2);
    pushLocalLine(out, tf, rightCoilX, -coreH / 2, len, -coreH / 2);
    pushLocalLine(out, tf, rightCoilX, coreH / 2, len, coreH / 2);
    drawLabel('MBA', coreH * 0.55 + 11);
  } else if (type === 'dc_source') {
    const cells = config.dcCells;
    const pairGap = Math.max(5, Math.min(10, bodyW * 0.16));
    const cellSpan = Math.max(6, Math.min(12, bodyW * 0.2));
    const totalSpan = cells === 1 ? pairGap : pairGap * 2 + cellSpan;
    gapL = midX - totalSpan / 2;
    gapR = midX + totalSpan / 2;
    const longH = Math.max(12, bodyH * 1.2);
    const shortH = longH * 0.52;

    for (let i = 0; i < cells; i++) {
      const cx = gapL + i * (pairGap + cellSpan);
      const posX = dir === 1 ? cx : cx + pairGap;
      const negX = dir === 1 ? cx + pairGap : cx;
      pushLocalLine(out, tf, posX, -longH / 2, posX, longH / 2, { widthFactor: 0.9 });
      pushLocalLine(out, tf, negX, -shortH / 2, negX, shortH / 2, { widthFactor: 1.8 });
    }
    // + / - indicators
    const plusPos = tf(dir === 1 ? gapL - 8 : gapR + 8, -longH * 0.45);
    const minusPos = tf(dir === 1 ? gapR + 8 : gapL - 8, -longH * 0.45);
    out.labels.push(
      { x: plusPos.x, y: plusPos.y, text: '+', sizeFactor: 0.8 },
      { x: minusPos.x, y: minusPos.y, text: '-', sizeFactor: 0.8 }
    );
    drawLabel('E, r', longH * 0.5 + 12);
  } else if (
    type === 'ac_source' ||
    type === 'lamp' ||
    type === 'ammeter' ||
    type === 'voltmeter' ||
    type === 'galvanometer' ||
    type === 'ohmmeter' ||
    type === 'motor'
  ) {
    const r = Math.max(9, Math.min(bodyW * 0.48, 18));
    gapL = midX - r;
    gapR = midX + r;
    const center = tf(midX, 0);
    out.circles.push({ cx: center.x, cy: center.y, r });
    if (type === 'lamp') {
      const d = r * 0.7;
      pushLocalLine(out, tf, midX - d, -d, midX + d, d, { widthFactor: 0.85 });
      pushLocalLine(out, tf, midX - d, d, midX + d, -d, { widthFactor: 0.85 });
      drawLabel('Đ', r + 11);
    } else if (type === 'ac_source') {
      const wavePts: PhysPoint[] = [];
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        wavePts.push(tf(midX - r * 0.55 + u * r * 1.1, -Math.sin(u * Math.PI * 2) * r * 0.34));
      }
      out.polygons.push({ points: wavePts, closed: false, widthFactor: 0.85 });
      drawLabel('~', r + 11);
    } else if (type === 'ammeter') {
      out.labels.push({ x: center.x, y: center.y, text: 'A', sizeFactor: 0.95 });
    } else if (type === 'voltmeter') {
      out.labels.push({ x: center.x, y: center.y, text: 'V', sizeFactor: 0.95 });
    } else if (type === 'galvanometer') {
      out.labels.push({ x: center.x, y: center.y, text: 'G', sizeFactor: 0.95 });
    } else if (type === 'ohmmeter') {
      out.labels.push({ x: center.x, y: center.y, text: 'Ω', sizeFactor: 0.92 });
    } else if (type === 'motor') {
      out.labels.push({ x: center.x, y: center.y, text: 'M', sizeFactor: 0.92 });
    }
  } else if (type === 'switch') {
    const rDot = Math.max(2, Math.min(4, bodyW * 0.08));
    const cL = tf(leftEnd, 0);
    const cR = tf(rightEnd, 0);
    out.circles.push({ cx: cL.x, cy: cL.y, r: rDot, filled: false, widthFactor: 0.85 });
    out.circles.push({ cx: cR.x, cy: cR.y, r: rDot, filled: false, widthFactor: 0.85 });
    if (config.switchClosed) {
      pushLocalLine(out, tf, leftEnd + rDot, 0, rightEnd - rDot, 0);
    } else {
      pushLocalLine(out, tf, leftEnd + rDot, 0, rightEnd - bodyW * 0.14, -bodyH * 0.85);
    }
    drawLabel('K', bodyH * 0.9 + 11);
  } else if (type === 'switch_2way') {
    gapR = len;
    const rDot = Math.max(2, Math.min(3.8, bodyW * 0.075));
    const branchY = Math.max(7, bodyH * 0.65);
    const cL = tf(leftEnd, 0);
    const c1 = tf(rightEnd, -branchY);
    const c2 = tf(rightEnd, branchY);
    out.circles.push(
      { cx: cL.x, cy: cL.y, r: rDot, filled: false, widthFactor: 0.85 },
      { cx: c1.x, cy: c1.y, r: rDot, filled: false, widthFactor: 0.85 },
      { cx: c2.x, cy: c2.y, r: rDot, filled: false, widthFactor: 0.85 }
    );
    const targetY = config.switchClosed ? branchY : -branchY;
    pushLocalLine(out, tf, leftEnd + rDot, 0, rightEnd - rDot * 0.9, targetY * 0.92);
    pushLocalLine(out, tf, rightEnd + rDot, -branchY, len, -branchY);
    pushLocalLine(out, tf, rightEnd + rDot, branchY, len, branchY);
    if (config.circuitLabelPos !== 'none') {
      const l1 = tf(rightEnd + 2, -branchY - 8);
      const l2 = tf(rightEnd + 2, branchY + 8);
      out.labels.push(
        { x: l1.x, y: l1.y, text: '1', sizeFactor: 0.72 },
        { x: l2.x, y: l2.y, text: '2', sizeFactor: 0.72 }
      );
    }
    drawLabel('K', branchY + 14);
  } else if (type === 'fuse') {
    out.polygons.push({
      points: [
        tf(leftEnd, -bodyH / 2),
        tf(rightEnd, -bodyH / 2),
        tf(rightEnd, bodyH / 2),
        tf(leftEnd, bodyH / 2),
      ],
      closed: true,
    });
    pushLocalLine(out, tf, leftEnd, 0, rightEnd, 0, { widthFactor: 0.85 });
    drawLabel('CC');
  } else if (type === 'ldr') {
    out.polygons.push({
      points: [
        tf(leftEnd, -bodyH / 2),
        tf(rightEnd, -bodyH / 2),
        tf(rightEnd, bodyH / 2),
        tf(leftEnd, bodyH / 2),
      ],
      closed: true,
    });
    for (const off of [-bodyW * 0.18, bodyW * 0.08]) {
      const s = tf(midX + off - 7 * dir, -bodyH * 1.45);
      const e = tf(midX + off + 1 * dir, -bodyH * 0.65);
      out.segments.push({ x1: s.x, y1: s.y, x2: e.x, y2: e.y, widthFactor: 0.65 });
      const ang = Math.atan2(e.y - s.y, e.x - s.x);
      pushArrowLines(out, e, ang, Math.max(4, bodyH * 0.25), Math.max(2, bodyH * 0.12), 0.65);
    }
    drawLabel('LDR', bodyH * 1.45 + 10);
  } else if (type === 'thermistor') {
    out.polygons.push({
      points: [
        tf(leftEnd, -bodyH / 2),
        tf(rightEnd, -bodyH / 2),
        tf(rightEnd, bodyH / 2),
        tf(leftEnd, bodyH / 2),
      ],
      closed: true,
    });
    const xFoot = midX - bodyW * 0.42;
    pushLocalLine(out, tf, xFoot - 6, bodyH * 0.88, xFoot, bodyH * 0.88, { widthFactor: 0.78 });
    pushLocalLine(out, tf, xFoot, bodyH * 0.88, midX + bodyW * 0.42, -bodyH * 0.88, { widthFactor: 0.78 });
    drawLabel('t°', bodyH + 11);
  } else if (type === 'ground') {
    gapL = 0;
    gapR = len;
    const baseW = Math.max(10, Math.min(len * 0.42, 22));
    const endX = config.circuitFlip ? 0 : len;
    const step = config.circuitFlip ? -Math.max(4, baseW * 0.24) : Math.max(4, baseW * 0.24);
    pushLocalLine(out, tf, config.circuitFlip ? len : 0, 0, endX, 0);
    pushLocalLine(out, tf, endX, -baseW / 2, endX, baseW / 2);
    pushLocalLine(out, tf, endX + step, -baseW * 0.32, endX + step, baseW * 0.32);
    pushLocalLine(out, tf, endX + step * 2, -baseW * 0.15, endX + step * 2, baseW * 0.15);
  } else if (type === 'wire_jump') {
    const r = Math.max(6, Math.min(bodyW * 0.3, 14));
    gapL = midX - r;
    gapR = midX + r;
    const c = tf(midX, 0);
    out.arcs.push({
      cx: c.x,
      cy: c.y,
      r,
      startAngle: config.circuitFlip ? angle : angle + Math.PI,
      endAngle: config.circuitFlip ? angle + Math.PI : angle,
    });
  } else if (type === 'junction') {
    gapL = 0;
    gapR = len;
    pushLocalLine(out, tf, 0, 0, len, 0);
    const c = tf(midX, 0);
    out.circles.push({ cx: c.x, cy: c.y, r: Math.max(3, Math.min(6, bodyW * 0.12)), filled: true });
  } else if (type === 'diode') {
    const half = Math.max(7, Math.min(bodyW * 0.34, 14));
    gapL = midX - half;
    gapR = midX + half;
    const pTriA = tf(midX - half * dir, -half * 0.85);
    const pTriB = tf(midX - half * dir, half * 0.85);
    const pTriC = tf(midX + half * dir, 0);
    out.polygons.push({ points: [pTriA, pTriB, pTriC], closed: true });
    pushLocalLine(out, tf, midX + half * dir, -half * 0.85, midX + half * dir, half * 0.85);
    if (config.diodeLed) {
      for (const off of [-half * 0.25, half * 0.25]) {
        const s = tf(midX + off, -half * 1.05);
        const e = tf(midX + off + half * 0.55 * dir, -half * 1.75);
        out.segments.push({ x1: s.x, y1: s.y, x2: e.x, y2: e.y, widthFactor: 0.65 });
        const ang = Math.atan2(e.y - s.y, e.x - s.x);
        pushArrowLines(out, e, ang, Math.max(4, half * 0.35), Math.max(2, half * 0.18), 0.65);
      }
    }
    drawLabel(config.diodeLed ? 'LED' : 'D', half + (config.diodeLed ? 19 : 11));
  }

  // Lead wires
  if (gapL > 1) pushLocalLine(out, tf, 0, 0, gapL, 0);
  if (gapR < len - 1) pushLocalLine(out, tf, gapR, 0, len, 0);
}

function buildBField(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 6 || b.height < 6) return;

  const drawSymbol = (cx: number, cy: number, r: number) => {
    out.circles.push({ cx, cy, r });
    if (config.bfieldDir === 'in') {
      const d = r * 0.68;
      out.segments.push(
        { x1: cx - d, y1: cy - d, x2: cx + d, y2: cy + d, widthFactor: 0.85 },
        { x1: cx - d, y1: cy + d, x2: cx + d, y2: cy - d, widthFactor: 0.85 }
      );
    } else {
      out.circles.push({ cx, cy, r: Math.max(1.8, r * 0.28), filled: true });
    }
  };

  if (config.bfieldMode === 'single') {
    const r = Math.max(6, Math.min(b.width, b.height) * 0.44);
    drawSymbol(b.cx, b.cy, r);
    return;
  }

  const rows = Math.min(8, Math.max(1, Math.round(config.bfieldRows || 3)));
  const cols = Math.min(8, Math.max(1, Math.round(config.bfieldCols || 4)));
  const cellW = b.width / cols;
  const cellH = b.height / rows;
  const r = Math.max(4, Math.min(cellW, cellH) * 0.26);

  if (config.bfieldBorder) {
    const dash = [6, 5];
    out.segments.push(
      { x1: b.minX, y1: b.minY, x2: b.maxX, y2: b.minY, dash, widthFactor: 0.55 },
      { x1: b.maxX, y1: b.minY, x2: b.maxX, y2: b.maxY, dash, widthFactor: 0.55 },
      { x1: b.maxX, y1: b.maxY, x2: b.minX, y2: b.maxY, dash, widthFactor: 0.55 },
      { x1: b.minX, y1: b.maxY, x2: b.minX, y2: b.minY, dash, widthFactor: 0.55 }
    );
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      drawSymbol(b.minX + (col + 0.5) * cellW, b.minY + (row + 0.5) * cellH, r);
    }
  }
}

function buildLens(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 10 || b.height < 16) return;

  const cx = b.cx;
  const cy = b.cy;
  const halfH = b.height * 0.45;
  const top = { x: cx, y: cy - halfH };
  const bot = { x: cx, y: cy + halfH };

  // Optical axis
  if (config.lensAxis) {
    const lenMult = config.lensAxisLen === 'sm' ? 0.42 : config.lensAxisLen === 'lg' ? 0.65 : 0.52;
    const halfW = b.width * lenMult;
    out.segments.push({
      x1: cx - halfW,
      y1: cy,
      x2: cx + halfW,
      y2: cy,
      widthFactor: 0.5,
    });
  }

  // Lens vertical stem
  out.segments.push({ x1: top.x, y1: top.y, x2: bot.x, y2: bot.y });

  const arrLen = Math.max(7, Math.min(18, halfH * 0.16));
  const arrW = arrLen * 0.55;
  if (config.lensType === 'converging') {
    pushArrowLines(out, top, -Math.PI / 2, arrLen, arrW, 1);
    pushArrowLines(out, bot, Math.PI / 2, arrLen, arrW, 1);
  } else {
    pushArrowLines(out, top, Math.PI / 2, arrLen, arrW, 1);
    pushArrowLines(out, bot, -Math.PI / 2, arrLen, arrW, 1);
  }

  // Origin O & Foci
  const dotR = Math.max(2, Math.min(3.6, b.height * 0.02));
  if (config.lensLabels) {
    out.circles.push({ cx, cy, r: dotR, filled: true });
    out.labels.push({ x: cx - 10, y: cy + 13, text: 'O', sizeFactor: 0.88 });
  }

  if (config.lensFoci !== 'none') {
    const fRatio = config.lensFocalRatio === 'sm' ? 0.18 : config.lensFocalRatio === 'lg' ? 0.34 : 0.25;
    const fDist = b.width * fRatio;
    const fociPoints: { x: number; label: string }[] = [
      { x: cx - fDist, label: 'F' },
      { x: cx + fDist, label: "F'" },
    ];
    if (config.lensFoci === '2f') {
      fociPoints.push(
        { x: cx - fDist * 2, label: '2F' },
        { x: cx + fDist * 2, label: "2F'" }
      );
    }
    for (const fp of fociPoints) {
      out.circles.push({ cx: fp.x, cy, r: dotR * 0.9, filled: true });
      if (config.lensLabels) {
        out.labels.push({ x: fp.x, y: cy + 14, text: fp.label, sizeFactor: 0.85 });
      }
    }
  }
}

function buildMirror(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  if (config.mirrorType === 'plane') {
    const p1 = points[0];
    const p2 = points[points.length - 1];
    if (!p1 || !p2) return;
    out.segments.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
    addHatchAlongSegment(out, p1, p2, config.mirrorFlip, 11, 8, 45);
    return;
  }

  // Spherical mirror (concave / convex)
  const b = getStrokeBounds(points);
  if (b.width < 12 || b.height < 16) return;

  const isConcave = config.mirrorType === 'concave';
  const curveMult = config.mirrorCurve === 'low' ? 0.14 : config.mirrorCurve === 'high' ? 0.34 : 0.24;
  const sag = Math.max(8, Math.min(b.width * 0.4, b.height * curveMult));
  const halfH = b.height * 0.46;
  const cy = b.cy;
  const r = (halfH * halfH + sag * sag) / (2 * sag);
  const flipSign = config.mirrorFlip ? -1 : 1;
  // Reflective side faces LEFT when !mirrorFlip for concave (curves right), or vice versa
  const bulgeRight = isConcave ? flipSign : -flipSign;
  const vertexX = b.cx + bulgeRight * sag * 0.5;
  const centerX = vertexX - bulgeRight * r;
  const maxTheta = Math.asin(Math.min(0.95, halfH / r));
  const baseAng = bulgeRight > 0 ? 0 : Math.PI;
  const startA = baseAng - maxTheta;
  const endA = baseAng + maxTheta;

  out.arcs.push({ cx: centerX, cy, r, startAngle: startA, endAngle: endA });

  // Hatch back side along arc
  const hatchCount = Math.max(6, Math.round(b.height / 14));
  const hLen = Math.max(6, Math.min(11, b.width * 0.08));
  for (let i = 0; i <= hatchCount; i++) {
    const a = startA + (i / hatchCount) * (endA - startA);
    const px = centerX + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    const dirBack = isConcave ? 1 : -1;
    const hx = px + Math.cos(a) * dirBack * hLen;
    const hy = py + Math.sin(a) * dirBack * hLen + hLen * 0.35;
    out.segments.push({ x1: px, y1: py, x2: hx, y2: hy, widthFactor: 0.5, alphaFactor: 0.8 });
  }

  // Optical axis + O, F, C
  if (config.mirrorAxis) {
    out.segments.push({ x1: b.minX, y1: cy, x2: b.maxX, y2: cy, widthFactor: 0.5 });
    const dotR = Math.max(2, Math.min(3.5, b.height * 0.02));
    out.circles.push({ cx: vertexX, cy, r: dotR, filled: true });

    const focusDir = isConcave ? -bulgeRight : bulgeRight;
    const fDist = Math.min(b.width * 0.34, Math.max(18, r * 0.5));
    const fx = vertexX + focusDir * fDist;
    const cxPt = vertexX + focusDir * Math.min(b.width * 0.62, fDist * 2);
    if (fx >= b.minX && fx <= b.maxX) {
      out.circles.push({ cx: fx, cy, r: dotR * 0.9, filled: true });
    }
    if (cxPt >= b.minX && cxPt <= b.maxX) {
      out.circles.push({ cx: cxPt, cy, r: dotR * 0.9, filled: true });
    }
  }
}

function buildPrism(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 12 || b.height < 12) return;

  let A: PhysPoint;
  let B: PhysPoint;
  let C: PhysPoint;

  if (config.prismShape === 'equilateral') {
    const side = Math.min(b.width, (b.height * 2) / Math.sqrt(3));
    const h = (side * Math.sqrt(3)) / 2;
    A = { x: b.cx, y: b.cy - h / 2 };
    B = { x: b.cx - side / 2, y: b.cy + h / 2 };
    C = { x: b.cx + side / 2, y: b.cy + h / 2 };
  } else if (config.prismShape === 'right_iso') {
    const h = Math.min(b.height, b.width / 2);
    A = { x: b.cx, y: b.cy - h / 2 };
    B = { x: b.cx - h, y: b.cy + h / 2 };
    C = { x: b.cx + h, y: b.cy + h / 2 };
  } else {
    A = { x: b.cx, y: b.minY };
    B = { x: b.minX, y: b.maxY };
    C = { x: b.maxX, y: b.maxY };
  }

  out.polygons.push({ points: [A, B, C], closed: true });

  if (config.prismAngleA) {
    const aB = Math.atan2(B.y - A.y, B.x - A.x);
    const aC = Math.atan2(C.y - A.y, C.x - A.x);
    const r = Math.max(10, Math.min(26, Math.hypot(B.x - A.x, B.y - A.y) * 0.22));
    out.arcs.push({ cx: A.x, cy: A.y, r, startAngle: aC, endAngle: aB, widthFactor: 0.65 });
    out.labels.push({ x: A.x, y: A.y - 11, text: 'A', sizeFactor: 0.92 });
  }

  if (config.prismNormals) {
    const drawNormal = (p1: PhysPoint, p2: PhysPoint, outwardSign: number) => {
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const l = Math.hypot(dx, dy);
      if (l < 4) return;
      const nx = (-dy / l) * outwardSign;
      const ny = (dx / l) * outwardSign;
      const nLen = Math.max(18, l * 0.36);
      out.segments.push({
        x1: mx - nx * nLen * 0.55,
        y1: my - ny * nLen * 0.55,
        x2: mx + nx * nLen,
        y2: my + ny * nLen,
        dash: [4, 4],
        widthFactor: 0.55,
        alphaFactor: 0.85,
      });
    };
    drawNormal(A, B, 1);
    drawNormal(A, C, -1);
  }
}

function buildPhasor(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 16 || b.height < 16) return;

  const size = Math.min(b.width, b.height);
  const cx = b.cx;
  const cy = b.cy;
  const r = size * 0.38;
  const axisExt = size * 0.49;

  // Main circle
  out.circles.push({ cx, cy, r });

  // Center dot
  out.circles.push({ cx, cy, r: Math.max(2, r * 0.04), filled: true });

  const sym = config.phasorAmpSymbol === 'U0' ? 'U₀' : config.phasorAmpSymbol === 'I0' ? 'I₀' : config.phasorAmpSymbol;
  const arrL = Math.max(6, r * 0.14);
  const arrW = arrL * 0.5;

  // Axes
  if (config.phasorAxes === 'ox' || config.phasorAxes === 'oxy') {
    out.segments.push({ x1: cx - axisExt, y1: cy, x2: cx + axisExt, y2: cy, widthFactor: 0.5 });
    pushArrowLines(out, { x: cx + axisExt, y: cy }, 0, arrL, arrW, 0.55);
    if (config.phasorShowLabels) {
      out.labels.push(
        { x: cx + axisExt + 8, y: cy + 2, text: 'x', sizeFactor: 0.85 },
        { x: cx + r + 2, y: cy + 14, text: `+${sym}`, sizeFactor: 0.78 },
        { x: cx - r - 2, y: cy + 14, text: `-${sym}`, sizeFactor: 0.78 },
        { x: cx - 10, y: cy + 13, text: 'O', sizeFactor: 0.82 }
      );
    }
  }
  if (config.phasorAxes === 'oxy') {
    out.segments.push({ x1: cx, y1: cy + axisExt, x2: cx, y2: cy - axisExt, widthFactor: 0.5 });
    pushArrowLines(out, { x: cx, y: cy - axisExt }, -Math.PI / 2, arrL, arrW, 0.55);
    if (config.phasorShowLabels) {
      out.labels.push({ x: cx + 10, y: cy - axisExt + 2, text: 'v', sizeFactor: 0.82 });
    }
  }

  // Special marks on Ox (±A/2, ±A√2/2, ±A√3/2)
  if (config.phasorSpecialMarks && config.phasorAxes !== 'none') {
    const marks = [
      { k: 0.5, lbl: '½' },
      { k: Math.SQRT1_2, lbl: '√2/2' },
      { k: Math.sqrt(3) / 2, lbl: '√3/2' },
    ];
    for (const m of marks) {
      for (const sgn of [-1, 1]) {
        const mx = cx + sgn * r * m.k;
        out.segments.push({ x1: mx, y1: cy - 3.5, x2: mx, y2: cy + 3.5, widthFactor: 0.5 });
      }
    }
  }

  // Phasor rotation arrow ω
  if (config.phasorOmega) {
    const wr = r * 1.13;
    const sa = -Math.PI * 0.68;
    const ea = -Math.PI * 0.86;
    out.arcs.push({ cx, cy, r: wr, startAngle: sa, endAngle: ea, anticlockwise: true, widthFactor: 0.6 });
    const tip = { x: cx + Math.cos(ea) * wr, y: cy + Math.sin(ea) * wr };
    pushArrowLines(out, tip, ea - Math.PI / 2, Math.max(5, r * 0.11), Math.max(2.6, r * 0.055), 0.6);
    out.labels.push({ x: cx + Math.cos(-Math.PI * 0.77) * (wr + 10), y: cy + Math.sin(-Math.PI * 0.77) * (wr + 10), text: 'ω', sizeFactor: 0.8 });
  }

  // Vectors
  const drawVec = (deg: number, tag: string) => {
    const rad = (-deg * Math.PI) / 180; // CCW positive mathematically
    const tip = { x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r };
    out.segments.push({ x1: cx, y1: cy, x2: tip.x, y2: tip.y, widthFactor: 0.95 });
    pushArrowLines(out, tip, rad, Math.max(7, r * 0.16), Math.max(3.5, r * 0.08), 0.95);
    if (config.phasorProjections && config.phasorAxes !== 'none') {
      out.segments.push({
        x1: tip.x,
        y1: tip.y,
        x2: tip.x,
        y2: cy,
        dash: [4, 4],
        widthFactor: 0.5,
        alphaFactor: 0.8,
      });
    }
    if (tag) {
      out.labels.push({
        x: cx + Math.cos(rad) * (r * 0.55) + 8,
        y: cy + Math.sin(rad) * (r * 0.55) - 6,
        text: tag,
        sizeFactor: 0.8,
      });
    }
  };

  if (config.phasorVectorCount >= 1) {
    drawVec(config.phasorAngle1, config.phasorVectorCount === 2 ? 'φ₁' : 'φ');
  }
  if (config.phasorVectorCount >= 2) {
    drawVec(config.phasorAngle2, 'φ₂');
  }
}

function buildStandingWave(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 10 || b.height < 6) return;

  const loops = Math.min(10, Math.max(1, Math.round(config.standingLoops || 3)));
  const cy = b.cy;
  const amp = b.height * 0.44;
  const totalPhase = config.standingEnds === 'fixed_fixed' ? loops * Math.PI : (loops - 0.5) * Math.PI;
  const samples = Math.max(64, loops * 36);

  if (config.standingAxis) {
    out.segments.push({
      x1: b.minX,
      y1: cy,
      x2: b.maxX,
      y2: cy,
      dash: [5, 4],
      widthFactor: 0.5,
      alphaFactor: 0.75,
    });
  }

  const wave1: PhysPoint[] = [];
  const wave2: PhysPoint[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = b.minX + t * b.width;
    const v = Math.sin(t * totalPhase) * amp;
    wave1.push({ x, y: cy - v });
    wave2.push({ x, y: cy + v });
  }

  out.polygons.push({ points: wave1, closed: false });

  if (config.standingSecondary === 'dashed') {
    out.polygons.push({ points: wave2, closed: false, dash: [6, 5], widthFactor: 0.85, alphaFactor: 0.85 });
  } else if (config.standingSecondary === 'faded') {
    out.polygons.push({ points: wave2, closed: false, widthFactor: 0.7, alphaFactor: 0.35 });
  } else {
    out.polygons.push({ points: wave2, closed: false });
  }

  if (config.standingNodes) {
    const nodeR = Math.max(2.5, Math.min(5, b.height * 0.045));
    const nodeCount = config.standingEnds === 'fixed_fixed' ? loops + 1 : loops;
    for (let k = 0; k < nodeCount; k++) {
      const t = (k * Math.PI) / totalPhase;
      out.circles.push({ cx: b.minX + t * b.width, cy, r: nodeR, filled: true });
    }
  }
}

// ============================================================
// Main Entrypoint
// ============================================================

export function getPhysicsRenderPrimitives(
  config: PhysicsShapeConfig,
  points: PhysPoint[],
  baseWidth = 3
): RenderPrimitives {
  const out = emptyPrimitives();
  switch (config.kind) {
    case 'angle':
      buildAngle(out, config, points, baseWidth);
      break;
    case 'spring':
      buildSpring(out, config, points);
      break;
    case 'support':
      buildSupport(out, config, points);
      break;
    case 'pulley':
      buildPulley(out, config, points);
      break;
    case 'inclined_plane':
      buildInclinedPlane(out, config, points);
      break;
    case 'circuit':
      buildCircuit(out, config, points);
      break;
    case 'bfield':
      buildBField(out, config, points);
      break;
    case 'lens':
      buildLens(out, config, points);
      break;
    case 'mirror':
      buildMirror(out, config, points);
      break;
    case 'prism':
      buildPrism(out, config, points);
      break;
    case 'phasor':
      buildPhasor(out, config, points);
      break;
    case 'standing_wave':
      buildStandingWave(out, config, points);
      break;
  }
  return out;
}

// ============================================================
// Canvas 2D Renderer
// ============================================================

export function drawPhysicsShapeOnCanvas(
  ctx: CanvasRenderingContext2D,
  config: PhysicsShapeConfig,
  points: PhysPoint[],
  opts: {
    color: string;
    width: number;
    alpha?: number;
    isHoveredBlinking?: boolean;
    blinkOn?: boolean;
    isEraserMode?: boolean;
  }
) {
  if (points.length < 2) return;
  const prims = getPhysicsRenderPrimitives(config, points, opts.width);
  const { color, width, alpha = 1, isHoveredBlinking, blinkOn = true, isEraserMode } = opts;

  let activeColor = color;
  let activeAlpha = alpha;
  let widthBoost = 0;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (isHoveredBlinking) {
    const flashColor = isEraserMode ? '#ef4444' : '#2563eb';
    if (blinkOn) {
      activeColor = flashColor;
      widthBoost = 2.2;
      ctx.shadowColor = flashColor;
      ctx.shadowBlur = 10;
      activeAlpha = 1;
    } else {
      activeAlpha = 0.16;
    }
  }

  const thinBase = Math.max(0.5, width * 0.25);
  const baseFont = Math.max(11, Math.min(16, 11 + width * 0.9));
  ctx.strokeStyle = activeColor;
  ctx.fillStyle = activeColor;

  for (const s of prims.segments) {
    ctx.beginPath();
    ctx.lineWidth = Math.max(0.35, thinBase * (s.widthFactor ?? 1) + widthBoost * 0.45);
    ctx.globalAlpha = activeAlpha * (s.alphaFactor ?? 1);
    ctx.setLineDash(s.dash ?? []);
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }

  for (const p of prims.polygons) {
    if (p.points.length < 2) continue;
    ctx.beginPath();
    ctx.lineWidth = Math.max(0.35, thinBase * (p.widthFactor ?? 1) + widthBoost * 0.45);
    ctx.globalAlpha = activeAlpha * (p.alphaFactor ?? 1);
    ctx.setLineDash(p.dash ?? []);
    ctx.moveTo(p.points[0].x, p.points[0].y);
    for (let i = 1; i < p.points.length; i++) {
      ctx.lineTo(p.points[i].x, p.points[i].y);
    }
    if (p.closed) ctx.closePath();
    if (p.filled) ctx.fill();
    else ctx.stroke();
  }

  for (const a of prims.arcs) {
    ctx.beginPath();
    ctx.lineWidth = Math.max(0.35, thinBase * (a.widthFactor ?? 1) + widthBoost * 0.45);
    ctx.globalAlpha = activeAlpha * (a.alphaFactor ?? 1);
    ctx.setLineDash(a.dash ?? []);
    ctx.arc(a.cx, a.cy, a.r, a.startAngle, a.endAngle, Boolean(a.anticlockwise));
    ctx.stroke();
  }

  for (const c of prims.circles) {
    ctx.beginPath();
    ctx.lineWidth = Math.max(0.35, thinBase * (c.widthFactor ?? 1) + widthBoost * 0.45);
    ctx.globalAlpha = activeAlpha * (c.alphaFactor ?? 1);
    ctx.setLineDash(c.dash ?? []);
    ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2);
    if (c.filled) ctx.fill();
    else ctx.stroke();
  }

  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.textBaseline = 'middle';
  for (const l of prims.labels) {
    const fSize = Math.max(9, Math.round(baseFont * (l.sizeFactor ?? 1)));
    ctx.font = `600 ${fSize}px Inter, system-ui, -apple-system, sans-serif`;
    ctx.textAlign = l.align ?? 'center';
    ctx.globalAlpha = activeAlpha * (l.alphaFactor ?? 1);
    ctx.fillText(l.text, l.x, l.y);
  }

  ctx.restore();
}

// ============================================================
// pdf-lib Vector Renderer
// ============================================================

function toPdfSafeAscii(text: string): string {
  return text
    .replace(/α/g, 'a')
    .replace(/β/g, 'b')
    .replace(/θ/g, 'theta')
    .replace(/φ/g, 'phi')
    .replace(/ω/g, 'w')
    .replace(/Ω/g, 'Ohm')
    .replace(/π/g, 'pi')
    .replace(/Δ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/°/g, 'deg')
    .replace(/√/g, 'sqrt')
    .replace(/½/g, '1/2')
    .replace(/[^\x20-\x7E]/g, '');
}

function sampleArc(a: RenderArc): PhysPoint[] {
  let start = a.startAngle;
  let end = a.endAngle;
  if (a.anticlockwise) {
    while (end > start) end -= Math.PI * 2;
  } else {
    while (end < start) end += Math.PI * 2;
  }
  const span = Math.abs(end - start);
  const steps = Math.max(10, Math.ceil((span / (Math.PI * 2)) * 40));
  const pts: PhysPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const ang = start + (i / steps) * (end - start);
    pts.push({ x: a.cx + Math.cos(ang) * a.r, y: a.cy + Math.sin(ang) * a.r });
  }
  return pts;
}

export function drawPhysicsShapeOnPdf(
  page: PDFPage,
  config: PhysicsShapeConfig,
  points: PhysPoint[],
  pageHeight: number,
  opts: {
    color: RGB;
    thickness: number;
    opacity: number;
  }
) {
  if (points.length < 2) return;
  const prims = getPhysicsRenderPrimitives(config, points, Math.max(1.5, opts.thickness * 1.4));
  const { color, thickness, opacity } = opts;
  const thinBase = Math.max(0.35, thickness * 0.25);

  for (const s of prims.segments) {
    page.drawLine({
      start: { x: s.x1, y: pageHeight - s.y1 },
      end: { x: s.x2, y: pageHeight - s.y2 },
      thickness: Math.max(0.25, thinBase * (s.widthFactor ?? 1)),
      color,
      opacity: opacity * (s.alphaFactor ?? 1),
      dashArray: s.dash,
    });
  }

  for (const p of prims.polygons) {
    if (p.points.length < 2) continue;
    const pts = p.closed ? [...p.points, p.points[0]] : p.points;
    if (p.filled) {
      const svgPath =
        p.points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`).join(' ') + ' Z';
      page.drawSvgPath(svgPath, { x: 0, y: pageHeight, color, opacity: opacity * (p.alphaFactor ?? 1) });
    } else {
      for (let i = 1; i < pts.length; i++) {
        page.drawLine({
          start: { x: pts[i - 1].x, y: pageHeight - pts[i - 1].y },
          end: { x: pts[i].x, y: pageHeight - pts[i].y },
          thickness: Math.max(0.25, thinBase * (p.widthFactor ?? 1)),
          color,
          opacity: opacity * (p.alphaFactor ?? 1),
          dashArray: p.dash,
        });
      }
    }
  }

  for (const a of prims.arcs) {
    const pts = sampleArc(a);
    for (let i = 1; i < pts.length; i++) {
      page.drawLine({
        start: { x: pts[i - 1].x, y: pageHeight - pts[i - 1].y },
        end: { x: pts[i].x, y: pageHeight - pts[i].y },
        thickness: Math.max(0.25, thinBase * (a.widthFactor ?? 1)),
        color,
        opacity: opacity * (a.alphaFactor ?? 1),
        dashArray: a.dash,
      });
    }
  }

  for (const c of prims.circles) {
    if (c.filled) {
      page.drawCircle({
        x: c.cx,
        y: pageHeight - c.cy,
        size: c.r,
        color,
        opacity: opacity * (c.alphaFactor ?? 1),
      });
    } else {
      page.drawCircle({
        x: c.cx,
        y: pageHeight - c.cy,
        size: c.r,
        borderColor: color,
        borderWidth: Math.max(0.25, thinBase * (c.widthFactor ?? 1)),
        borderOpacity: opacity * (c.alphaFactor ?? 1),
      });
    }
  }

  const baseFont = Math.max(8, Math.min(13, 8 + thickness * 1.1));
  for (const l of prims.labels) {
    const txt = toPdfSafeAscii(l.text);
    if (!txt) continue;
    const fSize = Math.max(7, baseFont * (l.sizeFactor ?? 1));
    const xOff = l.align === 'left' ? 0 : l.align === 'right' ? -txt.length * fSize * 0.52 : -txt.length * fSize * 0.27;
    page.drawText(txt, {
      x: l.x + xOff,
      y: pageHeight - l.y - fSize * 0.35,
      size: fSize,
      color,
      opacity: opacity * (l.alphaFactor ?? 1),
    });
  }
}
