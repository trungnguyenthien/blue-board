export type WaveType = 'sin' | 'cos' | 'standing';

export interface WavePoint {
  x: number;
  y: number;
}

export function generateWavePoints(
  type: WaveType,
  cycles: number,
  x: number,
  y: number,
  w: number,
  h: number
): WavePoint[] {
  const clampedCycles = Number.isFinite(cycles)
    ? Math.min(20, Math.max(0.25, cycles))
    : 2;
  const steps = Math.max(48, Math.round(clampedCycles * 48));
  const cy = y + h / 2;
  const amp = h / 2;
  const pts: WavePoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * clampedCycles * Math.PI * 2;
    const val = type === 'sin' ? Math.sin(angle) : Math.cos(angle);
    pts.push({
      x: x + t * w,
      y: cy - amp * val,
    });
  }

  return pts;
}
