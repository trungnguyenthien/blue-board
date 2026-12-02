import React from 'react';
import { Maximize2, Minimize2, FileText, PenTool, Camera } from 'lucide-react';
import { useBoardStore, type PaneSide, type ViewType } from '../../store/useBoardStore';

interface PaneHeaderProps {
  side: PaneSide;
  currentView: ViewType;
  extraActions?: React.ReactNode;
}

const VIEW_OPTIONS: { id: ViewType; label: string; icon: React.ReactNode }[] = [
  { id: 'pdf', label: 'PDF', icon: <FileText className="w-3.5 h-3.5" /> },
  { id: 'note', label: 'Note', icon: <PenTool className="w-3.5 h-3.5" /> },
  { id: 'camera', label: 'Camera', icon: <Camera className="w-3.5 h-3.5" /> },
];

export const PaneHeader: React.FC<PaneHeaderProps> = ({
  side,
  currentView,
  extraActions,
}) => {
  const { spotlight, setPaneView, toggleSpotlight } = useBoardStore();
  const isSpotlight = spotlight === side;

  return (
    <div className="h-10 px-3 bg-slate-100 border-b border-slate-200 flex items-center justify-between shrink-0">
      <div className="flex items-center gap-1">
        {VIEW_OPTIONS.map((opt) => {
          const active = currentView === opt.id;
          return (
            <button
              key={opt.id}
              onClick={() => setPaneView(side, opt.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-white text-blue-700 shadow-sm border border-slate-200'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
              title={`Chuyển sang ${opt.label} (tự động hoán đổi nếu đang mở ở khung kia)`}
            >
              {opt.icon}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        {extraActions}
        <button
          onClick={() => toggleSpotlight(side)}
          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
          title={isSpotlight ? 'Thu nhỏ về 2 khung' : 'Phóng to toàn màn hình'}
        >
          {isSpotlight ? (
            <Minimize2 className="w-4 h-4" />
          ) : (
            <Maximize2 className="w-4 h-4" />
          )}
        </button>
      </div>
    </div>
  );
};
