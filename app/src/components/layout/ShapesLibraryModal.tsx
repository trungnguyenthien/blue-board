import React, { useEffect, useState } from 'react';
import {
  X,
  Box,
  Axis3d,
  Radio,
  Compass,
  Zap,
  Sparkles,
  Flame,
  Car,
  Trees,
  Check,
  Info,
  MousePointerClick,
} from 'lucide-react';
import { useBoardStore } from '../../store/useBoardStore';
import { SHAPE_3D_OPTIONS, SHAPE_3D_VIEWS, getShape3DGeometry, type Shape3DType, type Shape3DView } from '../../utils/shapes3d';
import { generateWavePoints, type WaveType } from '../../utils/waveGenerator';
import { getAxisGeometry, XYZ_STYLE_OPTIONS, type AxisConfig, type AxisMode } from '../../utils/axes';
import {
  CIRCUIT_COMPONENTS,
  STICK_POSES,
  AIM_ANGLES,
  VEHICLE_TYPES,
  SCENERY_TREES,
  SCENERY_POLES,
  SCENERY_LAMPS,
  SCENERY_BUILDINGS,
  getPhysicsRenderPrimitives,
  type CircuitComponentType,
  type PhysicsShapeConfig,
  type PhysicsShapeKind,
  type StickPose,
  type VehicleType,
  type SceneryVariant,
} from '../../utils/physicsShapes';

// ============================================================
// Preview SVG Helpers
// ============================================================

const Shape3DPreview: React.FC<{ type: Shape3DType; view?: Shape3DView; size?: number }> = ({
  type,
  view = 'default',
  size = 44,
}) => {
  const pad = size * 0.14;
  const geo = getShape3DGeometry(type, pad, pad, size - pad * 2, size - pad * 2, view);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {geo.paths.map((p, i) => {
        const d =
          p.points
            .map((pt, j) => `${j === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
            .join(' ') + (p.closed ? ' Z' : '');
        return (
          <path
            key={i}
            d={d}
            strokeWidth={p.thin ? 0.9 : 1.35}
            strokeDasharray={p.dashed ? '3 2.5' : undefined}
            opacity={p.dashed ? 0.72 : 1}
          />
        );
      })}
      {geo.dots?.map((d, i) => (
        <circle key={`dot-${i}`} cx={d.x} cy={d.y} r={Math.max(1.2, size * 0.032)} fill="currentColor" stroke="none" />
      ))}
    </svg>
  );
};

const AxisPreview: React.FC<{ config: AxisConfig; width?: number; height?: number }> = ({
  config,
  width = 160,
  height = 110,
}) => {
  const geo = getAxisGeometry(config, 10, 8, width - 20, height - 16);
  const fSize = Math.max(7, Math.min(10, Math.min(width, height) * 0.08));
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {geo.rays.map((ray, i) => (
        <g key={i}>
          {ray.negEnd && (
            <line
              x1={ray.start.x}
              y1={ray.start.y}
              x2={ray.negEnd.x}
              y2={ray.negEnd.y}
              strokeWidth={1}
              strokeDasharray="3 2.5"
              opacity={0.65}
            />
          )}
          <line x1={ray.start.x} y1={ray.start.y} x2={ray.end.x} y2={ray.end.y} strokeWidth={1.2} />
          <path
            d={`M${ray.arrowLeft.x.toFixed(1)},${ray.arrowLeft.y.toFixed(1)} L${ray.end.x.toFixed(1)},${ray.end.y.toFixed(1)} L${ray.arrowRight.x.toFixed(1)},${ray.arrowRight.y.toFixed(1)}`}
            strokeWidth={1.2}
          />
          {ray.ticks.map((t, j) => (
            <line key={j} x1={t.p1.x} y1={t.p1.y} x2={t.p2.x} y2={t.p2.y} strokeWidth={0.8} opacity={0.85} />
          ))}
          <text
            x={ray.labelPos.x}
            y={ray.labelPos.y}
            fill="currentColor"
            stroke="none"
            fontSize={fSize + 1}
            fontStyle="italic"
            fontWeight={600}
            textAnchor="middle"
            dominantBaseline="middle"
          >
            {ray.label}
          </text>
        </g>
      ))}
      <circle cx={geo.origin.x} cy={geo.origin.y} r={1.8} fill="currentColor" stroke="none" />
      <text
        x={geo.originLabelPos.x}
        y={geo.originLabelPos.y}
        fill="currentColor"
        stroke="none"
        fontSize={fSize}
        fontStyle="italic"
        textAnchor="middle"
        dominantBaseline="middle"
      >
        O
      </text>
    </svg>
  );
};

const WavePreview: React.FC<{ type: 'sin' | 'cos'; cycles: number; width?: number; height?: number }> = ({
  type,
  cycles,
  width = 160,
  height = 68,
}) => {
  const pts = generateWavePoints(type, cycles, 8, 8, width - 16, height - 16);
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <line x1={6} y1={height / 2} x2={width - 6} y2={height / 2} strokeWidth={0.8} strokeDasharray="3 3" opacity={0.45} />
      <path d={d} strokeWidth={1.35} />
    </svg>
  );
};

const PhysicsPreview: React.FC<{
  config: PhysicsShapeConfig;
  width?: number;
  height?: number;
  showLabels?: boolean;
}> = ({ config, width = 160, height = 100, showLabels = true }) => {
  const is2Pt =
    config.kind === 'spring' ||
    config.kind === 'support' ||
    config.kind === 'circuit' ||
    config.kind === 'dimension' ||
    (config.kind === 'mirror' && config.mirrorType === 'plane');

  const pts =
    config.kind === 'angle'
      ? [
          { x: width * 0.22, y: height * 0.78 },
          { x: width * 0.82, y: height * 0.78 },
          { x: width * 0.72, y: height * 0.2 },
        ]
      : is2Pt
      ? config.kind === 'mirror'
        ? [
            { x: width * 0.5, y: height * 0.14 },
            { x: width * 0.5, y: height * 0.86 },
          ]
        : [
            { x: width * 0.1, y: height * 0.52 },
            { x: width * 0.9, y: height * 0.52 },
          ]
      : [
          { x: width * 0.1, y: height * 0.1 },
          { x: width * 0.9, y: height * 0.1 },
          { x: width * 0.9, y: height * 0.9 },
          { x: width * 0.1, y: height * 0.9 },
          { x: width * 0.1, y: height * 0.1 },
        ];

  const prims = getPhysicsRenderPrimitives(config, pts, 1.4);
  const baseFont = Math.max(8, Math.min(12, Math.min(width, height) * 0.11));

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {prims.segments.map((s, i) => (
        <line
          key={`s-${i}`}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          strokeWidth={Math.max(0.7, 1.3 * (s.widthFactor ?? 1))}
          strokeDasharray={s.dash ? '3 2.5' : undefined}
          opacity={s.alphaFactor ?? 1}
        />
      ))}
      {prims.polygons.map((p, i) => {
        if (p.points.length < 2) return null;
        const d =
          p.points
            .map((pt, j) => `${j === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
            .join(' ') + (p.closed ? ' Z' : '');
        return (
          <path
            key={`p-${i}`}
            d={d}
            strokeWidth={Math.max(0.7, 1.3 * (p.widthFactor ?? 1))}
            strokeDasharray={p.dash ? '3.5 2.5' : undefined}
            fill={p.filled ? 'currentColor' : 'none'}
            opacity={p.alphaFactor ?? 1}
          />
        );
      })}
      {prims.arcs.map((a, i) => {
        let start = a.startAngle;
        let end = a.endAngle;
        if (a.anticlockwise) {
          while (end > start) end -= Math.PI * 2;
        } else {
          while (end < start) end += Math.PI * 2;
        }
        const steps = 20;
        const d = Array.from({ length: steps + 1 }, (_, k) => {
          const ang = start + (k / steps) * (end - start);
          return `${k === 0 ? 'M' : 'L'}${(a.cx + Math.cos(ang) * a.r).toFixed(1)},${(a.cy + Math.sin(ang) * a.r).toFixed(1)}`;
        }).join(' ');
        return (
          <path
            key={`a-${i}`}
            d={d}
            strokeWidth={Math.max(0.7, 1.3 * (a.widthFactor ?? 1))}
            strokeDasharray={a.dash ? '3 2.5' : undefined}
            opacity={a.alphaFactor ?? 1}
          />
        );
      })}
      {prims.circles.map((c, i) => (
        <circle
          key={`c-${i}`}
          cx={c.cx}
          cy={c.cy}
          r={Math.max(0.9, c.r)}
          strokeWidth={c.filled ? 0 : Math.max(0.7, 1.3 * (c.widthFactor ?? 1))}
          fill={c.filled ? 'currentColor' : 'none'}
          opacity={c.alphaFactor ?? 1}
        />
      ))}
      {showLabels &&
        prims.labels.map((l, i) => (
          <text
            key={`l-${i}`}
            x={l.x}
            y={l.y}
            fill="currentColor"
            stroke="none"
            fontSize={Math.max(7.5, baseFont * (l.sizeFactor ?? 1))}
            fontWeight={600}
            textAnchor={l.align === 'left' ? 'start' : l.align === 'right' ? 'end' : 'middle'}
            dominantBaseline="middle"
            opacity={l.alphaFactor ?? 1}
          >
            {l.text}
          </text>
        ))}
    </svg>
  );
};

// ============================================================
// Catalog & Vietnamese Descriptions
// ============================================================

type CategoryId = '3d' | 'axis' | 'wave' | 'mech' | 'elec' | 'optics' | 'thermo_nuc' | 'people_vehicles' | 'scenery';

const CATEGORIES: { id: CategoryId; label: string; desc: string; icon: React.ReactNode }[] = [
  { id: '3d', label: 'Khối 3D', desc: '12 hình không gian nét đứt', icon: <Box className="w-4 h-4" /> },
  { id: 'axis', label: 'Đồ thị & Hệ trục', desc: 'XY, Oxyz & Đường cong mẫu', icon: <Axis3d className="w-4 h-4" /> },
  { id: 'wave', label: 'Sóng & Dao động', desc: 'Sin/Cos, Con lắc, Giao thoa', icon: <Radio className="w-4 h-4" /> },
  { id: 'mech', label: 'Góc & Cơ học', desc: 'Vật, Dốc, Đòn bẩy, Bình', icon: <Compass className="w-4 h-4" /> },
  { id: 'elec', label: 'Điện & Từ trường', desc: '23 linh kiện, E, Nam châm', icon: <Zap className="w-4 h-4" /> },
  { id: 'optics', label: 'Quang học', desc: 'Thấu kính, Gương, Khe Young', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'thermo_nuc', label: 'Nhiệt & Hạt nhân', desc: 'Xi-lanh khí, Tia α/β/γ', icon: <Flame className="w-4 h-4" /> },
  { id: 'people_vehicles', label: 'Người & Xe', desc: '14 tư thế người, 9 phương tiện', icon: <Car className="w-4 h-4" /> },
  { id: 'scenery', label: 'Cảnh vật', desc: 'Cây, Cột điện, Đèn, Nhà (16)', icon: <Trees className="w-4 h-4" /> },
];

type SelectedItem =
  | { group: 'shape3d'; id: Shape3DType }
  | { group: 'axis'; id: AxisMode }
  | { group: 'wave'; id: WaveType }
  | {
      group: 'physics';
      id: PhysicsShapeKind;
      circuitType?: CircuitComponentType;
      bfieldDir?: 'in' | 'out';
      stickPose?: StickPose;
      vehicleType?: VehicleType;
      sceneryVariant?: SceneryVariant;
    };

const SHAPE3D_DESC: Record<Shape3DType, string> = {
  cuboid: 'Hình hộp chữ nhật chuẩn sách giáo khoa với các cạnh khuất vẽ nét đứt.',
  cube: 'Hình lập phương các cạnh bằng nhau, phù hợp bài tập thể tích, góc và khoảng cách.',
  cuboid_iso: 'Hình hộp chữ nhật nhìn theo góc trục đo xiên (Isometric), trực quan chiều sâu.',
  sphere: 'Hình cầu có đường xích đạo mảnh ở giữa và chấm tâm giúp xác định bán kính R.',
  cylinder: 'Hình trụ đứng có đáy elip mặt trước nét liền và mặt sau nét đứt.',
  cylinder_h: 'Hình trụ nằm nghiêng giống trong bài toán ống dẫn, lăn và mômen.',
  hex_prism: 'Lăng trụ lục giác đều với mặt đáy khuất nét đứt.',
  cone: 'Hình nón đứng có đáy elip và hai đường sinh đối xứng.',
  tetrahedron: 'Hình tứ diện (chóp tam giác) với cạnh đáy sau nét đứt.',
  pyramid: 'Hình chóp tứ giác đáy hình bình hành xéo bẹp đúng chuẩn hình học không gian.',
  prism: 'Lăng trụ đứng tam giác dùng minh hoạ thể tích hoặc tiết diện.',
  prism_h: 'Lăng trụ tam giác nằm ngang (tương tự tiết diện lăng kính 3D).',
};

const PHYSICS_INFO: Record<
  PhysicsShapeKind,
  { name: string; mode: string; short: string; usage: string; howTo: string }
> = {
  angle: {
    name: 'Ký hiệu Góc & Góc vuông',
    mode: 'Nhấn 3 điểm',
    short: 'Cung 1–2 vạch, mũi tên chiều góc hoặc ô vuông 90° kèm nhãn α, φ, i, r.',
    usage: 'Đánh dấu góc nghiêng mặt phẳng, góc tới/khúc xạ trong Quang học, góc lệch pha φ hoặc góc vuông 90° giữa các vectơ.',
    howTo: 'Nhấn và kéo từ đỉnh góc ra tia 1 rồi thả chuột; sau đó di chuột chọn hướng tia 2 (xem preview trực tiếp) và nhấn chuột để chốt. Nhấn Esc để huỷ.',
  },
  spring: {
    name: 'Lò xo',
    mode: 'Kéo 2 điểm',
    short: 'Ziczac chuẩn SGK hoặc xoắn ốc 3D, tự co giãn theo chiều dài kéo.',
    usage: 'Minh hoạ con lắc lò xo nằm ngang, thẳng đứng, trên mặt phẳng nghiêng và bài toán định luật Hooke.',
    howTo: 'Nhấn điểm đầu gắn cố định và kéo đến vị trí gắn vật. Tự động hít 0°/90° khi lệch ±5°, giữ Alt để hít 45°.',
  },
  support: {
    name: 'Bề mặt cố định / Gạch chéo',
    mode: 'Kéo 2 điểm',
    short: 'Đường tường, sàn hoặc trần nhà có gạch chéo mảnh 45° đều nhau.',
    usage: 'Làm sàn ngang, trần treo con lắc/ròng rọc, tường gắn lò xo hoặc mặt tựa cố định.',
    howTo: 'Kéo 2 điểm dọc theo bề mặt. Dùng nút “Đảo mặt gạch” để chuyển gạch chéo sang phía trên/dưới hoặc trái/phải.',
  },
  pulley: {
    name: 'Ròng rọc',
    mode: 'Kéo khung',
    short: 'Bánh xe tròn có chấm tâm, tuỳ chọn cố định/động, giá treo và 2 dây thả.',
    usage: 'Dựng nhanh sơ đồ ròng rọc cố định, ròng rọc động hoặc hệ nhiều ròng rọc nối vật.',
    howTo: 'Kéo khung chữ nhật để xác định kích thước. Giữ Alt để giữ khung vuông chuẩn.',
  },
  inclined_plane: {
    name: 'Mặt phẳng nghiêng',
    mode: 'Kéo khung',
    short: 'Tam giác vuông tuỳ hướng dốc, kèm góc α, góc vuông, gạch đáy và khối vật.',
    usage: 'Bài toán phân tích lực trên dốc (Pₓ, Pᵧ, N, Fₘₛ), trượt có ma sát và bảo toàn cơ năng.',
    howTo: 'Kéo khung chữ nhật để chỉnh độ cao và độ dài dốc. Bật “Khối vật” để đặt sẵn vật hộp nghiêng khít trên mặt dốc.',
  },
  circuit: {
    name: 'Ký hiệu Mạch điện chuẩn SGK',
    mode: 'Kéo 2 điểm',
    short: '23 linh kiện điện xoay tự do, tự chừa 2 đoạn dây nối ở hai đầu.',
    usage: 'Ghép nhanh sơ đồ mạch điện một chiều, xoay chiều RLC, mạch cầu và thiết bị đo (Ampe kế, Vôn kế).',
    howTo: 'Kéo 2 điểm (cực 1 → cực 2) theo phương ngang hoặc dọc (tự hít 0°/90°) để linh kiện tự căn giữa và chừa dây dẫn nối kín mạch.',
  },
  bfield: {
    name: 'Từ trường / Dòng điện ⊗ & ⊙',
    mode: 'Click / Khung',
    short: 'Vẽ đơn lẻ bằng 1 click hoặc rải mảng lưới M×N cho vùng từ trường đều B.',
    usage: 'Biểu diễn chiều vectơ cảm ứng từ B hoặc dòng điện I vuông góc mặt phẳng bảng (đi vào ⊗ / đi ra ⊙).',
    howTo: 'Ở chế độ “Đơn lẻ”: click để đặt nhanh hoặc kéo chỉnh cỡ. Ở chế độ “Lưới M×N”: kéo khung để rải đều cả vùng từ trường.',
  },
  lens: {
    name: 'Thấu kính Hội tụ & Phân kỳ',
    mode: 'Kéo khung',
    short: 'Ký hiệu chuẩn SGK kèm trục chính mảnh, quang tâm O và tiêu điểm F, F′, 2F.',
    usage: 'Dựng ảnh vật thật/ảo qua thấu kính mỏng, bài toán quang hình, mắt và dụng cụ quang học.',
    howTo: 'Kéo khung chữ nhật: thấu kính đặt thẳng đứng ở chính giữa, trục chính nằm ngang đi qua quang tâm O.',
  },
  mirror: {
    name: 'Gương phẳng & Gương cầu',
    mode: '2 điểm / Khung',
    short: 'Mặt phản xạ nét liền, mặt sau gạch chéo mảnh; gương cầu có C, F, O.',
    usage: 'Minh hoạ định luật phản xạ ánh sáng, hệ gương phẳng, gương cầu lõm và gương cầu lồi.',
    howTo: 'Gương phẳng: kéo 2 điểm (tự hít 0°/90°). Gương cầu lõm/lồi: kéo khung chữ nhật để chỉnh chiều cao và độ cong.',
  },
  prism: {
    name: 'Lăng kính',
    mode: 'Kéo khung',
    short: 'Tam giác đều 60°, vuông cân 45°-90°-45° hoặc tự do, kèm góc A và pháp tuyến.',
    usage: 'Giải thích đường truyền tia sáng qua lăng kính, tán sắc ánh sáng và phản xạ toàn phần.',
    howTo: 'Kéo khung chữ nhật. Bật “Pháp tuyến” để tự dựng 2 đường nét đứt vuông góc tuyệt đối với hai mặt bên.',
  },
  phasor: {
    name: 'Vòng tròn lượng giác / Fresnel',
    mode: 'Kéo khung',
    short: 'Đường tròn tâm O, trục Ox/Oy, nhãn ±A, vạch góc đặc biệt và 0–2 vectơ quay.',
    usage: 'Giải bài toán dao động điều hoà (thời gian ngắn nhất, pha ban đầu) và giản đồ vectơ mạch RLC xoay chiều.',
    howTo: 'Kéo khung chữ nhật (đường tròn tự giữ tròn đều). Tuỳ chỉnh góc pha φ₁, φ₂ để hiển thị sẵn vectơ và đường gióng nét đứt.',
  },
  standing_wave: {
    name: 'Sóng dừng',
    mode: 'Kéo khung',
    short: 'Cặp sóng đối xứng (liền + đứt) cho 2 đầu cố định hoặc 1 cố định – 1 tự do.',
    usage: 'Minh hoạ sóng dừng trên dây đàn hồi, xác định nhanh số bó sóng k, số nút sóng và số bụng sóng.',
    howTo: 'Kéo khung chữ nhật để xác định chiều dài dây và biên độ bụng sóng.',
  },
  simple_pendulum: {
    name: 'Con lắc đơn',
    mode: 'Kéo khung',
    short: 'Trần gạch chéo, trục thẳng đứng, dây lệch góc α, quả cầu và cung quỹ đạo.',
    usage: 'Giảng chuyên đề Con lắc đơn (Vật lý 11–12): lực căng dây, vận tốc, cơ năng, độ cao h và bài toán con lắc vướng đinh.',
    howTo: 'Kéo khung chữ nhật. Tuỳ chỉnh góc lệch α, bật/tắt cung quỹ đạo, độ cao h hoặc đinh chắn I.',
  },
  vertical_spring_pendulum: {
    name: 'Con lắc lò xo thẳng đứng',
    mode: 'Kéo khung',
    short: 'Hỗ trợ 1 hình đơn kèm trục Ox hoặc sơ đồ 3 trạng thái l₀ → O → x.',
    usage: 'Minh hoạ độ dãn cân bằng Δl₀, lực đàn hồi, lực phục hồi và bài toán thời gian nén/dãn.',
    howTo: 'Kéo khung chữ nhật. Chuyển sang chế độ “3 trạng thái” để vẽ nhanh sơ đồ so sánh l₀, Δl₀, O, x.',
  },
  horizontal_spring_pendulum: {
    name: 'Con lắc lò xo nằm ngang',
    mode: 'Kéo khung',
    short: 'Tường gạch chéo, sàn ngang, lò xo, vật hộp và trục Ox có mốc -A, O, +A.',
    usage: 'Minh hoạ dao động điều hoà cơ bản, lực đàn hồi, động năng và thế năng theo li độ x.',
    howTo: 'Kéo khung chữ nhật. Chọn vị trí vật tại -A (nén), O (cân bằng) hoặc +A (dãn).',
  },
  inclined_spring_pendulum: {
    name: 'Con lắc lò xo mặt phẳng nghiêng',
    mode: 'Kéo khung',
    short: 'Mặt dốc góc α có chốt chặn, lò xo song song mặt dốc và khối vật đặt khít.',
    usage: 'Bài toán con lắc lò xo nghiêng, xác định độ dãn cân bằng Δl₀ = mg·sin(α)/k.',
    howTo: 'Kéo khung chữ nhật. Có thể đổi hướng dốc (trái/phải) và vị trí gắn lò xo (đỉnh dốc / chân dốc).',
  },
  dimension: {
    name: 'Đường kích thước',
    mode: 'Kéo 2 điểm',
    short: 'Mũi tên 2 đầu kèm 2 vạch chặn vuông góc và nhãn (l, h, d, s...).',
    usage: 'Ghi chú chiều dài, khoảng cách, độ cao h hoặc tầm xa giữa 2 mốc trên hình vẽ.',
    howTo: 'Kéo 2 điểm giữa 2 mốc cần đo. Tự động hít 0°/90°, đổi nhãn tuỳ ý trong bảng tuỳ biến.',
  },
  mass_block: {
    name: 'Khối vật / Xe lăn',
    mode: 'Kéo khung',
    short: 'Vật hộp hoặc xe lăn có chấm trọng tâm và nhãn m để ghép tự do.',
    usage: 'Ghép linh hoạt lên sàn, mặt phẳng nghiêng, ròng rọc hoặc bài toán va chạm trước/sau (Lớp 10).',
    howTo: 'Kéo khung chữ nhật. Chuyển sang chế độ “Xe lăn” để thêm 2 bánh xe tròn bên dưới.',
  },
  parabola: {
    name: 'Quỹ đạo Parabol (Ném ngang / xiên)',
    mode: 'Kéo khung',
    short: 'Đường cong parabol nét đứt kèm điểm ném và vectơ vận tốc đầu v₀.',
    usage: 'Minh hoạ chuyển động ném ngang, ném xiên, quỹ đạo hạt trong điện trường đều.',
    howTo: 'Kéo khung chữ nhật theo độ cao và tầm xa mong muốn. Hỗ trợ lật trái/phải.',
  },
  lever: {
    name: 'Đòn bẩy & Điểm tựa',
    mode: 'Kéo khung',
    short: 'Thanh cứng (ngang hoặc nghiêng) đặt trên điểm tựa tam giác có gạch nền.',
    usage: 'Dạy cân bằng vật rắn, quy tắc momen lực (M = F·d) và bài toán đòn bẩy.',
    howTo: 'Kéo khung chữ nhật. Đổi vị trí điểm tựa (Trái / Giữa / Phải) và góc nghiêng thanh (-15°/0°/15°).',
  },
  vessel: {
    name: 'Bình chất lỏng / Ống chữ U',
    mode: 'Kéo khung',
    short: 'Bình trụ có mực chất lỏng & mũi tên độ sâu h, hoặc ống chữ U đo Δh.',
    usage: 'Dạy áp suất chất lỏng theo độ sâu (p = ρgh), lực đẩy Ác-si-mét và nhiệt lượng kế.',
    howTo: 'Kéo khung chữ nhật. Chuyển kiểu Bình trụ / Ống chữ U và chỉnh mức chất lỏng.',
  },
  charge: {
    name: 'Điện tích điểm (+ / −)',
    mode: 'Kéo khung',
    short: 'Điện tích điểm kèm 8 tia đường sức điện trường hướng ra (+) hoặc vào (−).',
    usage: 'Ghép tự do 1 hoặc nhiều điện tích để minh hoạ định luật Coulomb và điện trường (Lớp 11).',
    howTo: 'Kéo khung (giữ vuông để tia đều). Chọn dấu (+) hoặc (−) và bật/tắt 8 tia đường sức.',
  },
  parallel_plates: {
    name: 'Hai bản phẳng có điện trường đều E',
    mode: 'Kéo khung',
    short: '2 bản kim loại song song (+ / −) kèm các đường sức điện trường đều ở giữa.',
    usage: 'Dạy điện trường đều trong tụ phẳng và chuyển động của hạt mang điện giữa 2 bản.',
    howTo: 'Kéo khung chữ nhật. Hỗ trợ đặt đứng hoặc nằm ngang và đảo cực (+ ↔ −).',
  },
  longitudinal_wave: {
    name: 'Sóng dọc (Nén / Dãn)',
    mode: 'Kéo khung',
    short: 'Dải vạch đứng thể hiện rõ các vùng nén (dày) và vùng dãn (thưa) luân phiên.',
    usage: 'Minh hoạ sóng âm, sóng đàn hồi truyền dọc lò xo hoặc trong môi trường chất khí (Lớp 11).',
    howTo: 'Kéo khung chữ nhật. Tuỳ chỉnh số chu kỳ nén/dãn (2–6).',
  },
  interference_2src: {
    name: 'Giao thoa 2 nguồn (S₁, S₂)',
    mode: 'Kéo khung',
    short: '2 nguồn điểm phát các vòng tròn đồng tâm nét liền (cực đại) & nét đứt (cực tiểu).',
    usage: 'Minh hoạ vân giao thoa sóng nước với 2 nguồn kết hợp S₁, S₂ (Lớp 11).',
    howTo: 'Kéo khung chữ nhật. Chỉnh số vòng sóng (3–7) và bật/tắt nhãn S₁, S₂.',
  },
  young_slits: {
    name: 'Hệ khe Young & Màn E',
    mode: 'Kéo khung',
    short: 'Tấm chắn 2 khe S₁, S₂, màn quan sát E, trục đối xứng và khoảng cách D.',
    usage: 'Minh hoạ thí nghiệm giao thoa ánh sáng Young (Lớp 11).',
    howTo: 'Kéo khung chữ nhật giữa khe và màn. Tuỳ chọn bật/tắt trục giữa và nhãn D, O, S₁, S₂.',
  },
  piston: {
    name: 'Xi-lanh & Pít-tông',
    mode: 'Kéo khung',
    short: 'Xi-lanh hở 1 đầu (ngang/đứng), pít-tông có cần đẩy và chấm phân tử khí.',
    usage: 'Dạy định luật Boyle, Charles, quá trình đẳng tích/đẳng áp và động học phân tử khí (Lớp 12).',
    howTo: 'Kéo khung chữ nhật. Chỉnh hướng ngang/đứng, vị trí nén/giãn và bật/tắt hạt khí.',
  },
  magnet: {
    name: 'Nam châm thẳng / Chữ U',
    mode: 'Kéo khung',
    short: 'Nam châm phân cực N–S rõ ràng kèm đường sức từ đi ra từ N vào S.',
    usage: 'Minh hoạ từ trường, tương tác từ, lực từ và cảm ứng điện từ (Lớp 12).',
    howTo: 'Kéo khung chữ nhật. Đổi giữa nam châm thẳng và chữ U, đảo cực N↔S.',
  },
  coil_3d: {
    name: 'Ống dây / Vòng dây có dòng I',
    mode: 'Kéo khung',
    short: 'Ống dây solenoid hoặc vòng dây tròn 3D kèm mũi tên dòng điện I và đường sức B.',
    usage: 'Dạy quy tắc nắm tay phải, từ trường trong lòng ống dây và từ thông qua vòng dây.',
    howTo: 'Kéo khung chữ nhật. Chọn Ống dây (Solenoid) hoặc Vòng dây đơn.',
  },
  curve_preset: {
    name: 'Đường cong đồ thị đặc trưng',
    mode: 'Kéo khung',
    short: 'Hyperbol (p–V), Hàm mũ giảm (phóng xạ N–t) và Đỉnh cộng hưởng (Lớp 11–12).',
    usage: 'Đặt trực tiếp lên hệ trục XY có sẵn để vẽ nhanh đồ thị đẳng nhiệt, phân rã phóng xạ hoặc cộng hưởng.',
    howTo: 'Kéo khung khớp với góc phần tư thứ nhất của hệ trục XY.',
  },
  radiation: {
    name: 'Độ lệch tia phóng xạ (α, β⁻, γ)',
    mode: 'Kéo khung',
    short: 'Hộp nguồn chì phóng ra 3 tia tách nhánh: γ đi thẳng, α và β⁻ lệch ngược chiều.',
    usage: 'So sánh bản chất và độ lệch của các tia phóng xạ trong điện trường/từ trường (Lớp 12).',
    howTo: 'Kéo khung chữ nhật. Bật/tắt khung vùng trường nét đứt và nhãn α, β⁻, γ.',
  },
  circular_motion: {
    name: 'Chuyển động tròn đều',
    mode: 'Kéo khung',
    short: 'Quỹ đạo tròn nét đứt, tâm O, bán kính R, vật kèm cặp vectơ vuông góc v & aₕₜ/Fₕₜ.',
    usage: 'Giảng chuyên đề Chuyển động tròn đều (Lớp 10): vận tốc tiếp tuyến, gia tốc hướng tâm và lực hướng tâm.',
    howTo: 'Kéo khung chữ nhật. Tuỳ chỉnh góc vị trí vật, chiều quay và nhãn aₕₜ / Fₕₜ.',
  },
  energy_bar: {
    name: 'Biểu đồ thanh năng lượng',
    mode: 'Kéo khung',
    short: '3 cột Wđ, Wt và cơ năng W (nét gióng đỉnh thể hiện bảo toàn cơ năng).',
    usage: 'Minh hoạ chuyển hoá động năng ↔ thế năng trong bài Công – Năng lượng (Lớp 10–11, CTGDPT 2018).',
    howTo: 'Kéo khung chữ nhật. Chỉnh % động năng Wđ (thế năng Wt tự cân bằng để Wđ + Wt = W).',
  },
  electric_dipole: {
    name: 'Lưỡng cực điện / 2 điện tích',
    mode: 'Kéo khung',
    short: 'Hệ 2 điện tích (+/− hoặc +/+) kèm đường sức cong chuẩn SGK và đường đẳng thế.',
    usage: 'Minh hoạ phổ đường sức điện trường của lưỡng cực điện và hai điện tích cùng dấu (Lớp 11).',
    howTo: 'Kéo khung chữ nhật. Chọn trái dấu hoặc cùng dấu, bật/tắt đường đẳng thế nét đứt.',
  },
  straight_wire_b: {
    name: 'Dây dẫn thẳng & Đường sức từ B',
    mode: 'Kéo khung',
    short: 'Dòng điện thẳng I kèm 1–3 vòng elip đường sức từ đồng tâm (đúng quy tắc nắm tay phải).',
    usage: 'Dạy quy tắc nắm tay phải xác định chiều cảm ứng từ B xung quanh dòng điện thẳng (Lớp 12).',
    howTo: 'Kéo khung chữ nhật. Đổi chiều dòng I (lên / xuống) — chiều mũi tên B tự đảo tương ứng.',
  },
  phase_change: {
    name: 'Đồ thị chuyển thể (Rắn – Lỏng – Khí)',
    mode: 'Kéo khung',
    short: 'Đường bậc thang nhiệt độ – thời gian gồm đoạn nóng chảy (0°) và sôi (100°).',
    usage: 'Dạy bài Nhiệt nóng chảy riêng, Nhiệt hoá hơi riêng và sự chuyển thể (Vật lý nhiệt 12 CT mới).',
    howTo: 'Kéo khung chữ nhật. Bật/tắt đường gióng nét đứt và các nhãn mốc nhiệt độ.',
  },
  nucleus: {
    name: 'Mô hình cụm Hạt nhân',
    mode: 'Kéo khung',
    short: 'Cụm proton (+) và neutron xếp chặt dạng cầu (4 / 7 / 13 hạt).',
    usage: 'Minh hoạ cấu tạo hạt nhân (A, Z), đồng vị và sơ đồ phản ứng hạt nhân (Lớp 12).',
    howTo: 'Kéo khung vuông. Chọn kích thước hạt nhân (Nhỏ / Vừa / Lớn) và bật/tắt dấu (+).',
  },
  stick_figure: {
    name: 'Hình người vận động (Stick)',
    mode: 'Kéo khung',
    short: '14 tư thế: Đứng, Đi, Chạy, Đẩy, Kéo, Ném, Nâng vật (2 kiểu), Nhảy (3 kiểu), Đạp xe, Bắn cung, Bắn súng.',
    usage: 'Minh hoạ sinh động bài toán chuyển động, lực đẩy/kéo, ném vật, công cơ học và động lượng.',
    howTo: 'Kéo khung chữ nhật. Có thể lật trái ↔ phải nhanh để người quay đúng hướng chuyển động.',
  },
  vehicle: {
    name: 'Ô tô & Phương tiện cơ giới',
    mode: 'Kéo khung',
    short: '9 loại: Ô tô con, Xe tải, Xe buýt, Xe máy, Tàu hỏa, Cần cẩu, Máy bay, Thuyền buồm, Tàu thủy.',
    usage: 'Dùng cho bài toán động học (quãng đường, vận tốc, đuổi nhau), va chạm, hãm phanh và công suất máy.',
    howTo: 'Kéo khung chữ nhật. Có thể lật trái ↔ phải và bật thêm vạch gió chuyển động.',
  },
  scenery: {
    name: 'Cảnh vật minh họa',
    mode: 'Kéo khung',
    short: '16 mẫu: Cây cối (4), Cột điện (4), Cột đèn (4), Nhà cửa (4).',
    usage: 'Dùng dựng nhanh bối cảnh thực tế cho bài toán mốc chuyển động, bóng râm quang học, truyền tải điện năng hoặc chiếu sáng.',
    howTo: 'Kéo khung chữ nhật để đặt cảnh vật. Có thể lật trái ↔ phải bằng nút Quay hướng.',
  },
};

const ANGLE_LABEL_PRESETS = ['', 'α', 'β', 'θ', 'φ', 'i', 'r', '90°'];
const PHASOR_ANGLE_PRESETS = [-90, -60, -45, -30, 0, 30, 45, 60, 90];

export const ShapesLibraryModal: React.FC = () => {
  const {
    shapesModalOpen,
    setShapesModalOpen,
    tool,
    lastShapeTool,
    activeShape3D,
    activeShape3DView,
    waveType,
    waveCycles,
    activeAxisConfig,
    activePhysicsConfig,
    setTool,
    setActiveShape3D,
    setActiveShape3DView,
    setWaveType,
    setWaveCycles,
    setActiveAxisConfig,
    setActivePhysicsConfig,
  } = useBoardStore();

  const [category, setCategory] = useState<CategoryId>('3d');
  const [selected, setSelected] = useState<SelectedItem>({ group: 'shape3d', id: activeShape3D });

  // Sync initial selection to current/last tool whenever modal opens
  useEffect(() => {
    if (!shapesModalOpen) return;
    const t =
      tool === 'shape3d' || tool === 'wave' || tool === 'axis' || tool === 'physics'
        ? tool
        : lastShapeTool;
    if (t === 'shape3d') {
      setCategory('3d');
      setSelected({ group: 'shape3d', id: activeShape3D });
    } else if (t === 'axis') {
      setCategory('axis');
      setSelected({ group: 'axis', id: activeAxisConfig.mode });
    } else if (t === 'wave') {
      setCategory('wave');
      setSelected({ group: 'wave', id: waveType });
    } else {
      const k = activePhysicsConfig.kind;
      if (
        k === 'phasor' ||
        k === 'standing_wave' ||
        k === 'simple_pendulum' ||
        k === 'vertical_spring_pendulum' ||
        k === 'horizontal_spring_pendulum' ||
        k === 'inclined_spring_pendulum' ||
        k === 'longitudinal_wave' ||
        k === 'interference_2src'
      ) {
        setCategory('wave');
      } else if (k === 'curve_preset') {
        setCategory('axis');
      } else if (k === 'scenery') {
        setCategory('scenery');
      } else if (k === 'stick_figure' || k === 'vehicle') {
        setCategory('people_vehicles');
      } else if (k === 'piston' || k === 'radiation' || k === 'phase_change' || k === 'nucleus') {
        setCategory('thermo_nuc');
      } else if (
        k === 'circuit' ||
        k === 'bfield' ||
        k === 'charge' ||
        k === 'parallel_plates' ||
        k === 'magnet' ||
        k === 'coil_3d' ||
        k === 'electric_dipole' ||
        k === 'straight_wire_b'
      ) {
        setCategory('elec');
      } else if (k === 'lens' || k === 'mirror' || k === 'prism' || k === 'young_slits') {
        setCategory('optics');
      } else {
        setCategory('mech');
      }
      setSelected({
        group: 'physics',
        id: k,
        circuitType: activePhysicsConfig.circuitType,
        bfieldDir: activePhysicsConfig.bfieldDir,
        stickPose: activePhysicsConfig.stickPose,
        vehicleType: activePhysicsConfig.vehicleType,
        sceneryVariant: activePhysicsConfig.sceneryVariant,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shapesModalOpen]);

  // Close with Escape
  useEffect(() => {
    if (!shapesModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShapesModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shapesModalOpen, setShapesModalOpen]);

  if (!shapesModalOpen) return null;

  const applyItemAndClose = (item: SelectedItem = selected) => {
    if (item.group === 'shape3d') {
      setActiveShape3D(item.id);
      setTool('shape3d');
    } else if (item.group === 'axis') {
      setActiveAxisConfig({ mode: item.id });
      setTool('axis');
    } else if (item.group === 'wave') {
      setWaveType(item.id);
      setTool('wave');
    } else {
      const partial: Partial<PhysicsShapeConfig> = { kind: item.id };
      if (item.circuitType) partial.circuitType = item.circuitType;
      if (item.bfieldDir) partial.bfieldDir = item.bfieldDir;
      if (item.stickPose) partial.stickPose = item.stickPose;
      if (item.vehicleType) partial.vehicleType = item.vehicleType;
      if (item.sceneryVariant) partial.sceneryVariant = item.sceneryVariant;
      setActivePhysicsConfig(partial);
      setTool('physics');
    }
    setShapesModalOpen(false);
  };

  const selectItem = (item: SelectedItem) => {
    setSelected(item);
    if (item.group === 'shape3d') {
      setActiveShape3D(item.id);
    } else if (item.group === 'axis') {
      setActiveAxisConfig({ mode: item.id });
    } else if (item.group === 'wave') {
      setWaveType(item.id);
    } else {
      const partial: Partial<PhysicsShapeConfig> = { kind: item.id };
      if (item.circuitType) partial.circuitType = item.circuitType;
      if (item.bfieldDir) partial.bfieldDir = item.bfieldDir;
      if (item.stickPose) partial.stickPose = item.stickPose;
      if (item.vehicleType) partial.vehicleType = item.vehicleType;
      if (item.sceneryVariant) partial.sceneryVariant = item.sceneryVariant;
      setActivePhysicsConfig(partial);
    }
  };

  const isSelected = (item: SelectedItem): boolean => {
    if (selected.group !== item.group || selected.id !== item.id) return false;
    if (item.group === 'physics' && selected.group === 'physics') {
      if (item.id === 'circuit') return selected.circuitType === item.circuitType;
      if (item.id === 'bfield') return selected.bfieldDir === item.bfieldDir;
      if (item.id === 'stick_figure') return selected.stickPose === item.stickPose;
      if (item.id === 'vehicle') return selected.vehicleType === item.vehicleType;
      if (item.id === 'scenery') return selected.sceneryVariant === item.sceneryVariant;
    }
    return true;
  };

  // Detail panel metadata
  const getDetailMeta = () => {
    if (selected.group === 'shape3d') {
      const opt = SHAPE_3D_OPTIONS.find((o) => o.id === selected.id)!;
      return {
        title: opt.label,
        mode: 'Kéo khung chữ nhật',
        usage: SHAPE3D_DESC[selected.id],
        howTo: 'Nhấn và kéo khung chữ nhật trên bảng Note hoặc PDF để đặt khối. Nét vẽ tự động dùng cỡ Mảnh chuẩn; các cạnh khuất vẽ nét đứt.',
      };
    }
    if (selected.group === 'axis') {
      return selected.id === 'xy'
        ? {
            title: 'Hệ trục tọa độ XY (2D)',
            mode: 'Kéo khung chữ nhật',
            usage: 'Vẽ đồ thị hàm số, quỹ đạo chuyển động ném ngang/xiên, đồ thị x-t, v-t, F-x trong Vật lý & Toán học.',
            howTo: 'Kéo khung chữ nhật để xác định kích thước đồ thị. Chỉnh Min = 0 để ẩn tia âm, Max = 0 để rút gọn tia dương; đơn vị chỉ hiển thị ở đầu trục.',
          }
        : {
            title: 'Hệ trục tọa độ Oxyz (3D)',
            mode: 'Kéo khung chữ nhật',
            usage: 'Minh hoạ bài toán toạ độ trong không gian 3 chiều theo 3 góc nhìn: SGK Oxyz, Isometric 120° hoặc trục Oy hướng lên.',
            howTo: 'Kéo khung chữ nhật để vẽ. Có thể bật/tắt số trên vạch chia và nhập đơn vị riêng cho từng trục X, Y, Z.',
          };
    }
    if (selected.group === 'wave') {
      if (selected.id === 'standing') {
        return {
          title: 'Sóng dừng',
          mode: 'Kéo khung chữ nhật',
          usage: PHYSICS_INFO.standing_wave.usage,
          howTo: PHYSICS_INFO.standing_wave.howTo,
        };
      }
      return {
        title: selected.id === 'sin' ? 'Đường sóng hình Sin' : 'Đường sóng hình Cos',
        mode: 'Kéo khung chữ nhật',
        usage:
          selected.id === 'sin'
            ? 'Vẽ dao động điều hoà bắt đầu từ vị trí cân bằng (x = A·sin(ωt)), đồ thị sóng cơ và dòng điện xoay chiều.'
            : 'Vẽ dao động điều hoà bắt đầu từ biên dương (x = A·cos(ωt)), dùng phổ biến trong SGK Vật lý Việt Nam.',
        howTo: 'Kéo khung chữ nhật để chỉnh bước sóng và biên độ. Cho phép nhập chính xác số chu kỳ/bước sóng từ 0.25 đến 20.',
      };
    }
    if (selected.id === 'circuit') {
      const comp = CIRCUIT_COMPONENTS.find((c) => c.id === (selected.circuitType || activePhysicsConfig.circuitType));
      return {
        title: comp ? comp.label : 'Ký hiệu mạch điện',
        mode: PHYSICS_INFO.circuit.mode,
        usage: PHYSICS_INFO.circuit.usage,
        howTo: PHYSICS_INFO.circuit.howTo,
      };
    }
    if (selected.id === 'bfield') {
      const dir = selected.bfieldDir || activePhysicsConfig.bfieldDir;
      return {
        title: dir === 'in' ? 'Từ trường / Dòng điện đi vào (⊗)' : 'Từ trường / Dòng điện đi ra (⊙)',
        mode: PHYSICS_INFO.bfield.mode,
        usage: PHYSICS_INFO.bfield.usage,
        howTo: PHYSICS_INFO.bfield.howTo,
      };
    }
    if (selected.id === 'stick_figure') {
      const p = STICK_POSES.find((sp) => sp.id === (selected.stickPose || activePhysicsConfig.stickPose));
      return {
        title: p ? `Hình người: ${p.label}` : PHYSICS_INFO.stick_figure.name,
        mode: PHYSICS_INFO.stick_figure.mode,
        usage: PHYSICS_INFO.stick_figure.usage,
        howTo: PHYSICS_INFO.stick_figure.howTo,
      };
    }
    if (selected.id === 'vehicle') {
      const v = VEHICLE_TYPES.find((vt) => vt.id === (selected.vehicleType || activePhysicsConfig.vehicleType));
      return {
        title: v ? v.label : PHYSICS_INFO.vehicle.name,
        mode: PHYSICS_INFO.vehicle.mode,
        usage: PHYSICS_INFO.vehicle.usage,
        howTo: PHYSICS_INFO.vehicle.howTo,
      };
    }
    if (selected.id === 'scenery') {
      const all = [...SCENERY_TREES, ...SCENERY_POLES, ...SCENERY_LAMPS, ...SCENERY_BUILDINGS];
      const sc = all.find((s) => s.id === (selected.sceneryVariant || activePhysicsConfig.sceneryVariant));
      return {
        title: sc ? sc.label : PHYSICS_INFO.scenery.name,
        mode: PHYSICS_INFO.scenery.mode,
        usage: PHYSICS_INFO.scenery.usage,
        howTo: PHYSICS_INFO.scenery.howTo,
      };
    }
    const info = PHYSICS_INFO[selected.id];
    return { title: info.name, mode: info.mode, usage: info.usage, howTo: info.howTo };
  };

  const detailMeta = getDetailMeta();

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setShapesModalOpen(false);
      }}
    >
      <div className="w-[94vw] max-w-5xl h-[84vh] max-h-[720px] bg-white text-slate-800 border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Thư viện Hình thể 3D, Đồ thị, Sóng &amp; Vật lý
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Nét vẽ tự động dùng <strong className="text-blue-600">cỡ Mảnh chuẩn</strong> — hoạt động đồng bộ trên cả Note và PDF.
            </p>
          </div>
          <button
            onClick={() => setShapesModalOpen(false)}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
            title="Đóng (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Column Body */}
        <div className="flex-1 min-h-0 flex">
          {/* Left: Categories */}
          <nav className="w-52 shrink-0 border-r border-slate-200 bg-slate-50/80 p-2.5 space-y-1 overflow-y-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setCategory(cat.id)}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-2.5 transition-colors cursor-pointer ${
                  category === cat.id
                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                    : 'text-slate-600 hover:bg-slate-100 border border-transparent'
                }`}
              >
                <span className="mt-0.5 shrink-0">{cat.icon}</span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{cat.label}</div>
                  <div className="text-[10px] text-slate-500 truncate mt-0.5">{cat.desc}</div>
                </div>
              </button>
            ))}
          </nav>

          {/* Center: Cards Grid */}
          <div className="flex-1 min-w-0 p-4 overflow-y-auto bg-slate-50/60">
            {category === '3d' && (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
                {SHAPE_3D_OPTIONS.map((opt) => {
                  const item: SelectedItem = { group: 'shape3d', id: opt.id };
                  const active = isSelected(item);
                  return (
                    <button
                      key={opt.id}
                      onClick={() => selectItem(item)}
                      onDoubleClick={() => applyItemAndClose(item)}
                      className={`p-3 rounded-xl border text-left flex flex-col gap-2 transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                      }`}
                    >
                      <div className="h-14 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                        <Shape3DPreview type={opt.id} view={activeShape3DView} size={48} />
                      </div>
                      <div>
                        <div className="text-xs font-semibold">{opt.label}</div>
                        <div className="text-[10px] text-slate-500 line-clamp-2 mt-0.5">{SHAPE3D_DESC[opt.id]}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {category === 'axis' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {(['xy', 'xyz'] as AxisMode[]).map((mode) => {
                  const item: SelectedItem = { group: 'axis', id: mode };
                  const active = isSelected(item);
                  return (
                    <button
                      key={mode}
                      onClick={() => selectItem(item)}
                      onDoubleClick={() => applyItemAndClose(item)}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2.5 transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                      }`}
                    >
                      <div className="h-28 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                        <AxisPreview config={{ ...activeAxisConfig, mode }} width={180} height={106} />
                      </div>
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold">
                            {mode === 'xy' ? 'Hệ trục tọa độ XY (2D)' : 'Hệ trục tọa độ Oxyz (3D)'}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700">Kéo khung</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          {mode === 'xy'
                            ? 'Vẽ đồ thị hàm số, chuyển động x–t, v–t với Min/Max, vạch chia mảnh và đơn vị ở đầu trục.'
                            : 'Hỗ trợ 3 kiểu chiếu 3D (SGK Oxyz, Isometric 120°, Oy lên) kèm tuỳ chỉnh từng trục.'}
                        </div>
                      </div>
                    </button>
                  );
                })}
                {(() => {
                  const item: SelectedItem = { group: 'physics', id: 'curve_preset' };
                  const active = isSelected(item);
                  const info = PHYSICS_INFO.curve_preset;
                  return (
                    <button
                      onClick={() => selectItem(item)}
                      onDoubleClick={() => applyItemAndClose(item)}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2.5 transition-all cursor-pointer lg:col-span-2 ${
                        active
                          ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                      }`}
                    >
                      <div className="h-24 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                        <PhysicsPreview config={{ ...activePhysicsConfig, kind: 'curve_preset' }} width={200} height={86} />
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">{info.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700">{info.mode}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">{info.short}</div>
                    </button>
                  );
                })()}
              </div>
            )}

            {category === 'wave' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {(['sin', 'cos'] as const).map((wt) => {
                  const item: SelectedItem = { group: 'wave', id: wt };
                  const active = isSelected(item);
                  return (
                    <button
                      key={wt}
                      onClick={() => selectItem(item)}
                      onDoubleClick={() => applyItemAndClose(item)}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                      }`}
                    >
                      <div className="h-20 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                        <WavePreview type={wt} cycles={waveCycles} width={180} height={68} />
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">
                          {wt === 'sin' ? 'Sóng hình Sin' : 'Sóng hình Cos'}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700">Kéo khung</span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {wt === 'sin'
                          ? 'Xuất phát từ vị trí cân bằng; tuỳ chọn số bước sóng (0.25–20).'
                          : 'Xuất phát từ biên dương (chuẩn SGK dao động điều hoà).'}
                      </p>
                    </button>
                  );
                })}
                {(
                  [
                    'standing_wave',
                    'phasor',
                    'simple_pendulum',
                    'vertical_spring_pendulum',
                    'horizontal_spring_pendulum',
                    'inclined_spring_pendulum',
                    'longitudinal_wave',
                    'interference_2src',
                  ] as const
                ).map((kind) => {
                  const item: SelectedItem =
                    kind === 'standing_wave'
                      ? { group: 'wave', id: 'standing' }
                      : { group: 'physics', id: kind };
                  const active = isSelected(item);
                  const info = PHYSICS_INFO[kind];
                  return (
                    <button
                      key={kind}
                      onClick={() => selectItem(item)}
                      onDoubleClick={() => applyItemAndClose(item)}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                      }`}
                    >
                      <div className="h-24 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                        <PhysicsPreview
                          config={{ ...activePhysicsConfig, kind }}
                          width={kind === 'phasor' || kind === 'simple_pendulum' ? 110 : 180}
                          height={kind === 'phasor' || kind === 'simple_pendulum' ? 92 : 84}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{info.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700 shrink-0">{info.mode}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">{info.short}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {category === 'mech' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {(['dimension', 'angle', 'spring', 'support', 'pulley', 'inclined_plane', 'mass_block', 'parabola', 'lever', 'vessel', 'circular_motion', 'energy_bar'] as PhysicsShapeKind[]).map((kind) => {
                  const item: SelectedItem = { group: 'physics', id: kind };
                  const active = isSelected(item);
                  const info = PHYSICS_INFO[kind];
                  return (
                    <button
                      key={kind}
                      onClick={() => selectItem(item)}
                      onDoubleClick={() => applyItemAndClose(item)}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                      }`}
                    >
                      <div className="h-20 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                        <PhysicsPreview config={{ ...activePhysicsConfig, kind }} width={140} height={74} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{info.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700 shrink-0">{info.mode}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">{info.short}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {category === 'elec' && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-slate-600 mb-2">
                    23 linh kiện mạch điện chuẩn SGK Việt Nam
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                    {CIRCUIT_COMPONENTS.map((comp) => {
                      const item: SelectedItem = { group: 'physics', id: 'circuit', circuitType: comp.id };
                      const active = isSelected(item);
                      return (
                        <button
                          key={comp.id}
                          onClick={() => selectItem(item)}
                          onDoubleClick={() => applyItemAndClose(item)}
                          className={`p-2.5 rounded-xl border text-left flex flex-col gap-1.5 transition-all cursor-pointer ${
                            active
                              ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                              : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                          }`}
                        >
                          <div className="h-12 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                            <PhysicsPreview
                              config={{ ...activePhysicsConfig, kind: 'circuit', circuitType: comp.id, circuitLabelPos: 'none' }}
                              width={110}
                              height={44}
                              showLabels={false}
                            />
                          </div>
                          <div className="text-[11px] font-medium truncate">{comp.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-600 mb-2">
                    Vectơ từ trường / Dòng điện vuông góc mặt phẳng
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['in', 'out'] as const).map((dir) => {
                      const item: SelectedItem = { group: 'physics', id: 'bfield', bfieldDir: dir };
                      const active = isSelected(item);
                      return (
                        <button
                          key={dir}
                          onClick={() => selectItem(item)}
                          onDoubleClick={() => applyItemAndClose(item)}
                          className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                            active
                              ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                              : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                          }`}
                        >
                          <div className="w-14 h-12 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-2xl text-blue-700 shrink-0">
                            {dir === 'in' ? '⊗' : '⊙'}
                          </div>
                          <div>
                            <div className="text-xs font-semibold">
                              {dir === 'in' ? 'Đi vào mặt phẳng' : 'Đi ra mặt phẳng'}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">Đơn lẻ (click) hoặc lưới M×N</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-600 mb-2">
                    Điện trường &amp; Từ trường (Lớp 11 – 12)
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['charge', 'parallel_plates', 'electric_dipole', 'magnet', 'coil_3d', 'straight_wire_b'] as PhysicsShapeKind[]).map((kind) => {
                      const item: SelectedItem = { group: 'physics', id: kind };
                      const active = isSelected(item);
                      const info = PHYSICS_INFO[kind];
                      return (
                        <button
                          key={kind}
                          onClick={() => selectItem(item)}
                          onDoubleClick={() => applyItemAndClose(item)}
                          className={`p-3 rounded-xl border text-left flex flex-col gap-1.5 transition-all cursor-pointer ${
                            active
                              ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                              : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                          }`}
                        >
                          <div className="h-16 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                            <PhysicsPreview config={{ ...activePhysicsConfig, kind }} width={130} height={62} />
                          </div>
                          <div className="text-[11px] font-semibold truncate">{info.name}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {category === 'optics' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {(['lens', 'mirror', 'prism', 'young_slits'] as PhysicsShapeKind[]).map((kind) => {
                  const item: SelectedItem = { group: 'physics', id: kind };
                  const active = isSelected(item);
                  const info = PHYSICS_INFO[kind];
                  return (
                    <button
                      key={kind}
                      onClick={() => selectItem(item)}
                      onDoubleClick={() => applyItemAndClose(item)}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                      }`}
                    >
                      <div className="h-24 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                        <PhysicsPreview config={{ ...activePhysicsConfig, kind }} width={150} height={86} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{info.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700 shrink-0">{info.mode}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">{info.short}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {category === 'thermo_nuc' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {(['piston', 'phase_change', 'radiation', 'nucleus'] as PhysicsShapeKind[]).map((kind) => {
                  const item: SelectedItem = { group: 'physics', id: kind };
                  const active = isSelected(item);
                  const info = PHYSICS_INFO[kind];
                  return (
                    <button
                      key={kind}
                      onClick={() => selectItem(item)}
                      onDoubleClick={() => applyItemAndClose(item)}
                      className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                          : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                      }`}
                    >
                      <div className="h-24 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                        <PhysicsPreview config={{ ...activePhysicsConfig, kind }} width={160} height={86} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{info.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700 shrink-0">{info.mode}</span>
                      </div>
                      <p className="text-[11px] text-slate-500">{info.short}</p>
                    </button>
                  );
                })}
              </div>
            )}
            {category === 'people_vehicles' && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-slate-600 mb-2">
                    Hình người vận động (dạng stick — 14 tư thế)
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    {STICK_POSES.map((pose) => {
                      const item: SelectedItem = { group: 'physics', id: 'stick_figure', stickPose: pose.id };
                      const active = isSelected(item);
                      return (
                        <button
                          key={pose.id}
                          onClick={() => selectItem(item)}
                          onDoubleClick={() => applyItemAndClose(item)}
                          className={`p-2.5 rounded-xl border text-center flex flex-col gap-1.5 transition-all cursor-pointer ${
                            active
                              ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                              : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                          }`}
                        >
                          <div className="h-16 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                            <PhysicsPreview
                              config={{ ...activePhysicsConfig, kind: 'stick_figure', stickPose: pose.id }}
                              width={
                                pose.id === 'cycling' ||
                                pose.id === 'archery' ||
                                pose.id === 'shooting' ||
                                pose.id === 'long_jump' ||
                                pose.id === 'diving'
                                  ? 84
                                  : 62
                              }
                              height={62}
                              showLabels={false}
                            />
                          </div>
                          <div className="text-[11px] font-medium truncate">{pose.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-600 mb-2">
                    Ô tô &amp; Phương tiện cơ giới / Tàu thuyền (9 loại)
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                    {VEHICLE_TYPES.map((vt) => {
                      const item: SelectedItem = { group: 'physics', id: 'vehicle', vehicleType: vt.id };
                      const active = isSelected(item);
                      return (
                        <button
                          key={vt.id}
                          onClick={() => selectItem(item)}
                          onDoubleClick={() => applyItemAndClose(item)}
                          className={`p-2.5 rounded-xl border text-center flex flex-col gap-1.5 transition-all cursor-pointer ${
                            active
                              ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                              : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                          }`}
                        >
                          <div className="h-16 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                            <PhysicsPreview
                              config={{ ...activePhysicsConfig, kind: 'vehicle', vehicleType: vt.id }}
                              width={120}
                              height={62}
                              showLabels={false}
                            />
                          </div>
                          <div className="text-[11px] font-medium truncate">{vt.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
            {category === 'scenery' && (
              <div className="space-y-4">
                {(
                  [
                    { title: 'Cây cối (4 mẫu)', items: SCENERY_TREES },
                    { title: 'Cột điện (4 mẫu)', items: SCENERY_POLES },
                    { title: 'Cột đèn (4 mẫu)', items: SCENERY_LAMPS },
                    { title: 'Nhà cửa (4 mẫu)', items: SCENERY_BUILDINGS },
                  ] as const
                ).map((group) => (
                  <div key={group.title}>
                    <div className="text-xs font-semibold text-slate-600 mb-2">{group.title}</div>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                      {group.items.map((sc) => {
                        const item: SelectedItem = { group: 'physics', id: 'scenery', sceneryVariant: sc.id };
                        const active = isSelected(item);
                        return (
                          <button
                            key={sc.id}
                            onClick={() => selectItem(item)}
                            onDoubleClick={() => applyItemAndClose(item)}
                            className={`p-2.5 rounded-xl border text-center flex flex-col gap-1.5 transition-all cursor-pointer ${
                              active
                                ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30 text-slate-900'
                                : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                            }`}
                          >
                            <div className="h-16 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-blue-700">
                              <PhysicsPreview
                                config={{ ...activePhysicsConfig, kind: 'scenery', sceneryVariant: sc.id }}
                                width={66}
                                height={62}
                                showLabels={false}
                              />
                            </div>
                            <div className="text-[11px] font-medium truncate">{sc.label}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Live Preview + Vietnamese Explanation + Customization */}
          <aside className="w-80 shrink-0 border-l border-slate-200 bg-white flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              {/* Large Live Preview */}
              <div className="h-32 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-blue-700 p-2">
                {selected.group === 'shape3d' && (
                  <Shape3DPreview type={selected.id} view={activeShape3DView} size={104} />
                )}
                {selected.group === 'axis' && (
                  <AxisPreview config={{ ...activeAxisConfig, mode: selected.id }} width={220} height={116} />
                )}
                {selected.group === 'wave' && selected.id !== 'standing' && (
                  <WavePreview type={selected.id} cycles={waveCycles} width={220} height={90} />
                )}
                {selected.group === 'wave' && selected.id === 'standing' && (
                  <PhysicsPreview config={{ ...activePhysicsConfig, kind: 'standing_wave' }} width={220} height={92} />
                )}
                {selected.group === 'physics' && (
                  <PhysicsPreview
                    config={{
                      ...activePhysicsConfig,
                      kind: selected.id,
                      ...(selected.circuitType ? { circuitType: selected.circuitType } : {}),
                      ...(selected.bfieldDir ? { bfieldDir: selected.bfieldDir } : {}),
                      ...(selected.stickPose ? { stickPose: selected.stickPose } : {}),
                      ...(selected.vehicleType ? { vehicleType: selected.vehicleType } : {}),
                      ...(selected.sceneryVariant ? { sceneryVariant: selected.sceneryVariant } : {}),
                    }}
                    width={
                      selected.id === 'phasor' ||
                      selected.id === 'stick_figure' ||
                      selected.id === 'scenery'
                        ? 120
                        : 220
                    }
                    height={108}
                  />
                )}
              </div>

              {/* Title + Interaction Badge */}
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 leading-snug">{detailMeta.title}</h3>
                  <span className="shrink-0 text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                    {detailMeta.mode}
                  </span>
                </div>
              </div>

              {/* Detailed Vietnamese Explanation */}
              <div className="space-y-2 p-2.5 rounded-xl bg-white border border-slate-200 text-[11px] leading-relaxed">
                <div className="flex gap-2">
                  <Info className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-800">Công dụng: </span>
                    <span className="text-slate-600">{detailMeta.usage}</span>
                  </div>
                </div>
                <div className="flex gap-2 pt-1.5 border-t border-slate-200">
                  <MousePointerClick className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-800">Cách vẽ: </span>
                    <span className="text-slate-600">{detailMeta.howTo}</span>
                  </div>
                </div>
              </div>

              {/* Customization Controls */}
              <div className="space-y-2.5 text-xs">
                {selected.group === 'shape3d' && (
                  <div className="space-y-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] font-semibold text-slate-600">Góc nhìn 3D</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SHAPE_3D_VIEWS.map((v) => (
                        <button
                          key={v.id}
                          title={v.desc}
                          onClick={() => setActiveShape3DView(v.id)}
                          className={`p-1.5 rounded-lg flex flex-col items-center gap-1 border transition-colors cursor-pointer ${
                            activeShape3DView === v.id
                              ? 'bg-blue-50 border-blue-500 text-blue-700'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'
                          }`}
                        >
                          <Shape3DPreview type={selected.id} view={v.id} size={34} />
                          <span className="text-[9px] leading-tight text-center">{v.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selected.group === 'axis' && (
                  <div className="space-y-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] font-semibold text-slate-600">Tuỳ biến hệ trục</div>
                    {selected.id === 'xyz' && (
                      <div className="grid grid-cols-3 gap-1">
                        {XYZ_STYLE_OPTIONS.map((st) => (
                          <button
                            key={st.id}
                            title={st.desc}
                            onClick={() => setActiveAxisConfig({ xyzStyle: st.id })}
                            className={`px-1 py-1 rounded text-[10px] font-medium cursor-pointer ${
                              activeAxisConfig.xyzStyle === st.id ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <label className="flex items-center justify-between text-[11px] text-slate-600 cursor-pointer">
                      <span>Hiện số trên vạch chia</span>
                      <input
                        type="checkbox"
                        checked={activeAxisConfig.showTickNumbers}
                        onChange={(e) => setActiveAxisConfig({ showTickNumbers: e.target.checked })}
                        className="accent-blue-500"
                      />
                    </label>
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-[18px_1fr_1fr_1.2fr] gap-1 text-[10px] text-slate-500">
                        <span />
                        <span>Min</span>
                        <span>Max</span>
                        <span>Đơn vị</span>
                      </div>
                      {(selected.id === 'xyz' ? (['X', 'Y', 'Z'] as const) : (['X', 'Y'] as const)).map((axis) => {
                        const minKey = `min${axis}` as 'minX' | 'minY' | 'minZ';
                        const maxKey = `max${axis}` as 'maxX' | 'maxY' | 'maxZ';
                        const unitKey = `unit${axis}` as 'unitX' | 'unitY' | 'unitZ';
                        return (
                          <div key={axis} className="grid grid-cols-[18px_1fr_1fr_1.2fr] gap-1 items-center text-[11px]">
                            <span className="font-semibold text-slate-600">{axis}</span>
                            <input
                              type="number"
                              min={-15}
                              max={0}
                              value={activeAxisConfig[minKey]}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (!Number.isNaN(val)) setActiveAxisConfig({ [minKey]: Math.min(0, Math.max(-15, val)) });
                              }}
                              className="w-full px-1 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none"
                            />
                            <input
                              type="number"
                              min={0}
                              max={15}
                              value={activeAxisConfig[maxKey]}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (!Number.isNaN(val)) setActiveAxisConfig({ [maxKey]: Math.min(15, Math.max(0, val)) });
                              }}
                              className="w-full px-1 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none"
                            />
                            <input
                              type="text"
                              value={activeAxisConfig[unitKey]}
                              onChange={(e) => setActiveAxisConfig({ [unitKey]: e.target.value })}
                              placeholder="cm, s..."
                              className="w-full px-1 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {selected.group === 'wave' && selected.id !== 'standing' && (
                  <div className="space-y-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-600 font-semibold">Số bước sóng</span>
                      <input
                        type="number"
                        min={0.25}
                        max={20}
                        step={0.5}
                        value={waveCycles}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          if (!Number.isNaN(val)) setWaveCycles(val);
                        }}
                        className="w-16 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none"
                      />
                    </div>
                    <div className="flex gap-1">
                      {[1, 1.5, 2, 3, 4].map((p) => (
                        <button
                          key={p}
                          onClick={() => setWaveCycles(p)}
                          className={`flex-1 py-1 rounded text-[11px] cursor-pointer ${
                            waveCycles === p ? 'bg-blue-600 text-white font-medium' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selected.group === 'wave' && selected.id === 'standing' && (
                  <div className="space-y-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        onClick={() => setActivePhysicsConfig({ standingEnds: 'fixed_fixed' })}
                        className={`py-1 rounded cursor-pointer ${activePhysicsConfig.standingEnds === 'fixed_fixed' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}
                      >
                        Nút – Nút
                      </button>
                      <button
                        onClick={() => setActivePhysicsConfig({ standingEnds: 'fixed_free' })}
                        className={`py-1 rounded cursor-pointer ${activePhysicsConfig.standingEnds === 'fixed_free' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}
                      >
                        Nút – Bụng
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Số bó sóng (k)</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={activePhysicsConfig.standingLoops}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10);
                          if (!Number.isNaN(v)) setActivePhysicsConfig({ standingLoops: Math.min(10, Math.max(1, v)) });
                        }}
                        className="w-14 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none"
                      />
                    </div>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((k) => (
                        <button
                          key={k}
                          onClick={() => setActivePhysicsConfig({ standingLoops: k })}
                          className={`flex-1 py-0.5 rounded cursor-pointer ${activePhysicsConfig.standingLoops === k ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={activePhysicsConfig.standingAxis} onChange={(e) => setActivePhysicsConfig({ standingAxis: e.target.checked })} className="accent-blue-500" />
                        <span>Trục cân bằng</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={activePhysicsConfig.standingNodes} onChange={(e) => setActivePhysicsConfig({ standingNodes: e.target.checked })} className="accent-blue-500" />
                        <span>Chấm nút</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {([{ id: 'dashed', label: 'Đứt' }, { id: 'faded', label: 'Mờ' }, { id: 'solid', label: 'Liền' }] as const).map((st) => (
                        <button
                          key={st.id}
                          onClick={() => setActivePhysicsConfig({ standingSecondary: st.id })}
                          className={`py-1 rounded cursor-pointer ${activePhysicsConfig.standingSecondary === st.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selected.group === 'physics' && (
                  <div className="space-y-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
                    <div className="text-[11px] font-semibold text-slate-600">Tuỳ biến</div>

                    {selected.id === 'angle' && (
                      <>
                        <div className="grid grid-cols-4 gap-1">
                          {([{ id: 'arc1', label: '1 vạch' }, { id: 'arc2', label: '2 vạch' }, { id: 'arrow', label: 'Mũi tên' }, { id: 'right', label: '∟ 90°' }] as const).map((opt) => (
                            <button
                              key={opt.id}
                              onClick={() => setActivePhysicsConfig({ angleStyle: opt.id })}
                              className={`py-1 rounded text-[10px] cursor-pointer ${activePhysicsConfig.angleStyle === opt.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-1 items-center">
                          {ANGLE_LABEL_PRESETS.map((lbl) => (
                            <button
                              key={lbl || 'none'}
                              onClick={() => setActivePhysicsConfig({ angleLabel: lbl })}
                              className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${activePhysicsConfig.angleLabel === lbl ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}
                            >
                              {lbl || 'Ẩn'}
                            </button>
                          ))}
                          <input
                            type="text"
                            maxLength={6}
                            value={activePhysicsConfig.angleLabel}
                            onChange={(e) => setActivePhysicsConfig({ angleLabel: e.target.value })}
                            placeholder="Khác"
                            className="w-12 px-1 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-[10px] text-center outline-none"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(['sm', 'md', 'lg'] as const).map((sz) => (
                            <button
                              key={sz}
                              onClick={() => setActivePhysicsConfig({ angleRadius: sz })}
                              className={`py-0.5 rounded text-[10px] cursor-pointer ${activePhysicsConfig.angleRadius === sz ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}
                            >
                              R {sz === 'sm' ? 'nhỏ' : sz === 'md' ? 'vừa' : 'lớn'}
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {selected.id === 'spring' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ springStyle: 'zigzag' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.springStyle === 'zigzag' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Ziczac SGK</button>
                          <button onClick={() => setActivePhysicsConfig({ springStyle: 'helix' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.springStyle === 'helix' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Xoắn ốc 3D</button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Số vòng (4–16)</span>
                          <input
                            type="number"
                            min={4}
                            max={16}
                            value={activePhysicsConfig.springTurns}
                            onChange={(e) => {
                              const v = parseInt(e.target.value, 10);
                              if (!Number.isNaN(v)) setActivePhysicsConfig({ springTurns: Math.min(16, Math.max(4, v)) });
                            }}
                            className="w-14 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(['sm', 'md', 'lg'] as const).map((sz) => (
                            <button key={sz} onClick={() => setActivePhysicsConfig({ springWidth: sz })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.springWidth === sz ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {sz === 'sm' ? 'Hẹp' : sz === 'md' ? 'Vừa' : 'Rộng'}
                            </button>
                          ))}
                        </div>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span>2 đoạn móc thẳng ở đầu</span>
                          <input type="checkbox" checked={activePhysicsConfig.springHooks} onChange={(e) => setActivePhysicsConfig({ springHooks: e.target.checked })} className="accent-blue-500" />
                        </label>
                      </>
                    )}

                    {selected.id === 'support' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ supportFlip: !activePhysicsConfig.supportFlip })} className="py-1 rounded bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer">⇄ Đảo mặt gạch</button>
                          <button onClick={() => setActivePhysicsConfig({ supportAngle: activePhysicsConfig.supportAngle === 45 ? -45 : 45 })} className="py-1 rounded bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer">Góc {activePhysicsConfig.supportAngle}°</button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(['sparse', 'normal', 'dense'] as const).map((d) => (
                            <button key={d} onClick={() => setActivePhysicsConfig({ supportDensity: d })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.supportDensity === d ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {d === 'sparse' ? 'Thưa' : d === 'normal' ? 'Vừa' : 'Dày'}
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {selected.id === 'pulley' && (
                      <>
                        <div className="grid grid-cols-3 gap-1">
                          {([{ id: 'fixed', label: 'Cố định' }, { id: 'movable', label: 'Động' }, { id: 'wheel', label: 'Bánh xe' }] as const).map((pt) => (
                            <button key={pt.id} onClick={() => setActivePhysicsConfig({ pulleyType: pt.id })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.pulleyType === pt.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {pt.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input type="checkbox" checked={activePhysicsConfig.pulleyRopes} onChange={(e) => setActivePhysicsConfig({ pulleyRopes: e.target.checked })} className="accent-blue-500" />
                            <span>Hiện 2 dây thả</span>
                          </label>
                          {activePhysicsConfig.pulleyType === 'fixed' && (
                            <button onClick={() => setActivePhysicsConfig({ pulleyMount: activePhysicsConfig.pulleyMount === 'ceiling' ? 'hook' : 'ceiling' })} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                              {activePhysicsConfig.pulleyMount === 'ceiling' ? 'Trần gạch' : 'Móc đơn'}
                            </button>
                          )}
                        </div>
                      </>
                    )}

                    {selected.id === 'inclined_plane' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ inclineDir: 'right' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.inclineDir === 'right' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Dốc phải ◣</button>
                          <button onClick={() => setActivePhysicsConfig({ inclineDir: 'left' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.inclineDir === 'left' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Dốc trái ◢</button>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.inclineAngle} onChange={(e) => setActivePhysicsConfig({ inclineAngle: e.target.checked })} className="accent-blue-500" /><span>Góc α</span></label>
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.inclineRightAngle} onChange={(e) => setActivePhysicsConfig({ inclineRightAngle: e.target.checked })} className="accent-blue-500" /><span>Góc vuông ∟</span></label>
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.inclineHatch} onChange={(e) => setActivePhysicsConfig({ inclineHatch: e.target.checked })} className="accent-blue-500" /><span>Gạch chéo đáy</span></label>
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.inclineBlock} onChange={(e) => setActivePhysicsConfig({ inclineBlock: e.target.checked })} className="accent-blue-500" /><span>Khối vật</span></label>
                        </div>
                      </>
                    )}

                    {selected.id === 'circuit' && (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {((selected.circuitType || activePhysicsConfig.circuitType) === 'resistor' || (selected.circuitType || activePhysicsConfig.circuitType) === 'rheostat') && (
                            <button onClick={() => setActivePhysicsConfig({ resistorStd: activePhysicsConfig.resistorStd === 'iec' ? 'ieee' : 'iec' })} className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                              Chuẩn: {activePhysicsConfig.resistorStd === 'iec' ? 'SGK (Hộp)' : 'IEEE (Ziczac)'}
                            </button>
                          )}
                          {(selected.circuitType || activePhysicsConfig.circuitType) === 'switch' && (
                            <button onClick={() => setActivePhysicsConfig({ switchClosed: !activePhysicsConfig.switchClosed })} className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                              Trạng thái: {activePhysicsConfig.switchClosed ? 'Đóng' : 'Mở'}
                            </button>
                          )}
                          {(selected.circuitType || activePhysicsConfig.circuitType) === 'switch_2way' && (
                            <button onClick={() => setActivePhysicsConfig({ switchClosed: !activePhysicsConfig.switchClosed })} className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                              Chốt gạt: {activePhysicsConfig.switchClosed ? 'Chốt 2' : 'Chốt 1'}
                            </button>
                          )}
                          {(selected.circuitType || activePhysicsConfig.circuitType) === 'dc_source' && (
                            <button onClick={() => setActivePhysicsConfig({ dcCells: activePhysicsConfig.dcCells === 1 ? 2 : 1 })} className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                              {activePhysicsConfig.dcCells === 1 ? '1 pin' : 'Bộ 2 pin'}
                            </button>
                          )}
                          {(selected.circuitType || activePhysicsConfig.circuitType) === 'inductor' && (
                            <button onClick={() => setActivePhysicsConfig({ inductorCore: !activePhysicsConfig.inductorCore })} className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                              {activePhysicsConfig.inductorCore ? 'Có lõi sắt từ' : 'Không lõi sắt'}
                            </button>
                          )}
                          {(selected.circuitType || activePhysicsConfig.circuitType) === 'diode' && (
                            <button onClick={() => setActivePhysicsConfig({ diodeLed: !activePhysicsConfig.diodeLed })} className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                              {activePhysicsConfig.diodeLed ? 'Đi-ốt LED' : 'Đi-ốt thường'}
                            </button>
                          )}
                          <button onClick={() => setActivePhysicsConfig({ circuitFlip: !activePhysicsConfig.circuitFlip })} className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                            ⇄ Đảo cực
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(['top', 'bottom', 'none'] as const).map((pos) => (
                            <button key={pos} onClick={() => setActivePhysicsConfig({ circuitLabelPos: pos })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.circuitLabelPos === pos ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              Nhãn: {pos === 'top' ? 'Trên' : pos === 'bottom' ? 'Dưới' : 'Ẩn'}
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {selected.id === 'bfield' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ bfieldMode: 'single' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.bfieldMode === 'single' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Đơn lẻ (Click)</button>
                          <button onClick={() => setActivePhysicsConfig({ bfieldMode: 'grid' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.bfieldMode === 'grid' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Lưới M×N (Khung)</button>
                        </div>
                        {activePhysicsConfig.bfieldMode === 'grid' && (
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-1">
                              <span>Hàng</span>
                              <input type="number" min={1} max={8} value={activePhysicsConfig.bfieldRows} onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v)) setActivePhysicsConfig({ bfieldRows: Math.min(8, Math.max(1, v)) }); }} className="w-10 px-1 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-center outline-none" />
                            </label>
                            <label className="flex items-center gap-1">
                              <span>Cột</span>
                              <input type="number" min={1} max={8} value={activePhysicsConfig.bfieldCols} onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v)) setActivePhysicsConfig({ bfieldCols: Math.min(8, Math.max(1, v)) }); }} className="w-10 px-1 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-center outline-none" />
                            </label>
                            <label className="flex items-center gap-1 cursor-pointer">
                              <input type="checkbox" checked={activePhysicsConfig.bfieldBorder} onChange={(e) => setActivePhysicsConfig({ bfieldBorder: e.target.checked })} className="accent-blue-500" />
                              <span>Viền</span>
                            </label>
                          </div>
                        )}
                      </>
                    )}

                    {selected.id === 'lens' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ lensType: 'converging' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.lensType === 'converging' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Hội tụ</button>
                          <button onClick={() => setActivePhysicsConfig({ lensType: 'diverging' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.lensType === 'diverging' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Phân kỳ</button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(['none', 'f', '2f'] as const).map((fc) => (
                            <button key={fc} onClick={() => setActivePhysicsConfig({ lensFoci: fc })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.lensFoci === fc ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {fc === 'none' ? 'Ẩn F' : fc === 'f' ? "F, F'" : "2F, 2F'"}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.lensAxis} onChange={(e) => setActivePhysicsConfig({ lensAxis: e.target.checked })} className="accent-blue-500" /><span>Trục chính</span></label>
                          <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.lensLabels} onChange={(e) => setActivePhysicsConfig({ lensLabels: e.target.checked })} className="accent-blue-500" /><span>Nhãn O,F</span></label>
                          <button onClick={() => setActivePhysicsConfig({ lensFocalRatio: activePhysicsConfig.lensFocalRatio === 'sm' ? 'md' : activePhysicsConfig.lensFocalRatio === 'md' ? 'lg' : 'sm' })} className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                            f: {activePhysicsConfig.lensFocalRatio === 'sm' ? 'ngắn' : activePhysicsConfig.lensFocalRatio === 'md' ? 'vừa' : 'dài'}
                          </button>
                        </div>
                      </>
                    )}

                    {selected.id === 'mirror' && (
                      <>
                        <div className="grid grid-cols-3 gap-1">
                          {([{ id: 'plane', label: 'Phẳng' }, { id: 'concave', label: 'Cầu lõm' }, { id: 'convex', label: 'Cầu lồi' }] as const).map((mt) => (
                            <button key={mt.id} onClick={() => setActivePhysicsConfig({ mirrorType: mt.id })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.mirrorType === mt.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {mt.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <button onClick={() => setActivePhysicsConfig({ mirrorFlip: !activePhysicsConfig.mirrorFlip })} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">⇄ Đảo mặt</button>
                          {activePhysicsConfig.mirrorType !== 'plane' && (
                            <div className="flex items-center gap-1">
                              {(['low', 'med', 'high'] as const).map((cv) => (
                                <button key={cv} onClick={() => setActivePhysicsConfig({ mirrorCurve: cv })} className={`px-1.5 py-0.5 rounded cursor-pointer ${activePhysicsConfig.mirrorCurve === cv ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                                  {cv === 'low' ? 'Ít' : cv === 'med' ? 'Vừa' : 'Cong'}
                                </button>
                              ))}
                              <label className="flex items-center gap-1 cursor-pointer ml-1">
                                <input type="checkbox" checked={activePhysicsConfig.mirrorAxis} onChange={(e) => setActivePhysicsConfig({ mirrorAxis: e.target.checked })} className="accent-blue-500" />
                                <span>C,F</span>
                              </label>
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {selected.id === 'prism' && (
                      <>
                        <div className="grid grid-cols-3 gap-1">
                          {([{ id: 'equilateral', label: 'Đều 60°' }, { id: 'right_iso', label: 'Vuông cân' }, { id: 'free', label: 'Tự do' }] as const).map((ps) => (
                            <button key={ps.id} onClick={() => setActivePhysicsConfig({ prismShape: ps.id })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.prismShape === ps.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {ps.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.prismAngleA} onChange={(e) => setActivePhysicsConfig({ prismAngleA: e.target.checked })} className="accent-blue-500" /><span>Góc chiết quang A</span></label>
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.prismNormals} onChange={(e) => setActivePhysicsConfig({ prismNormals: e.target.checked })} className="accent-blue-500" /><span>Pháp tuyến</span></label>
                        </div>
                      </>
                    )}

                    {selected.id === 'phasor' && (
                      <>
                        <div className="grid grid-cols-3 gap-1">
                          {(['ox', 'oxy', 'none'] as const).map((ax) => (
                            <button key={ax} onClick={() => setActivePhysicsConfig({ phasorAxes: ax })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.phasorAxes === ax ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {ax === 'ox' ? 'Trục Ox' : ax === 'oxy' ? 'Ox, Oy' : 'Ẩn trục'}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Ký hiệu biên:</span>
                          <div className="flex gap-1">
                            {(['A', 'U0', 'I0', 'x'] as const).map((sym) => (
                              <button key={sym} onClick={() => setActivePhysicsConfig({ phasorAmpSymbol: sym })} className={`px-1.5 py-0.5 rounded cursor-pointer ${activePhysicsConfig.phasorAmpSymbol === sym ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                                {sym === 'U0' ? 'U₀' : sym === 'I0' ? 'I₀' : sym}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {([0, 1, 2] as const).map((cnt) => (
                            <button key={cnt} onClick={() => setActivePhysicsConfig({ phasorVectorCount: cnt })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.phasorVectorCount === cnt ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {cnt} vectơ
                            </button>
                          ))}
                        </div>
                        {activePhysicsConfig.phasorVectorCount >= 1 && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-500">Góc pha φ₁ (°)</span>
                              <input type="number" value={activePhysicsConfig.phasorAngle1} onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v)) setActivePhysicsConfig({ phasorAngle1: v }); }} className="w-16 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none" />
                            </div>
                            <div className="flex flex-wrap gap-0.5">
                              {PHASOR_ANGLE_PRESETS.map((deg) => (
                                <button key={deg} onClick={() => setActivePhysicsConfig({ phasorAngle1: deg })} className={`px-1.5 py-0.5 rounded text-[9px] cursor-pointer ${activePhysicsConfig.phasorAngle1 === deg ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                                  {deg}°
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        {activePhysicsConfig.phasorVectorCount === 2 && (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Góc pha φ₂ (°)</span>
                            <input type="number" value={activePhysicsConfig.phasorAngle2} onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v)) setActivePhysicsConfig({ phasorAngle2: v }); }} className="w-16 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none" />
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-1 text-[10px]">
                          <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.phasorShowLabels} onChange={(e) => setActivePhysicsConfig({ phasorShowLabels: e.target.checked })} className="accent-blue-500" /><span>Nhãn ±A</span></label>
                          <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.phasorSpecialMarks} onChange={(e) => setActivePhysicsConfig({ phasorSpecialMarks: e.target.checked })} className="accent-blue-500" /><span>Vạch đặc biệt</span></label>
                          <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.phasorProjections} onChange={(e) => setActivePhysicsConfig({ phasorProjections: e.target.checked })} className="accent-blue-500" /><span>Đường gióng</span></label>
                          <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.phasorOmega} onChange={(e) => setActivePhysicsConfig({ phasorOmega: e.target.checked })} className="accent-blue-500" /><span>Chiều quay ω</span></label>
                        </div>
                      </>
                    )}

                    {selected.id === 'simple_pendulum' && (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Góc lệch α (°)</span>
                          <input
                            type="number"
                            min={-65}
                            max={65}
                            value={activePhysicsConfig.pendulumAngle}
                            onChange={(e) => {
                              const v = parseInt(e.target.value, 10);
                              if (!Number.isNaN(v)) setActivePhysicsConfig({ pendulumAngle: Math.max(-65, Math.min(65, v)) });
                            }}
                            className="w-16 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none"
                          />
                        </div>
                        <div className="flex gap-1">
                          {[-40, -25, 0, 28, 45].map((deg) => (
                            <button
                              key={deg}
                              onClick={() => setActivePhysicsConfig({ pendulumAngle: deg })}
                              className={`flex-1 py-0.5 rounded text-[10px] cursor-pointer ${
                                activePhysicsConfig.pendulumAngle === deg ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'
                              }`}
                            >
                              {deg}°
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-1 text-[10px]">
                          <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.pendulumArc} onChange={(e) => setActivePhysicsConfig({ pendulumArc: e.target.checked })} className="accent-blue-500" /><span>Cung quỹ đạo</span></label>
                          <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.pendulumShowAlpha} onChange={(e) => setActivePhysicsConfig({ pendulumShowAlpha: e.target.checked })} className="accent-blue-500" /><span>Ký hiệu góc α</span></label>
                          <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.pendulumShowHeight} onChange={(e) => setActivePhysicsConfig({ pendulumShowHeight: e.target.checked })} className="accent-blue-500" /><span>Độ cao h</span></label>
                          <label className="flex items-center gap-1 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.pendulumPeg} onChange={(e) => setActivePhysicsConfig({ pendulumPeg: e.target.checked })} className="accent-blue-500" /><span>Đinh chắn I</span></label>
                        </div>
                      </>
                    )}

                    {selected.id === 'vertical_spring_pendulum' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ vSpringMode: 'single' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.vSpringMode === 'single' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>1 hình đơn</button>
                          <button onClick={() => setActivePhysicsConfig({ vSpringMode: 'three_states' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.vSpringMode === 'three_states' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>3 trạng thái (l₀, O, x)</button>
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ vSpringMass: 'box' })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.vSpringMass === 'box' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Vật hộp</button>
                          <button onClick={() => setActivePhysicsConfig({ vSpringMass: 'ball' })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.vSpringMass === 'ball' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Quả cầu</button>
                        </div>
                        {activePhysicsConfig.vSpringMode === 'single' && (
                          <label className="flex items-center justify-between cursor-pointer">
                            <span>Hiện trục Ox bên cạnh</span>
                            <input type="checkbox" checked={activePhysicsConfig.vSpringAxis} onChange={(e) => setActivePhysicsConfig({ vSpringAxis: e.target.checked })} className="accent-blue-500" />
                          </label>
                        )}
                      </>
                    )}

                    {selected.id === 'horizontal_spring_pendulum' && (
                      <>
                        <div className="grid grid-cols-3 gap-1">
                          {([{ id: 'left', label: 'Nén (-A)' }, { id: 'center', label: 'CB (O)' }, { id: 'right', label: 'Dãn (+A)' }] as const).map((p) => (
                            <button
                              key={p.id}
                              onClick={() => setActivePhysicsConfig({ hSpringPos: p.id })}
                              className={`py-1 rounded text-[10px] cursor-pointer ${activePhysicsConfig.hSpringPos === p.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span>Hiện trục Ox (-A, O, +A)</span>
                          <input type="checkbox" checked={activePhysicsConfig.hSpringAxis} onChange={(e) => setActivePhysicsConfig({ hSpringAxis: e.target.checked })} className="accent-blue-500" />
                        </label>
                      </>
                    )}

                    {selected.id === 'inclined_spring_pendulum' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ iSpringDir: 'right' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.iSpringDir === 'right' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Dốc phải ◣</button>
                          <button onClick={() => setActivePhysicsConfig({ iSpringDir: 'left' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.iSpringDir === 'left' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Dốc trái ◢</button>
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ iSpringAnchor: 'top' })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.iSpringAnchor === 'top' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Chốt ở đỉnh dốc</button>
                          <button onClick={() => setActivePhysicsConfig({ iSpringAnchor: 'bottom' })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.iSpringAnchor === 'bottom' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Chốt ở chân dốc</button>
                        </div>
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.iSpringAngle} onChange={(e) => setActivePhysicsConfig({ iSpringAngle: e.target.checked })} className="accent-blue-500" /><span>Góc α</span></label>
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.iSpringHatch} onChange={(e) => setActivePhysicsConfig({ iSpringHatch: e.target.checked })} className="accent-blue-500" /><span>Gạch chéo đáy</span></label>
                        </div>
                      </>
                    )}

                    {selected.id === 'dimension' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Nhãn kích thước</span>
                        <input
                          type="text"
                          maxLength={6}
                          value={activePhysicsConfig.dimLabel}
                          onChange={(e) => setActivePhysicsConfig({ dimLabel: e.target.value })}
                          placeholder="d, l, h..."
                          className="w-20 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-center outline-none"
                        />
                      </div>
                    )}

                    {selected.id === 'mass_block' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ massStyle: 'block' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.massStyle === 'block' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Khối hộp</button>
                          <button onClick={() => setActivePhysicsConfig({ massStyle: 'cart' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.massStyle === 'cart' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Xe lăn</button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.massCenterDot} onChange={(e) => setActivePhysicsConfig({ massCenterDot: e.target.checked })} className="accent-blue-500" /><span>Trọng tâm</span></label>
                          <input type="text" maxLength={4} value={activePhysicsConfig.massLabel} onChange={(e) => setActivePhysicsConfig({ massLabel: e.target.value })} placeholder="m" className="w-14 px-1 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-center outline-none" />
                        </div>
                      </>
                    )}

                    {selected.id === 'parabola' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ parabolaType: 'horizontal' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.parabolaType === 'horizontal' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Ném ngang</button>
                          <button onClick={() => setActivePhysicsConfig({ parabolaType: 'oblique' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.parabolaType === 'oblique' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Ném xiên</button>
                        </div>
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.parabolaV0} onChange={(e) => setActivePhysicsConfig({ parabolaV0: e.target.checked })} className="accent-blue-500" /><span>Vectơ v₀</span></label>
                          <button onClick={() => setActivePhysicsConfig({ parabolaFlip: !activePhysicsConfig.parabolaFlip })} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">⇄ Lật hướng</button>
                        </div>
                      </>
                    )}

                    {selected.id === 'lever' && (
                      <>
                        <div className="grid grid-cols-3 gap-1">
                          {([{ id: 'left', label: 'Trái' }, { id: 'center', label: 'Giữa' }, { id: 'right', label: 'Phải' }] as const).map((f) => (
                            <button key={f.id} onClick={() => setActivePhysicsConfig({ leverFulcrum: f.id })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.leverFulcrum === f.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              Tựa {f.label}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {([-15, 0, 15] as const).map((deg) => (
                            <button key={deg} onClick={() => setActivePhysicsConfig({ leverTilt: deg })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.leverTilt === deg ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {deg}°
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {selected.id === 'vessel' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ vesselType: 'beaker' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.vesselType === 'beaker' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Bình trụ</button>
                          <button onClick={() => setActivePhysicsConfig({ vesselType: 'u_tube' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.vesselType === 'u_tube' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Ống chữ U</button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {([{ id: 'low', label: 'Thấp' }, { id: 'mid', label: 'Vừa' }, { id: 'high', label: 'Cao' }] as const).map((lv) => (
                            <button key={lv.id} onClick={() => setActivePhysicsConfig({ vesselLevel: lv.id })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.vesselLevel === lv.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {lv.label}
                            </button>
                          ))}
                        </div>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span>Hiện ký hiệu độ sâu h / Δh</span>
                          <input type="checkbox" checked={activePhysicsConfig.vesselDepth} onChange={(e) => setActivePhysicsConfig({ vesselDepth: e.target.checked })} className="accent-blue-500" />
                        </label>
                      </>
                    )}

                    {selected.id === 'charge' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ chargeSign: 'pos' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.chargeSign === 'pos' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Dương (+)</button>
                          <button onClick={() => setActivePhysicsConfig({ chargeSign: 'neg' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.chargeSign === 'neg' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Âm (−)</button>
                        </div>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span>Hiện 8 tia đường sức</span>
                          <input type="checkbox" checked={activePhysicsConfig.chargeRays} onChange={(e) => setActivePhysicsConfig({ chargeRays: e.target.checked })} className="accent-blue-500" />
                        </label>
                      </>
                    )}

                    {selected.id === 'parallel_plates' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ platesOrient: 'vertical' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.platesOrient === 'vertical' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Bản đứng</button>
                          <button onClick={() => setActivePhysicsConfig({ platesOrient: 'horizontal' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.platesOrient === 'horizontal' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Bản ngang</button>
                        </div>
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.platesField} onChange={(e) => setActivePhysicsConfig({ platesField: e.target.checked })} className="accent-blue-500" /><span>Đường sức E</span></label>
                          <button onClick={() => setActivePhysicsConfig({ platesFlip: !activePhysicsConfig.platesFlip })} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">⇄ Đảo cực</button>
                        </div>
                      </>
                    )}

                    {selected.id === 'longitudinal_wave' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Số chu kỳ nén/dãn</span>
                        <input type="number" min={2} max={6} value={activePhysicsConfig.longWaveZones} onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v)) setActivePhysicsConfig({ longWaveZones: Math.max(2, Math.min(6, v)) }); }} className="w-14 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none" />
                      </div>
                    )}

                    {selected.id === 'interference_2src' && (
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1">
                          <span className="text-slate-500">Số vòng</span>
                          <input type="number" min={3} max={7} value={activePhysicsConfig.interfRings} onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v)) setActivePhysicsConfig({ interfRings: Math.max(3, Math.min(7, v)) }); }} className="w-12 px-1 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-center outline-none" />
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.interfLabels} onChange={(e) => setActivePhysicsConfig({ interfLabels: e.target.checked })} className="accent-blue-500" /><span>Nhãn S₁, S₂</span></label>
                      </div>
                    )}

                    {selected.id === 'young_slits' && (
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.youngAxis} onChange={(e) => setActivePhysicsConfig({ youngAxis: e.target.checked })} className="accent-blue-500" /><span>Trục giữa</span></label>
                        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.youngLabels} onChange={(e) => setActivePhysicsConfig({ youngLabels: e.target.checked })} className="accent-blue-500" /><span>Nhãn D, O, S₁, S₂</span></label>
                      </div>
                    )}

                    {selected.id === 'piston' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ pistonOrient: 'horizontal' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.pistonOrient === 'horizontal' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Nằm ngang</button>
                          <button onClick={() => setActivePhysicsConfig({ pistonOrient: 'vertical' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.pistonOrient === 'vertical' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Thẳng đứng</button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {([{ id: 'low', label: 'Nén' }, { id: 'mid', label: 'Vừa' }, { id: 'high', label: 'Dãn' }] as const).map((lv) => (
                            <button key={lv.id} onClick={() => setActivePhysicsConfig({ pistonPos: lv.id })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.pistonPos === lv.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {lv.label}
                            </button>
                          ))}
                        </div>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span>Hiện phân tử khí</span>
                          <input type="checkbox" checked={activePhysicsConfig.pistonGas} onChange={(e) => setActivePhysicsConfig({ pistonGas: e.target.checked })} className="accent-blue-500" />
                        </label>
                      </>
                    )}

                    {selected.id === 'magnet' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ magnetType: 'bar' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.magnetType === 'bar' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Nam châm thẳng</button>
                          <button onClick={() => setActivePhysicsConfig({ magnetType: 'horseshoe' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.magnetType === 'horseshoe' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Chữ U</button>
                        </div>
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.magnetField} onChange={(e) => setActivePhysicsConfig({ magnetField: e.target.checked })} className="accent-blue-500" /><span>Đường sức</span></label>
                          <button onClick={() => setActivePhysicsConfig({ magnetFlip: !activePhysicsConfig.magnetFlip })} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">⇄ Đảo N↔S</button>
                        </div>
                      </>
                    )}

                    {selected.id === 'coil_3d' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ coilType: 'solenoid' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.coilType === 'solenoid' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Ống dây Solenoid</button>
                          <button onClick={() => setActivePhysicsConfig({ coilType: 'loop' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.coilType === 'loop' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Vòng dây đơn</button>
                        </div>
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.coilCurrent} onChange={(e) => setActivePhysicsConfig({ coilCurrent: e.target.checked })} className="accent-blue-500" /><span>Chiều dòng I</span></label>
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.coilField} onChange={(e) => setActivePhysicsConfig({ coilField: e.target.checked })} className="accent-blue-500" /><span>Đường sức B</span></label>
                        </div>
                      </>
                    )}

                    {selected.id === 'curve_preset' && (
                      <>
                        <div className="grid grid-cols-3 gap-1">
                          {([{ id: 'hyperbola', label: 'p–V' }, { id: 'exp_decay', label: 'Phóng xạ' }, { id: 'resonance', label: 'Cộng hưởng' }] as const).map((cv) => (
                            <button key={cv.id} onClick={() => setActivePhysicsConfig({ curveType: cv.id })} className={`py-1 rounded text-[10px] cursor-pointer ${activePhysicsConfig.curveType === cv.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {cv.label}
                            </button>
                          ))}
                        </div>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span>Hiện đường gióng / mốc</span>
                          <input type="checkbox" checked={activePhysicsConfig.curveAsymptotes} onChange={(e) => setActivePhysicsConfig({ curveAsymptotes: e.target.checked })} className="accent-blue-500" />
                        </label>
                      </>
                    )}

                    {selected.id === 'radiation' && (
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.radFieldBox} onChange={(e) => setActivePhysicsConfig({ radFieldBox: e.target.checked })} className="accent-blue-500" /><span>Vùng trường</span></label>
                        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.radLabels} onChange={(e) => setActivePhysicsConfig({ radLabels: e.target.checked })} className="accent-blue-500" /><span>Nhãn α, β⁻, γ</span></label>
                      </div>
                    )}

                    {selected.id === 'circular_motion' && (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Góc vật (°)</span>
                          <input type="number" min={-180} max={180} value={activePhysicsConfig.circAngle} onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v)) setActivePhysicsConfig({ circAngle: v }); }} className="w-16 px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-right outline-none" />
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ circClockwise: false })} className={`py-0.5 rounded cursor-pointer ${!activePhysicsConfig.circClockwise ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Ngược KĐH</button>
                          <button onClick={() => setActivePhysicsConfig({ circClockwise: true })} className={`py-0.5 rounded cursor-pointer ${activePhysicsConfig.circClockwise ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Cùng KĐH</button>
                        </div>
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.circShowRadius} onChange={(e) => setActivePhysicsConfig({ circShowRadius: e.target.checked })} className="accent-blue-500" /><span>Bán kính R</span></label>
                          <button onClick={() => setActivePhysicsConfig({ circCenterLabel: activePhysicsConfig.circCenterLabel === 'aht' ? 'Fht' : 'aht' })} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                            Nhãn: {activePhysicsConfig.circCenterLabel === 'aht' ? 'aht' : 'Fht'}
                          </button>
                        </div>
                      </>
                    )}

                    {selected.id === 'energy_bar' && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Động năng Wđ (%)</span>
                          <span className="font-semibold text-blue-700">{activePhysicsConfig.energyKeRatio}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={activePhysicsConfig.energyKeRatio}
                          onChange={(e) => setActivePhysicsConfig({ energyKeRatio: Number(e.target.value) })}
                          className="w-full accent-blue-500 cursor-pointer"
                        />
                        <div className="text-[10px] text-slate-500 flex justify-between">
                          <span>Wt = {100 - activePhysicsConfig.energyKeRatio}%</span>
                          <span>W = 100%</span>
                        </div>
                      </div>
                    )}

                    {selected.id === 'electric_dipole' && (
                      <>
                        <div className="grid grid-cols-2 gap-1">
                          <button onClick={() => setActivePhysicsConfig({ dipoleMode: 'opposite' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.dipoleMode === 'opposite' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Trái dấu (+ / −)</button>
                          <button onClick={() => setActivePhysicsConfig({ dipoleMode: 'same' })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.dipoleMode === 'same' ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>Cùng dấu (+ / +)</button>
                        </div>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span>Đường đẳng thế (nét đứt)</span>
                          <input type="checkbox" checked={activePhysicsConfig.dipoleEquipotential} onChange={(e) => setActivePhysicsConfig({ dipoleEquipotential: e.target.checked })} className="accent-blue-500" />
                        </label>
                      </>
                    )}

                    {selected.id === 'straight_wire_b' && (
                      <div className="flex items-center justify-between gap-2">
                        <button onClick={() => setActivePhysicsConfig({ wireDirUp: !activePhysicsConfig.wireDirUp })} className="px-2 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                          Chiều I: {activePhysicsConfig.wireDirUp ? '↑ Lên' : '↓ Xuống'}
                        </button>
                        <label className="flex items-center gap-1">
                          <span className="text-slate-500">Số vòng</span>
                          <input type="number" min={1} max={3} value={activePhysicsConfig.wireRings} onChange={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v)) setActivePhysicsConfig({ wireRings: Math.max(1, Math.min(3, v)) }); }} className="w-10 px-1 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-center outline-none" />
                        </label>
                      </div>
                    )}

                    {selected.id === 'phase_change' && (
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.phaseShowGuides} onChange={(e) => setActivePhysicsConfig({ phaseShowGuides: e.target.checked })} className="accent-blue-500" /><span>Đường gióng</span></label>
                        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={activePhysicsConfig.phaseShowLabels} onChange={(e) => setActivePhysicsConfig({ phaseShowLabels: e.target.checked })} className="accent-blue-500" /><span>Nhãn mốc</span></label>
                      </div>
                    )}

                    {selected.id === 'nucleus' && (
                      <>
                        <div className="grid grid-cols-3 gap-1">
                          {([{ id: 'sm', label: '4 hạt' }, { id: 'md', label: '7 hạt' }, { id: 'lg', label: '13 hạt' }] as const).map((sz) => (
                            <button key={sz.id} onClick={() => setActivePhysicsConfig({ nucleusSize: sz.id })} className={`py-1 rounded cursor-pointer ${activePhysicsConfig.nucleusSize === sz.id ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-700'}`}>
                              {sz.label}
                            </button>
                          ))}
                        </div>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span>Hiện dấu (+) trên proton</span>
                          <input type="checkbox" checked={activePhysicsConfig.nucleusShowPlus} onChange={(e) => setActivePhysicsConfig({ nucleusShowPlus: e.target.checked })} className="accent-blue-500" />
                        </label>
                      </>
                    )}

                    {selected.id === 'stick_figure' && (
                      <div className="space-y-2">
                        <button
                          onClick={() => setActivePhysicsConfig({ stickFlip: !activePhysicsConfig.stickFlip })}
                          className="w-full py-1.5 rounded bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        >
                          ⇄ Quay hướng: {activePhysicsConfig.stickFlip ? 'Sang trái' : 'Sang phải'}
                        </button>
                        {((selected.stickPose || activePhysicsConfig.stickPose) === 'archery' ||
                          (selected.stickPose || activePhysicsConfig.stickPose) === 'shooting') && (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-semibold text-slate-600">Góc bắn</div>
                            <div className="grid grid-cols-5 gap-1">
                              {AIM_ANGLES.map((deg) => (
                                <button
                                  key={deg}
                                  onClick={() => setActivePhysicsConfig({ stickAimAngle: deg })}
                                  className={`p-1 rounded-lg flex flex-col items-center gap-0.5 border transition-colors cursor-pointer ${
                                    activePhysicsConfig.stickAimAngle === deg
                                      ? 'bg-blue-50 border-blue-500 text-blue-700'
                                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'
                                  }`}
                                >
                                  <PhysicsPreview
                                    config={{
                                      ...activePhysicsConfig,
                                      kind: 'stick_figure',
                                      stickPose: selected.stickPose || activePhysicsConfig.stickPose,
                                      stickAimAngle: deg,
                                    }}
                                    width={42}
                                    height={34}
                                    showLabels={false}
                                  />
                                  <span className="text-[9px] font-semibold">{deg}°</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {selected.id === 'vehicle' && (
                      <div className="space-y-2">
                        <button
                          onClick={() => setActivePhysicsConfig({ vehicleFlip: !activePhysicsConfig.vehicleFlip })}
                          className="w-full py-1.5 rounded bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        >
                          ⇄ Quay hướng: {activePhysicsConfig.vehicleFlip ? 'Sang trái' : 'Sang phải'}
                        </button>
                        <label className="flex items-center justify-between cursor-pointer">
                          <span>Hiện vạch gió chuyển động</span>
                          <input
                            type="checkbox"
                            checked={activePhysicsConfig.vehicleMotionLines}
                            onChange={(e) => setActivePhysicsConfig({ vehicleMotionLines: e.target.checked })}
                            className="accent-blue-500"
                          />
                        </label>
                      </div>
                    )}

                    {selected.id === 'scenery' && (
                      <button
                        onClick={() => setActivePhysicsConfig({ sceneryFlip: !activePhysicsConfig.sceneryFlip })}
                        className="w-full py-1.5 rounded bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        ⇄ Quay hướng: {activePhysicsConfig.sceneryFlip ? 'Sang trái' : 'Sang phải'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Footer Action Button */}
            <div className="p-3.5 border-t border-slate-200 bg-slate-50 shrink-0">
              <button
                onClick={() => applyItemAndClose()}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>Chọn &amp; Bắt đầu vẽ</span>
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
