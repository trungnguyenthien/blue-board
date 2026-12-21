import { useEffect, useRef } from 'react';

interface UseTouchViewportGesturesOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  scale: number;
  minScale: number;
  maxScale: number;
  onScaleChange: (nextScale: number) => void;
  onUndo?: () => void;
  onTwoFingerStart?: () => void;
  throttleScaleMs?: number;
}

interface PinchState {
  dist0: number;
  midX0: number;
  midY0: number;
  scale0: number;
  scrollLeft0: number;
  scrollTop0: number;
  lastScale: number;
  lastEmitAt: number;
}

interface TwoFingerTapState {
  startTime: number;
  startPoints: Array<{ x: number; y: number }>;
  maxTouches: number;
  moved: boolean;
}

function getDistance(t1: Touch, t2: Touch): number {
  const dx = t2.clientX - t1.clientX;
  const dy = t2.clientY - t1.clientY;
  return Math.hypot(dx, dy);
}

function getMidpoint(t1: Touch, t2: Touch): { x: number; y: number } {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

export function useTouchViewportGestures({
  containerRef,
  scale,
  minScale,
  maxScale,
  onScaleChange,
  onUndo,
  onTwoFingerStart,
  throttleScaleMs = 0,
}: UseTouchViewportGesturesOptions) {
  const scaleRef = useRef(scale);
  const onScaleChangeRef = useRef(onScaleChange);
  const onUndoRef = useRef(onUndo);
  const onTwoFingerStartRef = useRef(onTwoFingerStart);

  useEffect(() => {
    scaleRef.current = scale;
    onScaleChangeRef.current = onScaleChange;
    onUndoRef.current = onUndo;
    onTwoFingerStartRef.current = onTwoFingerStart;
  }, [scale, onScaleChange, onUndo, onTwoFingerStart]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let pinch: PinchState | null = null;
    let tap: TwoFingerTapState | null = null;
    let pendingScaleTimer: number | null = null;
    let pendingScaleValue: number | null = null;

    const clampScale = (v: number) =>
      Math.round(Math.min(maxScale, Math.max(minScale, v)) * 100) / 100;

    const emitScale = (next: number, force = false) => {
      const clamped = clampScale(next);
      if (throttleScaleMs <= 0 || force) {
        if (pendingScaleTimer !== null) {
          window.clearTimeout(pendingScaleTimer);
          pendingScaleTimer = null;
        }
        pendingScaleValue = null;
        if (Math.abs(clamped - scaleRef.current) > 0.005) {
          onScaleChangeRef.current(clamped);
        }
        return;
      }

      const now = Date.now();
      if (pinch && now - pinch.lastEmitAt >= throttleScaleMs) {
        pinch.lastEmitAt = now;
        onScaleChangeRef.current(clamped);
        return;
      }

      pendingScaleValue = clamped;
      if (pendingScaleTimer === null) {
        pendingScaleTimer = window.setTimeout(() => {
          pendingScaleTimer = null;
          if (pendingScaleValue !== null) {
            onScaleChangeRef.current(pendingScaleValue);
            pendingScaleValue = null;
          }
        }, throttleScaleMs);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist0 = Math.max(10, getDistance(t1, t2));
        const mid = getMidpoint(t1, t2);
        pinch = {
          dist0,
          midX0: mid.x,
          midY0: mid.y,
          scale0: scaleRef.current,
          scrollLeft0: el.scrollLeft,
          scrollTop0: el.scrollTop,
          lastScale: scaleRef.current,
          lastEmitAt: Date.now(),
        };
        tap = {
          startTime: Date.now(),
          startPoints: [
            { x: t1.clientX, y: t1.clientY },
            { x: t2.clientX, y: t2.clientY },
          ],
          maxTouches: 2,
          moved: false,
        };
        onTwoFingerStartRef.current?.();
      } else if (tap && e.touches.length > 2) {
        tap.maxTouches = Math.max(tap.maxTouches, e.touches.length);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinch) return;
      e.preventDefault();

      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = getDistance(t1, t2);
      const mid = getMidpoint(t1, t2);

      // Check movement threshold for 2-finger tap detection
      if (tap && !tap.moved) {
        const d1 = Math.hypot(
          t1.clientX - tap.startPoints[0].x,
          t1.clientY - tap.startPoints[0].y
        );
        const d2 = Math.hypot(
          t2.clientX - tap.startPoints[1].x,
          t2.clientY - tap.startPoints[1].y
        );
        if (d1 > 14 || d2 > 14) {
          tap.moved = true;
        }
      }

      // Pan by midpoint delta
      const dx = mid.x - pinch.midX0;
      const dy = mid.y - pinch.midY0;
      el.scrollLeft = pinch.scrollLeft0 - dx;
      el.scrollTop = pinch.scrollTop0 - dy;

      // Zoom by pinch distance ratio (ignore tiny jitter so 2-finger pan stays smooth)
      const ratio = dist / pinch.dist0;
      if (Math.abs(ratio - 1) > 0.04) {
        const nextScale = clampScale(pinch.scale0 * ratio);
        pinch.lastScale = nextScale;
        emitScale(nextScale, false);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2 && pinch) {
        if (Math.abs(pinch.lastScale - scaleRef.current) > 0.005) {
          emitScale(pinch.lastScale, true);
        }
        pinch = null;
      }

      if (e.touches.length === 0 && tap) {
        const elapsed = Date.now() - tap.startTime;
        if (tap.maxTouches === 2 && !tap.moved && elapsed < 280) {
          onUndoRef.current?.();
        }
        tap = null;
      }
    };

    const onTouchCancel = () => {
      pinch = null;
      tap = null;
      if (pendingScaleTimer !== null) {
        window.clearTimeout(pendingScaleTimer);
        pendingScaleTimer = null;
      }
      pendingScaleValue = null;
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      onTouchCancel();
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [containerRef, minScale, maxScale, throttleScaleMs]);
}
