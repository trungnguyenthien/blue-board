export type Shape3DView =
  | 'default'
  | 'flip_x'
  | 'flip_y'
  | 'flip_xy'
  | 'high_angle'
  | 'low_angle';

export const SHAPE_3D_VIEWS: { id: Shape3DView; label: string; desc: string }[] = [
  { id: 'default', label: 'Chuẩn SGK', desc: 'Góc nhìn mặc định sách giáo khoa' },
  { id: 'flip_x', label: 'Nhìn phải', desc: 'Lật ngang sang phía đối diện' },
  { id: 'flip_y', label: 'Dưới trái', desc: 'Nhìn từ phía dưới lên (trái)' },
  { id: 'flip_xy', label: 'Dưới phải', desc: 'Nhìn từ phía dưới lên (phải)' },
  { id: 'high_angle', label: 'Nhìn cao', desc: 'Nhìn từ trên cao xuống, rõ mặt trên/đáy' },
  { id: 'low_angle', label: 'Góc thấp', desc: 'Nhìn ngang tầm mắt, nổi bật chiều cao' },
];

export type Shape3DType =
  | 'cuboid'
  | 'cube'
  | 'cuboid_iso'
  | 'sphere'
  | 'cylinder'
  | 'cylinder_h'
  | 'hex_prism'
  | 'cone'
  | 'tetrahedron'
  | 'pyramid'
  | 'prism'
  | 'prism_h';

export interface Point2D {
  x: number;
  y: number;
}

export interface Shape3DPath {
  points: Point2D[];
  dashed?: boolean;
  thin?: boolean;
  closed?: boolean;
}

export interface Shape3DGeometry {
  outline: Point2D[];
  paths: Shape3DPath[];
  dots?: Point2D[];
}

export interface Shape3DOption {
  id: Shape3DType;
  label: string;
}

export const SHAPE_3D_OPTIONS: Shape3DOption[] = [
  { id: 'cuboid', label: 'Hình hộp' },
  { id: 'cube', label: 'Hình lập phương' },
  { id: 'cuboid_iso', label: 'Hình hộp nghiêng' },
  { id: 'sphere', label: 'Hình cầu' },
  { id: 'cylinder', label: 'Hình trụ' },
  { id: 'cylinder_h', label: 'Hình trụ nằm ngang' },
  { id: 'hex_prism', label: 'Lăng trụ lục giác' },
  { id: 'cone', label: 'Hình nón' },
  { id: 'tetrahedron', label: 'Hình tứ diện' },
  { id: 'pyramid', label: 'Hình chóp tứ giác' },
  { id: 'prism', label: 'Hình lăng trụ' },
  { id: 'prism_h', label: 'Lăng trụ tam giác ngang' },
];

function arcPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAngle: number,
  endAngle: number,
  steps = 40
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = startAngle + ((endAngle - startAngle) * i) / steps;
    pts.push({
      x: cx + rx * Math.cos(t),
      y: cy + ry * Math.sin(t),
    });
  }
  return pts;
}

function buildExtrudedPrism(front: Point2D[], dx: number, dy: number): Shape3DGeometry {
  const n = front.length;
  const back = front.map((p) => ({ x: p.x + dx, y: p.y + dy }));

  // Compute signed area to orient outward normals consistently
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = front[i];
    const b = front[(i + 1) % n];
    area2 += a.x * b.y - b.x * a.y;
  }
  const sign = area2 >= 0 ? 1 : -1;

  const faceVisible: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const a = front[i];
    const b = front[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    // Outward normal in screen coords (y-down)
    const nx = sign * ey;
    const ny = -sign * ex;
    faceVisible.push(nx * dx + ny * dy >= 0);
  }

  const paths: Shape3DPath[] = [
    { points: front, closed: true },
  ];

  for (let i = 0; i < n; i++) {
    const prevVis = faceVisible[(i - 1 + n) % n];
    const currVis = faceVisible[i];
    paths.push({
      points: [front[i], back[i]],
      dashed: !(prevVis || currVis),
    });
  }

  for (let i = 0; i < n; i++) {
    paths.push({
      points: [back[i], back[(i + 1) % n]],
      dashed: !faceVisible[i],
    });
  }

  // Convex hull of front ∪ back for clean fill outline
  const all = [...front, ...back].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point2D[] = [];
  for (const p of all) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point2D[] = [];
  for (let i = all.length - 1; i >= 0; i--) {
    const p = all[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();

  return { outline: [...lower, ...upper], paths };
}

export function getStrokeBounds(points: Point2D[]): {
  minX: number;
  minY: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  if (minX === Infinity) {
    return { minX: 0, minY: 0, width: 0, height: 0 };
  }
  return {
    minX,
    minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function convexHull2D(pts: Point2D[]): Point2D[] {
  const all = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point2D[] = [];
  for (const p of all) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point2D[] = [];
  for (let i = all.length - 1; i >= 0; i--) {
    const p = all[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

function projectPolyhedron3D(
  verts: Vec3[],
  faces: number[][],
  yawDeg: number,
  pitchDeg: number,
  x: number,
  y: number,
  w: number,
  h: number
): Shape3DGeometry {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  const rotated: Vec3[] = verts.map((v) => {
    const x1 = v.x * cy + v.z * sy;
    const z1 = -v.x * sy + v.z * cy;
    const y2 = v.y * cp - z1 * sp;
    const z2 = v.y * sp + z1 * cp;
    return { x: x1, y: y2, z: z2 };
  });

  // Ensure outward normals using centroid dot product
  const centroid: Vec3 = { x: 0, y: 0, z: 0 };
  for (const v of rotated) {
    centroid.x += v.x;
    centroid.y += v.y;
    centroid.z += v.z;
  }
  centroid.x /= rotated.length;
  centroid.y /= rotated.length;
  centroid.z /= rotated.length;

  const faceVisible: boolean[] = faces.map((face) => {
    const a = rotated[face[0]];
    const b = rotated[face[1]];
    const c = rotated[face[2]];
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    // Flip normal if pointing toward centroid
    const fcX = a.x - centroid.x;
    const fcY = a.y - centroid.y;
    const fcZ = a.z - centroid.z;
    if (nx * fcX + ny * fcY + nz * fcZ < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    return nz > 1e-4;
  });

  // Project to screen (y-down) and fit neatly inside (x, y, w, h)
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const raw2D: Point2D[] = rotated.map((v) => {
    const sx = v.x;
    const syScreen = -v.y;
    if (sx < minX) minX = sx;
    if (sx > maxX) maxX = sx;
    if (syScreen < minY) minY = syScreen;
    if (syScreen > maxY) maxY = syScreen;
    return { x: sx, y: syScreen };
  });

  const rw = Math.max(1e-4, maxX - minX);
  const rh = Math.max(1e-4, maxY - minY);
  const scale = Math.min(w / rw, h / rh);
  const offX = x + (w - rw * scale) / 2;
  const offY = y + (h - rh * scale) / 2;
  const pts2D = raw2D.map((p) => ({
    x: offX + (p.x - minX) * scale,
    y: offY + (p.y - minY) * scale,
  }));

  // Collect edges and determine visibility
  const edgeMap = new Map<string, { i: number; j: number; visible: boolean }>();
  faces.forEach((face, fIdx) => {
    const vis = faceVisible[fIdx];
    for (let k = 0; k < face.length; k++) {
      const a = face[k];
      const b = face[(k + 1) % face.length];
      const i = Math.min(a, b);
      const j = Math.max(a, b);
      const key = `${i}-${j}`;
      const existing = edgeMap.get(key);
      if (existing) {
        existing.visible = existing.visible || vis;
      } else {
        edgeMap.set(key, { i, j, visible: vis });
      }
    }
  });

  const paths: Shape3DPath[] = [];
  for (const e of edgeMap.values()) {
    paths.push({
      points: [pts2D[e.i], pts2D[e.j]],
      dashed: !e.visible,
    });
  }

  return { outline: convexHull2D(pts2D), paths };
}

function getPolyhedronDefinition(type: Shape3DType): { verts: Vec3[]; faces: number[][] } | null {
  switch (type) {
    case 'cuboid':
    case 'cuboid_iso': {
      const sx = type === 'cuboid_iso' ? 1.25 : 1.15;
      const sy = type === 'cuboid_iso' ? 0.65 : 0.8;
      const sz = type === 'cuboid_iso' ? 0.8 : 0.7;
      return {
        verts: [
          { x: -sx, y: -sy, z: sz },
          { x: sx, y: -sy, z: sz },
          { x: sx, y: sy, z: sz },
          { x: -sx, y: sy, z: sz },
          { x: -sx, y: -sy, z: -sz },
          { x: sx, y: -sy, z: -sz },
          { x: sx, y: sy, z: -sz },
          { x: -sx, y: sy, z: -sz },
        ],
        faces: [
          [0, 1, 2, 3],
          [5, 4, 7, 6],
          [4, 0, 3, 7],
          [1, 5, 6, 2],
          [3, 2, 6, 7],
          [4, 5, 1, 0],
        ],
      };
    }
    case 'cube': {
      const s = 0.85;
      return {
        verts: [
          { x: -s, y: -s, z: s },
          { x: s, y: -s, z: s },
          { x: s, y: s, z: s },
          { x: -s, y: s, z: s },
          { x: -s, y: -s, z: -s },
          { x: s, y: -s, z: -s },
          { x: s, y: s, z: -s },
          { x: -s, y: s, z: -s },
        ],
        faces: [
          [0, 1, 2, 3],
          [5, 4, 7, 6],
          [4, 0, 3, 7],
          [1, 5, 6, 2],
          [3, 2, 6, 7],
          [4, 5, 1, 0],
        ],
      };
    }
    case 'tetrahedron':
      return {
        verts: [
          { x: 0, y: 1.05, z: 0 },
          { x: -0.95, y: -0.65, z: 0.65 },
          { x: 0.95, y: -0.65, z: 0.45 },
          { x: 0.05, y: -0.65, z: -0.95 },
        ],
        faces: [
          [0, 1, 2],
          [0, 2, 3],
          [0, 3, 1],
          [1, 3, 2],
        ],
      };
    case 'pyramid':
      return {
        verts: [
          { x: 0, y: 1.1, z: 0 },
          { x: -0.9, y: -0.75, z: 0.9 },
          { x: 0.9, y: -0.75, z: 0.9 },
          { x: 0.9, y: -0.75, z: -0.9 },
          { x: -0.9, y: -0.75, z: -0.9 },
        ],
        faces: [
          [0, 1, 2],
          [0, 2, 3],
          [0, 3, 4],
          [0, 4, 1],
          [1, 4, 3, 2],
        ],
      };
    case 'prism':
    case 'prism_h': {
      const horiz = type === 'prism_h';
      const verts: Vec3[] = horiz
        ? [
            { x: -0.75, y: -0.65, z: 0.95 },
            { x: 0.75, y: -0.65, z: 0.95 },
            { x: 0, y: 0.68, z: 0.95 },
            { x: -0.75, y: -0.65, z: -0.95 },
            { x: 0.75, y: -0.65, z: -0.95 },
            { x: 0, y: 0.68, z: -0.95 },
          ]
        : [
            { x: -0.85, y: -0.9, z: 0.6 },
            { x: 0.85, y: -0.9, z: 0.6 },
            { x: 0, y: -0.9, z: -0.85 },
            { x: -0.85, y: 0.9, z: 0.6 },
            { x: 0.85, y: 0.9, z: 0.6 },
            { x: 0, y: 0.9, z: -0.85 },
          ];
      return {
        verts,
        faces: [
          [0, 2, 1],
          [3, 4, 5],
          [0, 1, 4, 3],
          [1, 2, 5, 4],
          [2, 0, 3, 5],
        ],
      };
    }
    case 'hex_prism': {
      const verts: Vec3[] = [];
      for (const z of [0.95, -0.95]) {
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          verts.push({ x: Math.cos(a) * 0.72, y: Math.sin(a) * 0.72, z });
        }
      }
      const faces: number[][] = [
        [0, 1, 2, 3, 4, 5],
        [11, 10, 9, 8, 7, 6],
      ];
      for (let k = 0; k < 6; k++) {
        const nk = (k + 1) % 6;
        faces.push([k, nk, nk + 6, k + 6]);
      }
      return { verts, faces };
    }
    default:
      return null;
  }
}

function mirrorGeometry(
  geo: Shape3DGeometry,
  x: number,
  y: number,
  w: number,
  h: number,
  flipX: boolean,
  flipY: boolean
): Shape3DGeometry {
  const mp = (p: Point2D): Point2D => ({
    x: flipX ? 2 * x + w - p.x : p.x,
    y: flipY ? 2 * y + h - p.y : p.y,
  });
  return {
    outline: geo.outline.map(mp),
    paths: geo.paths.map((path) => ({ ...path, points: path.points.map(mp) })),
    dots: geo.dots?.map(mp),
  };
}

export function getShape3DGeometry(
  type: Shape3DType,
  x: number,
  y: number,
  w: number,
  h: number,
  view: Shape3DView = 'default'
): Shape3DGeometry {
  if (view === 'high_angle' || view === 'low_angle') {
    const def = getPolyhedronDefinition(type);
    if (def) {
      const isHigh = view === 'high_angle';
      return projectPolyhedron3D(
        def.verts,
        def.faces,
        isHigh ? 34 : 22,
        isHigh ? 44 : 13,
        x,
        y,
        w,
        h
      );
    }
  }
  const elFactor = view === 'high_angle' ? 1.55 : view === 'low_angle' ? 0.52 : 1;
  const baseGeo = getBaseShape3DGeometry(type, x, y, w, h, elFactor);
  if (view === 'flip_x') return mirrorGeometry(baseGeo, x, y, w, h, true, false);
  if (view === 'flip_y') return mirrorGeometry(baseGeo, x, y, w, h, false, true);
  if (view === 'flip_xy') return mirrorGeometry(baseGeo, x, y, w, h, true, true);
  return baseGeo;
}

function getBaseShape3DGeometry(
  type: Shape3DType,
  x: number,
  y: number,
  w: number,
  h: number,
  elFactor = 1
): Shape3DGeometry {
  switch (type) {
    case 'cuboid': {
      const dx = w * 0.28;
      const dy = h * 0.24;
      // Front face (bottom-left)
      const FTL = { x, y: y + dy };
      const FTR = { x: x + w - dx, y: y + dy };
      const FBR = { x: x + w - dx, y: y + h };
      const FBL = { x, y: y + h };
      // Back face (top-right)
      const BTL = { x: x + dx, y };
      const BTR = { x: x + w, y };
      const BBR = { x: x + w, y: y + h - dy };
      const BBL = { x: x + dx, y: y + h - dy };

      return {
        outline: [FTL, BTL, BTR, BBR, FBR, FBL, FTL],
        paths: [
          // Visible front face
          { points: [FTL, FTR, FBR, FBL], closed: true },
          // Visible top & right edges
          { points: [FTL, BTL] },
          { points: [BTL, BTR] },
          { points: [FTR, BTR] },
          { points: [BTR, BBR] },
          { points: [FBR, BBR] },
          // Hidden back edges (dashed)
          { points: [BTL, BBL], dashed: true },
          { points: [BBL, FBL], dashed: true },
          { points: [BBL, BBR], dashed: true },
        ],
      };
    }

    case 'cube': {
      const T = { x: x + w * 0.5, y };
      const TR = { x: x + w * 0.94, y: y + h * 0.25 };
      const BR = { x: x + w * 0.94, y: y + h * 0.75 };
      const B = { x: x + w * 0.5, y: y + h };
      const BL = { x: x + w * 0.06, y: y + h * 0.75 };
      const TL = { x: x + w * 0.06, y: y + h * 0.25 };
      const CF = { x: x + w * 0.5, y: y + h * 0.46 };
      const CB = { x: x + w * 0.5, y: y + h * 0.54 };

      return {
        outline: [T, TR, BR, B, BL, TL, T],
        paths: [
          { points: [T, TR, BR, B, BL, TL], closed: true },
          // Visible front Y edges
          { points: [CF, TL] },
          { points: [CF, TR] },
          { points: [CF, B] },
          // Hidden back Y edges
          { points: [CB, T], dashed: true },
          { points: [CB, BL], dashed: true },
          { points: [CB, BR], dashed: true },
        ],
      };
    }

    case 'cuboid_iso': {
      const FL_T = { x, y: y + h * 0.34 };
      const FL_B = { x, y: y + h * 0.68 };
      const FR_B = { x: x + w * 0.36, y: y + h };
      const FR_T = { x: x + w * 0.36, y: y + h * 0.66 };
      const dx = w * 0.64;
      const dy = -h * 0.34;
      const BL_T = { x: FL_T.x + dx, y: FL_T.y + dy };
      const BR_T = { x: FR_T.x + dx, y: FR_T.y + dy };
      const BR_B = { x: FR_B.x + dx, y: FR_B.y + dy };
      const BL_B = { x: FL_B.x + dx, y: FL_B.y + dy };

      return {
        outline: [FL_T, BL_T, BR_T, BR_B, FR_B, FL_B, FL_T],
        paths: [
          // Visible outer loop
          { points: [FL_T, BL_T, BR_T, BR_B, FR_B, FL_B], closed: true },
          // Visible interior edges
          { points: [FL_T, FR_T] },
          { points: [FR_T, BR_T] },
          { points: [FR_T, FR_B] },
          // Hidden back edges
          { points: [BL_T, BL_B], dashed: true },
          { points: [FL_B, BL_B], dashed: true },
          { points: [BL_B, BR_B], dashed: true },
        ],
      };
    }

    case 'sphere': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w / 2;
      const ry = h / 2;
      const eqRy = Math.min(ry * 0.72, ry * 0.28 * elFactor);
      const outer = arcPoints(cx, cy, rx, ry, 0, Math.PI * 2, 64);
      const eqFront = arcPoints(cx, cy, rx, eqRy, 0, Math.PI, 36);
      const eqBack = arcPoints(cx, cy, rx, eqRy, Math.PI, Math.PI * 2, 36);

      return {
        outline: outer,
        paths: [
          { points: outer, closed: true },
          // Thin horizontal equatorial cross-section
          { points: eqFront, thin: true },
          { points: eqBack, dashed: true, thin: true },
        ],
        dots: [{ x: cx, y: cy }],
      };
    }

    case 'cylinder': {
      const cx = x + w / 2;
      const rx = w / 2;
      const ry = Math.min(h * 0.34, Math.min(h * 0.16, rx * 0.45) * elFactor);
      const topCy = y + ry;
      const botCy = y + h - ry;

      const topEllipse = arcPoints(cx, topCy, rx, ry, 0, Math.PI * 2, 48);
      const botFront = arcPoints(cx, botCy, rx, ry, 0, Math.PI, 32);
      const botBack = arcPoints(cx, botCy, rx, ry, Math.PI, Math.PI * 2, 32);

      const leftTop = { x, y: topCy };
      const leftBot = { x, y: botCy };
      const rightTop = { x: x + w, y: topCy };
      const rightBot = { x: x + w, y: botCy };

      return {
        outline: [
          ...arcPoints(cx, topCy, rx, ry, Math.PI, Math.PI * 2, 24),
          ...botFront,
          leftTop,
        ],
        paths: [
          { points: topEllipse, closed: true },
          { points: [leftTop, leftBot] },
          { points: [rightTop, rightBot] },
          { points: botFront },
          { points: botBack, dashed: true },
        ],
      };
    }

    case 'cylinder_h': {
      const c1 = { x: x + w * 0.24, y: y + h * 0.68 };
      const c2 = { x: x + w * 0.76, y: y + h * 0.32 };
      const adx = c2.x - c1.x;
      const ady = c2.y - c1.y;
      const alen = Math.hypot(adx, ady) || 1;
      const ux = adx / alen;
      const uy = ady / alen;
      const nx = -uy;
      const ny = ux;
      const rMajor = Math.min(w, h) * 0.3;
      const rMinor = Math.min(rMajor * 0.85, rMajor * 0.56 * elFactor);

      const ellipseAt = (cx: number, cy: number, start: number, end: number, steps: number) => {
        const pts: Point2D[] = [];
        for (let i = 0; i <= steps; i++) {
          const t = start + ((end - start) * i) / steps;
          const ct = Math.cos(t);
          const st = Math.sin(t);
          pts.push({
            x: cx + rMajor * ct * nx + rMinor * st * ux,
            y: cy + rMajor * ct * ny + rMinor * st * uy,
          });
        }
        return pts;
      };

      const frontEllipse = ellipseAt(c1.x, c1.y, 0, Math.PI * 2, 48);
      // Outer (visible) half of back ellipse faces +u; inner (hidden) half faces -u
      const backOuter = ellipseAt(c2.x, c2.y, 0, Math.PI, 28);
      const backInner = ellipseAt(c2.x, c2.y, Math.PI, Math.PI * 2, 28);

      const t1Front = { x: c1.x + rMajor * nx, y: c1.y + rMajor * ny };
      const t1Back = { x: c2.x + rMajor * nx, y: c2.y + rMajor * ny };
      const t2Front = { x: c1.x - rMajor * nx, y: c1.y - rMajor * ny };
      const t2Back = { x: c2.x - rMajor * nx, y: c2.y - rMajor * ny };

      return {
        outline: [
          ...ellipseAt(c1.x, c1.y, Math.PI, Math.PI * 2, 24),
          ...backOuter,
          t1Front,
        ],
        paths: [
          { points: frontEllipse, closed: true },
          { points: [t1Front, t1Back] },
          { points: [t2Front, t2Back] },
          { points: backOuter },
          { points: backInner, dashed: true },
        ],
      };
    }

    case 'hex_prism': {
      const cx = x + w * 0.28;
      const cy = y + h * 0.68;
      const rx = w * 0.27;
      const ry = h * 0.29;
      const angles = [-105, -45, 15, 75, 135, 195].map((d) => (d * Math.PI) / 180);
      const front = angles.map((a) => ({
        x: cx + rx * Math.cos(a),
        y: cy + ry * Math.sin(a),
      }));
      return buildExtrudedPrism(front, w * 0.44, -h * 0.36);
    }

    case 'cone': {
      const cx = x + w / 2;
      const rx = w / 2;
      const ry = Math.min(h * 0.36, Math.min(h * 0.18, rx * 0.45) * elFactor);
      const botCy = y + h - ry;
      const apex = { x: cx, y };
      const left = { x, y: botCy };
      const right = { x: x + w, y: botCy };
      const botFront = arcPoints(cx, botCy, rx, ry, 0, Math.PI, 32);
      const botBack = arcPoints(cx, botCy, rx, ry, Math.PI, Math.PI * 2, 32);

      return {
        outline: [apex, right, ...botFront, apex],
        paths: [
          { points: [apex, left] },
          { points: [apex, right] },
          { points: botFront },
          { points: botBack, dashed: true },
        ],
      };
    }

    case 'tetrahedron': {
      const S = { x: x + w * 0.48, y };
      const A = { x, y: y + h * 0.72 };
      const B = { x: x + w * 0.56, y: y + h };
      const C = { x: x + w, y: y + h * 0.64 };

      return {
        outline: [S, C, B, A, S],
        paths: [
          { points: [S, A] },
          { points: [S, B] },
          { points: [S, C] },
          { points: [A, B] },
          { points: [B, C] },
          // Hidden back edge
          { points: [A, C], dashed: true },
        ],
      };
    }

    case 'pyramid': {
      const S = { x: x + w * 0.5, y };
      const D = { x: x + w * 0.3, y: y + h * 0.82 }; // back-left (hidden)
      const C = { x: x + w, y: y + h * 0.82 }; // back-right
      const A = { x, y: y + h }; // front-left
      const B = { x: x + w * 0.7, y: y + h }; // front-right

      return {
        outline: [S, C, B, A, S],
        paths: [
          { points: [S, A] },
          { points: [S, B] },
          { points: [S, C] },
          { points: [A, B] },
          { points: [B, C] },
          // Hidden back edges
          { points: [S, D], dashed: true },
          { points: [A, D], dashed: true },
          { points: [D, C], dashed: true },
        ],
      };
    }

    case 'prism': {
      const baseDrop = h * 0.28;
      // Top triangle
      const T1 = { x: x + w * 0.44, y };
      const T2 = { x, y: y + baseDrop };
      const T3 = { x: x + w, y: y + baseDrop * 0.85 };
      // Bottom triangle
      const B1 = { x: T1.x, y: y + h - baseDrop };
      const B2 = { x: T2.x, y: y + h };
      const B3 = { x: T3.x, y: y + h - baseDrop * 0.15 };

      return {
        outline: [T1, T3, B3, B2, T2, T1],
        paths: [
          // Top face (solid)
          { points: [T1, T2, T3], closed: true },
          // Vertical edges
          { points: [T2, B2] },
          { points: [T3, B3] },
          { points: [T1, B1], dashed: true },
          // Bottom front edge
          { points: [B2, B3] },
          // Bottom hidden edges
          { points: [B2, B1], dashed: true },
          { points: [B1, B3], dashed: true },
        ],
      };
    }
    case 'prism_h': {
      const front: Point2D[] = [
        { x: x + w * 0.22, y: y + h * 0.32 },
        { x: x + w * 0.44, y: y + h },
        { x, y: y + h * 0.78 },
      ];
      return buildExtrudedPrism(front, w * 0.56, -h * 0.32);
    }
  }
}

export interface DrawShape3DOptions {
  color: string;
  width: number;
  view?: Shape3DView;
  alpha?: number;
  fillColor?: string;
  isHoveredBlinking?: boolean;
  blinkOn?: boolean;
  isEraserMode?: boolean;
  dashSize?: number;
}

export function drawShape3DOnCanvas(
  ctx: CanvasRenderingContext2D,
  type: Shape3DType,
  bounds: { minX: number; minY: number; width: number; height: number },
  opts: DrawShape3DOptions
): void {
  const { minX, minY, width, height } = bounds;
  if (width < 2 || height < 2) return;

  const {
    color,
    width: lineWidth,
    view = 'default',
    alpha = 1,
    fillColor,
    isHoveredBlinking = false,
    blinkOn = true,
    isEraserMode = false,
    dashSize = 6,
  } = opts;

  const geo = getShape3DGeometry(type, minX, minY, width, height, view);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Fill shape outline if fillColor is set
  if (fillColor && geo.outline.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(geo.outline[0].x, geo.outline[0].y);
    for (let i = 1; i < geo.outline.length; i++) {
      ctx.lineTo(geo.outline[i].x, geo.outline[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.globalAlpha = isHoveredBlinking && !blinkOn ? 0.08 : 0.25;
    ctx.fill();
  }

  // Hover highlight fill
  if (isHoveredBlinking && blinkOn && geo.outline.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(geo.outline[0].x, geo.outline[0].y);
    for (let i = 1; i < geo.outline.length; i++) {
      ctx.lineTo(geo.outline[i].x, geo.outline[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = isEraserMode
      ? 'rgba(239, 68, 68, 0.16)'
      : 'rgba(37, 99, 235, 0.14)';
    ctx.globalAlpha = 1;
    ctx.fill();
  }

  for (const path of geo.paths) {
    if (path.points.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(path.points[0].x, path.points[0].y);
    for (let i = 1; i < path.points.length; i++) {
      ctx.lineTo(path.points[i].x, path.points[i].y);
    }
    if (path.closed) {
      ctx.closePath();
    }

    const thinBase = Math.max(0.5, lineWidth * 0.25);
    const pathWidth = path.thin ? Math.max(0.4, thinBase * 0.65) : thinBase;
    ctx.setLineDash(path.dashed ? [dashSize, dashSize * 0.85] : []);

    if (isHoveredBlinking) {
      const flashColor = isEraserMode ? '#ef4444' : '#2563eb';
      if (blinkOn) {
        ctx.shadowColor = flashColor;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = flashColor;
        ctx.lineWidth = pathWidth + 2.5;
        ctx.globalAlpha = path.dashed ? 0.85 : 1;
      } else {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = color;
        ctx.lineWidth = pathWidth;
        ctx.globalAlpha = 0.15;
      }
    } else {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = color;
      ctx.lineWidth = pathWidth;
      ctx.globalAlpha = path.dashed ? alpha * 0.72 : path.thin ? alpha * 0.85 : alpha;
    }

    ctx.stroke();
  }

  ctx.setLineDash([]);

  if (geo.dots && geo.dots.length > 0) {
    const thinBase = Math.max(0.5, lineWidth * 0.25);
    const dotRadius = Math.max(1.5, thinBase * 1.4);
    for (const d of geo.dots) {
      ctx.beginPath();
      ctx.arc(d.x, d.y, dotRadius, 0, Math.PI * 2);
      if (isHoveredBlinking) {
        const flashColor = isEraserMode ? '#ef4444' : '#2563eb';
        if (blinkOn) {
          ctx.shadowColor = flashColor;
          ctx.shadowBlur = 10;
          ctx.fillStyle = flashColor;
          ctx.globalAlpha = 1;
        } else {
          ctx.shadowBlur = 0;
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.15;
        }
      } else {
        ctx.shadowBlur = 0;
        ctx.fillStyle = color;
        ctx.globalAlpha = alpha;
      }
      ctx.fill();
    }
  }

  ctx.restore();
}
