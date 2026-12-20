import React, { useEffect, useRef, useState } from 'react';
import { Axis3d, Box, MousePointer2, Pen, Minus, PaintBucket, Eraser, Sigma, Shapes } from 'lucide-react';
import { useBoardStore, type DrawTool } from '../../store/useBoardStore';
import { SHAPE_3D_OPTIONS, getShape3DGeometry, type Shape3DType } from '../../utils/shapes3d';
import { generateWavePoints, type WaveType } from '../../utils/waveGenerator';
import { XYZ_STYLE_OPTIONS, type AxisMode } from '../../utils/axes';

const WaveIcon: React.FC<{ type?: WaveType; cycles?: number; width?: number; height?: number; className?: string }> = ({
  type = 'sin',
  cycles = 1.5,
  width = 14,
  height = 14,
  className,
}) => {
  const pts = generateWavePoints(type, cycles, 1.5, 2.5, width - 3, height - 5);
  const d = pts
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ');
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={d} />
    </svg>
  );
};

const Shape3DIcon: React.FC<{ type: Shape3DType; size?: number }> = ({ type, size = 24 }) => {
  const geo = getShape3DGeometry(type, 3, 3, 18, 18);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {geo.paths.map((p, i) => {
        const d =
          p.points
            .map((pt, j) => `${j === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
            .join(' ') + (p.closed ? ' Z' : '');
        return (
          <path
            key={i}
            d={d}
            strokeWidth={p.thin ? 1 : 1.6}
            strokeDasharray={p.dashed ? '2.2 2' : undefined}
            opacity={p.dashed ? 0.72 : 1}
          />
        );
      })}
      {geo.dots?.map((d, i) => (
        <circle key={`dot-${i}`} cx={d.x} cy={d.y} r={1.1} fill="currentColor" stroke="none" />
      ))}
    </svg>
  );
};

const COLORS = [
  { name: 'Đen', value: '#0f172a' },
  { name: 'Trắng', value: '#ffffff' },
  { name: 'Đỏ', value: '#ef4444' },
  { name: 'Cam', value: '#f97316' },
  { name: 'Vàng', value: '#eab308' },
  { name: 'Xanh lá', value: '#22c55e' },
  { name: 'Xanh ngọc', value: '#06b6d4' },
  { name: 'Xanh dương', value: '#3b82f6' },
  { name: 'Hồng', value: '#ec4899' },
];

const WIDTHS = [
  { label: 'Mảnh', value: 2 },
  { label: 'Vừa', value: 4 },
  { label: 'Đậm', value: 8 },
];

export const TopDrawToolbar: React.FC = () => {
  const {
    tool,
    color,
    strokeWidth,
    shapeRecognition,
    activeShape3D,
    waveType,
    waveCycles,
    activeAxisConfig,
    setTool,
    setColor,
    setStrokeWidth,
    toggleShapeRecognition,
    setActiveShape3D,
    setWaveType,
    setWaveCycles,
    setActiveAxisConfig,
    setMathModalOpen,
  } = useBoardStore();

  const [show3DMenu, setShow3DMenu] = useState(false);
  const [showWaveMenu, setShowWaveMenu] = useState(false);
  const [showAxisMenu, setShowAxisMenu] = useState(false);
  const menu3DRef = useRef<HTMLDivElement | null>(null);
  const menuWaveRef = useRef<HTMLDivElement | null>(null);
  const menuAxisRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!show3DMenu && !showWaveMenu && !showAxisMenu) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (show3DMenu && menu3DRef.current && !menu3DRef.current.contains(e.target as Node)) {
        setShow3DMenu(false);
      }
      if (showWaveMenu && menuWaveRef.current && !menuWaveRef.current.contains(e.target as Node)) {
        setShowWaveMenu(false);
      }
      if (showAxisMenu && menuAxisRef.current && !menuAxisRef.current.contains(e.target as Node)) {
        setShowAxisMenu(false);
      }
    };
    window.addEventListener('mousedown', onOutsideClick);
    return () => window.removeEventListener('mousedown', onOutsideClick);
  }, [show3DMenu, showWaveMenu, showAxisMenu]);

  // Hold-key tool switching: W=pen, E=line, R=fill, T=eraser, Y=shape3d, U=wave, I=axis; release -> select (Q)
  useEffect(() => {
    const keyMap: Record<string, DrawTool> = {
      q: 'select',
      w: 'pen',
      e: 'line',
      r: 'fill',
      t: 'eraser',
      y: 'shape3d',
      u: 'wave',
      i: 'axis',
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!e.shiftKey && e.key >= '1' && e.key <= '9') {
        const colorIndex = Number(e.key) - 1;
        if (COLORS[colorIndex]) {
          setColor(COLORS[colorIndex].value);
        }
        return;
      }
      const mapped = keyMap[e.key.toLowerCase()];
      if (mapped) {
        setTool(mapped);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'e' || k === 'r' || k === 't' || k === 'y' || k === 'u' || k === 'i') {
        setTool('select');
      }
    };

    const onBlur = () => setTool('select');

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [setTool, setColor]);

  const tools: { id: DrawTool; icon: React.ReactNode; label: string }[] = [
    { id: 'select', icon: <MousePointer2 className="w-3.5 h-3.5" />, label: 'Chọn / Cuộn (Q - Mặc định)' },
    { id: 'pen', icon: <Pen className="w-3.5 h-3.5" />, label: 'Bút viết (Giữ W)' },
    { id: 'line', icon: <Minus className="w-3.5 h-3.5 -rotate-45" />, label: 'Kẻ đường thẳng (Giữ E)' },
    { id: 'fill', icon: <PaintBucket className="w-3.5 h-3.5" />, label: 'Tô màu hình (Giữ R)' },
    { id: 'eraser', icon: <Eraser className="w-3.5 h-3.5" />, label: 'Tẩy nét (Giữ T)' },
  ];

  return (
    <div className="flex items-center gap-2 px-2.5 py-1 bg-slate-800 border border-slate-700 rounded-xl">
      {/* Tool selection */}
      <div className="flex items-center gap-1 pr-2 border-r border-slate-700">
        {tools.map((t) => (
          <button
            key={t.id}
            onClick={() => setTool(t.id)}
            title={t.label}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              tool === t.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            {t.icon}
          </button>
        ))}
        <div className="relative" ref={menu3DRef}>
          <button
            onClick={() => {
              setShowWaveMenu(false);
              setShowAxisMenu(false);
              setShow3DMenu((prev) => !prev);
            }}
            title="Vẽ khối 3D (Giữ Y)"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              tool === 'shape3d'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
          </button>

          {show3DMenu && (
            <div className="absolute left-0 top-9 z-50 w-44 p-1.5 bg-slate-800 border border-slate-700 rounded-xl shadow-xl grid grid-cols-3 gap-1">
              {SHAPE_3D_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    setActiveShape3D(opt.id);
                    setTool('shape3d');
                    setShow3DMenu(false);
                  }}
                  title={opt.label}
                  className={`flex items-center justify-center p-2 rounded-lg transition-colors cursor-pointer ${
                    activeShape3D === opt.id && tool === 'shape3d'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Shape3DIcon type={opt.id} size={26} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="relative" ref={menuWaveRef}>
          <button
            onClick={() => {
              setShow3DMenu(false);
              setShowAxisMenu(false);
              setShowWaveMenu((prev) => !prev);
            }}
            title="Vẽ đường sóng sin/cos (Giữ U)"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              tool === 'wave'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <WaveIcon type={waveType} cycles={1.5} width={14} height={14} />
          </button>

          {showWaveMenu && (
            <div className="absolute left-0 top-9 z-50 w-56 p-3 bg-slate-800 border border-slate-700 rounded-xl shadow-xl space-y-2.5 text-xs text-slate-200">
              <div className="grid grid-cols-2 gap-1.5">
                {(['sin', 'cos'] as WaveType[]).map((wt) => (
                  <button
                    key={wt}
                    onClick={() => {
                      setWaveType(wt);
                      setTool('wave');
                    }}
                    className={`py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                      waveType === wt
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                    }`}
                  >
                    {wt}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">Số bước sóng</span>
                  <input
                    type="number"
                    min={0.25}
                    max={20}
                    step={0.5}
                    value={waveCycles}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!Number.isNaN(val)) {
                        setWaveCycles(val);
                      }
                    }}
                    className="w-16 px-1.5 py-1 rounded bg-slate-900 border border-slate-600 text-right text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {[1, 1.5, 2, 3, 4].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => {
                        setWaveCycles(preset);
                        setTool('wave');
                      }}
                      className={`flex-1 py-1 rounded text-[11px] transition-colors cursor-pointer ${
                        waveCycles === preset
                          ? 'bg-blue-600 text-white font-medium'
                          : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-blue-400 flex items-center justify-center relative">
                <div className="absolute left-2 right-2 top-1/2 border-t border-dashed border-slate-600" />
                <WaveIcon type={waveType} cycles={waveCycles} width={180} height={38} className="relative" />
              </div>

              <button
                onClick={() => {
                  setTool('wave');
                  setShowWaveMenu(false);
                }}
                className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
              >
                Chọn công cụ sóng
              </button>
            </div>
          )}
        </div>
        <div className="relative" ref={menuAxisRef}>
          <button
            onClick={() => {
              setShow3DMenu(false);
              setShowWaveMenu(false);
              setShowAxisMenu((prev) => !prev);
            }}
            title="Vẽ hệ trục tọa độ XY / XYZ (Giữ I)"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              tool === 'axis'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Axis3d className="w-3.5 h-3.5" />
          </button>

          {showAxisMenu && (
            <div className="absolute left-0 top-9 z-50 w-72 p-3 bg-slate-800 border border-slate-700 rounded-xl shadow-xl space-y-2.5 text-xs text-slate-200">
              {/* XY / XYZ mode switch */}
              <div className="grid grid-cols-2 gap-1.5">
                {(['xy', 'xyz'] as AxisMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setActiveAxisConfig({ mode: m })}
                    className={`py-1.5 rounded-lg font-medium uppercase transition-colors cursor-pointer ${
                      activeAxisConfig.mode === m
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {/* XYZ 3D projection styles */}
              {activeAxisConfig.mode === 'xyz' && (
                <div className="space-y-1">
                  <div className="text-[11px] text-slate-400">Kiểu hiển thị 3D</div>
                  <div className="grid grid-cols-3 gap-1">
                    {XYZ_STYLE_OPTIONS.map((st) => (
                      <button
                        key={st.id}
                        title={st.desc}
                        onClick={() => setActiveAxisConfig({ xyzStyle: st.id })}
                        className={`px-1.5 py-1 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                          activeAxisConfig.xyzStyle === st.id
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Tick numbers toggle */}
              <label className="flex items-center justify-between text-[11px] text-slate-300 cursor-pointer">
                <span>Hiện số trên vạch</span>
                <input
                  type="checkbox"
                  checked={activeAxisConfig.showTickNumbers}
                  onChange={(e) => setActiveAxisConfig({ showTickNumbers: e.target.checked })}
                  className="accent-blue-500 cursor-pointer"
                />
              </label>

              {/* Per-axis min / max / unit settings */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-[18px_1fr_1fr_1.2fr] gap-1.5 text-[10px] text-slate-400 px-0.5">
                  <span />
                  <span>Min</span>
                  <span>Max</span>
                  <span>Đơn vị</span>
                </div>
                {(
                  activeAxisConfig.mode === 'xyz'
                    ? (['X', 'Y', 'Z'] as const)
                    : (['X', 'Y'] as const)
                ).map((axis) => {
                  const minKey = `min${axis}` as 'minX' | 'minY' | 'minZ';
                  const maxKey = `max${axis}` as 'maxX' | 'maxY' | 'maxZ';
                  const unitKey = `unit${axis}` as 'unitX' | 'unitY' | 'unitZ';
                  return (
                    <div key={axis} className="grid grid-cols-[18px_1fr_1fr_1.2fr] gap-1.5 items-center">
                      <span className="font-semibold text-slate-300">{axis}</span>
                      <input
                        type="number"
                        min={-15}
                        max={0}
                        step={1}
                        value={activeAxisConfig[minKey]}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          if (!Number.isNaN(val)) {
                            setActiveAxisConfig({ [minKey]: Math.min(0, Math.max(-15, val)) });
                          }
                        }}
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-600 text-right text-slate-100 outline-none focus:border-blue-500"
                      />
                      <input
                        type="number"
                        min={0}
                        max={15}
                        step={1}
                        value={activeAxisConfig[maxKey]}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          if (!Number.isNaN(val)) {
                            setActiveAxisConfig({ [maxKey]: Math.min(15, Math.max(0, val)) });
                          }
                        }}
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-600 text-right text-slate-100 outline-none focus:border-blue-500"
                      />
                      <input
                        type="text"
                        value={activeAxisConfig[unitKey]}
                        onChange={(e) => setActiveAxisConfig({ [unitKey]: e.target.value })}
                        placeholder="cm, s..."
                        className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-600 text-right text-slate-100 outline-none focus:border-blue-500"
                      />
                    </div>
                  );
                })}
              </div>

              <button
                onClick={() => {
                  setTool('axis');
                  setShowAxisMenu(false);
                }}
                className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
              >
                Chọn công cụ hệ trục
              </button>
            </div>
          )}
        </div>
        <button
          onClick={toggleShapeRecognition}
          title={
            shapeRecognition
              ? 'Tắt tự nhận diện hình học (để viết chữ)'
              : 'Bật tự nhận diện hình học (tròn, tam giác, chữ nhật...)'
          }
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            shapeRecognition
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-400 hover:bg-slate-700'
          }`}
        >
          <Shapes className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setMathModalOpen(true)}
          title="Chèn công thức toán học (LaTeX)"
          className="p-1.5 rounded-lg text-indigo-300 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
        >
          <Sigma className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Color selection */}
      <div className="flex items-center gap-1.5 px-1.5 border-r border-slate-700">
        {COLORS.map((c, idx) => (
          <button
            key={c.value}
            onClick={() => {
              setColor(c.value);
              if (tool === 'select' || tool === 'eraser') setTool('pen');
            }}
            title={`${c.name} (${idx + 1})`}
            className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
              color === c.value
                ? 'scale-125 ring-2 ring-blue-400 ring-offset-1 ring-offset-slate-800 border-white'
                : 'border-slate-500 hover:scale-110'
            }`}
            style={{ backgroundColor: c.value }}
          />
        ))}
      </div>

      {/* Stroke width */}
      <div className="flex items-center gap-1">
        {WIDTHS.map((w) => (
          <button
            key={w.value}
            onClick={() => setStrokeWidth(w.value)}
            title={w.label}
            className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
              strokeWidth === w.value
                ? 'bg-slate-600 text-white'
                : 'text-slate-300 hover:bg-slate-700'
            }`}
          >
            <span
              className="rounded-full bg-current"
              style={{ width: w.value + 3, height: w.value + 3 }}
            />
          </button>
        ))}
      </div>
    </div>
  );
};
