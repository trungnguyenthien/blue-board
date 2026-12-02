import type { Point } from './shapeRecognition';

export function getStrokeBounds(points: Point[]) {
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
  return {
    minX,
    maxX,
    minY,
    maxY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function isClosedPolygon(points: Point[]): boolean {
  if (points.length < 3) return false;
  const { width, height } = getStrokeBounds(points);
  const diag = Math.hypot(width, height);
  if (diag === 0) return false;
  const first = points[0];
  const last = points[points.length - 1];
  return Math.hypot(first.x - last.x, first.y - last.y) <= Math.max(12, diag * 0.22);
}

export function pointToSegmentDist(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function isPointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > p.y !== yj > p.y &&
      p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Finds the topmost stroke (line, curve, or closed polygon) hit by pointer `pt`
 * in pixel coordinates. Checks center handle -> edge segments -> polygon interior.
 */
export function hitTestStrokes(
  strokesPoints: Point[][],
  pt: Point,
  hitRadius = 14
): number {
  // 1. Center handle hit (topmost first)
  for (let i = strokesPoints.length - 1; i >= 0; i--) {
    const pts = strokesPoints[i];
    if (pts.length === 0) continue;
    const { cx, cy } = getStrokeBounds(pts);
    if (Math.hypot(cx - pt.x, cy - pt.y) <= hitRadius + 2) {
      return i;
    }
  }

  // 2. Line / polygon edge segment hit (topmost first)
  for (let i = strokesPoints.length - 1; i >= 0; i--) {
    const pts = strokesPoints[i];
    if (pts.length < 2) continue;
    for (let j = 0; j < pts.length - 1; j++) {
      if (pointToSegmentDist(pt, pts[j], pts[j + 1]) <= hitRadius) {
        return i;
      }
    }
  }

  // 3. Closed polygon interior hit (topmost first)
  for (let i = strokesPoints.length - 1; i >= 0; i--) {
    const pts = strokesPoints[i];
    if (isClosedPolygon(pts) && isPointInPolygon(pt, pts)) {
      return i;
    }
  }

  return -1;
}

/**
 * Finds the best closed polygon hit by pointer `pt` for Fill tool.
 * Prefers the smallest enclosing polygon (handles nested shapes accurately),
 * then falls back to polygon edge hit.
 */
export function hitTestPolygon(
  strokesPoints: Point[][],
  pt: Point,
  hitRadius = 12
): number {
  let bestIdx = -1;
  let bestArea = Infinity;

  // 1. Interior hit: pick smallest enclosing closed polygon (tie-break: topmost)
  for (let i = strokesPoints.length - 1; i >= 0; i--) {
    const pts = strokesPoints[i];
    if (!isClosedPolygon(pts)) continue;
    if (isPointInPolygon(pt, pts)) {
      const { width, height } = getStrokeBounds(pts);
      const area = width * height;
      if (area < bestArea) {
        bestArea = area;
        bestIdx = i;
      }
    }
  }
  if (bestIdx !== -1) return bestIdx;

  // 2. Fallback: edge hit on closed polygons (topmost first)
  for (let i = strokesPoints.length - 1; i >= 0; i--) {
    const pts = strokesPoints[i];
    if (!isClosedPolygon(pts)) continue;
    for (let j = 0; j < pts.length - 1; j++) {
      if (pointToSegmentDist(pt, pts[j], pts[j + 1]) <= hitRadius) {
        return i;
      }
    }
  }

  return -1;
}
