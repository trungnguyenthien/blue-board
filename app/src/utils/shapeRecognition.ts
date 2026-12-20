export interface Point {
  x: number;
  y: number;
}

/**
 * Snaps a line's end point to 0°/90° (when within ~5°) or 45° increments (when forceSnap is true).
 */
export function snapLineEndpoint(start: Point, end: Point, forceSnap = false): Point {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return end;

  const angle = Math.atan2(dy, dx);
  const snapStep = forceSnap ? Math.PI / 4 : Math.PI / 2;
  const threshold = forceSnap ? Math.PI / 4 : (5 * Math.PI) / 180; // 5 degrees auto-snap

  const nearest = Math.round(angle / snapStep) * snapStep;
  if (Math.abs(angle - nearest) <= threshold) {
    return {
      x: start.x + len * Math.cos(nearest),
      y: start.y + len * Math.sin(nearest),
    };
  }
  return end;
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function perpendicularDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return dist(p, a);
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  const proj = { x: a.x + t * dx, y: a.y + t * dy };
  return dist(p, proj);
}

function rdp(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points;
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpendicularDistance(points[i], points[0], points[end]);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdp(points.slice(0, index + 1), epsilon);
    const right = rdp(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[end]];
}

function generateEllipsePoints(cx: number, cy: number, rx: number, ry: number, steps = 64): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    pts.push({
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
    });
  }
  return pts;
}

function angleBetween(v1: Point, v2: Point): number {
  const dot = v1.x * v2.x + v1.y * v2.y;
  const mag1 = Math.hypot(v1.x, v1.y);
  const mag2 = Math.hypot(v2.x, v2.y);
  if (mag1 === 0 || mag2 === 0) return 0;
  const cos = Math.max(-1, Math.min(1, dot / (mag1 * mag2)));
  return Math.acos(cos);
}

function isParallel(a1: Point, a2: Point, b1: Point, b2: Point, tolRad = 0.32): boolean {
  const v1 = { x: a2.x - a1.x, y: a2.y - a1.y };
  const v2 = { x: b2.x - b1.x, y: b2.y - b1.y };
  const ang = angleBetween(v1, v2);
  return ang < tolRad || Math.abs(ang - Math.PI) < tolRad;
}

/**
 * Recognizes closed geometric shapes (circle, ellipse, triangle, rectangle,
 * trapezoid, parallelogram, rhombus) from a freehand stroke.
 * Returns normalized/snapped points if recognized, or null if not a closed shape.
 */
export function recognizeClosedShape(points: Point[]): Point[] | null {
  if (points.length < 10) return null;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);
  if (diag === 0) return null;

  // Check if stroke is closed
  const startEndDist = dist(points[0], points[points.length - 1]);
  if (startEndDist > diag * 0.22) {
    return null;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = w / 2;
  const ry = h / 2;

  // 1. Test Circle / Ellipse fit
  if (rx > 0 && ry > 0) {
    let errSum = 0;
    for (const p of points) {
      const normR = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
      errSum += Math.abs(normR - 1);
    }
    const meanErr = errSum / points.length;
    if (meanErr < 0.14) {
      const ratio = rx / ry;
      if (ratio >= 0.85 && ratio <= 1.18) {
        const r = (rx + ry) / 2;
        return generateEllipsePoints(cx, cy, r, r);
      }
      return generateEllipsePoints(cx, cy, rx, ry);
    }
  }

  // 2. Simplify polygon using RDP
  const closedPts = [...points, points[0]];
  const simplified = rdp(closedPts, diag * 0.045);
  // Remove duplicate closing point
  const vertices = simplified.slice(0, -1);

  if (vertices.length === 3) {
    // Triangle
    return [...vertices, vertices[0]];
  }

  if (vertices.length === 4) {
    const [p0, p1, p2, p3] = vertices;
    const d01 = dist(p0, p1);
    const d12 = dist(p1, p2);
    const d23 = dist(p2, p3);
    const d30 = dist(p3, p0);

    const par01_23 = isParallel(p0, p1, p2, p3);
    const par12_30 = isParallel(p1, p2, p3, p0);

    // Check right angles for Rectangle
    const ang0 = angleBetween({ x: p1.x - p0.x, y: p1.y - p0.y }, { x: p3.x - p0.x, y: p3.y - p0.y });
    const ang1 = angleBetween({ x: p2.x - p1.x, y: p2.y - p1.y }, { x: p0.x - p1.x, y: p0.y - p1.y });
    const isRectAngles = Math.abs(ang0 - Math.PI / 2) < 0.25 && Math.abs(ang1 - Math.PI / 2) < 0.25;

    if (par01_23 && par12_30 && isRectAngles) {
      // Snap to axis-aligned rectangle if close to axis, otherwise clean parallelogram/rect
      return [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY },
        { x: minX, y: minY },
      ];
    }

    // Check Rhombus (4 nearly equal sides)
    const avgSide = (d01 + d12 + d23 + d30) / 4;
    const isEqualSides =
      Math.abs(d01 - avgSide) < avgSide * 0.22 &&
      Math.abs(d12 - avgSide) < avgSide * 0.22 &&
      Math.abs(d23 - avgSide) < avgSide * 0.22 &&
      Math.abs(d30 - avgSide) < avgSide * 0.22;

    if (par01_23 && par12_30 && isEqualSides) {
      // Clean Rhombus
      return [p0, p1, p2, p3, p0];
    }

    if (par01_23 && par12_30) {
      // Parallelogram: enforce p3 = p0 + (p2 - p1)
      const cleanP3 = { x: p0.x + (p2.x - p1.x), y: p0.y + (p2.y - p1.y) };
      return [p0, p1, p2, cleanP3, p0];
    }

    if (par01_23 || par12_30) {
      // Trapezoid
      return [p0, p1, p2, p3, p0];
    }

    return [p0, p1, p2, p3, p0];
  }

  return null;
}
