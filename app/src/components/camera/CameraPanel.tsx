import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  RotateCw,
  FlipHorizontal,
  Snowflake,
  Play,
  Square,
  Circle,
  Send,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useBoardStore } from '../../store/useBoardStore';

interface Stroke {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  isHighlighter: boolean;
}

export const CameraPanel: React.FC = () => {
  const { tool, color, strokeWidth, sendSnapshotToNote } = useBoardStore();

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const [rotation, setRotation] = useState<number>(0);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [isFrozen, setIsFrozen] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const freezeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef<Stroke | null>(null);

  // Start camera stream
  useEffect(() => {
    let active = true;

    const startCamera = async () => {
      try {
        setError(null);
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
        }

        const constraints: MediaStreamConstraints = {
          video: selectedDeviceId
            ? { deviceId: { exact: selectedDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }

        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = allDevices.filter((d) => d.kind === 'videoinput');
        setDevices(videoDevices);
        if (!selectedDeviceId && videoDevices.length > 0) {
          setSelectedDeviceId(videoDevices[0].deviceId);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? `Không thể truy cập Camera: ${err.message}`
            : 'Không thể truy cập Camera. Vui lòng cấp quyền trên trình duyệt.'
        );
      }
    };

    startCamera();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [selectedDeviceId]);

  // Redraw annotations on frozen frame
  useEffect(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const s of strokes) {
      if (s.points.length < 2) continue;
      ctx.save();
      ctx.beginPath();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.isHighlighter ? s.width * 3 : s.width;
      ctx.globalAlpha = s.isHighlighter ? 0.35 : 1;
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [strokes, isFrozen]);

  const toggleFreeze = () => {
    if (!isFrozen) {
      const video = videoRef.current;
      const fCanvas = freezeCanvasRef.current;
      const dCanvas = drawCanvasRef.current;
      if (!video || !fCanvas || !dCanvas) return;

      fCanvas.width = video.videoWidth || 1280;
      fCanvas.height = video.videoHeight || 720;
      dCanvas.width = fCanvas.width;
      dCanvas.height = fCanvas.height;

      const ctx = fCanvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, fCanvas.width, fCanvas.height);
      }
      setStrokes([]);
      setIsFrozen(true);
    } else {
      setIsFrozen(false);
      setStrokes([]);
    }
  };

  const handleSnapshotToNote = () => {
    const outCanvas = document.createElement('canvas');
    const video = videoRef.current;
    const fCanvas = freezeCanvasRef.current;
    const dCanvas = drawCanvasRef.current;

    const w = isFrozen && fCanvas ? fCanvas.width : video?.videoWidth || 1280;
    const h = isFrozen && fCanvas ? fCanvas.height : video?.videoHeight || 720;
    outCanvas.width = w;
    outCanvas.height = h;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    if (isFrozen && fCanvas) {
      ctx.drawImage(fCanvas, 0, 0);
      if (dCanvas) ctx.drawImage(dCanvas, 0, 0);
    } else if (video) {
      ctx.drawImage(video, 0, 0, w, h);
    }

    sendSnapshotToNote(outCanvas.toDataURL('image/png'));
  };

  const toggleRecord = () => {
    if (!isRecording) {
      if (!streamRef.current) return;
      chunksRef.current = [];
      const recorder = new MediaRecorder(streamRef.current);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `experiment-${Date.now()}.webm`;
        a.click();
        URL.revokeObjectURL(url);
      };
      recorder.start();
      recorderRef.current = recorder;
      setIsRecording(true);
    } else {
      recorderRef.current?.stop();
      setIsRecording(false);
    }
  };

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isFrozen || tool === 'select') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);

    if (tool === 'eraser') {
      setStrokes((prev) =>
        prev.filter(
          (s) => !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 20)
        )
      );
      isDrawingRef.current = true;
      return;
    }

    isDrawingRef.current = true;
    const newStroke: Stroke = {
      points: [pt],
      color,
      width: strokeWidth * 1.5,
      isHighlighter: tool === 'highlighter',
    };
    currentStrokeRef.current = newStroke;
    setStrokes((prev) => [...prev, newStroke]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !isFrozen) return;
    const pt = getPoint(e);

    if (tool === 'eraser') {
      setStrokes((prev) =>
        prev.filter(
          (s) => !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 20)
        )
      );
      return;
    }

    if (!currentStrokeRef.current) return;
    currentStrokeRef.current.points.push(pt);
    setStrokes((prev) => [...prev.slice(0, -1), { ...currentStrokeRef.current! }]);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    currentStrokeRef.current = null;
  };

  const transformStyle: React.CSSProperties = {
    transform: `rotate(${rotation}deg) scaleX(${flipH ? -zoom : zoom}) scaleY(${zoom})`,
    transition: 'transform 0.2s ease',
  };

  return (
    <div className="h-full w-full flex flex-col bg-slate-900 text-white">
      {/* Sub-toolbar */}
      <div className="h-9 px-3 border-b border-slate-700 bg-slate-800 flex items-center justify-between text-xs shrink-0">
        <div className="flex items-center gap-2">
          <Camera className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="bg-slate-700 text-slate-100 px-2 py-1 rounded text-xs outline-none max-w-[160px]"
          >
            {devices.length === 0 && <option value="">Mặc định</option>}
            {devices.map((d, idx) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || `Camera ${idx + 1}`}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
            title="Xoay 90°"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setFlipH((f) => !f)}
            className={`p-1 rounded cursor-pointer ${
              flipH ? 'bg-blue-600' : 'hover:bg-slate-700'
            }`}
            title="Lật ngang"
          >
            <FlipHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setZoom((z) => Math.max(1, z - 0.25))}
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
            title="Thu nhỏ"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
            className="p-1 rounded hover:bg-slate-700 cursor-pointer"
            title="Phóng to"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-px bg-slate-700 mx-1" />

          <button
            onClick={toggleFreeze}
            className={`flex items-center gap-1 px-2 py-1 rounded cursor-pointer ${
              isFrozen
                ? 'bg-amber-500 text-slate-950 font-medium'
                : 'bg-slate-700 hover:bg-slate-600'
            }`}
            title="Đóng băng khung hình để vẽ chú thích"
          >
            {isFrozen ? <Play className="w-3.5 h-3.5" /> : <Snowflake className="w-3.5 h-3.5" />}
            <span>{isFrozen ? 'Tiếp tục' : 'Đóng băng'}</span>
          </button>

          <button
            onClick={handleSnapshotToNote}
            className="flex items-center gap-1 px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 cursor-pointer font-medium"
            title="Chụp ảnh gửi sang Note"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Sang Note</span>
          </button>

          <button
            onClick={toggleRecord}
            className={`flex items-center gap-1 px-2 py-1 rounded cursor-pointer ${
              isRecording ? 'bg-red-600 animate-pulse' : 'bg-slate-700 hover:bg-slate-600'
            }`}
            title="Quay video thí nghiệm offline"
          >
            {isRecording ? <Square className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5 text-red-400" />}
            <span>{isRecording ? 'Dừng' : 'Quay'}</span>
          </button>
        </div>
      </div>

      {/* Video / Freeze Viewport */}
      <div className="relative flex-1 overflow-hidden flex items-center justify-center bg-black">
        {error ? (
          <div className="text-center p-6 max-w-sm">
            <Camera className="w-10 h-10 mx-auto mb-2 text-slate-500" />
            <p className="text-sm text-red-400">{error}</p>
          </div>
        ) : (
          <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={transformStyle}
              className={`max-w-full max-h-full object-contain ${
                isFrozen ? 'hidden' : 'block'
              }`}
            />

            <div
              style={transformStyle}
              className={`relative max-w-full max-h-full ${
                isFrozen ? 'block' : 'hidden'
              }`}
            >
              <canvas ref={freezeCanvasRef} className="max-w-full max-h-full block" />
              <canvas
                ref={drawCanvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`absolute inset-0 w-full h-full touch-none ${
                  tool === 'select' ? 'pointer-events-none' : 'cursor-crosshair'
                }`}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
