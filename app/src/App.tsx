import { useEffect } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { Columns2, Rows2 } from 'lucide-react';
import { useBoardStore, type ViewType } from './store/useBoardStore';
import { PaneHeader } from './components/layout/PaneHeader';
import { FloatingToolbar } from './components/layout/FloatingToolbar';
import { NotePanel } from './components/note/NotePanel';
import { PdfPanel } from './components/pdf/PdfPanel';
import { CameraPanel } from './components/camera/CameraPanel';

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
    leftView,
    rightView,
    direction,
    spotlight,
    setPreset,
    toggleDirection,
    toggleSpotlight,
  } = useBoardStore();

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

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-100 overflow-hidden">
      {/* Top App Bar */}
      <header className="h-11 px-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-lg bg-blue-500 flex items-center justify-center font-bold text-xs">
            BB
          </div>
          <span className="font-semibold text-sm tracking-tight">Blue-Board</span>
          <span className="text-xs text-slate-400 hidden sm:inline">
            Bảng giảng dạy đa năng
          </span>
        </div>

        {/* Quick 2-View Presets */}
        <div className="flex items-center gap-1.5 text-xs">
          <button
            onClick={() => setPreset('pdf', 'note')}
            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              (leftView === 'pdf' && rightView === 'note') ||
              (leftView === 'note' && rightView === 'pdf')
                ? 'bg-blue-600 text-white font-medium'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            PDF + Note
          </button>
          <button
            onClick={() => setPreset('camera', 'note')}
            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              (leftView === 'camera' && rightView === 'note') ||
              (leftView === 'note' && rightView === 'camera')
                ? 'bg-blue-600 text-white font-medium'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Camera + Note
          </button>
          <button
            onClick={() => setPreset('pdf', 'camera')}
            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              (leftView === 'pdf' && rightView === 'camera') ||
              (leftView === 'camera' && rightView === 'pdf')
                ? 'bg-blue-600 text-white font-medium'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            PDF + Camera
          </button>

          <div className="h-4 w-px bg-slate-700 mx-1" />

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
          <Group orientation={direction} className="h-full w-full">
            <Panel defaultSize={50} minSize={20} className="flex flex-col min-w-0 min-h-0">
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

            <Panel defaultSize={50} minSize={20} className="flex flex-col min-w-0 min-h-0">
              <PaneHeader side="right" currentView={rightView} />
              <div className="flex-1 min-h-0">{renderView(rightView)}</div>
            </Panel>
          </Group>
        )}

        <FloatingToolbar />
      </main>
    </div>
  );
}

export default App;
