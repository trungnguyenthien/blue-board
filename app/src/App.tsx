import { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  Rows2,
  FolderOpen,
  Plus,
  Trash2,
  Pencil,
  Check,
  X,
  HelpCircle,
  Download,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useBoardStore, type ViewType } from './store/useBoardStore';
import { PaneHeader } from './components/layout/PaneHeader';
import { TopDrawToolbar } from './components/layout/TopDrawToolbar';
import { MathEditorModal } from './components/layout/MathEditorModal';
import { ShapesLibraryModal } from './components/layout/ShapesLibraryModal';
import { HelpModal } from './components/layout/HelpModal';
import { IosInstallModal } from './components/layout/IosInstallModal';
import { usePwa } from './hooks/usePwa';
import { NotePanel } from './components/note/NotePanel';
import { PdfPanel } from './components/pdf/PdfPanel';
import { CameraPanel } from './components/camera/CameraPanel';

const PANE_SIZE_COOKIE = 'blue-board-left-pane-size';
const PANE_RATIOS = [0, 30, 40, 50, 60, 70, 100];

function getSavedPaneSize(): number {
  const match = document.cookie.match(new RegExp(`(?:^|; )${PANE_SIZE_COOKIE}=([^;]*)`));
  if (match) {
    const val = parseFloat(decodeURIComponent(match[1]));
    if (PANE_RATIOS.includes(val)) return val;
  }
  return 50;
}

function savePaneSizeCookie(size: number) {
  document.cookie = `${PANE_SIZE_COOKIE}=${encodeURIComponent(size)}; max-age=31536000; path=/`;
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
    renameSession,
    toggleDirection,
    toggleSpotlight,
  } = useBoardStore();

  const [showSessions, setShowSessions] = useState(false);
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingSessionName, setEditingSessionName] = useState('');
  const sessionDropdownRef = useRef<HTMLDivElement | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [leftPaneSize, setLeftPaneSize] = useState<number>(() => getSavedPaneSize());
  const {
    canInstall,
    updateReady,
    isUpdating,
    showIosModal,
    snackbarMessage,
    handleInstall,
    closeIosModal,
    handleForceUpdate,
  } = usePwa();

  // Close session dropdown when clicking outside
  useEffect(() => {
    if (!showSessions) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        sessionDropdownRef.current &&
        !sessionDropdownRef.current.contains(e.target as Node)
      ) {
        setShowSessions(false);
        setIsCreatingSession(false);
        setEditingSessionId(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [showSessions]);

  const handleCreateSessionSubmit = async () => {
    await createNewSession(newSessionName);
    setNewSessionName('');
    setIsCreatingSession(false);
    setShowSessions(false);
  };

  const handleRenameSessionSubmit = async (id: string) => {
    const trimmed = editingSessionName.trim();
    if (!trimmed) return;
    await renameSession(id, trimmed);
    setEditingSessionId(null);
    setEditingSessionName('');
  };

  const stepPaneRatio = (delta: -1 | 1) => {
    setLeftPaneSize((prev) => {
      const idx = PANE_RATIOS.indexOf(prev);
      const curIdx = idx === -1 ? 3 : idx;
      const nextIdx = Math.max(0, Math.min(PANE_RATIOS.length - 1, curIdx + delta));
      const next = PANE_RATIOS[nextIdx];
      savePaneSizeCookie(next);
      return next;
    });
  };

  // ArrowLeft / ArrowRight to step through preset ratios
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        stepPaneRatio(e.key === 'ArrowLeft' ? -1 : 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    initSession();
  }, [initSession]);

  // '?' key toggles Help modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '?') {
        e.preventDefault();
        setShowHelp((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
    <div className="safe-area-root h-screen w-screen flex flex-col bg-slate-100 overflow-hidden">
      {/* Top App Bar */}
      <header className="safe-area-top px-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-lg bg-blue-500 flex items-center justify-center font-bold text-xs shrink-0">
            VL
          </div>
          <span className="font-semibold text-sm tracking-tight hidden md:inline whitespace-nowrap">
            [Lớp học Vật lý] Cô Thảo - Thầy Sang
          </span>

          {/* Session Switcher */}
          <div className="relative" ref={sessionDropdownRef}>
            <button
              onClick={() => {
                setShowSessions((s) => {
                  const next = !s;
                  if (!next) {
                    setIsCreatingSession(false);
                    setEditingSessionId(null);
                  }
                  return next;
                });
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 cursor-pointer"
              title="Quản lý phiên học"
            >
              <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
              <span className="max-w-[120px] truncate">{sessionName}</span>
            </button>

            {showSessions && (
              <div className="absolute left-0 top-9 w-72 bg-slate-800 border border-slate-700 rounded-xl shadow-xl p-2 z-50 text-xs">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-700">
                  <span className="font-semibold text-slate-300">Phiên học đã lưu</span>
                  <button
                    onClick={() => {
                      setIsCreatingSession(true);
                      setEditingSessionId(null);
                      setNewSessionName('');
                    }}
                    className="flex items-center gap-1 px-2 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Phiên mới</span>
                  </button>
                </div>

                {isCreatingSession && (
                  <form
                    className="flex items-center gap-1 mb-2 pb-2 border-b border-slate-700"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleCreateSessionSubmit();
                    }}
                  >
                    <input
                      type="text"
                      autoFocus
                      value={newSessionName}
                      onChange={(e) => setNewSessionName(e.target.value)}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Escape') {
                          setIsCreatingSession(false);
                          setNewSessionName('');
                        }
                      }}
                      placeholder={`Phiên học ${sessions.length + 1}`}
                      className="flex-1 min-w-0 px-2 py-1 rounded-md bg-slate-900 border border-slate-600 text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      className="px-2 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer shrink-0"
                    >
                      Tạo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreatingSession(false);
                        setNewSessionName('');
                      }}
                      aria-label="Hủy tạo phiên mới"
                      className="p-1 text-slate-400 hover:text-slate-200 rounded cursor-pointer shrink-0"
                      title="Hủy"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}

                <div className="max-h-56 overflow-y-auto space-y-1">
                  {sessions.map((s) =>
                    editingSessionId === s.id ? (
                      <form
                        key={s.id}
                        onClick={(e) => e.stopPropagation()}
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSessionSubmit(s.id);
                        }}
                        className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-700/80 border border-blue-500/50"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={editingSessionName}
                          onChange={(e) => setEditingSessionName(e.target.value)}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Escape') {
                              setEditingSessionId(null);
                              setEditingSessionName('');
                            }
                          }}
                          className="flex-1 min-w-0 px-2 py-0.5 rounded bg-slate-900 border border-slate-600 text-slate-100 focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="submit"
                          aria-label="Lưu tên phiên học"
                          title="Lưu"
                          className="p-1 text-emerald-400 hover:text-emerald-300 rounded cursor-pointer shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSessionId(null);
                            setEditingSessionName('');
                          }}
                          aria-label="Hủy đổi tên"
                          title="Hủy"
                          className="p-1 text-slate-400 hover:text-slate-200 rounded cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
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
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingSessionId(s.id);
                              setEditingSessionName(s.name);
                              setIsCreatingSession(false);
                            }}
                            aria-label="Đổi tên phiên học"
                            className="p-1 text-slate-400 hover:text-sky-300 rounded cursor-pointer"
                            title="Đổi tên phiên"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {sessions.length > 1 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteSession(s.id);
                              }}
                              aria-label="Xóa phiên học"
                              className="p-1 text-slate-400 hover:text-red-400 rounded cursor-pointer"
                              title="Xóa phiên"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Shared Drawing Toolbar at Top */}
        <TopDrawToolbar />

        {/* PWA Actions, Layout Direction Toggle & Help */}
        <div className="flex items-center gap-1.5 text-xs">
          {canInstall && (
            <button
              id="btnInstall"
              type="button"
              onClick={handleInstall}
              aria-label="Cài đặt ứng dụng"
              title="Cài đặt ứng dụng lên thiết bị"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Cài đặt</span>
            </button>
          )}
          <button
            id="btnUpdateApp"
            type="button"
            onClick={handleForceUpdate}
            disabled={isUpdating}
            aria-label="Cập nhật ứng dụng"
            title={
              updateReady
                ? 'Đã có bản cập nhật mới — nhấn để áp dụng'
                : 'Kiểm tra và tải lại bản mới nhất'
            }
            className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md border cursor-pointer shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-70 disabled:cursor-wait ${
              updateReady
                ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200 hover:bg-emerald-600/40'
                : 'bg-slate-800 border-transparent text-slate-300 hover:bg-slate-700 hover:text-white'
            }`}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="hidden lg:inline">
              {isUpdating ? 'Đang cập nhật...' : updateReady ? 'Có bản mới' : 'Cập nhật'}
            </span>
          </button>
          <button
            onClick={() => setShowHelp(true)}
            aria-label="Hướng dẫn sử dụng và phím tắt"
            className="p-1.5 rounded-md bg-slate-800 text-sky-300 hover:bg-slate-700 hover:text-white cursor-pointer"
            title="Hướng dẫn sử dụng & Phím tắt (?)"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          {!spotlight && (
            <div className="flex items-center bg-slate-800 border border-slate-700 rounded-md overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => stepPaneRatio(-1)}
                disabled={leftPaneSize === 0}
                aria-label="Giảm khung trái"
                title="Giảm kích thước khung trái"
                className="p-1 text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  savePaneSizeCookie(50);
                  setLeftPaneSize(50);
                }}
                aria-label="Đặt tỉ lệ chia 5/5"
                title="Tỉ lệ chia 2 khung (nhấn để đặt về 5/5)"
                className="px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                {leftPaneSize / 10}/{10 - leftPaneSize / 10}
              </button>
              <button
                type="button"
                onClick={() => stepPaneRatio(1)}
                disabled={leftPaneSize === 100}
                aria-label="Tăng khung trái"
                title="Tăng kích thước khung trái"
                className="p-1 text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            onClick={toggleDirection}
            aria-label="Đổi hướng chia màn hình"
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
          <div
            className={`h-full w-full flex ${
              direction === 'horizontal' ? 'flex-row' : 'flex-col'
            }`}
          >
            {leftPaneSize > 0 && (
              <div
                style={
                  direction === 'horizontal'
                    ? { width: `${leftPaneSize}%` }
                    : { height: `${leftPaneSize}%` }
                }
                className="flex flex-col min-w-0 min-h-0"
              >
                <PaneHeader side="left" currentView={leftView} />
                <div className="flex-1 min-h-0">{renderView(leftView)}</div>
              </div>
            )}

            {leftPaneSize > 0 && leftPaneSize < 100 && (
              <div
                className={`${
                  direction === 'horizontal' ? 'w-1' : 'h-1'
                } bg-slate-300 shrink-0`}
              />
            )}

            {leftPaneSize < 100 && (
              <div
                style={
                  direction === 'horizontal'
                    ? { width: `${100 - leftPaneSize}%` }
                    : { height: `${100 - leftPaneSize}%` }
                }
                className="flex flex-col min-w-0 min-h-0"
              >
                <PaneHeader side="right" currentView={rightView} />
                <div className="flex-1 min-h-0">{renderView(rightView)}</div>
              </div>
            )}
          </div>
        )}
      </main>
      <MathEditorModal />
      <ShapesLibraryModal />
      <HelpModal open={showHelp} onClose={() => setShowHelp(false)} />
      <IosInstallModal open={showIosModal} onClose={closeIosModal} />
      {snackbarMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-5 z-[110] px-4 py-2.5 rounded-xl bg-slate-900/95 text-white text-xs sm:text-sm font-medium shadow-xl border border-slate-700 max-w-[90vw] text-center"
        >
          {snackbarMessage}
        </div>
      )}
    </div>
  );
}

export default App;
