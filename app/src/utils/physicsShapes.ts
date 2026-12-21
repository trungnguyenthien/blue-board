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
  | 'standing_wave'
  | 'simple_pendulum'
  | 'vertical_spring_pendulum'
  | 'horizontal_spring_pendulum'
  | 'inclined_spring_pendulum'
  // Đợt 1: Dùng chung & Cơ học 10
  | 'dimension'
  | 'mass_block'
  | 'parabola'
  | 'lever'
  | 'vessel'
  // Đợt 2: Điện trường, Sóng & Quang 11
  | 'charge'
  | 'parallel_plates'
  | 'longitudinal_wave'
  | 'interference_2src'
  | 'young_slits'
  // Đợt 3: Nhiệt khí, Từ trường, Đồ thị & Hạt nhân 12
  | 'piston'
  | 'magnet'
  | 'coil_3d'
  | 'curve_preset'
  | 'radiation'
  // 6 hình thể cuối cùng hoàn thiện CTGDPT 2018 (10–12)
  | 'circular_motion'
  | 'energy_bar'
  | 'electric_dipole'
  | 'straight_wire_b'
  | 'phase_change'
  | 'nucleus'
  // Hình người dạng stick & Phương tiện cơ giới
  | 'stick_figure'
  | 'vehicle'
  // Cảnh vật: Cây cối, Cột điện, Cột đèn, Nhà cửa (mỗi loại 4 mẫu)
  | 'scenery';

export type SceneryVariant =
  // Cây cối (4 mẫu)
  | 'tree_round'
  | 'tree_pine'
  | 'tree_cloud'
  | 'tree_palm'
  // Cột điện (4 mẫu)
  | 'pole_single'
  | 'pole_double'
  | 'pole_pylon'
  | 'pole_guy'
  // Cột đèn (4 mẫu)
  | 'lamp_single'
  | 'lamp_double'
  | 'lamp_park'
  | 'lamp_flood'
  // Nhà cửa (4 mẫu)
  | 'house_simple'
  | 'house_2story'
  | 'building_tall'
  | 'building_factory';

export const SCENERY_TREES: { id: SceneryVariant; label: string }[] = [
  { id: 'tree_round', label: 'Cây tán tròn' },
  { id: 'tree_pine', label: 'Cây thông' },
  { id: 'tree_cloud', label: 'Cây cổ thụ nhiều tán' },
  { id: 'tree_palm', label: 'Cây dừa' },
];

export const SCENERY_POLES: { id: SceneryVariant; label: string }[] = [
  { id: 'pole_single', label: 'Cột điện 1 tầng xà' },
  { id: 'pole_double', label: 'Cột điện 2 tầng xà' },
  { id: 'pole_pylon', label: 'Tháp điện cao thế' },
  { id: 'pole_guy', label: 'Cột điện có dây néo' },
];

export const SCENERY_LAMPS: { id: SceneryVariant; label: string }[] = [
  { id: 'lamp_single', label: 'Đèn đường cần đơn' },
  { id: 'lamp_double', label: 'Đèn đường cần đôi' },
  { id: 'lamp_park', label: 'Đèn công viên cổ điển' },
  { id: 'lamp_flood', label: 'Cột đèn pha cao áp' },
];

export const SCENERY_BUILDINGS: { id: SceneryVariant; label: string }[] = [
  { id: 'house_simple', label: 'Nhà cấp 4 mái ngói' },
  { id: 'house_2story', label: 'Nhà 2 tầng' },
  { id: 'building_tall', label: 'Tòa nhà cao tầng' },
  { id: 'building_factory', label: 'Nhà xưởng / Trường học' },
];

export type AimAngle = 0 | 30 | 45 | 60 | 90;
export const AIM_ANGLES: AimAngle[] = [0, 30, 45, 60, 90];

export type StickPose =
  | 'standing'
  | 'walking'
  | 'running'
  | 'pushing'
  | 'pulling'
  | 'throwing'
  | 'jumping'
  | 'cycling'
  | 'archery'
  | 'shooting'
  | 'lifting_low'
  | 'lifting_overhead'
  | 'long_jump'
  | 'diving';

export const STICK_POSES: { id: StickPose; label: string }[] = [
  { id: 'standing', label: 'Đứng yên' },
  { id: 'walking', label: 'Đi bộ' },
  { id: 'running', label: 'Chạy nhanh' },
  { id: 'pushing', label: 'Đẩy vật' },
  { id: 'pulling', label: 'Kéo vật' },
  { id: 'throwing', label: 'Ném vật' },
  { id: 'jumping', label: 'Nhảy lên' },
  { id: 'long_jump', label: 'Nhảy xa' },
  { id: 'diving', label: 'Nhảy cầu' },
  { id: 'lifting_low', label: 'Cúi nâng vật' },
  { id: 'lifting_overhead', label: 'Nâng qua đầu' },
  { id: 'cycling', label: 'Đạp xe' },
  { id: 'archery', label: 'Bắn cung' },
  { id: 'shooting', label: 'Bắn súng' },
];

export type VehicleType =
  | 'sedan'
  | 'truck'
  | 'bus'
  | 'motorbike'
  | 'train'
  | 'crane'
  | 'airplane'
  | 'sailboat'
  | 'ship';

export const VEHICLE_TYPES: { id: VehicleType; label: string }[] = [
  { id: 'sedan', label: 'Ô tô con' },
  { id: 'truck', label: 'Xe tải' },
  { id: 'bus', label: 'Xe buýt' },
  { id: 'motorbike', label: 'Xe máy' },
  { id: 'train', label: 'Tàu hỏa' },
  { id: 'crane', label: 'Xe cần cẩu' },
  { id: 'airplane', label: 'Máy bay' },
  { id: 'sailboat', label: 'Thuyền buồm' },
  { id: 'ship', label: 'Tàu thủy' },
];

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

  // Simple pendulum (Con lắc đơn)
  pendulumAngle: number;
  pendulumArc: boolean;
  pendulumShowAlpha: boolean;
  pendulumShowHeight: boolean;
  pendulumPeg: boolean;

  // Vertical spring pendulum (Con lắc lò xo thẳng đứng)
  vSpringMode: 'single' | 'three_states';
  vSpringMass: 'box' | 'ball';
  vSpringAxis: boolean;

  // Horizontal spring pendulum (Con lắc lò xo nằm ngang)
  hSpringPos: 'left' | 'center' | 'right';
  hSpringAxis: boolean;

  // Inclined spring pendulum (Con lắc lò xo trên mặt phẳng nghiêng)
  iSpringDir: 'right' | 'left';
  iSpringAnchor: 'top' | 'bottom';
  iSpringAngle: boolean;
  iSpringHatch: boolean;

  // Dimension line (Đường kích thước)
  dimLabel: string;

  // Mass block / cart (Khối vật / Xe lăn)
  massStyle: 'block' | 'cart';
  massCenterDot: boolean;
  massLabel: string;

  // Parabola (Ném ngang / Ném xiên)
  parabolaType: 'horizontal' | 'oblique';
  parabolaV0: boolean;
  parabolaFlip: boolean;

  // Lever (Đòn bẩy & Điểm tựa)
  leverFulcrum: 'left' | 'center' | 'right';
  leverTilt: -15 | 0 | 15;

  // Vessel (Bình chất lỏng / Ống chữ U)
  vesselType: 'beaker' | 'u_tube';
  vesselLevel: 'low' | 'mid' | 'high';
  vesselDepth: boolean;

  // Point charge (Điện tích điểm + / -)
  chargeSign: 'pos' | 'neg';
  chargeRays: boolean;

  // Parallel plates (2 bản tụ phẳng có E đều)
  platesOrient: 'vertical' | 'horizontal';
  platesFlip: boolean;
  platesField: boolean;

  // Longitudinal wave (Sóng dọc nén/dãn)
  longWaveZones: number;

  // 2-source interference (Giao thoa 2 nguồn)
  interfRings: number;
  interfLabels: boolean;

  // Young double slit (Hệ khe Young)
  youngAxis: boolean;
  youngLabels: boolean;

  // Piston / cylinder (Xi-lanh & Pít-tông)
  pistonOrient: 'horizontal' | 'vertical';
  pistonPos: 'low' | 'mid' | 'high';
  pistonGas: boolean;

  // Magnet (Nam châm thẳng / chữ U)
  magnetType: 'bar' | 'horseshoe';
  magnetFlip: boolean;
  magnetField: boolean;

  // Coil / Solenoid 3D
  coilType: 'solenoid' | 'loop';
  coilField: boolean;
  coilCurrent: boolean;

  // Curve preset (Hyperbol / Hàm mũ / Cộng hưởng)
  curveType: 'hyperbola' | 'exp_decay' | 'resonance';
  curveAsymptotes: boolean;

  // Radiation deflection (Tia α, β, γ)
  radLabels: boolean;
  radFieldBox: boolean;

  // Circular motion (Chuyển động tròn đều)
  circAngle: number;
  circClockwise: boolean;
  circShowRadius: boolean;
  circCenterLabel: 'aht' | 'Fht';

  // Energy bar chart (Biểu đồ thanh năng lượng)
  energyKeRatio: number;

  // Electric dipole / 2 charges (Lưỡng cực điện / 2 điện tích)
  dipoleMode: 'opposite' | 'same';
  dipoleEquipotential: boolean;

  // Straight wire magnetic field (Dây thẳng mang dòng điện + đường sức B)
  wireDirUp: boolean;
  wireRings: number;

  // Phase change graph (Đồ thị chuyển thể)
  phaseShowLabels: boolean;
  phaseShowGuides: boolean;

  // Nucleus cluster (Mô hình hạt nhân)
  nucleusSize: 'sm' | 'md' | 'lg';
  nucleusShowPlus: boolean;

  // Stick figure (Hình người vận động)
  stickPose: StickPose;
  stickFlip: boolean;
  stickAimAngle: AimAngle;

  // Vehicle (Ô tô & Phương tiện cơ giới)
  vehicleType: VehicleType;
  vehicleFlip: boolean;
  vehicleMotionLines: boolean;

  // Scenery (Cây cối, Cột điện, Cột đèn, Nhà cửa)
  sceneryVariant: SceneryVariant;
  sceneryFlip: boolean;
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

  pendulumAngle: 28,
  pendulumArc: true,
  pendulumShowAlpha: true,
  pendulumShowHeight: false,
  pendulumPeg: false,

  vSpringMode: 'single',
  vSpringMass: 'box',
  vSpringAxis: true,

  hSpringPos: 'center',
  hSpringAxis: true,

  iSpringDir: 'right',
  iSpringAnchor: 'top',
  iSpringAngle: true,
  iSpringHatch: true,

  dimLabel: 'd',

  massStyle: 'block',
  massCenterDot: true,
  massLabel: 'm',

  parabolaType: 'oblique',
  parabolaV0: true,
  parabolaFlip: false,

  leverFulcrum: 'center',
  leverTilt: 0,

  vesselType: 'beaker',
  vesselLevel: 'mid',
  vesselDepth: true,

  chargeSign: 'pos',
  chargeRays: true,

  platesOrient: 'vertical',
  platesFlip: false,
  platesField: true,

  longWaveZones: 3,

  interfRings: 4,
  interfLabels: true,

  youngAxis: true,
  youngLabels: true,

  pistonOrient: 'horizontal',
  pistonPos: 'mid',
  pistonGas: true,

  magnetType: 'bar',
  magnetFlip: false,
  magnetField: true,

  coilType: 'solenoid',
  coilField: true,
  coilCurrent: true,

  curveType: 'hyperbola',
  curveAsymptotes: true,

  radLabels: true,
  radFieldBox: true,

  circAngle: 45,
  circClockwise: false,
  circShowRadius: true,
  circCenterLabel: 'aht',

  energyKeRatio: 60,

  dipoleMode: 'opposite',
  dipoleEquipotential: false,

  wireDirUp: true,
  wireRings: 2,

  phaseShowLabels: true,
  phaseShowGuides: true,

  nucleusSize: 'md',
  nucleusShowPlus: true,

  stickPose: 'running',
  stickFlip: false,
  stickAimAngle: 0,

  vehicleType: 'sedan',
  vehicleFlip: false,
  vehicleMotionLines: false,

  sceneryVariant: 'tree_round',
  sceneryFlip: false,
};

export function getPhysicsInteractionMode(
  config: PhysicsShapeConfig
): '2point' | 'box' | '3point' {
  if (config.kind === 'angle') return '3point';
  if (
    config.kind === 'spring' ||
    config.kind === 'support' ||
    config.kind === 'circuit' ||
    config.kind === 'dimension' ||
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

function addSpringZigzag(
  out: RenderPrimitives,
  p1: PhysPoint,
  p2: PhysPoint,
  turns: number,
  amp: number,
  leadRatio = 0.12
) {
  const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (len < 6) return;
  const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const tf = makeTransform(p1, angle);
  const lead = Math.min(len * leadRatio, 18);
  const bodyLen = Math.max(4, len - lead * 2);
  const pts: PhysPoint[] = [tf(0, 0), tf(lead, 0)];
  const step = bodyLen / (turns * 2);
  for (let i = 0; i < turns; i++) {
    pts.push(tf(lead + (i * 2 + 0.5) * step, -amp));
    pts.push(tf(lead + (i * 2 + 1.5) * step, amp));
  }
  pts.push(tf(lead + bodyLen, 0), tf(len, 0));
  out.polygons.push({ points: pts, closed: false });
}

function buildSimplePendulum(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 16 || b.height < 20) return;

  const pivot = { x: b.cx, y: b.minY + Math.min(14, b.height * 0.12) };
  const ceilHalf = Math.min(b.width * 0.34, Math.max(22, b.height * 0.25));
  const cL = { x: pivot.x - ceilHalf, y: pivot.y };
  const cR = { x: pivot.x + ceilHalf, y: pivot.y };
  out.segments.push({ x1: cL.x, y1: cL.y, x2: cR.x, y2: cR.y });
  addHatchAlongSegment(out, cL, cR, true, Math.max(7, ceilHalf * 0.28), Math.max(5, Math.min(9, b.height * 0.08)), 45);
  out.circles.push({ cx: pivot.x, cy: pivot.y, r: Math.max(2, Math.min(3.5, b.height * 0.025)), filled: true });

  const bobR = Math.max(6, Math.min(16, Math.min(b.width, b.height) * 0.1));
  const maxLen = b.maxY - pivot.y - bobR - 4;
  const maxSide = b.width * 0.44 - bobR;
  const deg = Math.max(-65, Math.min(65, config.pendulumAngle || 0));
  const rad = (deg * Math.PI) / 180;
  const sinA = Math.abs(Math.sin(rad));
  const ropeLen = Math.max(18, sinA > 0.2 ? Math.min(maxLen, maxSide / sinA) : maxLen);

  // Vertical reference axis
  const eqBot = { x: pivot.x, y: pivot.y + ropeLen };
  out.segments.push({
    x1: pivot.x,
    y1: pivot.y,
    x2: eqBot.x,
    y2: eqBot.y + bobR * 0.8,
    dash: [5, 4],
    widthFactor: 0.5,
    alphaFactor: 0.7,
  });

  // Optional peg (đinh chắn)
  if (config.pendulumPeg) {
    const pegY = pivot.y + ropeLen * 0.48;
    const pegR = Math.max(2.5, bobR * 0.3);
    out.circles.push({ cx: pivot.x, cy: pegY, r: pegR, filled: true });
    out.labels.push({ x: pivot.x - pegR - 9, y: pegY, text: 'I', sizeFactor: 0.8 });
  }

  // Trajectory arc + faded extreme bobs
  const bob = {
    x: pivot.x + Math.sin(rad) * ropeLen,
    y: pivot.y + Math.cos(rad) * ropeLen,
  };
  if (config.pendulumArc) {
    const arcHalf = Math.max(Math.abs(rad), (25 * Math.PI) / 180);
    out.arcs.push({
      cx: pivot.x,
      cy: pivot.y,
      r: ropeLen,
      startAngle: Math.PI / 2 - arcHalf,
      endAngle: Math.PI / 2 + arcHalf,
      dash: [5, 4],
      widthFactor: 0.55,
      alphaFactor: 0.65,
    });
    if (Math.abs(deg) > 4) {
      const oppBob = {
        x: pivot.x - Math.sin(rad) * ropeLen,
        y: pivot.y + Math.cos(rad) * ropeLen,
      };
      out.segments.push({
        x1: pivot.x,
        y1: pivot.y,
        x2: oppBob.x,
        y2: oppBob.y,
        dash: [4, 4],
        widthFactor: 0.55,
        alphaFactor: 0.42,
      });
      out.circles.push({ cx: oppBob.x, cy: oppBob.y, r: bobR, dash: [3, 3], widthFactor: 0.7, alphaFactor: 0.45 });
    }
  }

  // Main string & bob
  out.segments.push({ x1: pivot.x, y1: pivot.y, x2: bob.x, y2: bob.y, widthFactor: 0.9 });
  out.circles.push({ cx: bob.x, cy: bob.y, r: bobR });

  // Angle arc & α label
  if (config.pendulumShowAlpha && Math.abs(deg) > 4) {
    const ar = Math.max(12, Math.min(34, ropeLen * 0.3));
    const aVert = Math.PI / 2;
    const aRope = Math.atan2(bob.y - pivot.y, bob.x - pivot.x);
    out.arcs.push({
      cx: pivot.x,
      cy: pivot.y,
      r: ar,
      startAngle: Math.min(aVert, aRope),
      endAngle: Math.max(aVert, aRope),
      widthFactor: 0.65,
    });
    const mid = (aVert + aRope) / 2;
    out.labels.push({
      x: pivot.x + Math.cos(mid) * (ar + 11),
      y: pivot.y + Math.sin(mid) * (ar + 11),
      text: 'α',
      sizeFactor: 0.88,
    });
  }

  // Height projection h
  if (config.pendulumShowHeight && Math.abs(deg) > 4) {
    out.segments.push({
      x1: bob.x,
      y1: bob.y,
      x2: pivot.x,
      y2: bob.y,
      dash: [4, 4],
      widthFactor: 0.5,
      alphaFactor: 0.8,
    });
    const midH = (bob.y + eqBot.y) / 2;
    out.labels.push({
      x: pivot.x + (deg >= 0 ? -12 : 12),
      y: midH,
      text: 'h',
      sizeFactor: 0.85,
    });
  }
}

function drawMassShape(
  out: RenderPrimitives,
  cx: number,
  topY: number,
  size: number,
  kind: 'box' | 'ball'
) {
  if (kind === 'ball') {
    const r = size * 0.5;
    out.circles.push({ cx, cy: topY + r, r });
  } else {
    out.polygons.push({
      points: [
        { x: cx - size * 0.55, y: topY },
        { x: cx + size * 0.55, y: topY },
        { x: cx + size * 0.55, y: topY + size * 0.85 },
        { x: cx - size * 0.55, y: topY + size * 0.85 },
      ],
      closed: true,
    });
  }
}

function buildVerticalSpringPendulum(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 18 || b.height < 28) return;

  const ceilY = b.minY + Math.min(14, b.height * 0.1);
  const cL = { x: b.minX, y: ceilY };
  const cR = { x: b.maxX, y: ceilY };
  out.segments.push({ x1: cL.x, y1: cL.y, x2: cR.x, y2: cR.y });
  addHatchAlongSegment(out, cL, cR, true, Math.max(8, b.width * 0.09), Math.max(5, Math.min(9, b.height * 0.07)), 45);

  const usableH = b.maxY - ceilY;
  const massSize = Math.max(12, Math.min(28, Math.min(b.width * 0.28, usableH * 0.22)));
  const springAmp = Math.max(5, Math.min(12, massSize * 0.42));

  if (config.vSpringMode === 'three_states') {
    const xs = [b.minX + b.width * 0.2, b.minX + b.width * 0.5, b.minX + b.width * 0.8];
    const y0 = ceilY + usableH * 0.36; // Natural length l₀
    const yEq = ceilY + usableH * 0.56; // Equilibrium O (stretched Δl₀)
    const yMax = ceilY + usableH * 0.76; // Displaced x

    addSpringZigzag(out, { x: xs[0], y: ceilY }, { x: xs[0], y: y0 }, 7, springAmp * 0.85, 0.1);
    addSpringZigzag(out, { x: xs[1], y: ceilY }, { x: xs[1], y: yEq }, 7, springAmp * 0.85, 0.1);
    addSpringZigzag(out, { x: xs[2], y: ceilY }, { x: xs[2], y: yMax }, 7, springAmp * 0.85, 0.1);

    const mSz = massSize * 0.85;
    drawMassShape(out, xs[1], yEq, mSz, config.vSpringMass);
    drawMassShape(out, xs[2], yMax, mSz, config.vSpringMass);

    // Dashed horizontal guide lines
    out.segments.push(
      { x1: xs[0], y1: y0, x2: xs[1], y2: y0, dash: [4, 4], widthFactor: 0.5, alphaFactor: 0.7 },
      { x1: xs[1] + mSz * 0.6, y1: yEq, x2: xs[2], y2: yEq, dash: [4, 4], widthFactor: 0.5, alphaFactor: 0.7 }
    );
    out.labels.push(
      { x: xs[0] - springAmp - 8, y: (ceilY + y0) / 2, text: 'l₀', sizeFactor: 0.8 },
      { x: xs[1] - springAmp - 11, y: (y0 + yEq) / 2, text: 'Δl₀', sizeFactor: 0.75 },
      { x: xs[2] + mSz * 0.78, y: yEq, text: 'O', sizeFactor: 0.78 },
      { x: xs[2] + mSz * 0.78, y: yMax, text: 'x', sizeFactor: 0.78 }
    );
    return;
  }

  // Single state
  const cx = config.vSpringAxis ? b.minX + b.width * 0.42 : b.cx;
  const endY = b.maxY - massSize - 4;
  addSpringZigzag(out, { x: cx, y: ceilY }, { x: cx, y: endY }, 8, springAmp, 0.12);
  drawMassShape(out, cx, endY, massSize, config.vSpringMass);

  if (config.vSpringAxis) {
    const ax = Math.min(b.maxX - 8, cx + massSize * 1.15 + 14);
    const topA = ceilY + usableH * 0.25;
    const botA = b.maxY - 2;
    const midY = endY + massSize * 0.42;
    out.segments.push({ x1: ax, y1: topA, x2: ax, y2: botA, widthFactor: 0.55 });
    pushArrowLines(out, { x: ax, y: botA }, Math.PI / 2, 7, 3.5, 0.55);
    out.segments.push(
      { x1: cx + massSize * 0.58, y1: midY, x2: ax, y2: midY, dash: [4, 3], widthFactor: 0.5, alphaFactor: 0.75 },
      { x1: ax - 3.5, y1: midY, x2: ax + 3.5, y2: midY, widthFactor: 0.6 }
    );
    out.labels.push(
      { x: ax + 9, y: midY, text: 'O', sizeFactor: 0.8 },
      { x: ax + 9, y: botA - 4, text: 'x', sizeFactor: 0.82 }
    );
  }
}

function buildHorizontalSpringPendulum(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 30 || b.height < 20) return;

  const floorY = config.hSpringAxis ? b.minY + b.height * 0.68 : b.maxY - Math.min(12, b.height * 0.22);
  const wallX = b.minX + Math.min(14, b.width * 0.08);
  const massH = Math.max(14, Math.min(34, (floorY - b.minY) * 0.72));
  const massW = massH * 1.15;

  // Floor & vertical wall with hatching
  out.segments.push(
    { x1: wallX, y1: b.minY, x2: wallX, y2: floorY },
    { x1: wallX, y1: floorY, x2: b.maxX, y2: floorY }
  );
  addHatchAlongSegment(out, { x: wallX, y: b.minY }, { x: wallX, y: floorY }, false, 10, 7, 45);
  addHatchAlongSegment(out, { x: wallX, y: floorY }, { x: b.maxX, y: floorY }, false, 12, 7, 45);

  const springY = floorY - massH / 2;
  const usableW = b.maxX - wallX - massW - 8;
  const posRatio = config.hSpringPos === 'left' ? 0.34 : config.hSpringPos === 'right' ? 0.82 : 0.58;
  const massLeft = wallX + Math.max(16, usableW * posRatio);
  const springAmp = Math.max(5, Math.min(12, massH * 0.34));

  addSpringZigzag(out, { x: wallX, y: springY }, { x: massLeft, y: springY }, 8, springAmp, 0.1);
  out.polygons.push({
    points: [
      { x: massLeft, y: floorY - massH },
      { x: massLeft + massW, y: floorY - massH },
      { x: massLeft + massW, y: floorY },
      { x: massLeft, y: floorY },
    ],
    closed: true,
  });

  if (config.hSpringAxis) {
    const axisY = b.maxY - 6;
    const xO = wallX + usableW * 0.58 + massW / 2;
    const ampSpan = usableW * 0.24;
    const xNeg = xO - ampSpan;
    const xPos = xO + ampSpan;
    out.segments.push({ x1: wallX + 6, y1: axisY, x2: b.maxX, y2: axisY, widthFactor: 0.55 });
    pushArrowLines(out, { x: b.maxX, y: axisY }, 0, 7, 3.5, 0.55);

    for (const [tx, lbl] of [
      [xNeg, '-A'],
      [xO, 'O'],
      [xPos, '+A'],
    ] as const) {
      out.segments.push({ x1: tx, y1: axisY - 3, x2: tx, y2: axisY + 3, widthFactor: 0.6 });
      out.labels.push({ x: tx, y: axisY + 11, text: lbl, sizeFactor: 0.78 });
    }
    out.segments.push({
      x1: massLeft + massW / 2,
      y1: floorY,
      x2: massLeft + massW / 2,
      y2: axisY,
      dash: [3, 3],
      widthFactor: 0.5,
      alphaFactor: 0.7,
    });
    out.labels.push({ x: b.maxX - 4, y: axisY - 9, text: 'x', sizeFactor: 0.82 });
  }
}

function buildInclinedSpringPendulum(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 24 || b.height < 18) return;

  const isRight = config.iSpringDir === 'right';
  const apex: PhysPoint = isRight ? { x: b.minX, y: b.minY } : { x: b.maxX, y: b.minY };
  const corner90: PhysPoint = isRight ? { x: b.minX, y: b.maxY } : { x: b.maxX, y: b.maxY };
  const foot: PhysPoint = isRight ? { x: b.maxX, y: b.maxY } : { x: b.minX, y: b.maxY };

  out.polygons.push({ points: [apex, corner90, foot], closed: true });

  if (config.iSpringHatch) {
    addHatchAlongSegment(out, { x: b.minX, y: b.maxY }, { x: b.maxX, y: b.maxY }, false, Math.max(8, b.width * 0.08), 7, 45);
  }

  if (config.iSpringAngle) {
    const r = Math.max(12, Math.min(30, Math.min(b.width, b.height) * 0.28));
    const aHyp = Math.atan2(apex.y - foot.y, apex.x - foot.x);
    if (isRight) {
      out.arcs.push({ cx: foot.x, cy: foot.y, r, startAngle: Math.PI, endAngle: aHyp, widthFactor: 0.65 });
      const mid = (Math.PI + aHyp) / 2;
      out.labels.push({ x: foot.x + Math.cos(mid) * (r + 10), y: foot.y + Math.sin(mid) * (r + 10), text: 'α', sizeFactor: 0.85 });
    } else {
      out.arcs.push({ cx: foot.x, cy: foot.y, r, startAngle: aHyp, endAngle: 0, widthFactor: 0.65 });
      const mid = aHyp / 2;
      out.labels.push({ x: foot.x + Math.cos(mid) * (r + 10), y: foot.y + Math.sin(mid) * (r + 10), text: 'α', sizeFactor: 0.85 });
    }
  }

  // Unit vector along slope from apex -> foot
  const sLen = Math.hypot(foot.x - apex.x, foot.y - apex.y);
  const ux = (foot.x - apex.x) / sLen;
  const uy = (foot.y - apex.y) / sLen;
  // Outward normal pointing UP from slope
  let nx = uy;
  let ny = -ux;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }

  const bw = Math.max(14, Math.min(36, sLen * 0.2));
  const bh = bw * 0.72;
  const anchorAtTop = config.iSpringAnchor === 'top';
  const anchorT = anchorAtTop ? 0.08 : 0.92;
  const massT = anchorAtTop ? 0.56 : 0.44;

  const anchorBase = { x: apex.x + (foot.x - apex.x) * anchorT, y: apex.y + (foot.y - apex.y) * anchorT };
  const wallH = bh * 1.15;
  out.segments.push({
    x1: anchorBase.x,
    y1: anchorBase.y,
    x2: anchorBase.x + nx * wallH,
    y2: anchorBase.y + ny * wallH,
  });

  const blockBaseCenter = { x: apex.x + (foot.x - apex.x) * massT, y: apex.y + (foot.y - apex.y) * massT };
  const p1 = { x: blockBaseCenter.x - ux * (bw / 2), y: blockBaseCenter.y - uy * (bw / 2) };
  const p2 = { x: blockBaseCenter.x + ux * (bw / 2), y: blockBaseCenter.y + uy * (bw / 2) };
  const p3 = { x: p2.x + nx * bh, y: p2.y + ny * bh };
  const p4 = { x: p1.x + nx * bh, y: p1.y + ny * bh };
  out.polygons.push({ points: [p1, p2, p3, p4], closed: true });

  const springStart = { x: anchorBase.x + nx * (bh / 2), y: anchorBase.y + ny * (bh / 2) };
  const massFaceMid = anchorAtTop
    ? { x: (p1.x + p4.x) / 2, y: (p1.y + p4.y) / 2 }
    : { x: (p2.x + p3.x) / 2, y: (p2.y + p3.y) / 2 };
  addSpringZigzag(out, springStart, massFaceMid, 7, Math.max(4, bh * 0.28), 0.1);
}

// ============================================================
// Đợt 1: Dùng chung & Cơ học Lớp 10
// ============================================================

function buildDimension(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const p1 = points[0];
  const p2 = points[points.length - 1];
  if (!p1 || !p2) return;
  const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (len < 6) return;

  const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const tickH = Math.max(7, Math.min(14, len * 0.1));

  // Extension end ticks
  out.segments.push(
    { x1: p1.x - nx * tickH, y1: p1.y - ny * tickH, x2: p1.x + nx * tickH, y2: p1.y + ny * tickH, widthFactor: 0.7 },
    { x1: p2.x - nx * tickH, y1: p2.y - ny * tickH, x2: p2.x + nx * tickH, y2: p2.y + ny * tickH, widthFactor: 0.7 },
    { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, widthFactor: 0.7 }
  );

  // Arrows at both ends
  const arrL = Math.max(6, Math.min(12, len * 0.14));
  const arrW = arrL * 0.45;
  pushArrowLines(out, p1, ang + Math.PI, arrL, arrW, 0.75);
  pushArrowLines(out, p2, ang, arrL, arrW, 0.75);

  const lbl = config.dimLabel.trim();
  if (lbl) {
    out.labels.push({
      x: (p1.x + p2.x) / 2 - nx * 11,
      y: (p1.y + p2.y) / 2 - ny * 11,
      text: lbl,
      sizeFactor: 0.9,
    });
  }
}

function buildMassBlock(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 12 || b.height < 12) return;

  const wheelR = config.massStyle === 'cart' ? Math.max(4, Math.min(10, b.height * 0.16)) : 0;
  const bodyBot = b.maxY - wheelR * 2;
  const bodyH = Math.max(8, bodyBot - b.minY);
  const bodyCy = b.minY + bodyH / 2;

  out.polygons.push({
    points: [
      { x: b.minX, y: b.minY },
      { x: b.maxX, y: b.minY },
      { x: b.maxX, y: bodyBot },
      { x: b.minX, y: bodyBot },
    ],
    closed: true,
  });

  if (config.massStyle === 'cart') {
    const wLeft = b.minX + b.width * 0.22;
    const wRight = b.maxX - b.width * 0.22;
    const wy = bodyBot + wheelR;
    out.circles.push(
      { cx: wLeft, cy: wy, r: wheelR },
      { cx: wLeft, cy: wy, r: Math.max(1.5, wheelR * 0.22), filled: true },
      { cx: wRight, cy: wy, r: wheelR },
      { cx: wRight, cy: wy, r: Math.max(1.5, wheelR * 0.22), filled: true }
    );
  }

  if (config.massCenterDot) {
    out.circles.push({ cx: b.cx, cy: bodyCy, r: Math.max(2, Math.min(3.5, Math.min(b.width, bodyH) * 0.08)), filled: true });
  }

  const lbl = config.massLabel.trim();
  if (lbl) {
    out.labels.push({
      x: b.cx,
      y: config.massCenterDot ? bodyCy - Math.max(9, bodyH * 0.22) : bodyCy,
      text: lbl,
      sizeFactor: 0.92,
    });
  }
}

function buildParabola(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 16 || b.height < 12) return;

  const flip = config.parabolaFlip;
  const pts: PhysPoint[] = [];
  const steps = 36;

  if (config.parabolaType === 'horizontal') {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = flip ? b.maxX - t * b.width : b.minX + t * b.width;
      const y = b.minY + t * t * b.height;
      pts.push({ x, y });
    }
    out.polygons.push({ points: pts, closed: false, dash: [5, 4], widthFactor: 0.9 });
    const start = pts[0];
    out.circles.push({ cx: start.x, cy: start.y, r: Math.max(2.5, Math.min(4.5, b.height * 0.04)), filled: true });
    if (config.parabolaV0) {
      const vLen = Math.max(18, b.width * 0.3);
      const end = { x: start.x + (flip ? -vLen : vLen), y: start.y };
      out.segments.push({ x1: start.x, y1: start.y, x2: end.x, y2: end.y });
      pushArrowLines(out, end, flip ? Math.PI : 0, 7, 3.5);
      out.labels.push({ x: (start.x + end.x) / 2, y: start.y - 10, text: 'v₀', sizeFactor: 0.85 });
    }
  } else {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const u = flip ? 1 - t : t;
      const x = b.minX + u * b.width;
      const y = b.maxY - 4 * t * (1 - t) * b.height;
      pts.push({ x, y });
    }
    out.polygons.push({ points: pts, closed: false, dash: [5, 4], widthFactor: 0.9 });
    const start = pts[0];
    out.circles.push({ cx: start.x, cy: start.y, r: Math.max(2.5, Math.min(4.5, b.height * 0.04)), filled: true });
    if (config.parabolaV0) {
      const dx = (flip ? -1 : 1) * b.width * 0.2;
      const dy = -b.height * 0.65;
      const ang = Math.atan2(dy, dx);
      const vLen = Math.max(20, Math.min(b.width, b.height) * 0.48);
      const end = { x: start.x + Math.cos(ang) * vLen, y: start.y + Math.sin(ang) * vLen };
      out.segments.push({ x1: start.x, y1: start.y, x2: end.x, y2: end.y });
      pushArrowLines(out, end, ang, 7, 3.5);
      out.labels.push({ x: end.x + (flip ? -10 : 10), y: end.y - 6, text: 'v₀', sizeFactor: 0.85 });
    }
  }
}

function buildLever(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 20 || b.height < 14) return;

  const fxRatio = config.leverFulcrum === 'left' ? 0.28 : config.leverFulcrum === 'right' ? 0.72 : 0.5;
  const triH = Math.max(12, Math.min(28, b.height * 0.45));
  const triHalf = triH * 0.62;
  const apexX = b.minX + b.width * fxRatio;
  const baseY = b.maxY - 2;
  const apexY = baseY - triH;

  // Fulcrum triangle + ground hatch
  out.polygons.push({
    points: [
      { x: apexX, y: apexY },
      { x: apexX - triHalf, y: baseY },
      { x: apexX + triHalf, y: baseY },
    ],
    closed: true,
  });
  const gL = { x: apexX - triHalf * 1.4, y: baseY };
  const gR = { x: apexX + triHalf * 1.4, y: baseY };
  out.segments.push({ x1: gL.x, y1: gL.y, x2: gR.x, y2: gR.y, widthFactor: 0.75 });
  addHatchAlongSegment(out, gL, gR, false, 7, 5, 45);

  // Lever bar rotated around fulcrum apex
  const rad = (config.leverTilt * Math.PI) / 180;
  const leftLen = apexX - b.minX;
  const rightLen = b.maxX - apexX;
  const barL = { x: apexX - Math.cos(rad) * leftLen, y: apexY - Math.sin(rad) * leftLen };
  const barR = { x: apexX + Math.cos(rad) * rightLen, y: apexY + Math.sin(rad) * rightLen };
  out.segments.push({ x1: barL.x, y1: barL.y, x2: barR.x, y2: barR.y, widthFactor: 1.5 });
  out.circles.push({ cx: apexX, cy: apexY, r: Math.max(2, triH * 0.1), filled: true });
}

function buildVessel(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 18 || b.height < 20) return;

  const levelRatio = config.vesselLevel === 'low' ? 0.35 : config.vesselLevel === 'high' ? 0.78 : 0.56;

  if (config.vesselType === 'u_tube') {
    const tubeW = Math.max(10, Math.min(26, b.width * 0.24));
    const innerL = b.minX + tubeW;
    const innerR = b.maxX - tubeW;
    const botOuter = b.maxY;
    const botInner = b.maxY - tubeW;
    out.polygons.push({
      points: [
        { x: b.minX, y: b.minY },
        { x: b.minX, y: botOuter },
        { x: b.maxX, y: botOuter },
        { x: b.maxX, y: b.minY },
      ],
      closed: false,
    });
    out.polygons.push({
      points: [
        { x: innerL, y: b.minY },
        { x: innerL, y: botInner },
        { x: innerR, y: botInner },
        { x: innerR, y: b.minY },
      ],
      closed: false,
    });
    const yL = botInner - (botInner - b.minY) * Math.max(0.2, levelRatio - 0.12);
    const yR = botInner - (botInner - b.minY) * Math.min(0.88, levelRatio + 0.12);
    out.segments.push(
      { x1: b.minX, y1: yL, x2: innerL, y2: yL, widthFactor: 0.9 },
      { x1: innerR, y1: yR, x2: b.maxX, y2: yR, widthFactor: 0.9 }
    );
    if (config.vesselDepth) {
      out.segments.push({ x1: innerL, y1: yL, x2: innerR, y2: yL, dash: [4, 3], widthFactor: 0.5, alphaFactor: 0.75 });
      const mx = (innerL + innerR) / 2;
      out.segments.push({ x1: mx, y1: yL, x2: mx, y2: yR, widthFactor: 0.6 });
      out.labels.push({ x: mx, y: (yL + yR) / 2, text: 'Δh', sizeFactor: 0.75 });
    }
    return;
  }

  // Beaker / cylinder vessel
  out.polygons.push({
    points: [
      { x: b.minX, y: b.minY },
      { x: b.minX, y: b.maxY },
      { x: b.maxX, y: b.maxY },
      { x: b.maxX, y: b.minY },
    ],
    closed: false,
  });
  const liqY = b.maxY - b.height * levelRatio;
  out.segments.push({ x1: b.minX, y1: liqY, x2: b.maxX, y2: liqY, widthFactor: 0.9 });
  // Subtle liquid ripple dashes
  const rows = 2;
  for (let r = 1; r <= rows; r++) {
    const ry = liqY + ((b.maxY - liqY) * r) / (rows + 1);
    out.segments.push({
      x1: b.minX + b.width * 0.14,
      y1: ry,
      x2: b.maxX - b.width * 0.14,
      y2: ry,
      dash: [6, 5],
      widthFactor: 0.45,
      alphaFactor: 0.45,
    });
  }
  if (config.vesselDepth) {
    const hx = b.minX + b.width * 0.78;
    out.segments.push({ x1: hx, y1: liqY, x2: hx, y2: b.maxY, widthFactor: 0.6 });
    pushArrowLines(out, { x: hx, y: liqY }, -Math.PI / 2, 5, 2.5, 0.6);
    pushArrowLines(out, { x: hx, y: b.maxY }, Math.PI / 2, 5, 2.5, 0.6);
    out.labels.push({ x: hx - 9, y: (liqY + b.maxY) / 2, text: 'h', sizeFactor: 0.85 });
  }
}

// ============================================================
// Đợt 2: Điện trường, Sóng & Quang Lớp 11
// ============================================================

function buildCharge(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 12 || b.height < 12) return;

  const size = Math.min(b.width, b.height);
  const r = config.chargeRays ? size * 0.22 : size * 0.42;
  const cx = b.cx;
  const cy = b.cy;

  out.circles.push({ cx, cy, r });
  const signHalf = r * 0.52;
  out.segments.push({ x1: cx - signHalf, y1: cy, x2: cx + signHalf, y2: cy, widthFactor: 1.0 });
  if (config.chargeSign === 'pos') {
    out.segments.push({ x1: cx, y1: cy - signHalf, x2: cx, y2: cy + signHalf, widthFactor: 1.0 });
  }

  if (config.chargeRays) {
    const rayEndR = size * 0.48;
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const pStart = { x: cx + Math.cos(ang) * (r + 2), y: cy + Math.sin(ang) * (r + 2) };
      const pEnd = { x: cx + Math.cos(ang) * rayEndR, y: cy + Math.sin(ang) * rayEndR };
      out.segments.push({ x1: pStart.x, y1: pStart.y, x2: pEnd.x, y2: pEnd.y, widthFactor: 0.58 });
      const mid = { x: (pStart.x + pEnd.x) / 2, y: (pStart.y + pEnd.y) / 2 };
      pushArrowLines(
        out,
        mid,
        config.chargeSign === 'pos' ? ang : ang + Math.PI,
        Math.max(4.5, size * 0.08),
        Math.max(2.2, size * 0.04),
        0.58
      );
    }
  }
}

function buildParallelPlates(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 18 || b.height < 18) return;

  const isVert = config.platesOrient === 'vertical';
  const flip = config.platesFlip;
  const fieldCount = 4;

  if (isVert) {
    const xPos = flip ? b.maxX - 4 : b.minX + 4;
    const xNeg = flip ? b.minX + 4 : b.maxX - 4;
    out.segments.push(
      { x1: xPos, y1: b.minY, x2: xPos, y2: b.maxY, widthFactor: 1.6 },
      { x1: xNeg, y1: b.minY, x2: xNeg, y2: b.maxY, widthFactor: 1.6 }
    );
    out.labels.push(
      { x: xPos + (flip ? 10 : -10), y: b.minY + 10, text: '+', sizeFactor: 0.9 },
      { x: xNeg + (flip ? -10 : 10), y: b.minY + 10, text: '-', sizeFactor: 0.9 }
    );
    if (config.platesField) {
      for (let i = 1; i <= fieldCount; i++) {
        const y = b.minY + (b.height * i) / (fieldCount + 1);
        out.segments.push({ x1: xPos, y1: y, x2: xNeg, y2: y, widthFactor: 0.55 });
        const mx = (xPos + xNeg) / 2;
        pushArrowLines(out, { x: mx, y }, flip ? Math.PI : 0, 6, 3, 0.55);
      }
      out.labels.push({ x: b.cx, y: b.minY - 9, text: 'E', sizeFactor: 0.85 });
    }
  } else {
    const yPos = flip ? b.maxY - 4 : b.minY + 4;
    const yNeg = flip ? b.minY + 4 : b.maxY - 4;
    out.segments.push(
      { x1: b.minX, y1: yPos, x2: b.maxX, y2: yPos, widthFactor: 1.6 },
      { x1: b.minX, y1: yNeg, x2: b.maxX, y2: yNeg, widthFactor: 1.6 }
    );
    out.labels.push(
      { x: b.minX - 10, y: yPos, text: '+', sizeFactor: 0.9 },
      { x: b.minX - 10, y: yNeg, text: '-', sizeFactor: 0.9 }
    );
    if (config.platesField) {
      for (let i = 1; i <= fieldCount; i++) {
        const x = b.minX + (b.width * i) / (fieldCount + 1);
        out.segments.push({ x1: x, y1: yPos, x2: x, y2: yNeg, widthFactor: 0.55 });
        const my = (yPos + yNeg) / 2;
        pushArrowLines(out, { x, y: my }, flip ? -Math.PI / 2 : Math.PI / 2, 6, 3, 0.55);
      }
      out.labels.push({ x: b.maxX + 10, y: b.cy, text: 'E', sizeFactor: 0.85 });
    }
  }
}

function buildLongitudinalWave(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 20 || b.height < 12) return;

  const zones = Math.min(6, Math.max(2, Math.round(config.longWaveZones || 3)));
  const count = zones * 12;
  const maxDisp = (b.width / count) * 0.68;

  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const baseX = b.minX + u * b.width;
    const disp = Math.sin(u * zones * Math.PI * 2) * maxDisp;
    const x = Math.max(b.minX, Math.min(b.maxX, baseX + disp));
    out.segments.push({ x1: x, y1: b.minY + 2, x2: x, y2: b.maxY - 2, widthFactor: 0.65 });
  }
}

function buildInterference2Src(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 24 || b.height < 20) return;

  const rings = Math.min(7, Math.max(3, Math.round(config.interfRings || 4)));
  const s1 = { x: b.minX + b.width * 0.34, y: b.cy };
  const s2 = { x: b.minX + b.width * 0.66, y: b.cy };
  const maxR = Math.min(b.height * 0.48, b.width * 0.33);

  out.circles.push(
    { cx: s1.x, cy: s1.y, r: Math.max(2.5, maxR * 0.06), filled: true },
    { cx: s2.x, cy: s2.y, r: Math.max(2.5, maxR * 0.06), filled: true }
  );

  for (let k = 1; k <= rings; k++) {
    const r = (k / rings) * maxR;
    const isTrough = k % 2 === 0;
    const dash = isTrough ? [4, 4] : undefined;
    const wf = isTrough ? 0.55 : 0.85;
    const af = isTrough ? 0.68 : 0.9;
    out.arcs.push(
      { cx: s1.x, cy: s1.y, r, startAngle: 0, endAngle: Math.PI * 2, dash, widthFactor: wf, alphaFactor: af },
      { cx: s2.x, cy: s2.y, r, startAngle: 0, endAngle: Math.PI * 2, dash, widthFactor: wf, alphaFactor: af }
    );
  }

  if (config.interfLabels) {
    out.labels.push(
      { x: s1.x - 9, y: s1.y + 10, text: 'S₁', sizeFactor: 0.78 },
      { x: s2.x + 9, y: s2.y + 10, text: 'S₂', sizeFactor: 0.78 }
    );
  }
}

function buildYoungSlits(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 24 || b.height < 20) return;

  const slitX = b.minX + b.width * 0.22;
  const screenX = b.maxX - b.width * 0.12;
  const gapY = Math.max(10, b.height * 0.22);
  const slitGap = Math.max(4, b.height * 0.06);
  const s1y = b.cy - gapY;
  const s2y = b.cy + gapY;

  // Barrier with 2 slits S1, S2
  out.segments.push(
    { x1: slitX, y1: b.minY, x2: slitX, y2: s1y - slitGap, widthFactor: 1.4 },
    { x1: slitX, y1: s1y + slitGap, x2: slitX, y2: s2y - slitGap, widthFactor: 1.4 },
    { x1: slitX, y1: s2y + slitGap, x2: slitX, y2: b.maxY, widthFactor: 1.4 }
  );
  // Screen E
  out.segments.push({ x1: screenX, y1: b.minY, x2: screenX, y2: b.maxY, widthFactor: 1.4 });

  if (config.youngAxis) {
    out.segments.push({
      x1: b.minX,
      y1: b.cy,
      x2: screenX,
      y2: b.cy,
      dash: [5, 4],
      widthFactor: 0.5,
      alphaFactor: 0.75,
    });
  }
  if (config.youngLabels) {
    out.labels.push(
      { x: slitX - 11, y: s1y, text: 'S₁', sizeFactor: 0.78 },
      { x: slitX - 11, y: s2y, text: 'S₂', sizeFactor: 0.78 },
      { x: screenX + 9, y: b.minY + 8, text: 'E', sizeFactor: 0.85 },
      { x: screenX + 9, y: b.cy, text: 'O', sizeFactor: 0.8 }
    );
    // Distance D arrow along bottom
    const dy = b.maxY + 2;
    out.segments.push({ x1: slitX, y1: dy, x2: screenX, y2: dy, widthFactor: 0.5 });
    pushArrowLines(out, { x: slitX, y: dy }, Math.PI, 5, 2.5, 0.5);
    pushArrowLines(out, { x: screenX, y: dy }, 0, 5, 2.5, 0.5);
    out.labels.push({ x: (slitX + screenX) / 2, y: dy - 8, text: 'D', sizeFactor: 0.8 });
  }
}

// ============================================================
// Đợt 3: Nhiệt khí, Từ trường, Đồ thị & Hạt nhân Lớp 12
// ============================================================

function buildPiston(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 24 || b.height < 20) return;

  const isVert = config.pistonOrient === 'vertical';
  const ratio = config.pistonPos === 'low' ? 0.3 : config.pistonPos === 'high' ? 0.7 : 0.5;
  const gasDots = [
    [0.18, 0.28], [0.42, 0.72], [0.68, 0.34], [0.82, 0.68], [0.3, 0.52], [0.58, 0.58], [0.75, 0.2],
  ];

  if (isVert) {
    const cylL = b.minX + b.width * 0.18;
    const cylR = b.maxX - b.width * 0.18;
    const cylW = cylR - cylL;
    const cylTop = b.minY + b.height * 0.16;
    const cylBot = b.maxY;
    const pThick = Math.max(7, Math.min(14, b.height * 0.1));
    const pBot = cylBot - (cylBot - cylTop) * ratio;
    const pTop = pBot - pThick;

    out.polygons.push({
      points: [
        { x: cylL, y: cylTop },
        { x: cylL, y: cylBot },
        { x: cylR, y: cylBot },
        { x: cylR, y: cylTop },
      ],
      closed: false,
    });
    out.polygons.push({
      points: [
        { x: cylL, y: pTop },
        { x: cylR, y: pTop },
        { x: cylR, y: pBot },
        { x: cylL, y: pBot },
      ],
      closed: true,
    });
    // Rod + handle
    out.segments.push(
      { x1: b.cx, y1: pTop, x2: b.cx, y2: b.minY, widthFactor: 1.0 },
      { x1: b.cx - cylW * 0.22, y1: b.minY, x2: b.cx + cylW * 0.22, y2: b.minY, widthFactor: 1.2 }
    );
    if (config.pistonGas) {
      const dr = Math.max(1.6, Math.min(2.6, Math.min(cylW, cylBot - pBot) * 0.05));
      for (const [fx, fy] of gasDots) {
        out.circles.push({ cx: cylL + fx * cylW, cy: pBot + fy * (cylBot - pBot), r: dr, filled: true });
      }
    }
    return;
  }

  // Horizontal cylinder
  const cylT = b.minY + b.height * 0.16;
  const cylB = b.maxY - b.height * 0.16;
  const cylH = cylB - cylT;
  const cylL = b.minX;
  const cylR = b.maxX - b.width * 0.16;
  const pThick = Math.max(7, Math.min(14, b.width * 0.08));
  const pLeft = cylL + (cylR - cylL) * ratio;
  const pRight = pLeft + pThick;

  out.polygons.push({
    points: [
      { x: cylR, y: cylT },
      { x: cylL, y: cylT },
      { x: cylL, y: cylB },
      { x: cylR, y: cylB },
    ],
    closed: false,
  });
  out.polygons.push({
    points: [
      { x: pLeft, y: cylT },
      { x: pRight, y: cylT },
      { x: pRight, y: cylB },
      { x: pLeft, y: cylB },
    ],
    closed: true,
  });
  out.segments.push(
    { x1: pRight, y1: b.cy, x2: b.maxX, y2: b.cy, widthFactor: 1.0 },
    { x1: b.maxX, y1: b.cy - cylH * 0.24, x2: b.maxX, y2: b.cy + cylH * 0.24, widthFactor: 1.2 }
  );
  if (config.pistonGas) {
    const dr = Math.max(1.6, Math.min(2.6, Math.min(pLeft - cylL, cylH) * 0.05));
    for (const [fx, fy] of gasDots) {
      out.circles.push({ cx: cylL + fx * (pLeft - cylL), cy: cylT + fy * cylH, r: dr, filled: true });
    }
  }
}

function buildMagnet(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 20 || b.height < 14) return;

  const leftLbl = config.magnetFlip ? 'S' : 'N';
  const rightLbl = config.magnetFlip ? 'N' : 'S';

  if (config.magnetType === 'horseshoe') {
    const armW = Math.max(10, b.width * 0.26);
    const barT = Math.max(10, b.height * 0.26);
    const outerPts: PhysPoint[] = [
      { x: b.minX, y: b.maxY },
      { x: b.minX, y: b.minY },
      { x: b.maxX, y: b.minY },
      { x: b.maxX, y: b.maxY },
      { x: b.maxX - armW, y: b.maxY },
      { x: b.maxX - armW, y: b.minY + barT },
      { x: b.minX + armW, y: b.minY + barT },
      { x: b.minX + armW, y: b.maxY },
    ];
    out.polygons.push({ points: outerPts, closed: true });
    out.segments.push({ x1: b.cx, y1: b.minY, x2: b.cx, y2: b.minY + barT, widthFactor: 0.7 });
    out.labels.push(
      { x: b.minX + armW / 2, y: b.maxY - 12, text: leftLbl, sizeFactor: 0.88 },
      { x: b.maxX - armW / 2, y: b.maxY - 12, text: rightLbl, sizeFactor: 0.88 }
    );
    if (config.magnetField) {
      for (let i = 1; i <= 3; i++) {
        const y = b.minY + barT + ((b.maxY - (b.minY + barT)) * i) / 4;
        out.segments.push({ x1: b.minX + armW, y1: y, x2: b.maxX - armW, y2: y, dash: [4, 3], widthFactor: 0.5, alphaFactor: 0.75 });
        pushArrowLines(out, { x: b.cx, y }, config.magnetFlip ? Math.PI : 0, 5, 2.5, 0.55);
      }
    }
    return;
  }

  // Bar magnet
  const h = config.magnetField ? Math.min(b.height * 0.42, 34) : b.height * 0.72;
  const top = b.cy - h / 2;
  const bot = b.cy + h / 2;
  out.polygons.push({
    points: [
      { x: b.minX, y: top },
      { x: b.maxX, y: top },
      { x: b.maxX, y: bot },
      { x: b.minX, y: bot },
    ],
    closed: true,
  });
  out.segments.push({ x1: b.cx, y1: top, x2: b.cx, y2: bot, widthFactor: 0.8 });
  out.labels.push(
    { x: b.minX + b.width * 0.25, y: b.cy, text: leftLbl, sizeFactor: 0.92 },
    { x: b.minX + b.width * 0.75, y: b.cy, text: rightLbl, sizeFactor: 0.92 }
  );

  if (config.magnetField) {
    for (const sgn of [-1, 1]) {
      const rx = b.width * 0.54;
      const ry = Math.max(h * 0.9, b.height * 0.46);
      out.arcs.push({
        cx: b.cx,
        cy: b.cy + sgn * 2,
        r: Math.min(rx, ry),
        startAngle: sgn > 0 ? 0.15 : Math.PI + 0.15,
        endAngle: sgn > 0 ? Math.PI - 0.15 : Math.PI * 2 - 0.15,
        dash: [4, 4],
        widthFactor: 0.5,
        alphaFactor: 0.7,
      });
    }
  }
}

function buildCoil3D(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 20 || b.height < 16) return;

  if (config.coilType === 'loop') {
    const r = Math.min(b.width, b.height) * 0.36;
    const rx = r * 0.6;
    const ptsFront: PhysPoint[] = [];
    const ptsBack: PhysPoint[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * Math.PI;
      ptsFront.push({ x: b.cx + Math.cos(t - Math.PI / 2) * rx, y: b.cy + Math.sin(t - Math.PI / 2) * r });
      ptsBack.push({ x: b.cx - Math.cos(t - Math.PI / 2) * rx, y: b.cy + Math.sin(t - Math.PI / 2) * r });
    }
    out.polygons.push({ points: ptsFront, closed: false });
    out.polygons.push({ points: ptsBack, closed: false, dash: [4, 3], widthFactor: 0.7, alphaFactor: 0.75 });
    if (config.coilCurrent) {
      pushArrowLines(out, { x: b.cx + rx, y: b.cy }, -Math.PI / 2, 6, 3, 0.85);
      out.labels.push({ x: b.cx + rx + 10, y: b.cy, text: 'I', sizeFactor: 0.85 });
    }
    if (config.coilField) {
      out.segments.push({ x1: b.minX, y1: b.cy, x2: b.maxX, y2: b.cy, widthFactor: 0.55 });
      pushArrowLines(out, { x: b.maxX, y: b.cy }, 0, 6, 3, 0.55);
      out.labels.push({ x: b.maxX - 4, y: b.cy - 9, text: 'B', sizeFactor: 0.85 });
    }
    return;
  }

  // Solenoid 3D
  const loops = 5;
  const rx = Math.max(6, Math.min(16, b.width * 0.08));
  const ry = Math.max(10, b.height * 0.34);
  const startX = b.minX + b.width * 0.14;
  const endX = b.maxX - b.width * 0.14;
  const stepX = (endX - startX) / loops;

  for (let i = 0; i < loops; i++) {
    const cx = startX + (i + 0.5) * stepX;
    const front: PhysPoint[] = [];
    const back: PhysPoint[] = [];
    for (let s = 0; s <= 12; s++) {
      const a = -Math.PI / 2 + (s / 12) * Math.PI;
      front.push({ x: cx + Math.cos(a) * rx, y: b.cy + Math.sin(a) * ry });
      back.push({ x: cx - Math.cos(a) * rx, y: b.cy + Math.sin(a) * ry });
    }
    out.polygons.push({ points: front, closed: false });
    out.polygons.push({ points: back, closed: false, dash: [3, 3], widthFactor: 0.6, alphaFactor: 0.65 });
  }
  out.segments.push(
    { x1: b.minX, y1: b.cy + ry, x2: startX + stepX * 0.5, y2: b.cy + ry },
    { x1: endX - stepX * 0.5, y1: b.cy + ry, x2: b.maxX, y2: b.cy + ry }
  );
  if (config.coilField) {
    out.segments.push({ x1: b.minX, y1: b.cy, x2: b.maxX, y2: b.cy, dash: [5, 3], widthFactor: 0.55, alphaFactor: 0.8 });
    pushArrowLines(out, { x: b.maxX, y: b.cy }, 0, 6, 3, 0.6);
    out.labels.push({ x: b.maxX - 4, y: b.cy - 9, text: 'B', sizeFactor: 0.82 });
  }
  if (config.coilCurrent) {
    pushArrowLines(out, { x: b.minX + b.width * 0.08, y: b.cy + ry }, 0, 6, 3, 0.8);
    out.labels.push({ x: b.minX + b.width * 0.08, y: b.cy + ry + 10, text: 'I', sizeFactor: 0.8 });
  }
}

function buildCurvePreset(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 18 || b.height < 14) return;

  const pts: PhysPoint[] = [];
  const steps = 40;

  if (config.curveType === 'hyperbola') {
    for (let i = 0; i <= steps; i++) {
      const t = 0.14 + (i / steps) * 0.82;
      const x = b.minX + t * b.width;
      const normY = 0.13 / t;
      pts.push({ x, y: b.maxY - Math.min(1, normY) * b.height });
    }
    out.polygons.push({ points: pts, closed: false });
    if (config.curveAsymptotes) {
      out.segments.push(
        { x1: b.minX, y1: b.minY, x2: b.minX, y2: b.maxY, dash: [4, 4], widthFactor: 0.45, alphaFactor: 0.6 },
        { x1: b.minX, y1: b.maxY, x2: b.maxX, y2: b.maxY, dash: [4, 4], widthFactor: 0.45, alphaFactor: 0.6 }
      );
    }
  } else if (config.curveType === 'exp_decay') {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push({ x: b.minX + t * b.width, y: b.maxY - Math.exp(-3.2 * t) * b.height * 0.94 });
    }
    out.polygons.push({ points: pts, closed: false });
    if (config.curveAsymptotes) {
      const tHalf = Math.LN2 / 3.2;
      const hx = b.minX + tHalf * b.width;
      const hy = b.maxY - 0.5 * b.height * 0.94;
      out.segments.push(
        { x1: b.minX, y1: hy, x2: hx, y2: hy, dash: [4, 3], widthFactor: 0.5, alphaFactor: 0.7 },
        { x1: hx, y1: hy, x2: hx, y2: b.maxY, dash: [4, 3], widthFactor: 0.5, alphaFactor: 0.7 }
      );
      out.labels.push(
        { x: hx, y: b.maxY + 9, text: 'T', sizeFactor: 0.8 },
        { x: b.minX - 14, y: hy, text: 'N₀/2', sizeFactor: 0.72 }
      );
    }
  } else {
    // Resonance curve
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const u = (t - 0.5) * 4.5;
      const yNorm = 1 / (1 + u * u * 1.4);
      pts.push({ x: b.minX + t * b.width, y: b.maxY - yNorm * b.height * 0.92 });
    }
    out.polygons.push({ points: pts, closed: false });
    if (config.curveAsymptotes) {
      out.segments.push({
        x1: b.cx,
        y1: b.minY + b.height * 0.08,
        x2: b.cx,
        y2: b.maxY,
        dash: [4, 3],
        widthFactor: 0.5,
        alphaFactor: 0.75,
      });
      out.labels.push({ x: b.cx, y: b.maxY + 9, text: 'f₀', sizeFactor: 0.8 });
    }
  }
}

function buildRadiation(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 26 || b.height < 22) return;

  const boxW = Math.max(14, b.width * 0.2);
  const boxH = Math.max(16, b.height * 0.36);
  const srcX = b.minX + boxW;
  const cy = b.cy;

  // Lead source box (open on right)
  out.polygons.push({
    points: [
      { x: srcX, y: cy - boxH / 2 },
      { x: b.minX, y: cy - boxH / 2 },
      { x: b.minX, y: cy + boxH / 2 },
      { x: srcX, y: cy + boxH / 2 },
    ],
    closed: false,
    widthFactor: 1.4,
  });

  if (config.radFieldBox) {
    const fL = srcX + b.width * 0.1;
    const fR = b.maxX - b.width * 0.12;
    out.segments.push(
      { x1: fL, y1: b.minY + 4, x2: fR, y2: b.minY + 4, dash: [4, 4], widthFactor: 0.5, alphaFactor: 0.6 },
      { x1: fR, y1: b.minY + 4, x2: fR, y2: b.maxY - 4, dash: [4, 4], widthFactor: 0.5, alphaFactor: 0.6 },
      { x1: fR, y1: b.maxY - 4, x2: fL, y2: b.maxY - 4, dash: [4, 4], widthFactor: 0.5, alphaFactor: 0.6 },
      { x1: fL, y1: b.maxY - 4, x2: fL, y2: b.minY + 4, dash: [4, 4], widthFactor: 0.5, alphaFactor: 0.6 }
    );
  }

  // Gamma ray (straight)
  out.segments.push({ x1: srcX, y1: cy, x2: b.maxX - 4, y2: cy });
  pushArrowLines(out, { x: b.maxX - 4, y: cy }, 0, 6, 3);

  // Alpha ray (slight upward curve)
  const alphaPts: PhysPoint[] = [];
  const betaPts: PhysPoint[] = [];
  const spanW = b.maxX - srcX - 6;
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    alphaPts.push({ x: srcX + t * spanW, y: cy - Math.pow(t, 2) * b.height * 0.28 });
    betaPts.push({ x: srcX + t * spanW * 0.88, y: cy + Math.pow(t, 1.8) * b.height * 0.45 });
  }
  out.polygons.push({ points: alphaPts, closed: false });
  out.polygons.push({ points: betaPts, closed: false });
  const aEnd = alphaPts[alphaPts.length - 1];
  const aPrev = alphaPts[alphaPts.length - 2];
  pushArrowLines(out, aEnd, Math.atan2(aEnd.y - aPrev.y, aEnd.x - aPrev.x), 6, 3);
  const bEnd = betaPts[betaPts.length - 1];
  const bPrev = betaPts[betaPts.length - 2];
  pushArrowLines(out, bEnd, Math.atan2(bEnd.y - bPrev.y, bEnd.x - bPrev.x), 6, 3);

  if (config.radLabels) {
    out.labels.push(
      { x: aEnd.x + 8, y: aEnd.y, text: 'α', sizeFactor: 0.88 },
      { x: b.maxX + 4, y: cy, text: 'γ', sizeFactor: 0.88 },
      { x: bEnd.x + 9, y: bEnd.y, text: 'β⁻', sizeFactor: 0.88 }
    );
  }
}

// ============================================================
// 6 hình thể cuối cùng (Hoàn thiện CTGDPT 2018: Lớp 10 – 12)
// ============================================================

function quadBezierPts(p0: PhysPoint, p1: PhysPoint, p2: PhysPoint, steps = 20): PhysPoint[] {
  const pts: PhysPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
    });
  }
  return pts;
}

function buildCircularMotion(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 20 || b.height < 20) return;

  const size = Math.min(b.width, b.height);
  const cx = b.cx;
  const cy = b.cy;
  const r = size * 0.34;
  const objR = Math.max(4, Math.min(8, r * 0.14));

  // Dashed circular trajectory + center O
  out.arcs.push({ cx, cy, r, startAngle: 0, endAngle: Math.PI * 2, dash: [5, 4], widthFactor: 0.65, alphaFactor: 0.8 });
  out.circles.push({ cx, cy, r: Math.max(2, r * 0.06), filled: true });
  out.labels.push({ x: cx - 10, y: cy + 9, text: 'O', sizeFactor: 0.82 });

  const rad = (-(config.circAngle ?? 45) * Math.PI) / 180;
  const px = cx + Math.cos(rad) * r;
  const py = cy + Math.sin(rad) * r;

  if (config.circShowRadius) {
    out.segments.push({ x1: cx, y1: cy, x2: px, y2: py, dash: [3, 3], widthFactor: 0.5, alphaFactor: 0.7 });
    out.labels.push({
      x: (cx + px) / 2 - Math.sin(rad) * 10,
      y: (cy + py) / 2 + Math.cos(rad) * 10,
      text: 'R',
      sizeFactor: 0.78,
    });
  }

  // Moving mass particle
  out.circles.push({ cx: px, cy: py, r: objR, filled: true });

  // Tangential velocity v
  const vDir = rad + (config.circClockwise ? Math.PI / 2 : -Math.PI / 2);
  const vLen = Math.max(18, r * 0.72);
  const vEnd = { x: px + Math.cos(vDir) * vLen, y: py + Math.sin(vDir) * vLen };
  out.segments.push({ x1: px, y1: py, x2: vEnd.x, y2: vEnd.y, widthFactor: 1.05 });
  pushArrowLines(out, vEnd, vDir, 7, 3.5, 1.05);
  out.labels.push({ x: vEnd.x + Math.cos(vDir) * 9, y: vEnd.y + Math.sin(vDir) * 9, text: 'v', sizeFactor: 0.88 });

  // Centripetal acceleration / force toward O
  const aDir = rad + Math.PI;
  const aLen = Math.max(16, r * 0.58);
  const aEnd = { x: px + Math.cos(aDir) * aLen, y: py + Math.sin(aDir) * aLen };
  out.segments.push({ x1: px, y1: py, x2: aEnd.x, y2: aEnd.y, widthFactor: 1.05 });
  pushArrowLines(out, aEnd, aDir, 7, 3.5, 1.05);
  const cLbl = config.circCenterLabel === 'Fht' ? 'Fht' : 'aht';
  out.labels.push({
    x: (px + aEnd.x) / 2 + Math.cos(vDir) * -12,
    y: (py + aEnd.y) / 2 + Math.sin(vDir) * -12,
    text: cLbl,
    sizeFactor: 0.78,
  });

  // Right angle corner mark between v and aht
  const sq = Math.max(5, Math.min(9, r * 0.16));
  const p1 = { x: px + Math.cos(vDir) * sq, y: py + Math.sin(vDir) * sq };
  const p2 = { x: px + Math.cos(aDir) * sq, y: py + Math.sin(aDir) * sq };
  const pc = { x: p1.x + Math.cos(aDir) * sq, y: p1.y + Math.sin(aDir) * sq };
  out.segments.push(
    { x1: p1.x, y1: p1.y, x2: pc.x, y2: pc.y, widthFactor: 0.5 },
    { x1: p2.x, y1: p2.y, x2: pc.x, y2: pc.y, widthFactor: 0.5 }
  );
}

function buildEnergyBar(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 28 || b.height < 22) return;

  const baseY = b.maxY - 14;
  const maxBarH = Math.max(16, baseY - b.minY - 8);
  const topW = baseY - maxBarH;

  // Baseline axis
  out.segments.push({ x1: b.minX, y1: baseY, x2: b.maxX, y2: baseY, widthFactor: 0.9 });
  // Conservation dashed line across top of total mechanical energy W
  out.segments.push({ x1: b.minX + 4, y1: topW, x2: b.maxX - 4, y2: topW, dash: [4, 3], widthFactor: 0.5, alphaFactor: 0.65 });

  const kePct = Math.max(0, Math.min(100, config.energyKeRatio ?? 60)) / 100;
  const pePct = 1 - kePct;
  const barW = Math.min(34, b.width * 0.2);
  const bars = [
    { cx: b.minX + b.width * 0.2, h: maxBarH * kePct, lbl: 'Wđ', fill: true },
    { cx: b.minX + b.width * 0.5, h: maxBarH * pePct, lbl: 'Wt', fill: false },
    { cx: b.minX + b.width * 0.8, h: maxBarH, lbl: 'W', fill: false },
  ];

  for (const bar of bars) {
    const xL = bar.cx - barW / 2;
    const xR = bar.cx + barW / 2;
    const yT = baseY - bar.h;
    if (bar.h > 1) {
      out.polygons.push({
        points: [
          { x: xL, y: yT },
          { x: xR, y: yT },
          { x: xR, y: baseY },
          { x: xL, y: baseY },
        ],
        closed: true,
        widthFactor: 0.9,
      });
      if (bar.fill) {
        // Diagonal hatch inside Wđ bar to distinguish visually
        addHatchAlongSegment(out, { x: xL, y: baseY }, { x: xR, y: baseY }, true, 7, Math.min(bar.h * 0.9, barW * 0.5), 45);
      }
    }
    out.labels.push({ x: bar.cx, y: baseY + 10, text: bar.lbl, sizeFactor: 0.82 });
  }
}

function buildElectricDipole(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 32 || b.height < 22) return;

  const isOpp = config.dipoleMode === 'opposite';
  const r = Math.max(8, Math.min(14, Math.min(b.width * 0.1, b.height * 0.18)));
  const c1 = { x: b.minX + b.width * 0.24, y: b.cy };
  const c2 = { x: b.maxX - b.width * 0.24, y: b.cy };

  // Two charge circles
  const drawCharge = (c: PhysPoint, pos: boolean) => {
    out.circles.push({ cx: c.x, cy: c.y, r });
    const sh = r * 0.5;
    out.segments.push({ x1: c.x - sh, y1: c.y, x2: c.x + sh, y2: c.y, widthFactor: 1 });
    if (pos) out.segments.push({ x1: c.x, y1: c.y - sh, x2: c.x, y2: c.y + sh, widthFactor: 1 });
  };
  drawCharge(c1, true);
  drawCharge(c2, !isOpp);

  if (config.dipoleEquipotential) {
    out.arcs.push(
      { cx: c1.x, cy: c1.y, r: r * 1.9, startAngle: 0, endAngle: Math.PI * 2, dash: [3, 3], widthFactor: 0.45, alphaFactor: 0.6 },
      { cx: c2.x, cy: c2.y, r: r * 1.9, startAngle: 0, endAngle: Math.PI * 2, dash: [3, 3], widthFactor: 0.45, alphaFactor: 0.6 }
    );
  }

  if (isOpp) {
    // Central straight line + → −
    out.segments.push({ x1: c1.x + r, y1: c1.y, x2: c2.x - r, y2: c2.y, widthFactor: 0.6 });
    pushArrowLines(out, { x: b.cx, y: b.cy }, 0, 5.5, 2.8, 0.6);

    // 2 upper & 2 lower curved field lines
    for (const sgn of [-1, 1]) {
      for (const hFrac of [0.36, 0.72]) {
        const p0 = { x: c1.x + Math.cos(sgn * 0.6) * r, y: c1.y + Math.sin(sgn * 0.6) * r };
        const p2 = { x: c2.x - Math.cos(sgn * 0.6) * r, y: c2.y + Math.sin(sgn * 0.6) * r };
        const ctrl = { x: b.cx, y: b.cy + sgn * b.height * hFrac };
        const pts = quadBezierPts(p0, ctrl, p2, 18);
        out.polygons.push({ points: pts, closed: false, widthFactor: 0.58 });
        const mid = pts[9];
        const next = pts[10];
        pushArrowLines(out, mid, Math.atan2(next.y - mid.y, next.x - mid.x), 5, 2.5, 0.58);
      }
    }
  } else {
    // Repelling same-sign charges (+ / +)
    out.segments.push({
      x1: b.cx,
      y1: b.minY + 4,
      x2: b.cx,
      y2: b.maxY - 4,
      dash: [4, 4],
      widthFactor: 0.45,
      alphaFactor: 0.5,
    });
    for (const sgn of [-1, 1]) {
      // Left curves bending away
      const lp0 = { x: c1.x + r * 0.7, y: c1.y + sgn * r * 0.7 };
      const lCtrl = { x: b.cx - b.width * 0.08, y: b.cy + sgn * b.height * 0.14 };
      const lp2 = { x: b.cx - b.width * 0.05, y: b.cy + sgn * b.height * 0.46 };
      const lPts = quadBezierPts(lp0, lCtrl, lp2, 16);
      out.polygons.push({ points: lPts, closed: false, widthFactor: 0.58 });
      pushArrowLines(out, lPts[8], Math.atan2(lPts[9].y - lPts[8].y, lPts[9].x - lPts[8].x), 5, 2.5, 0.58);

      // Right curves bending away
      const rp0 = { x: c2.x - r * 0.7, y: c2.y + sgn * r * 0.7 };
      const rCtrl = { x: b.cx + b.width * 0.08, y: b.cy + sgn * b.height * 0.14 };
      const rp2 = { x: b.cx + b.width * 0.05, y: b.cy + sgn * b.height * 0.46 };
      const rPts = quadBezierPts(rp0, rCtrl, rp2, 16);
      out.polygons.push({ points: rPts, closed: false, widthFactor: 0.58 });
      pushArrowLines(out, rPts[8], Math.atan2(rPts[9].y - rPts[8].y, rPts[9].x - rPts[8].x), 5, 2.5, 0.58);
    }
    // Outer straight rays
    out.segments.push(
      { x1: c1.x - r, y1: c1.y, x2: b.minX + 4, y2: c1.y, widthFactor: 0.58 },
      { x1: c2.x + r, y1: c2.y, x2: b.maxX - 4, y2: c2.y, widthFactor: 0.58 }
    );
    pushArrowLines(out, { x: (c1.x - r + b.minX + 4) / 2, y: c1.y }, Math.PI, 5, 2.5, 0.58);
    pushArrowLines(out, { x: (c2.x + r + b.maxX - 4) / 2, y: c2.y }, 0, 5, 2.5, 0.58);
  }
}

function buildStraightWireB(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 22 || b.height < 22) return;

  const cx = b.cx;
  const cy = b.cy;
  const up = config.wireDirUp;

  // Vertical current wire
  out.segments.push({ x1: cx, y1: b.minY + 4, x2: cx, y2: b.maxY - 4, widthFactor: 1.4 });
  const tipY = up ? b.minY + 14 : b.maxY - 14;
  pushArrowLines(out, { x: cx, y: tipY }, up ? -Math.PI / 2 : Math.PI / 2, 7, 3.5, 1.2);
  out.labels.push({ x: cx + 10, y: tipY + (up ? 4 : -4), text: 'I', sizeFactor: 0.88 });

  // Concentric horizontal ellipses (front solid, back dashed)
  const rings = Math.min(3, Math.max(1, Math.round(config.wireRings || 2)));
  for (let i = 1; i <= rings; i++) {
    const frac = i / rings;
    const rx = b.width * (0.2 + frac * 0.28);
    const ry = rx * 0.34;
    const front: PhysPoint[] = [];
    const back: PhysPoint[] = [];
    for (let s = 0; s <= 20; s++) {
      const a = (s / 20) * Math.PI;
      front.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
      back.push({ x: cx - Math.cos(a) * rx, y: cy - Math.sin(a) * ry });
    }
    out.polygons.push({ points: front, closed: false, widthFactor: 0.65 });
    out.polygons.push({ points: back, closed: false, dash: [4, 3], widthFactor: 0.5, alphaFactor: 0.65 });

    // Right-hand rule: I UP -> front goes LEFT→RIGHT (CCW from above)
    const arrowPt = { x: cx, y: cy + ry };
    pushArrowLines(out, arrowPt, up ? 0 : Math.PI, 6, 3, 0.7);
  }
  out.labels.push({ x: b.maxX - 8, y: cy + 8, text: 'B', sizeFactor: 0.82 });
}

function buildPhaseChange(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 32 || b.height < 24) return;

  const ox = b.minX + 18;
  const oy = b.maxY - 14;
  const w = b.maxX - ox - 6;
  const h = oy - b.minY - 8;

  // Axes t° (vertical) and t (horizontal)
  out.segments.push(
    { x1: ox, y1: oy, x2: ox, y2: b.minY + 2, widthFactor: 0.6 },
    { x1: ox, y1: oy, x2: b.maxX - 2, y2: oy, widthFactor: 0.6 }
  );
  pushArrowLines(out, { x: ox, y: b.minY + 2 }, -Math.PI / 2, 6, 3, 0.6);
  pushArrowLines(out, { x: b.maxX - 2, y: oy }, 0, 6, 3, 0.6);

  const p0 = { x: ox, y: oy - h * 0.06 };
  const p1 = { x: ox + w * 0.16, y: oy - h * 0.28 };
  const p2 = { x: ox + w * 0.36, y: oy - h * 0.28 };
  const p3 = { x: ox + w * 0.58, y: oy - h * 0.7 };
  const p4 = { x: ox + w * 0.8, y: oy - h * 0.7 };
  const p5 = { x: ox + w * 0.96, y: oy - h * 0.94 };

  out.polygons.push({ points: [p0, p1, p2, p3, p4, p5], closed: false, widthFactor: 1.05 });

  if (config.phaseShowGuides) {
    out.segments.push(
      { x1: ox, y1: p1.y, x2: p1.x, y2: p1.y, dash: [3, 3], widthFactor: 0.45, alphaFactor: 0.7 },
      { x1: ox, y1: p3.y, x2: p3.x, y2: p3.y, dash: [3, 3], widthFactor: 0.45, alphaFactor: 0.7 }
    );
  }

  if (config.phaseShowLabels) {
    out.labels.push(
      { x: ox - 11, y: b.minY + 6, text: 't°', sizeFactor: 0.76 },
      { x: b.maxX - 6, y: oy + 10, text: 't', sizeFactor: 0.76 },
      { x: ox - 11, y: p1.y, text: '0', sizeFactor: 0.68 },
      { x: ox - 12, y: p3.y, text: '100', sizeFactor: 0.65 },
      { x: (p1.x + p2.x) / 2, y: p1.y - 8, text: 'nc', sizeFactor: 0.68 },
      { x: (p3.x + p4.x) / 2, y: p3.y - 8, text: 'sôi', sizeFactor: 0.68 }
    );
  }
}

function buildNucleus(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 18 || b.height < 18) return;

  const size = Math.min(b.width, b.height);
  const cx = b.cx;
  const cy = b.cy;

  const layout =
    config.nucleusSize === 'sm'
      ? [
          { x: -0.5, y: -0.45, p: true },
          { x: 0.5, y: -0.45, p: false },
          { x: -0.5, y: 0.45, p: false },
          { x: 0.5, y: 0.45, p: true },
        ]
      : config.nucleusSize === 'lg'
      ? [
          { x: 0, y: 0, p: true },
          { x: 1, y: 0, p: false },
          { x: -1, y: 0, p: false },
          { x: 0.5, y: 0.86, p: true },
          { x: -0.5, y: 0.86, p: false },
          { x: 0.5, y: -0.86, p: false },
          { x: -0.5, y: -0.86, p: true },
          { x: 1.5, y: 0.86, p: false },
          { x: -1.5, y: 0.86, p: true },
          { x: 1.5, y: -0.86, p: true },
          { x: -1.5, y: -0.86, p: false },
          { x: 0, y: 1.72, p: false },
          { x: 0, y: -1.72, p: true },
        ]
      : [
          { x: 0, y: 0, p: true },
          { x: 1, y: 0, p: false },
          { x: -1, y: 0, p: false },
          { x: 0.5, y: 0.86, p: true },
          { x: -0.5, y: 0.86, p: false },
          { x: 0.5, y: -0.86, p: false },
          { x: -0.5, y: -0.86, p: true },
        ];

  const r = config.nucleusSize === 'lg' ? size * 0.165 : config.nucleusSize === 'sm' ? size * 0.25 : size * 0.2;
  const dist = r * 1.92;

  for (const n of layout) {
    const nx = cx + n.x * dist;
    const ny = cy + n.y * dist;
    out.circles.push({ cx: nx, cy: ny, r });
    if (n.p) {
      if (config.nucleusShowPlus) {
        const s = r * 0.42;
        out.segments.push(
          { x1: nx - s, y1: ny, x2: nx + s, y2: ny, widthFactor: 0.7 },
          { x1: nx, y1: ny - s, x2: nx, y2: ny + s, widthFactor: 0.7 }
        );
      } else {
        out.circles.push({ cx: nx, cy: ny, r: r * 0.45, filled: true });
      }
    }
  }
}

// ============================================================
// Hình người dạng Stick (8 tư thế) & Xe cơ giới (7 loại)
// ============================================================

function buildStickFigure(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 14 || b.height < 18) return;

  const isWide =
    config.stickPose === 'cycling' ||
    config.stickPose === 'archery' ||
    config.stickPose === 'shooting' ||
    config.stickPose === 'long_jump' ||
    config.stickPose === 'diving';
  const sizeW = isWide ? Math.min(b.width, b.height * 1.15) : Math.min(b.width, b.height * 0.78);
  const sizeH = isWide ? sizeW / 1.15 : Math.min(b.height, sizeW / 0.78);
  const ox = b.cx - sizeW / 2;
  const oy = b.cy - sizeH / 2;
  const flip = config.stickFlip;

  const mapP = (u: number, v: number): PhysPoint => ({
    x: ox + (flip ? 1 - u : u) * sizeW,
    y: oy + v * sizeH,
  });
  const seg = (u1: number, v1: number, u2: number, v2: number, wf = 1.05) => {
    const a = mapP(u1, v1);
    const c = mapP(u2, v2);
    out.segments.push({ x1: a.x, y1: a.y, x2: c.x, y2: c.y, widthFactor: wf });
  };
  const circ = (u: number, v: number, rFrac: number, filled = false) => {
    const c = mapP(u, v);
    out.circles.push({ cx: c.x, cy: c.y, r: Math.max(2.5, rFrac * Math.min(sizeW, sizeH)), filled });
  };

  switch (config.stickPose) {
    case 'standing':
      circ(0.5, 0.14, 0.12);
      seg(0.5, 0.24, 0.5, 0.58);
      seg(0.5, 0.31, 0.28, 0.45);
      seg(0.28, 0.45, 0.26, 0.58);
      seg(0.5, 0.31, 0.72, 0.45);
      seg(0.72, 0.45, 0.74, 0.58);
      seg(0.5, 0.58, 0.36, 0.94);
      seg(0.5, 0.58, 0.64, 0.94);
      break;
    case 'walking':
      circ(0.52, 0.14, 0.12);
      seg(0.51, 0.24, 0.47, 0.58);
      // Arms
      seg(0.5, 0.31, 0.7, 0.44);
      seg(0.7, 0.44, 0.78, 0.39);
      seg(0.5, 0.31, 0.31, 0.45);
      seg(0.31, 0.45, 0.24, 0.55);
      // Legs
      seg(0.47, 0.58, 0.66, 0.74);
      seg(0.66, 0.74, 0.72, 0.94);
      seg(0.47, 0.58, 0.32, 0.76);
      seg(0.32, 0.76, 0.22, 0.94);
      break;
    case 'running':
      circ(0.62, 0.15, 0.12);
      seg(0.58, 0.25, 0.4, 0.54);
      // Arms swinging vigorously
      seg(0.53, 0.32, 0.78, 0.38);
      seg(0.78, 0.38, 0.88, 0.27);
      seg(0.53, 0.32, 0.28, 0.34);
      seg(0.28, 0.34, 0.18, 0.48);
      // Front leg bent forward, back leg extended
      seg(0.4, 0.54, 0.68, 0.63);
      seg(0.68, 0.63, 0.58, 0.88);
      seg(0.4, 0.54, 0.2, 0.74);
      seg(0.2, 0.74, 0.08, 0.85);
      break;
    case 'pushing':
      circ(0.58, 0.19, 0.12);
      seg(0.53, 0.28, 0.34, 0.57);
      // Arms pushed forward
      seg(0.48, 0.35, 0.72, 0.37);
      seg(0.72, 0.37, 0.88, 0.35);
      seg(0.48, 0.35, 0.68, 0.45);
      seg(0.68, 0.45, 0.88, 0.44);
      // Braced legs
      seg(0.34, 0.57, 0.55, 0.74);
      seg(0.55, 0.74, 0.52, 0.94);
      seg(0.34, 0.57, 0.14, 0.94);
      break;
    case 'pulling':
      circ(0.34, 0.19, 0.12);
      seg(0.38, 0.28, 0.56, 0.57);
      // Arms reaching forward to rope
      seg(0.43, 0.35, 0.66, 0.39);
      seg(0.66, 0.39, 0.86, 0.37);
      // Short rope preview stub
      seg(0.86, 0.37, 0.97, 0.37, 0.65);
      // Legs braced backward
      seg(0.56, 0.57, 0.74, 0.74);
      seg(0.74, 0.74, 0.84, 0.94);
      seg(0.56, 0.57, 0.36, 0.76);
      seg(0.36, 0.76, 0.3, 0.94);
      break;
    case 'throwing':
      circ(0.48, 0.16, 0.12);
      seg(0.46, 0.26, 0.44, 0.58);
      // Back arm raised throwing, front arm aiming
      seg(0.46, 0.33, 0.25, 0.26);
      seg(0.25, 0.26, 0.16, 0.16);
      seg(0.46, 0.33, 0.68, 0.27);
      seg(0.68, 0.27, 0.84, 0.2);
      // Ball near raised hand
      circ(0.14, 0.12, 0.055, true);
      // Legs wide stance
      seg(0.44, 0.58, 0.68, 0.76);
      seg(0.68, 0.76, 0.72, 0.94);
      seg(0.44, 0.58, 0.26, 0.94);
      break;
    case 'jumping':
      circ(0.5, 0.12, 0.115);
      seg(0.5, 0.22, 0.5, 0.52);
      // Arms raised high
      seg(0.5, 0.29, 0.24, 0.16);
      seg(0.5, 0.29, 0.76, 0.16);
      // Bent knees tucked in air
      seg(0.5, 0.52, 0.3, 0.64);
      seg(0.3, 0.64, 0.22, 0.82);
      seg(0.5, 0.52, 0.72, 0.63);
      seg(0.72, 0.63, 0.66, 0.82);
      break;
    case 'cycling':
      // Bicycle wheels
      circ(0.22, 0.76, 0.16);
      circ(0.22, 0.76, 0.025, true);
      circ(0.78, 0.76, 0.16);
      circ(0.78, 0.76, 0.025, true);
      // Bicycle frame & handlebar
      seg(0.22, 0.76, 0.46, 0.76, 0.8);
      seg(0.22, 0.76, 0.39, 0.54, 0.8);
      seg(0.46, 0.76, 0.39, 0.54, 0.8);
      seg(0.39, 0.54, 0.68, 0.54, 0.8);
      seg(0.46, 0.76, 0.68, 0.54, 0.8);
      seg(0.78, 0.76, 0.66, 0.42, 0.8);
      seg(0.62, 0.42, 0.73, 0.42, 0.8);
      // Rider stick figure
      circ(0.58, 0.14, 0.09);
      seg(0.54, 0.22, 0.36, 0.48);
      seg(0.5, 0.29, 0.68, 0.42);
      seg(0.36, 0.48, 0.54, 0.62);
      seg(0.54, 0.62, 0.46, 0.76);
      break;
    case 'archery': {
      const aimDeg = config.stickAimAngle ?? 0;
      const drop = (aimDeg / 90) * 0.22;
      const bodyX = aimDeg >= 60 ? 0.44 : 0.32;
      const shU = bodyX;
      const shV = 0.34 + drop;
      // Archer body
      circ(bodyX, 0.19 + drop * 0.92, 0.09);
      seg(bodyX, 0.27 + drop * 0.94, bodyX, 0.58 + drop * 0.5);
      // Wide braced legs
      seg(bodyX, 0.58 + drop * 0.5, bodyX - 0.12, 0.94);
      seg(bodyX, 0.58 + drop * 0.5, bodyX + 0.12, 0.94);

      // Isotropic rotation around shoulder
      const rad = (-aimDeg * Math.PI) / 180;
      const dirX = Math.cos(rad) * (flip ? -1 : 1);
      const dirY = Math.sin(rad);
      const perpX = -Math.sin(rad) * (flip ? -1 : 1);
      const perpY = Math.cos(rad);
      const unit = Math.min(sizeW, sizeH);
      const sh = mapP(shU, shV);
      const ap = (along: number, across = 0): PhysPoint => ({
        x: sh.x + (along * dirX + across * perpX) * unit,
        y: sh.y + (along * dirY + across * perpY) * unit,
      });

      // Front arm holding bow + back arm pulling string
      const bowGrip = ap(0.38, 0);
      const drawHand = ap(-0.04, 0);
      const elbow = ap(-0.16, -0.05);
      out.segments.push(
        { x1: sh.x, y1: sh.y, x2: bowGrip.x, y2: bowGrip.y, widthFactor: 1.05 },
        { x1: sh.x, y1: sh.y, x2: elbow.x, y2: elbow.y, widthFactor: 1.05 },
        { x1: elbow.x, y1: elbow.y, x2: drawHand.x, y2: drawHand.y, widthFactor: 1.05 }
      );
      // Curved bow & string
      const bowTop = ap(0.32, -0.22);
      const bowMid = ap(0.49, 0);
      const bowBot = ap(0.32, 0.22);
      out.polygons.push({ points: quadBezierPts(bowTop, bowMid, bowBot, 16), closed: false, widthFactor: 1.0 });
      out.segments.push(
        { x1: bowTop.x, y1: bowTop.y, x2: drawHand.x, y2: drawHand.y, widthFactor: 0.5 },
        { x1: drawHand.x, y1: drawHand.y, x2: bowBot.x, y2: bowBot.y, widthFactor: 0.5 }
      );
      // Arrow + arrowhead
      const arrowTail = ap(-0.08, 0);
      const arrowTip = ap(0.66, 0);
      out.segments.push({ x1: arrowTail.x, y1: arrowTail.y, x2: arrowTip.x, y2: arrowTip.y, widthFactor: 0.78 });
      pushArrowLines(
        out,
        arrowTip,
        Math.atan2(dirY, dirX),
        Math.max(5, unit * 0.085),
        Math.max(2.5, unit * 0.042),
        0.78
      );
      break;
    }
    case 'shooting': {
      const aimDeg = config.stickAimAngle ?? 0;
      const drop = (aimDeg / 90) * 0.22;
      const bodyX = aimDeg >= 60 ? 0.44 : 0.3;
      const shU = bodyX;
      const shV = 0.35 + drop;
      // Shooter body
      circ(bodyX, 0.19 + drop * 0.92, 0.09);
      seg(bodyX, 0.27 + drop * 0.94, bodyX - 0.01, 0.58 + drop * 0.5);
      // Braced legs
      seg(bodyX - 0.01, 0.58 + drop * 0.5, bodyX - 0.13, 0.94);
      seg(bodyX - 0.01, 0.58 + drop * 0.5, bodyX + 0.12, 0.94);

      // Isotropic rotation around shoulder
      const rad = (-aimDeg * Math.PI) / 180;
      const dirX = Math.cos(rad) * (flip ? -1 : 1);
      const dirY = Math.sin(rad);
      const perpX = -Math.sin(rad) * (flip ? -1 : 1);
      const perpY = Math.cos(rad);
      const unit = Math.min(sizeW, sizeH);
      const sh = mapP(shU, shV);
      const ap = (along: number, across = 0): PhysPoint => ({
        x: sh.x + (along * dirX + across * perpX) * unit,
        y: sh.y + (along * dirY + across * perpY) * unit,
      });

      // Back arm & front arm holding rifle
      const elbow = ap(0.14, 0.07);
      const trigger = ap(0.14, -0.02);
      const foreGrip = ap(0.32, -0.02);
      out.segments.push(
        { x1: sh.x, y1: sh.y, x2: elbow.x, y2: elbow.y, widthFactor: 1.05 },
        { x1: elbow.x, y1: elbow.y, x2: trigger.x, y2: trigger.y, widthFactor: 1.05 },
        { x1: sh.x, y1: sh.y, x2: foreGrip.x, y2: foreGrip.y, widthFactor: 1.05 }
      );
      // Rifle stock + barrel + grip
      const stock = ap(0.01, 0.04);
      const receiver = ap(0.15, -0.03);
      const muzzle = ap(0.68, -0.03);
      const gripBot = ap(0.13, 0.07);
      out.segments.push(
        { x1: stock.x, y1: stock.y, x2: receiver.x, y2: receiver.y, widthFactor: 1.4 },
        { x1: receiver.x, y1: receiver.y, x2: muzzle.x, y2: muzzle.y, widthFactor: 1.15 },
        { x1: receiver.x, y1: receiver.y, x2: gripBot.x, y2: gripBot.y, widthFactor: 0.85 }
      );
      break;
    }
    case 'lifting_low':
      // Squatting body leaning slightly forward
      circ(0.48, 0.28, 0.11);
      seg(0.45, 0.38, 0.32, 0.64);
      // Bent legs (deep squat)
      seg(0.32, 0.64, 0.52, 0.72);
      seg(0.52, 0.72, 0.46, 0.94);
      seg(0.32, 0.64, 0.22, 0.78);
      seg(0.22, 0.78, 0.2, 0.94);
      // Arms reaching down holding box
      seg(0.42, 0.44, 0.56, 0.58);
      seg(0.56, 0.58, 0.66, 0.62);
      // Box being lifted
      out.polygons.push({
        points: [mapP(0.62, 0.52), mapP(0.88, 0.52), mapP(0.88, 0.78), mapP(0.62, 0.78)],
        closed: true,
        widthFactor: 0.9,
      });
      break;
    case 'lifting_overhead':
      // Standing straight
      circ(0.5, 0.32, 0.105);
      seg(0.5, 0.42, 0.5, 0.68);
      // Wide stable legs
      seg(0.5, 0.68, 0.34, 0.94);
      seg(0.5, 0.68, 0.66, 0.94);
      // Arms raised high supporting overhead weight
      seg(0.5, 0.46, 0.32, 0.34);
      seg(0.32, 0.34, 0.34, 0.2);
      seg(0.5, 0.46, 0.68, 0.34);
      seg(0.68, 0.34, 0.66, 0.2);
      // Box / weight overhead
      out.polygons.push({
        points: [mapP(0.26, 0.04), mapP(0.74, 0.04), mapP(0.74, 0.2), mapP(0.26, 0.2)],
        closed: true,
        widthFactor: 0.9,
      });
      break;
    case 'long_jump':
      // Flying diagonally forward-upward
      circ(0.56, 0.2, 0.1);
      seg(0.5, 0.28, 0.34, 0.52);
      // Both arms reaching forward
      seg(0.46, 0.34, 0.72, 0.28);
      seg(0.72, 0.28, 0.86, 0.24);
      seg(0.46, 0.34, 0.68, 0.39);
      seg(0.68, 0.39, 0.84, 0.36);
      // Legs tucked forward preparing to land
      seg(0.34, 0.52, 0.56, 0.58);
      seg(0.56, 0.58, 0.78, 0.7);
      seg(0.34, 0.52, 0.48, 0.64);
      seg(0.48, 0.64, 0.64, 0.82);
      break;
    case 'diving':
      // Diving diagonally downward head-first
      circ(0.64, 0.48, 0.095);
      seg(0.56, 0.44, 0.26, 0.26);
      // Arms stretched forward toward water
      seg(0.54, 0.42, 0.76, 0.62);
      seg(0.76, 0.62, 0.88, 0.76);
      seg(0.54, 0.42, 0.68, 0.64);
      seg(0.68, 0.64, 0.8, 0.79);
      // Legs trailing gracefully straight back
      seg(0.26, 0.26, 0.08, 0.14);
      seg(0.26, 0.26, 0.14, 0.1);
      break;
  }
}

function buildVehicle(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 20 || b.height < 12) return;

  const flip = config.vehicleFlip;
  const ox = b.minX;
  const oy = b.minY;
  const w = b.width;
  const h = b.height;

  const mapP = (u: number, v: number): PhysPoint => ({
    x: ox + (flip ? 1 - u : u) * w,
    y: oy + v * h,
  });
  const poly = (pts: [number, number][], closed = true, wf = 1) => {
    out.polygons.push({ points: pts.map(([u, v]) => mapP(u, v)), closed, widthFactor: wf });
  };
  const seg = (u1: number, v1: number, u2: number, v2: number, wf = 0.85) => {
    const a = mapP(u1, v1);
    const c = mapP(u2, v2);
    out.segments.push({ x1: a.x, y1: a.y, x2: c.x, y2: c.y, widthFactor: wf });
  };
  const wheel = (u: number, v: number, rFrac: number) => {
    const c = mapP(u, v);
    const r = Math.max(3, rFrac * Math.min(w, h));
    out.circles.push({ cx: c.x, cy: c.y, r });
    out.circles.push({ cx: c.x, cy: c.y, r: Math.max(1.2, r * 0.28), filled: true });
  };

  if (config.vehicleMotionLines) {
    seg(-0.14, 0.34, -0.02, 0.34, 0.55);
    seg(-0.18, 0.52, -0.03, 0.52, 0.55);
    seg(-0.12, 0.7, -0.02, 0.7, 0.55);
  }

  switch (config.vehicleType) {
    case 'sedan':
      poly([
        [0.06, 0.74],
        [0.06, 0.5],
        [0.24, 0.48],
        [0.36, 0.22],
        [0.68, 0.22],
        [0.8, 0.48],
        [0.95, 0.52],
        [0.95, 0.74],
      ]);
      // Windows
      poly([
        [0.29, 0.46],
        [0.38, 0.27],
        [0.52, 0.27],
        [0.52, 0.46],
      ], true, 0.65);
      poly([
        [0.55, 0.46],
        [0.55, 0.27],
        [0.66, 0.27],
        [0.75, 0.46],
      ], true, 0.65);
      wheel(0.26, 0.76, 0.16);
      wheel(0.75, 0.76, 0.16);
      break;
    case 'truck':
      // Cargo box
      poly([
        [0.05, 0.18],
        [0.64, 0.18],
        [0.64, 0.74],
        [0.05, 0.74],
      ]);
      // Cab
      poly([
        [0.64, 0.34],
        [0.84, 0.34],
        [0.94, 0.54],
        [0.94, 0.74],
        [0.64, 0.74],
      ]);
      // Windshield
      poly([
        [0.68, 0.39],
        [0.81, 0.39],
        [0.88, 0.52],
        [0.68, 0.52],
      ], true, 0.65);
      wheel(0.22, 0.77, 0.15);
      wheel(0.5, 0.77, 0.15);
      wheel(0.82, 0.77, 0.15);
      break;
    case 'bus':
      poly([
        [0.04, 0.22],
        [0.92, 0.22],
        [0.96, 0.48],
        [0.96, 0.76],
        [0.04, 0.76],
      ]);
      for (let i = 0; i < 4; i++) {
        const x1 = 0.09 + i * 0.2;
        poly([
          [x1, 0.3],
          [x1 + 0.16, 0.3],
          [x1 + 0.16, 0.5],
          [x1, 0.5],
        ], true, 0.62);
      }
      seg(0.04, 0.56, 0.96, 0.56, 0.55);
      wheel(0.22, 0.78, 0.15);
      wheel(0.78, 0.78, 0.15);
      break;
    case 'motorbike':
      wheel(0.18, 0.74, 0.2);
      wheel(0.82, 0.74, 0.2);
      // Chassis & seat
      poly([
        [0.18, 0.74],
        [0.34, 0.52],
        [0.54, 0.52],
        [0.68, 0.4],
        [0.82, 0.74],
      ], false, 1.0);
      seg(0.28, 0.48, 0.52, 0.48, 1.2); // seat
      seg(0.66, 0.4, 0.62, 0.24, 0.95); // handlebar stem
      seg(0.56, 0.24, 0.68, 0.24, 1.0); // grip
      break;
    case 'train':
      // Main locomotive body
      poly([
        [0.06, 0.32],
        [0.74, 0.32],
        [0.74, 0.76],
        [0.06, 0.76],
      ]);
      // Cabin at back
      poly([
        [0.06, 0.16],
        [0.34, 0.16],
        [0.34, 0.32],
        [0.06, 0.32],
      ]);
      // Window
      poly([
        [0.12, 0.2],
        [0.28, 0.2],
        [0.28, 0.31],
        [0.12, 0.31],
      ], true, 0.6);
      // Smokestack
      poly([
        [0.58, 0.14],
        [0.68, 0.14],
        [0.66, 0.32],
        [0.6, 0.32],
      ]);
      // Front cowcatcher
      poly([
        [0.74, 0.54],
        [0.88, 0.76],
        [0.74, 0.76],
      ]);
      // Rail track line
      seg(0.02, 0.89, 0.96, 0.89, 0.6);
      wheel(0.2, 0.78, 0.14);
      wheel(0.44, 0.78, 0.14);
      wheel(0.64, 0.78, 0.14);
      break;
    case 'crane':
      // Truck base
      poly([
        [0.05, 0.62],
        [0.66, 0.62],
        [0.66, 0.8],
        [0.05, 0.8],
      ]);
      // Operator cab
      poly([
        [0.44, 0.42],
        [0.62, 0.42],
        [0.66, 0.62],
        [0.44, 0.62],
      ]);
      // Crane boom extending up-right
      seg(0.2, 0.62, 0.86, 0.14, 1.3);
      seg(0.28, 0.62, 0.86, 0.14, 0.8);
      // Cable & hook
      seg(0.86, 0.14, 0.86, 0.54, 0.6);
      poly([
        [0.82, 0.54],
        [0.9, 0.54],
        [0.9, 0.64],
        [0.82, 0.64],
      ], true, 0.75);
      wheel(0.18, 0.82, 0.12);
      wheel(0.36, 0.82, 0.12);
      wheel(0.56, 0.82, 0.12);
      break;
    case 'airplane':
      // Fuselage
      poly([
        [0.08, 0.56],
        [0.8, 0.42],
        [0.94, 0.48],
        [0.82, 0.58],
        [0.14, 0.62],
      ]);
      // Tail fin
      poly([
        [0.08, 0.56],
        [0.14, 0.24],
        [0.24, 0.24],
        [0.28, 0.52],
      ]);
      // Main wing
      poly([
        [0.42, 0.52],
        [0.6, 0.52],
        [0.38, 0.82],
        [0.28, 0.82],
      ]);
      // Top wing hint
      seg(0.46, 0.48, 0.34, 0.28, 0.7);
      seg(0.56, 0.46, 0.44, 0.28, 0.7);
      seg(0.34, 0.28, 0.44, 0.28, 0.7);
      break;
    case 'sailboat':
      // Hull
      poly([
        [0.08, 0.64],
        [0.9, 0.64],
        [0.78, 0.84],
        [0.2, 0.84],
      ]);
      // Mast
      seg(0.46, 0.64, 0.46, 0.14, 1.0);
      // Main sail (left)
      poly([
        [0.44, 0.16],
        [0.14, 0.58],
        [0.44, 0.58],
      ], true, 0.9);
      // Jib sail (right)
      poly([
        [0.48, 0.24],
        [0.78, 0.58],
        [0.48, 0.58],
      ], true, 0.9);
      // Subtle waterline
      seg(0.02, 0.89, 0.96, 0.89, 0.55);
      break;
    case 'ship':
      // Hull
      poly([
        [0.05, 0.58],
        [0.94, 0.58],
        [0.84, 0.82],
        [0.14, 0.82],
      ]);
      // Lower deck cabin
      poly([
        [0.18, 0.42],
        [0.64, 0.42],
        [0.68, 0.58],
        [0.18, 0.58],
      ]);
      // Bridge cabin
      poly([
        [0.24, 0.28],
        [0.52, 0.28],
        [0.56, 0.42],
        [0.24, 0.42],
      ]);
      // Smokestack
      poly([
        [0.3, 0.14],
        [0.4, 0.14],
        [0.4, 0.28],
        [0.3, 0.28],
      ]);
      // Portholes on hull
      for (const u of [0.28, 0.42, 0.56, 0.7]) {
        const c = mapP(u, 0.69);
        out.circles.push({ cx: c.x, cy: c.y, r: Math.max(1.8, Math.min(w, h) * 0.045) });
      }
      // Subtle waterline
      seg(0.02, 0.87, 0.96, 0.87, 0.55);
      break;
  }
}

// ============================================================
// Cảnh vật: Cây cối (4), Cột điện (4), Cột đèn (4), Nhà cửa (4)
// ============================================================

function buildScenery(out: RenderPrimitives, config: PhysicsShapeConfig, points: PhysPoint[]) {
  const b = getStrokeBounds(points);
  if (b.width < 12 || b.height < 14) return;

  const flip = config.sceneryFlip;
  const ox = b.minX;
  const oy = b.minY;
  const w = b.width;
  const h = b.height;

  const mapP = (u: number, v: number): PhysPoint => ({
    x: ox + (flip ? 1 - u : u) * w,
    y: oy + v * h,
  });
  const seg = (u1: number, v1: number, u2: number, v2: number, wf = 0.9) => {
    const a = mapP(u1, v1);
    const c = mapP(u2, v2);
    out.segments.push({ x1: a.x, y1: a.y, x2: c.x, y2: c.y, widthFactor: wf });
  };
  const poly = (pts: [number, number][], closed = true, wf = 0.95) => {
    out.polygons.push({ points: pts.map(([u, v]) => mapP(u, v)), closed, widthFactor: wf });
  };
  const circ = (u: number, v: number, rFrac: number, filled = false, wf = 0.9) => {
    const c = mapP(u, v);
    out.circles.push({ cx: c.x, cy: c.y, r: Math.max(2, rFrac * Math.min(w, h)), filled, widthFactor: wf });
  };

  switch (config.sceneryVariant) {
    // ---- 4 mẫu Cây cối ----
    case 'tree_round':
      seg(0.5, 0.56, 0.5, 0.95, 1.3);
      seg(0.5, 0.72, 0.38, 0.62, 0.75);
      seg(0.5, 0.68, 0.62, 0.58, 0.75);
      circ(0.5, 0.34, 0.28);
      seg(0.32, 0.95, 0.68, 0.95, 0.65);
      break;
    case 'tree_pine':
      seg(0.5, 0.76, 0.5, 0.95, 1.3);
      poly([[0.5, 0.08], [0.28, 0.36], [0.72, 0.36]]);
      poly([[0.5, 0.26], [0.22, 0.56], [0.78, 0.56]]);
      poly([[0.5, 0.44], [0.16, 0.78], [0.84, 0.78]]);
      seg(0.34, 0.95, 0.66, 0.95, 0.65);
      break;
    case 'tree_cloud':
      // Trunk + branches
      poly([[0.44, 0.95], [0.46, 0.56], [0.54, 0.56], [0.56, 0.95]]);
      seg(0.48, 0.62, 0.32, 0.48, 0.8);
      seg(0.52, 0.62, 0.68, 0.48, 0.8);
      // Multi-puff canopy
      circ(0.3, 0.44, 0.16);
      circ(0.7, 0.44, 0.16);
      circ(0.4, 0.28, 0.18);
      circ(0.6, 0.28, 0.18);
      circ(0.5, 0.2, 0.17);
      seg(0.28, 0.95, 0.72, 0.95, 0.65);
      break;
    case 'tree_palm': {
      // Gently curved trunk
      const t0 = mapP(0.36, 0.95);
      const t1 = mapP(0.48, 0.62);
      const t2 = mapP(0.54, 0.32);
      out.polygons.push({ points: quadBezierPts(t0, t1, t2, 16), closed: false, widthFactor: 1.4 });
      // Palm fronds
      const fronds: [number, number, number, number][] = [
        [0.24, 0.16, 0.12, 0.34],
        [0.34, 0.06, 0.22, 0.16],
        [0.74, 0.06, 0.86, 0.18],
        [0.82, 0.2, 0.92, 0.38],
        [0.74, 0.34, 0.84, 0.5],
        [0.3, 0.3, 0.16, 0.48],
      ];
      for (const [cu, cv, eu, ev] of fronds) {
        out.polygons.push({ points: quadBezierPts(t2, mapP(cu, cv), mapP(eu, ev), 12), closed: false, widthFactor: 0.95 });
      }
      seg(0.18, 0.95, 0.56, 0.95, 0.65);
      break;
    }

    // ---- 4 mẫu Cột điện ----
    case 'pole_single':
      seg(0.5, 0.14, 0.5, 0.95, 1.3);
      seg(0.18, 0.26, 0.82, 0.26, 1.15);
      seg(0.32, 0.4, 0.5, 0.26, 0.65);
      seg(0.68, 0.4, 0.5, 0.26, 0.65);
      // 3 insulators
      for (const u of [0.22, 0.5, 0.78]) {
        seg(u, 0.19, u, 0.26, 0.75);
        circ(u, 0.18, 0.025, true);
      }
      seg(0.32, 0.95, 0.68, 0.95, 0.65);
      break;
    case 'pole_double':
      seg(0.5, 0.1, 0.5, 0.95, 1.3);
      // Upper crossarm
      seg(0.24, 0.2, 0.76, 0.2, 1.05);
      for (const u of [0.28, 0.72]) {
        seg(u, 0.14, u, 0.2, 0.7);
        circ(u, 0.13, 0.025, true);
      }
      // Lower crossarm
      seg(0.16, 0.36, 0.84, 0.36, 1.05);
      for (const u of [0.2, 0.8]) {
        seg(u, 0.3, u, 0.36, 0.7);
        circ(u, 0.29, 0.025, true);
      }
      // Diagonal braces
      seg(0.36, 0.48, 0.5, 0.36, 0.6);
      seg(0.64, 0.48, 0.5, 0.36, 0.6);
      seg(0.3, 0.95, 0.7, 0.95, 0.65);
      break;
    case 'pole_pylon':
      // Lattice tower legs
      seg(0.24, 0.95, 0.44, 0.18, 1.1);
      seg(0.76, 0.95, 0.56, 0.18, 1.1);
      seg(0.44, 0.18, 0.5, 0.06, 0.95);
      seg(0.56, 0.18, 0.5, 0.06, 0.95);
      // Horizontal braces & X trusses
      seg(0.3, 0.72, 0.7, 0.72, 0.65);
      seg(0.36, 0.48, 0.64, 0.48, 0.65);
      seg(0.41, 0.3, 0.59, 0.3, 0.65);
      seg(0.24, 0.95, 0.7, 0.72, 0.55);
      seg(0.76, 0.95, 0.3, 0.72, 0.55);
      seg(0.3, 0.72, 0.64, 0.48, 0.55);
      seg(0.7, 0.72, 0.36, 0.48, 0.55);
      seg(0.36, 0.48, 0.59, 0.3, 0.55);
      seg(0.64, 0.48, 0.41, 0.3, 0.55);
      // Crossarms (2 tiers)
      poly([[0.12, 0.28], [0.41, 0.2], [0.59, 0.2], [0.88, 0.28]], false, 0.85);
      seg(0.12, 0.28, 0.41, 0.3, 0.7);
      seg(0.88, 0.28, 0.59, 0.3, 0.7);
      poly([[0.16, 0.46], [0.38, 0.39], [0.62, 0.39], [0.84, 0.46]], false, 0.85);
      seg(0.16, 0.46, 0.36, 0.48, 0.7);
      seg(0.84, 0.46, 0.64, 0.48, 0.7);
      break;
    case 'pole_guy':
      // Pole + crossarm
      seg(0.38, 0.14, 0.38, 0.95, 1.3);
      seg(0.14, 0.24, 0.62, 0.24, 1.05);
      for (const u of [0.18, 0.38, 0.58]) {
        seg(u, 0.18, u, 0.24, 0.7);
        circ(u, 0.17, 0.025, true);
      }
      // Diagonal guy wire anchored to ground
      seg(0.38, 0.3, 0.84, 0.95, 0.65);
      seg(0.84, 0.95, 0.88, 0.86, 0.8);
      seg(0.12, 0.95, 0.92, 0.95, 0.65);
      break;

    // ---- 4 mẫu Cột đèn ----
    case 'lamp_single':
      seg(0.28, 0.95, 0.28, 0.22, 1.25);
      seg(0.22, 0.95, 0.34, 0.95, 1.3);
      // Curved arm to right
      out.polygons.push({
        points: quadBezierPts(mapP(0.28, 0.24), mapP(0.32, 0.1), mapP(0.68, 0.16), 14),
        closed: false,
        widthFactor: 1.0,
      });
      // Lamp head + subtle light rays
      poly([[0.62, 0.15], [0.76, 0.15], [0.72, 0.23], [0.66, 0.23]], true, 0.85);
      seg(0.64, 0.27, 0.58, 0.35, 0.5);
      seg(0.69, 0.27, 0.69, 0.36, 0.5);
      seg(0.74, 0.27, 0.8, 0.35, 0.5);
      break;
    case 'lamp_double':
      seg(0.5, 0.95, 0.5, 0.2, 1.25);
      seg(0.4, 0.95, 0.6, 0.95, 1.3);
      out.polygons.push({
        points: quadBezierPts(mapP(0.5, 0.24), mapP(0.44, 0.1), mapP(0.2, 0.16), 12),
        closed: false,
        widthFactor: 0.95,
      });
      out.polygons.push({
        points: quadBezierPts(mapP(0.5, 0.24), mapP(0.56, 0.1), mapP(0.8, 0.16), 12),
        closed: false,
        widthFactor: 0.95,
      });
      poly([[0.13, 0.15], [0.27, 0.15], [0.24, 0.23], [0.16, 0.23]], true, 0.85);
      poly([[0.73, 0.15], [0.87, 0.15], [0.84, 0.23], [0.76, 0.23]], true, 0.85);
      break;
    case 'lamp_park':
      // Classic ornate pole + base pedestal
      poly([[0.42, 0.95], [0.45, 0.78], [0.55, 0.78], [0.58, 0.95]]);
      seg(0.5, 0.78, 0.5, 0.36, 1.2);
      // Lantern globe
      circ(0.5, 0.24, 0.11);
      // Decorative cap
      poly([[0.36, 0.14], [0.5, 0.06], [0.64, 0.14]], true, 0.85);
      seg(0.32, 0.95, 0.68, 0.95, 0.65);
      break;
    case 'lamp_flood':
      // Tall stadium floodlight tower
      seg(0.46, 0.95, 0.48, 0.26, 1.15);
      seg(0.54, 0.95, 0.52, 0.26, 1.15);
      seg(0.4, 0.95, 0.6, 0.95, 1.2);
      // Head frame with 4 floodlights
      poly([[0.24, 0.1], [0.76, 0.1], [0.76, 0.28], [0.24, 0.28]], true, 1.0);
      seg(0.5, 0.1, 0.5, 0.28, 0.65);
      seg(0.24, 0.19, 0.76, 0.19, 0.65);
      // Beam rays downward
      seg(0.26, 0.3, 0.12, 0.44, 0.5);
      seg(0.5, 0.3, 0.5, 0.46, 0.5);
      seg(0.74, 0.3, 0.88, 0.44, 0.5);
      break;

    // ---- 4 mẫu Nhà cửa ----
    case 'house_simple':
      // Walls
      poly([[0.16, 0.46], [0.84, 0.46], [0.84, 0.92], [0.16, 0.92]]);
      // Pitched roof
      poly([[0.08, 0.48], [0.5, 0.12], [0.92, 0.48]]);
      // Chimney
      poly([[0.66, 0.2], [0.76, 0.2], [0.76, 0.36], [0.66, 0.36]]);
      // Door
      poly([[0.42, 0.64], [0.58, 0.64], [0.58, 0.92], [0.42, 0.92]], true, 0.8);
      // Windows
      poly([[0.22, 0.58], [0.36, 0.58], [0.36, 0.72], [0.22, 0.72]], true, 0.7);
      poly([[0.64, 0.58], [0.78, 0.58], [0.78, 0.72], [0.64, 0.72]], true, 0.7);
      seg(0.06, 0.92, 0.94, 0.92, 0.65);
      break;
    case 'house_2story':
      // 2-story body
      poly([[0.16, 0.28], [0.84, 0.28], [0.84, 0.92], [0.16, 0.92]]);
      // Flat roof overhang + floor divider
      poly([[0.12, 0.22], [0.88, 0.22], [0.88, 0.28], [0.12, 0.28]]);
      seg(0.16, 0.6, 0.84, 0.6, 0.75);
      // Upper windows
      poly([[0.24, 0.36], [0.42, 0.36], [0.42, 0.52], [0.24, 0.52]], true, 0.7);
      poly([[0.58, 0.36], [0.76, 0.36], [0.76, 0.52], [0.58, 0.52]], true, 0.7);
      // Lower door & window
      poly([[0.24, 0.68], [0.42, 0.68], [0.42, 0.92], [0.24, 0.92]], true, 0.8);
      poly([[0.58, 0.68], [0.76, 0.68], [0.76, 0.82], [0.58, 0.82]], true, 0.7);
      seg(0.06, 0.92, 0.94, 0.92, 0.65);
      break;
    case 'building_tall':
      // High-rise tower
      poly([[0.24, 0.08], [0.76, 0.08], [0.76, 0.94], [0.24, 0.94]]);
      seg(0.5, 0.02, 0.5, 0.08, 0.8);
      // Window grid (4 rows x 3 cols)
      for (let r = 0; r < 4; r++) {
        const y1 = 0.16 + r * 0.16;
        for (let c = 0; c < 3; c++) {
          const x1 = 0.3 + c * 0.14;
          poly([[x1, y1], [x1 + 0.1, y1], [x1 + 0.1, y1 + 0.1], [x1, y1 + 0.1]], true, 0.6);
        }
      }
      // Entrance door
      poly([[0.43, 0.82], [0.57, 0.82], [0.57, 0.94], [0.43, 0.94]], true, 0.8);
      seg(0.1, 0.94, 0.9, 0.94, 0.65);
      break;
    case 'building_factory':
      // Sawtooth factory / wide school hall
      poly([
        [0.08, 0.92],
        [0.08, 0.42],
        [0.34, 0.24],
        [0.34, 0.42],
        [0.6, 0.24],
        [0.6, 0.42],
        [0.86, 0.24],
        [0.86, 0.92],
      ]);
      // Smokestack
      poly([[0.74, 0.08], [0.82, 0.08], [0.82, 0.28], [0.74, 0.28]]);
      // Wide windows
      for (const u of [0.16, 0.38, 0.6]) {
        poly([[u, 0.54], [u + 0.16, 0.54], [u + 0.16, 0.72], [u, 0.72]], true, 0.65);
      }
      seg(0.04, 0.92, 0.96, 0.92, 0.65);
      break;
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
    case 'simple_pendulum':
      buildSimplePendulum(out, config, points);
      break;
    case 'vertical_spring_pendulum':
      buildVerticalSpringPendulum(out, config, points);
      break;
    case 'horizontal_spring_pendulum':
      buildHorizontalSpringPendulum(out, config, points);
      break;
    case 'inclined_spring_pendulum':
      buildInclinedSpringPendulum(out, config, points);
      break;
    case 'dimension':
      buildDimension(out, config, points);
      break;
    case 'mass_block':
      buildMassBlock(out, config, points);
      break;
    case 'parabola':
      buildParabola(out, config, points);
      break;
    case 'lever':
      buildLever(out, config, points);
      break;
    case 'vessel':
      buildVessel(out, config, points);
      break;
    case 'charge':
      buildCharge(out, config, points);
      break;
    case 'parallel_plates':
      buildParallelPlates(out, config, points);
      break;
    case 'longitudinal_wave':
      buildLongitudinalWave(out, config, points);
      break;
    case 'interference_2src':
      buildInterference2Src(out, config, points);
      break;
    case 'young_slits':
      buildYoungSlits(out, config, points);
      break;
    case 'piston':
      buildPiston(out, config, points);
      break;
    case 'magnet':
      buildMagnet(out, config, points);
      break;
    case 'coil_3d':
      buildCoil3D(out, config, points);
      break;
    case 'curve_preset':
      buildCurvePreset(out, config, points);
      break;
    case 'radiation':
      buildRadiation(out, config, points);
      break;
    case 'circular_motion':
      buildCircularMotion(out, config, points);
      break;
    case 'energy_bar':
      buildEnergyBar(out, config, points);
      break;
    case 'electric_dipole':
      buildElectricDipole(out, config, points);
      break;
    case 'straight_wire_b':
      buildStraightWireB(out, config, points);
      break;
    case 'phase_change':
      buildPhaseChange(out, config, points);
      break;
    case 'nucleus':
      buildNucleus(out, config, points);
      break;
    case 'stick_figure':
      buildStickFigure(out, config, points);
      break;
    case 'vehicle':
      buildVehicle(out, config, points);
      break;
    case 'scenery':
      buildScenery(out, config, points);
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

  const thinBase = Math.max(0.8, width);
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
    .replace(/γ/g, 'gamma')
    .replace(/θ/g, 'theta')
    .replace(/φ/g, 'phi')
    .replace(/ω/g, 'w')
    .replace(/Ω/g, 'Ohm')
    .replace(/π/g, 'pi')
    .replace(/Δ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .replace(/ô/g, 'o')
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
  const thinBase = Math.max(0.6, thickness);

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
