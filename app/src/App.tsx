import { useEffect, useState } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { Columns2, Rows2, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { useBoardStore, type ViewType } from './store/useBoardStore';
import { PaneHeader } from './components/layout/PaneHeader';
import { TopDrawToolbar } from './components/layout/TopDrawToolbar';
import { NotePanel } from './components/note/NotePanel';
import { PdfPanel } from './components/pdf/PdfPanel';
import { CameraPanel } from './components/camera/CameraPanel';

const PANE_SIZE_COOKIE = 'blue-board-left-pane-size';

function getSavedPaneSize(): number {
  const match = document.cookie.match(new RegExp(`(?:^|; )${PANE_SIZE_COOKIE}=([^;]*)`));
  if (match) {
    const val = parseFloat(decodeURIComponent(match[1]));
    if (!isNaN(val) && val >= 20 && val <= 80) return val;
  }
  return 50;
}

function savePaneSizeCookie(size: number) {
  document.cookie = `${PANE_SIZE_COOKIE}=${encodeURIComponent(size.toFixed(2))}; max-age=31536000; path=/`;
}

const renderView = (view: ViewType) => {
  switch (view) {
    case 'pdf':
      return <PdfPanel />;
    case 'note':
      return <NotePanel />;
    case 'camera':
      return <CameraPanel />;
  }
};

export function App() {
  const {
    isHydrated,
    activeSessionId,
    sessionName,
    sessions,
    leftView,
    rightView,
    direction,
    spotlight,
    initSession,
    createNewSession,
    switchSession,
    deleteSession,
    toggleDirection,
    toggleSpotlight,
  } = useBoardStore();

  const [showSessions, setShowSessions] = useState(false);
  const [leftPaneSize] = useState<number>(() => getSavedPaneSize());

  useEffect(() => {
    initSession();
  }, [initSession]);

  // Esc key exits spotlight mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && spotlight) {
        toggleSpotlight(spotlight);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [spotlight, toggleSpotlight]);

  if (!isHydrated) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-900 text-white text-sm">
        Đang khôi phục phiên học...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-100 overflow-hidden">
      {/* Top App Bar */}
      <header className="h-11 px-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-lg bg-blue-500 flex items-center justify-center font-bold text-xs">
            BB
          </div>
          <span className="font-semibold text-sm tracking-tight hidden md:inline">
            Blue-Board
          </span>

          {/* Session Switcher */}
          <div className="relative">
            <button
              onClick={() => setShowSessions((s) => !s)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 cursor-pointer"
              title="Quản lý phiên học"
            >
              <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
              <span className="max-w-[120px] truncate">{sessionName}</span>
            </button>

            {showSessions && (
              <div className="absolute left-0 top-9 w-64 bg-slate-800 border border-slate-700 rounded-xl shadow-xl p-2 z-50 text-xs">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-700">
                  <span className="font-semibold text-slate-300">Phiên học đã lưu</span>
                  <button
                    onClick={() => {
                      createNewSession();
                      setShowSessions(false);
                    }}
                    className="flex items-center gap-1 px-2 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Phiên mới</span>
                  </button>
                </div>

                <div className="max-h-56 overflow-y-auto space-y-1">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className={`flex items-center justify-between px-2 py-1.5 rounded-lg cursor-pointer ${
                        s.id === activeSessionId
                          ? 'bg-blue-600/30 text-blue-200 border border-blue-500/40'
                          : 'hover:bg-slate-700 text-slate-300'
                      }`}
                      onClick={() => {
                        switchSession(s.id);
                        setShowSessions(false);
                      }}
                    >
                      <div className="truncate pr-2">
                        <div className="font-medium truncate">{s.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(s.updatedAt).toLocaleString('vi-VN')}
                        </div>
                      </div>
                      {sessions.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteSession(s.id);
                          }}
                          className="p-1 text-slate-400 hover:text-red-400 rounded cursor-pointer"
                          title="Xóa phiên"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Shared Drawing Toolbar at Top */}
        <TopDrawToolbar />

        {/* Layout Direction Toggle */}
        <div className="flex items-center gap-1.5 text-xs">
          <button
            onClick={toggleDirection}
            className="p-1.5 rounded-md bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
            title={
              direction === 'horizontal'
                ? 'Đổi sang chia Trên / Dưới'
                : 'Đổi sang chia Trái / Phải'
            }
          >
            {direction === 'horizontal' ? (
              <Rows2 className="w-4 h-4" />
            ) : (
              <Columns2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main 2-View Workspace */}
      <main className="flex-1 min-h-0 relative">
        {spotlight ? (
          <div className="h-full w-full flex flex-col">
            <PaneHeader
              side={spotlight}
              currentView={spotlight === 'left' ? leftView : rightView}
            />
            <div className="flex-1 min-h-0">
              {renderView(spotlight === 'left' ? leftView : rightView)}
            </div>
          </div>
        ) : (
          <Group
            orientation={direction}
            className="h-full w-full"
            onLayoutChanged={(layout) => {
              if (typeof layout.left === 'number') {
                savePaneSizeCookie(layout.left);
              }
            }}
          >
            <Panel
              id="left"
              defaultSize={`${leftPaneSize}%`}
              minSize="20%"
              className="flex flex-col min-w-0 min-h-0"
            >
              <PaneHeader side="left" currentView={leftView} />
              <div className="flex-1 min-h-0">{renderView(leftView)}</div>
            </Panel>

            <Separator
              className={`${
                direction === 'horizontal'
                  ? 'w-1.5 cursor-col-resize'
                  : 'h-1.5 cursor-row-resize'
              } bg-slate-300 hover:bg-blue-500 transition-colors`}
            />

            <Panel
              id="right"
              defaultSize={`${100 - leftPaneSize}%`}
              minSize="20%"
              className="flex flex-col min-w-0 min-h-0"
            >
              <PaneHeader side="right" currentView={rightView} />
              <div className="flex-1 min-h-0">{renderView(rightView)}</div>
            </Panel>
          </Group>
        )}
      </main>
    </div>
  );
}

export default App;
