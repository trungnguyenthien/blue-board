export type AxisMode = 'xy' | 'xyz';
export type XyzStyle = 'sgk' | 'isometric' | 'screen';

export interface AxisConfig {
  mode: AxisMode;
  xyzStyle: XyzStyle;
  showTickNumbers: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  unitX: string;
  unitY: string;
  unitZ: string;
  // Optional legacy fields for backward compatibility with older saved sessions
  showNegative?: boolean;
  ticksX?: number;
  ticksY?: number;
  ticksZ?: number;
}

export const DEFAULT_AXIS_CONFIG: AxisConfig = {
  mode: 'xy',
  xyzStyle: 'sgk',
  showTickNumbers: true,
  minX: -4,
  maxX: 4,
  minY: -4,
  maxY: 4,
  minZ: -4,
  maxZ: 4,
  unitX: '',
  unitY: '',
  unitZ: '',
};

export const XYZ_STYLE_OPTIONS: { id: XyzStyle; label: string; desc: string }[] = [
  { id: 'sgk', label: 'SGK Oxyz', desc: 'Oz lên, Oy phải, Ox xiên trái dưới' },
  { id: 'isometric', label: 'Isometric 120°', desc: '3 trục đều nhau 120°' },
  { id: 'screen', label: 'Oy lên', desc: 'Oy lên, Ox phải, Oz xiên trái dưới' },
];

export interface AxisPoint {
  x: number;
  y: number;
}

export interface AxisRay {
  label: string;
  start: AxisPoint;
  end: AxisPoint;
  negEnd?: AxisPoint;
  ticks: {
    p1: AxisPoint;
    p2: AxisPoint;
    labelPos: AxisPoint;
    text: string;
  }[];
  arrowLeft: AxisPoint;
  arrowRight: AxisPoint;
  labelPos: AxisPoint;
}

export interface AxisGeometry {
  origin: AxisPoint;
  originLabelPos: AxisPoint;
  rays: AxisRay[];
}

export function formatTickLabel(index: number, rawUnit: string): string {
  const unit = rawUnit.trim();
  if (!unit || unit === '1') return String(index);
  const sign = index < 0 ? '-' : '';
  const abs = Math.abs(index);
  const num = Number(unit);
  if (Number.isFinite(num)) {
    return String(Math.round(index * num * 1000) / 1000);
  }
  if (abs === 1) return `${sign}${unit}`;
  return `${sign}${abs}${unit}`;
}

function clampMin(n: number | undefined, fallback: number): number {
  if (n === undefined || !Number.isFinite(n)) return fallback;
  return Math.min(0, Math.max(-15, Math.round(n)));
}

function clampMax(n: number | undefined, fallback: number): number {
  if (n === undefined || !Number.isFinite(n)) return fallback;
  return Math.min(15, Math.max(0, Math.round(n)));
}

function resolveRange(
  minVal: number | undefined,
  maxVal: number | undefined,
  legacyTicks: number | undefined,
  legacyShowNeg: boolean | undefined
): { min: number; max: number } {
  if (minVal !== undefined || maxVal !== undefined) {
    return {
      min: clampMin(minVal, -4),
      max: clampMax(maxVal, 4),
    };
  }
  const t =
    legacyTicks !== undefined && Number.isFinite(legacyTicks)
      ? Math.min(15, Math.max(1, Math.round(legacyTicks)))
      : 4;
  return {
    min: legacyShowNeg === false ? 0 : -t,
    max: t,
  };
}

function buildRay(
  origin: AxisPoint,
  dx: number,
  dy: number,
  availPosLen: number,
  availNegLen: number,
  minVal: number,
  maxVal: number,
  unit: string,
  axisName: string,
  tickHalfSize: number,
  arrowSize: number,
  labelOffset: number,
  showTickNumbers: boolean
): AxisRay {
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const trimmedUnit = unit.trim();
  const label = trimmedUnit ? `${axisName} (${trimmedUnit})` : axisName;

  const negTicks = Math.min(15, Math.max(0, Math.round(-minVal)));
  const posTicks = Math.min(15, Math.max(0, Math.round(maxVal)));

  const shortPosLen = Math.min(Math.max(18, arrowSize * 2.4), Math.max(14, availPosLen));
  const posHeadReserve = arrowSize * 1.85;
  const negTailReserve = tickHalfSize * 1.5;

  // Determine a unified step size so positive & negative ticks share identical spacing
  let step: number;
  if (posTicks > 0 && negTicks > 0) {
    const stepPos = Math.max(6, availPosLen - posHeadReserve) / posTicks;
    const stepNeg = Math.max(6, availNegLen - negTailReserve) / negTicks;
    step = Math.min(stepPos, stepNeg);
  } else if (posTicks > 0) {
    step = Math.max(6, availPosLen - posHeadReserve) / posTicks;
  } else if (negTicks > 0) {
    step = Math.max(6, availNegLen - negTailReserve) / negTicks;
  } else {
    step = 0;
  }

  const posLen =
    posTicks === 0
      ? shortPosLen
      : Math.min(availPosLen, posTicks * step + posHeadReserve);
  const negLen =
    negTicks === 0 ? 0 : Math.min(availNegLen, negTicks * step + negTailReserve);

  const end = { x: origin.x + ux * posLen, y: origin.y + uy * posLen };
  const negEnd =
    negTicks > 0
      ? { x: origin.x - ux * negLen, y: origin.y - uy * negLen }
      : undefined;

  // Arrowhead at positive end
  const arrowBase = { x: end.x - ux * arrowSize, y: end.y - uy * arrowSize };
  const arrowSpread = arrowSize * 0.48;
  const arrowLeft = { x: arrowBase.x + nx * arrowSpread, y: arrowBase.y + ny * arrowSpread };
  const arrowRight = { x: arrowBase.x - nx * arrowSpread, y: arrowBase.y - ny * arrowSpread };

  const labelEvery = step > 0 && step < 18 ? Math.ceil(18 / Math.max(1, step)) : 1;
  const labelSide = uy < -0.5 ? -1 : 1;

  const ticks: AxisRay['ticks'] = [];

  for (let i = 1; i <= posTicks; i++) {
    const cx = origin.x + ux * step * i;
    const cy = origin.y + uy * step * i;
    ticks.push({
      p1: { x: cx + nx * tickHalfSize, y: cy + ny * tickHalfSize },
      p2: { x: cx - nx * tickHalfSize, y: cy - ny * tickHalfSize },
      labelPos: {
        x: cx + nx * labelSide * (tickHalfSize + labelOffset * 0.85),
        y: cy + ny * labelSide * (tickHalfSize + labelOffset * 0.85),
      },
      text: showTickNumbers && (i % labelEvery === 0 || i === posTicks) ? String(i) : '',
    });
  }

  for (let i = 1; i <= negTicks; i++) {
    const cx = origin.x - ux * step * i;
    const cy = origin.y - uy * step * i;
    ticks.push({
      p1: { x: cx + nx * tickHalfSize, y: cy + ny * tickHalfSize },
      p2: { x: cx - nx * tickHalfSize, y: cy - ny * tickHalfSize },
      labelPos: {
        x: cx + nx * labelSide * (tickHalfSize + labelOffset * 0.85),
        y: cy + ny * labelSide * (tickHalfSize + labelOffset * 0.85),
      },
      text: showTickNumbers && (i % labelEvery === 0 || i === negTicks) ? String(-i) : '',
    });
  }

  const extraX = trimmedUnit ? trimmedUnit.length * 3.2 : 0;
  const labelPos = {
    x:
      end.x +
      ux * (labelOffset * 0.9 + extraX * 0.45) +
      nx * (uy < -0.5 ? 1 : 0) * (labelOffset * 0.55 + extraX * 0.5),
    y: end.y + uy * labelOffset * 0.9,
  };

  return {
    label,
    start: origin,
    end,
    negEnd,
    ticks,
    arrowLeft,
    arrowRight,
    labelPos,
  };
}

export function getAxisGeometry(
  config: AxisConfig,
  x: number,
  y: number,
  w: number,
  h: number
): AxisGeometry {
  const pad = Math.min(w, h) * 0.08;
  const minDim = Math.max(20, Math.min(w, h));
  const tickHalf = Math.max(1.8, Math.min(3.2, minDim * 0.013));
  const arrowSize = Math.max(6, Math.min(12, minDim * 0.055));
  const labelOffset = Math.max(8, Math.min(14, minDim * 0.065));
  const shortStub = Math.max(18, arrowSize * 2.4);

  const rx = resolveRange(config.minX, config.maxX, config.ticksX, config.showNegative);
  const ry = resolveRange(config.minY, config.maxY, config.ticksY, config.showNegative);
  const rz = resolveRange(config.minZ, config.maxZ, config.ticksZ, config.showNegative);
  const showNums = config.showTickNumbers !== false;

  if (config.mode === 'xy') {
    const innerW = Math.max(24, w - pad * 2);
    const innerH = Math.max(24, h - pad * 2);
    const negX = Math.max(0, -rx.min);
    const posX = Math.max(0, rx.max);
    const negY = Math.max(0, -ry.min);
    const posY = Math.max(0, ry.max);

    let ox: number;
    if (posX === 0 && negX === 0) {
      ox = x + w / 2;
    } else if (posX === 0) {
      ox = x + w - pad - Math.min(shortStub, innerW * 0.25);
    } else if (negX === 0) {
      ox = x + pad;
    } else {
      ox = x + pad + (negX / (negX + posX)) * innerW;
    }

    let oy: number;
    if (posY === 0 && negY === 0) {
      oy = y + h / 2;
    } else if (posY === 0) {
      oy = y + pad + Math.min(shortStub, innerH * 0.25);
    } else if (negY === 0) {
      oy = y + h - pad;
    } else {
      oy = y + pad + (posY / (negY + posY)) * innerH;
    }

    const origin = { x: ox, y: oy };
    const availPosX = x + w - pad - ox;
    const availNegX = ox - (x + pad);
    const availPosY = oy - (y + pad);
    const availNegY = y + h - pad - oy;

    return {
      origin,
      originLabelPos: { x: ox - labelOffset * 0.85, y: oy + labelOffset * 0.85 },
      rays: [
        buildRay(origin, 1, 0, availPosX, availNegX, rx.min, rx.max, config.unitX, 'x', tickHalf, arrowSize, labelOffset, showNums),
        buildRay(origin, 0, -1, availPosY, availNegY, ry.min, ry.max, config.unitY, 'y', tickHalf, arrowSize, labelOffset, showNums),
      ],
    };
  }

  // XYZ 3D coordinate systems
  const anyNeg = rx.min < 0 || ry.min < 0 || rz.min < 0;
  const origin = anyNeg
    ? { x: x + w * 0.48, y: y + h * 0.54 }
    : config.xyzStyle === 'isometric'
    ? { x: x + w * 0.5, y: y + h * 0.58 }
    : { x: x + w * 0.34, y: y + h * 0.62 };

  const maxR = Math.min(w, h) * 0.42;
  const deg = (d: number) => {
    const r = (d * Math.PI) / 180;
    return { dx: Math.cos(r), dy: Math.sin(r) };
  };

  if (config.xyzStyle === 'isometric') {
    const vx = deg(150);
    const vy = deg(30);
    const vz = deg(-90);
    const posMax = maxR * 0.96;
    const negMax = maxR * 0.58;
    return {
      origin,
      originLabelPos: { x: origin.x - labelOffset * 0.7, y: origin.y - labelOffset * 0.6 },
      rays: [
        buildRay(origin, vx.dx, vx.dy, posMax, negMax, rx.min, rx.max, config.unitX, 'x', tickHalf, arrowSize, labelOffset, showNums),
        buildRay(origin, vy.dx, vy.dy, posMax, negMax, ry.min, ry.max, config.unitY, 'y', tickHalf, arrowSize, labelOffset, showNums),
        buildRay(origin, vz.dx, vz.dy, posMax, negMax, rz.min, rz.max, config.unitZ, 'z', tickHalf, arrowSize, labelOffset, showNums),
      ],
    };
  }

  if (config.xyzStyle === 'screen') {
    const vx = deg(0);
    const vy = deg(-90);
    const vz = deg(135);
    const lenRight = x + w - pad - origin.x;
    const lenLeft = origin.x - (x + pad);
    const lenUp = origin.y - (y + pad);
    const lenDown = y + h - pad - origin.y;
    const lenDiagPos = Math.min(lenLeft, lenDown) * Math.SQRT2 * 0.92;
    const lenDiagNeg = Math.min(lenRight, lenUp) * Math.SQRT2 * 0.75;
    return {
      origin,
      originLabelPos: { x: origin.x - labelOffset * 0.8, y: origin.y - labelOffset * 0.6 },
      rays: [
        buildRay(origin, vx.dx, vx.dy, lenRight, lenLeft, rx.min, rx.max, config.unitX, 'x', tickHalf, arrowSize, labelOffset, showNums),
        buildRay(origin, vy.dx, vy.dy, lenUp, lenDown, ry.min, ry.max, config.unitY, 'y', tickHalf, arrowSize, labelOffset, showNums),
        buildRay(origin, vz.dx, vz.dy, lenDiagPos, lenDiagNeg, rz.min, rz.max, config.unitZ, 'z', tickHalf, arrowSize, labelOffset, showNums),
      ],
    };
  }

  // Default: 'sgk' — Oz up, Oy right, Ox down-left (135°)
  const vx = deg(135);
  const vy = deg(0);
  const vz = deg(-90);
  const lenRight = x + w - pad - origin.x;
  const lenLeft = origin.x - (x + pad);
  const lenUp = origin.y - (y + pad);
  const lenDown = y + h - pad - origin.y;
  const lenDiagPos = Math.min(lenLeft, lenDown) * Math.SQRT2 * 0.92;
  const lenDiagNeg = Math.min(lenRight, lenUp) * Math.SQRT2 * 0.75;

  return {
    origin,
    originLabelPos: { x: origin.x - labelOffset * 0.85, y: origin.y - labelOffset * 0.55 },
    rays: [
      buildRay(origin, vx.dx, vx.dy, lenDiagPos, lenDiagNeg, rx.min, rx.max, config.unitX, 'x', tickHalf, arrowSize, labelOffset, showNums),
      buildRay(origin, vy.dx, vy.dy, lenRight, lenLeft, ry.min, ry.max, config.unitY, 'y', tickHalf, arrowSize, labelOffset, showNums),
      buildRay(origin, vz.dx, vz.dy, lenUp, lenDown, rz.min, rz.max, config.unitZ, 'z', tickHalf, arrowSize, labelOffset, showNums),
    ],
  };
}

export interface DrawAxisOptions {
  color: string;
  width: number;
  alpha?: number;
  isHoveredBlinking?: boolean;
  blinkOn?: boolean;
  isEraserMode?: boolean;
}

export function drawAxisOnCanvas(
  ctx: CanvasRenderingContext2D,
  config: AxisConfig,
  bounds: { minX: number; minY: number; width: number; height: number },
  opts: DrawAxisOptions
): void {
  const { minX, minY, width, height } = bounds;
  if (width < 20 || height < 20) return;

  const {
    color,
    width: lineWidth,
    alpha = 1,
    isHoveredBlinking = false,
    blinkOn = true,
    isEraserMode = false,
  } = opts;

  const geo = getAxisGeometry(config, minX, minY, width, height);
  const axisWidth = Math.max(0.5, lineWidth * 0.25);
  const strokeColor = isHoveredBlinking
    ? blinkOn
      ? isEraserMode
        ? '#ef4444'
        : '#2563eb'
      : color
    : color;
  const strokeWidth = isHoveredBlinking && blinkOn ? axisWidth + 1.5 : axisWidth;
  const strokeAlpha = isHoveredBlinking && !blinkOn ? 0.15 : alpha;

  const fontSize = Math.max(9, Math.min(13, Math.min(width, height) * 0.055));
  const axisFontSize = Math.max(11, fontSize + 2);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = strokeWidth;
  ctx.globalAlpha = strokeAlpha;
  if (isHoveredBlinking && blinkOn) {
    ctx.shadowColor = strokeColor;
    ctx.shadowBlur = 10;
  }

  for (const ray of geo.rays) {
    // Negative ray (dashed)
    if (ray.negEnd) {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.globalAlpha = strokeAlpha * 0.65;
      ctx.beginPath();
      ctx.moveTo(ray.start.x, ray.start.y);
      ctx.lineTo(ray.negEnd.x, ray.negEnd.y);
      ctx.stroke();
      ctx.restore();
    }

    // Positive ray (solid)
    ctx.beginPath();
    ctx.moveTo(ray.start.x, ray.start.y);
    ctx.lineTo(ray.end.x, ray.end.y);
    ctx.stroke();

    // Arrowhead
    ctx.beginPath();
    ctx.moveTo(ray.arrowLeft.x, ray.arrowLeft.y);
    ctx.lineTo(ray.end.x, ray.end.y);
    ctx.lineTo(ray.arrowRight.x, ray.arrowRight.y);
    ctx.stroke();

    // Tick marks & numeric labels
    ctx.font = `${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const tick of ray.ticks) {
      ctx.beginPath();
      ctx.lineWidth = Math.max(0.4, strokeWidth * 0.65);
      ctx.moveTo(tick.p1.x, tick.p1.y);
      ctx.lineTo(tick.p2.x, tick.p2.y);
      ctx.stroke();
      if (tick.text) {
        ctx.fillText(tick.text, tick.labelPos.x, tick.labelPos.y);
      }
    }
    ctx.lineWidth = strokeWidth;

    // Axis letter label (x, y, z + optional unit)
    ctx.font = `italic bold ${axisFontSize}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ray.label, ray.labelPos.x, ray.labelPos.y);
  }

  // Origin dot + 'O' label
  ctx.beginPath();
  ctx.arc(geo.origin.x, geo.origin.y, Math.max(1.8, axisWidth * 1.15), 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `italic bold ${axisFontSize}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('O', geo.originLabelPos.x, geo.originLabelPos.y);

  ctx.restore();
}
