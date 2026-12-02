import { create } from 'zustand';

export type ViewType = 'pdf' | 'note' | 'camera';
export type DrawTool = 'select' | 'pen' | 'highlighter' | 'eraser';
export type PaneSide = 'left' | 'right';

interface BoardState {
  leftView: ViewType;
  rightView: ViewType;
  direction: 'horizontal' | 'vertical';
  spotlight: PaneSide | null;

  // Shared drawing toolbar state
  tool: DrawTool;
  color: string;
  strokeWidth: number;

  // Cross-module bridge: Camera snapshot -> Note
  pendingSnapshot: string | null;

  // Actions
  setPaneView: (side: PaneSide, nextView: ViewType) => void;
  setPreset: (left: ViewType, right: ViewType) => void;
  toggleDirection: () => void;
  toggleSpotlight: (side: PaneSide) => void;
  setTool: (tool: DrawTool) => void;
  setColor: (color: string) => void;
  setStrokeWidth: (width: number) => void;
  sendSnapshotToNote: (dataUrl: string) => void;
  consumeSnapshot: () => void;
}

export const useBoardStore = create<BoardState>((set) => ({
  leftView: 'pdf',
  rightView: 'note',
  direction: 'horizontal',
  spotlight: null,

  tool: 'pen',
  color: '#1d4ed8',
  strokeWidth: 3,

  pendingSnapshot: null,

  setPaneView: (side, nextView) =>
    set((state) => {
      if (side === 'left') {
        if (state.leftView === nextView) return state;
        // Singleton constraint: swap if rightView already has nextView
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
    }),

  setPreset: (left, right) =>
    set((state) => {
      if (left === right) return state;
      return { leftView: left, rightView: right, spotlight: null };
    }),

  toggleDirection: () =>
    set((state) => ({
      direction: state.direction === 'horizontal' ? 'vertical' : 'horizontal',
    })),

  toggleSpotlight: (side) =>
    set((state) => ({
      spotlight: state.spotlight === side ? null : side,
    })),

  setTool: (tool) => set({ tool }),
  setColor: (color) => set({ color }),
  setStrokeWidth: (strokeWidth) => set({ strokeWidth }),

  sendSnapshotToNote: (dataUrl) =>
    set((state) => {
      // Ensure Note is visible if possible, or just queue it for Note
      const noteVisible = state.leftView === 'note' || state.rightView === 'note';
      if (!noteVisible) {
        return {
          pendingSnapshot: dataUrl,
          rightView: state.leftView === 'camera' ? 'note' : state.rightView,
          leftView: state.rightView === 'camera' ? 'note' : state.leftView,
        };
      }
      return { pendingSnapshot: dataUrl };
    }),

  consumeSnapshot: () => set({ pendingSnapshot: null }),
}));
