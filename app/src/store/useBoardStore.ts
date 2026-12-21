import { create } from 'zustand';
import {
  deleteSessionFromDB,
  getActiveSessionId,
  listSessionsFromDB,
  loadSessionFromDB,
  saveSessionToDB,
  setActiveSessionId,
  type SessionData,
  type SessionMeta,
} from '../utils/sessionStorage';

import { type Shape3DType, type Shape3DView } from '../utils/shapes3d';
import { type WaveType } from '../utils/waveGenerator';
import { DEFAULT_AXIS_CONFIG, type AxisConfig } from '../utils/axes';
import {
  DEFAULT_LINE_STYLE,
  DEFAULT_PHYSICS_CONFIG,
  type LineStyleConfig,
  type PhysicsShapeConfig,
} from '../utils/physicsShapes';

export type ViewType = 'pdf' | 'note' | 'camera';
export type DrawTool = 'select' | 'hand' | 'pen' | 'highlighter' | 'line' | 'shape3d' | 'wave' | 'axis' | 'physics' | 'fill' | 'eraser';
export type ShapeToolType = 'shape3d' | 'wave' | 'axis' | 'physics';
export type PaneSide = 'left' | 'right';
export type NoteBg = 'white' | 'black';

export interface NoteStroke {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  isHighlighter: boolean;
  fillColor?: string;
  shape3D?: Shape3DType;
  shape3DView?: Shape3DView;
  axisConfig?: AxisConfig;
  lineStyle?: LineStyleConfig;
  physicsShape?: PhysicsShapeConfig;
}

export interface StickyItem {
  id: string;
  x: number;
  y: number;
  width?: number;
  text: string;
  fontSize: number;
  patternId: string;
  noBg?: boolean;
}

export interface MathItem {
  id: string;
  x: number;
  y: number;
  latex: string;
  fontSize: number;
  color?: string;
}

export interface NormalizedStroke {
  points: { x: number; y: number }[];
  color: string;
  width: number;
  isHighlighter: boolean;
  fillColor?: string;
  shape3D?: Shape3DType;
  shape3DView?: Shape3DView;
  axisConfig?: AxisConfig;
  lineStyle?: LineStyleConfig;
  physicsShape?: PhysicsShapeConfig;
}

interface BoardState {
  // Session management
  isHydrated: boolean;
  activeSessionId: string;
  sessionName: string;
  sessions: SessionMeta[];

  // Layout
  leftView: ViewType;
  rightView: ViewType;
  direction: 'horizontal' | 'vertical';
  spotlight: PaneSide | null;

  // Shared drawing toolbar
  tool: DrawTool;
  color: string;
  strokeWidth: number;
  shapeRecognition: boolean;
  pencilOnlyMode: boolean;
  activeShape3D: Shape3DType;
  activeShape3DView: Shape3DView;
  waveType: WaveType;
  waveCycles: number;
  activeAxisConfig: AxisConfig;
  lineStyle: LineStyleConfig;
  activePhysicsConfig: PhysicsShapeConfig;

  // Cross-module Math placement
  mathModalOpen: boolean;
  pendingMathLatex: string | null;

  // Unified Shapes / Graphs / Waves / Physics library modal
  shapesModalOpen: boolean;
  lastShapeTool: ShapeToolType;

  // Note state (persisted)
  noteBg: NoteBg;
  noteStrokes: NoteStroke[];
  noteStickies: StickyItem[];
  noteMathItems: MathItem[];
  noteSnapshot: string | null;

  // PDF state (persisted)
  pdfFileName: string;
  pdfBytes: ArrayBuffer | null;
  pdfPageNum: number;
  pdfScale: number;
  pdfAnnotations: Record<number, NormalizedStroke[]>;

  // Session actions
  initSession: () => Promise<void>;
  createNewSession: (name?: string) => Promise<void>;
  switchSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  renameSession: (id: string, name: string) => Promise<void>;

  // Layout & Tool actions
  setPaneView: (side: PaneSide, nextView: ViewType) => void;
  setPreset: (left: ViewType, right: ViewType) => void;
  toggleDirection: () => void;
  toggleSpotlight: (side: PaneSide) => void;
  setTool: (tool: DrawTool) => void;
  setColor: (color: string) => void;
  setStrokeWidth: (width: number) => void;
  toggleShapeRecognition: () => void;
  togglePencilOnlyMode: () => void;
  setActiveShape3D: (shape: Shape3DType) => void;
  setActiveShape3DView: (view: Shape3DView) => void;
  setWaveType: (waveType: WaveType) => void;
  setWaveCycles: (cycles: number) => void;
  setActiveAxisConfig: (partial: Partial<AxisConfig>) => void;
  setLineStyle: (partial: Partial<LineStyleConfig>) => void;
  setActivePhysicsConfig: (partial: Partial<PhysicsShapeConfig>) => void;
  setMathModalOpen: (open: boolean) => void;
  setPendingMathLatex: (latex: string | null) => void;
  setShapesModalOpen: (open: boolean) => void;
  setLastShapeTool: (t: ShapeToolType) => void;

  // Note actions
  setNoteBg: (bg: NoteBg) => void;
  setNoteStrokes: (updater: NoteStroke[] | ((prev: NoteStroke[]) => NoteStroke[])) => void;
  setNoteStickies: (updater: StickyItem[] | ((prev: StickyItem[]) => StickyItem[])) => void;
  setNoteMathItems: (updater: MathItem[] | ((prev: MathItem[]) => MathItem[])) => void;
  setNoteSnapshot: (dataUrl: string | null) => void;
  sendSnapshotToNote: (dataUrl: string) => void;

  // PDF actions
  setPdfDocumentData: (fileName: string, bytes: ArrayBuffer | null) => void;
  setPdfPageNum: (page: number | ((prev: number) => number)) => void;
  setPdfScale: (scale: number | ((prev: number) => number)) => void;
  setPdfAnnotations: (
    updater:
      | Record<number, NormalizedStroke[]>
      | ((prev: Record<number, NormalizedStroke[]>) => Record<number, NormalizedStroke[]>)
  ) => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave(get: () => BoardState) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const s = get();
    if (!s.isHydrated) return;
    const data: SessionData = {
      id: s.activeSessionId,
      name: s.sessionName,
      updatedAt: Date.now(),
      leftView: s.leftView,
      rightView: s.rightView,
      direction: s.direction,
      noteBg: s.noteBg,
      noteStrokes: s.noteStrokes,
      noteStickies: s.noteStickies,
      noteMathItems: s.noteMathItems,
      noteSnapshot: s.noteSnapshot,
      pdfFileName: s.pdfFileName,
      pdfBytes: s.pdfBytes,
      pdfPageNum: s.pdfPageNum,
      pdfScale: s.pdfScale,
      pdfAnnotations: s.pdfAnnotations,
    };
    await saveSessionToDB(data);
    const sessions = await listSessionsFromDB();
    useBoardStore.setState({ sessions });
  }, 300);
}

const createDefaultSessionData = (id: string, name: string): SessionData => ({
  id,
  name,
  updatedAt: Date.now(),
  leftView: 'pdf',
  rightView: 'note',
  direction: 'horizontal',
  noteBg: 'white',
  noteStrokes: [],
  noteStickies: [],
  noteMathItems: [],
  noteSnapshot: null,
  pdfFileName: 'document.pdf',
  pdfBytes: null,
  pdfPageNum: 1,
  pdfScale: 1.2,
  pdfAnnotations: {},
});

export const useBoardStore = create<BoardState>((set, get) => ({
  isHydrated: false,
  activeSessionId: 'default',
  sessionName: 'Phiên học 1',
  sessions: [],

  leftView: 'pdf',
  rightView: 'note',
  direction: 'horizontal',
  spotlight: null,

  tool: 'select',
  color: '#1d4ed8',
  strokeWidth: 2,
  shapeRecognition: true,
  pencilOnlyMode: false,
  activeShape3D: 'cuboid',
  activeShape3DView: 'default',
  waveType: 'sin',
  waveCycles: 2,
  activeAxisConfig: DEFAULT_AXIS_CONFIG,
  lineStyle: DEFAULT_LINE_STYLE,
  activePhysicsConfig: DEFAULT_PHYSICS_CONFIG,

  mathModalOpen: false,
  pendingMathLatex: null,

  shapesModalOpen: false,
  lastShapeTool: 'shape3d',

  noteBg: 'white',
  noteStrokes: [],
  noteStickies: [],
  noteMathItems: [],
  noteSnapshot: null,

  pdfFileName: 'document.pdf',
  pdfBytes: null,
  pdfPageNum: 1,
  pdfScale: 1.2,
  pdfAnnotations: {},

  initSession: async () => {
    const savedId = getActiveSessionId();
    let session = savedId ? await loadSessionFromDB(savedId) : null;

    if (!session) {
      const all = await listSessionsFromDB();
      if (all.length > 0) {
        session = await loadSessionFromDB(all[0].id);
      }
    }

    if (!session) {
      const newId = `session-${Date.now()}`;
      session = createDefaultSessionData(newId, 'Phiên học 1');
      await saveSessionToDB(session);
    }

    setActiveSessionId(session.id);
    const sessions = await listSessionsFromDB();

    set({
      isHydrated: true,
      activeSessionId: session.id,
      sessionName: session.name,
      sessions,
      leftView: session.leftView,
      rightView: session.rightView,
      direction: session.direction,
      noteBg: session.noteBg,
      noteStrokes: session.noteStrokes || [],
      noteStickies: session.noteStickies || [],
      noteMathItems: session.noteMathItems || [],
      noteSnapshot: session.noteSnapshot || null,
      pdfFileName: session.pdfFileName || 'document.pdf',
      pdfBytes: session.pdfBytes || null,
      pdfPageNum: session.pdfPageNum || 1,
      pdfScale: session.pdfScale || 1.2,
      pdfAnnotations: session.pdfAnnotations || {},
    });
  },

  createNewSession: async (name) => {
    const count = get().sessions.length + 1;
    const newId = `session-${Date.now()}`;
    const sessionName = name?.trim() || `Phiên học ${count}`;
    const fresh = createDefaultSessionData(newId, sessionName);
    await saveSessionToDB(fresh);
    setActiveSessionId(newId);
    const sessions = await listSessionsFromDB();

    set({
      activeSessionId: fresh.id,
      sessionName: fresh.name,
      sessions,
      leftView: fresh.leftView,
      rightView: fresh.rightView,
      direction: fresh.direction,
      spotlight: null,
      noteBg: fresh.noteBg,
      noteStrokes: [],
      noteStickies: [],
      noteMathItems: [],
      noteSnapshot: null,
      pdfFileName: 'document.pdf',
      pdfBytes: null,
      pdfPageNum: 1,
      pdfScale: 1.2,
      pdfAnnotations: {},
    });
  },

  switchSession: async (id) => {
    const session = await loadSessionFromDB(id);
    if (!session) return;
    setActiveSessionId(session.id);
    set({
      activeSessionId: session.id,
      sessionName: session.name,
      spotlight: null,
      leftView: session.leftView,
      rightView: session.rightView,
      direction: session.direction,
      noteBg: session.noteBg,
      noteStrokes: session.noteStrokes || [],
      noteStickies: session.noteStickies || [],
      noteMathItems: session.noteMathItems || [],
      noteSnapshot: session.noteSnapshot || null,
      pdfFileName: session.pdfFileName || 'document.pdf',
      pdfBytes: session.pdfBytes || null,
      pdfPageNum: session.pdfPageNum || 1,
      pdfScale: session.pdfScale || 1.2,
      pdfAnnotations: session.pdfAnnotations || {},
    });
  },

  deleteSession: async (id) => {
    await deleteSessionFromDB(id);
    const remaining = await listSessionsFromDB();
    if (remaining.length === 0) {
      await get().createNewSession('Phiên học 1');
      return;
    }
    if (get().activeSessionId === id) {
      await get().switchSession(remaining[0].id);
    }
    set({ sessions: remaining });
  },

  renameSession: async (id, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    const now = Date.now();
    if (id === get().activeSessionId) {
      set((state) => ({
        sessionName: trimmed,
        sessions: state.sessions.map((s) =>
          s.id === id ? { ...s, name: trimmed, updatedAt: now } : s
        ),
      }));

      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }

      const s = get();
      await saveSessionToDB({
        id: s.activeSessionId,
        name: trimmed,
        updatedAt: now,
        leftView: s.leftView,
        rightView: s.rightView,
        direction: s.direction,
        noteBg: s.noteBg,
        noteStrokes: s.noteStrokes,
        noteStickies: s.noteStickies,
        noteMathItems: s.noteMathItems,
        noteSnapshot: s.noteSnapshot,
        pdfFileName: s.pdfFileName,
        pdfBytes: s.pdfBytes,
        pdfPageNum: s.pdfPageNum,
        pdfScale: s.pdfScale,
        pdfAnnotations: s.pdfAnnotations,
      });
    } else {
      const existing = await loadSessionFromDB(id);
      if (!existing) return;
      await saveSessionToDB({ ...existing, name: trimmed, updatedAt: now });
    }

    const sessions = await listSessionsFromDB();
    set({ sessions });
  },

  setPaneView: (side, nextView) => {
    set((state) => {
      if (side === 'left') {
        if (state.leftView === nextView) return state;
        if (state.rightView === nextView) {
          return { leftView: nextView, rightView: state.leftView };
        }
        return { leftView: nextView };
      } else {
        if (state.rightView === nextView) return state;
        if (state.leftView === nextView) {
          return { rightView: nextView, leftView: state.rightView };
        }
        return { rightView: nextView };
      }
    });
    scheduleSave(get);
  },

  setPreset: (left, right) => {
    set((state) => {
      if (left === right) return state;
      return { leftView: left, rightView: right, spotlight: null };
    });
    scheduleSave(get);
  },

  toggleDirection: () => {
    set((state) => ({
      direction: state.direction === 'horizontal' ? 'vertical' : 'horizontal',
    }));
    scheduleSave(get);
  },

  toggleSpotlight: (side) =>
    set((state) => ({
      spotlight: state.spotlight === side ? null : side,
    })),

  setTool: (tool) =>
    set((state) => ({
      tool,
      lastShapeTool:
        tool === 'shape3d' || tool === 'wave' || tool === 'axis' || tool === 'physics'
          ? tool
          : state.lastShapeTool,
    })),
  setColor: (color) => set({ color }),
  setStrokeWidth: (strokeWidth) => set({ strokeWidth }),
  toggleShapeRecognition: () =>
    set((state) => ({ shapeRecognition: !state.shapeRecognition })),
  togglePencilOnlyMode: () =>
    set((state) => ({ pencilOnlyMode: !state.pencilOnlyMode })),
  setActiveShape3D: (activeShape3D) => set({ activeShape3D }),
  setActiveShape3DView: (activeShape3DView) => set({ activeShape3DView }),
  setWaveType: (waveType) => set({ waveType }),
  setWaveCycles: (cycles) =>
    set({ waveCycles: Number.isFinite(cycles) ? Math.min(20, Math.max(0.25, cycles)) : 2 }),
  setActiveAxisConfig: (partial) =>
    set((state) => ({
      activeAxisConfig: { ...state.activeAxisConfig, ...partial },
    })),
  setLineStyle: (partial) =>
    set((state) => ({
      lineStyle: { ...state.lineStyle, ...partial },
    })),
  setActivePhysicsConfig: (partial) =>
    set((state) => ({
      activePhysicsConfig: { ...state.activePhysicsConfig, ...partial },
    })),
  setMathModalOpen: (mathModalOpen) => set({ mathModalOpen }),
  setPendingMathLatex: (pendingMathLatex) => set({ pendingMathLatex }),
  setShapesModalOpen: (shapesModalOpen) => set({ shapesModalOpen }),
  setLastShapeTool: (lastShapeTool) => set({ lastShapeTool }),

  setNoteBg: (noteBg) => {
    set((state) => {
      if (state.noteBg === noteBg) return state;
      const swapBW = (c?: string) =>
        c === '#0f172a' ? '#ffffff' : c === '#ffffff' ? '#0f172a' : c;

      return {
        noteBg,
        color: swapBW(state.color) || state.color,
        noteStrokes: state.noteStrokes.map((s) => ({
          ...s,
          color: swapBW(s.color) || s.color,
          fillColor: swapBW((s as any).fillColor),
        })),
        noteMathItems: state.noteMathItems.map((m) => ({
          ...m,
          color: swapBW(m.color),
        })),
      };
    });
    scheduleSave(get);
  },

  setNoteStrokes: (updater) => {
    set((state) => ({
      noteStrokes: typeof updater === 'function' ? updater(state.noteStrokes) : updater,
    }));
    scheduleSave(get);
  },

  setNoteStickies: (updater) => {
    set((state) => ({
      noteStickies:
        typeof updater === 'function' ? updater(state.noteStickies) : updater,
    }));
    scheduleSave(get);
  },

  setNoteMathItems: (updater) => {
    set((state) => ({
      noteMathItems:
        typeof updater === 'function' ? updater(state.noteMathItems) : updater,
    }));
    scheduleSave(get);
  },

  setNoteSnapshot: (noteSnapshot) => {
    set({ noteSnapshot });
    scheduleSave(get);
  },

  sendSnapshotToNote: (dataUrl) => {
    set((state) => {
      const noteVisible = state.leftView === 'note' || state.rightView === 'note';
      if (!noteVisible) {
        return {
          noteSnapshot: dataUrl,
          rightView: state.leftView === 'camera' ? 'note' : state.rightView,
          leftView: state.rightView === 'camera' ? 'note' : state.leftView,
        };
      }
      return { noteSnapshot: dataUrl };
    });
    scheduleSave(get);
  },

  setPdfDocumentData: (pdfFileName, pdfBytes) => {
    set({
      pdfFileName,
      pdfBytes,
      pdfPageNum: 1,
      pdfAnnotations: {},
    });
    scheduleSave(get);
  },

  setPdfPageNum: (page) => {
    set((state) => ({
      pdfPageNum: typeof page === 'function' ? page(state.pdfPageNum) : page,
    }));
    scheduleSave(get);
  },

  setPdfScale: (scale) => {
    set((state) => ({
      pdfScale: typeof scale === 'function' ? scale(state.pdfScale) : scale,
    }));
    scheduleSave(get);
  },

  setPdfAnnotations: (updater) => {
    set((state) => ({
      pdfAnnotations:
        typeof updater === 'function' ? updater(state.pdfAnnotations) : updater,
    }));
    scheduleSave(get);
  },
}));
