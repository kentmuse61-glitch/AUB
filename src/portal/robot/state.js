import { create } from "zustand";

// Robot state is memory-only. It never grants an account role or persists chat.
export const useRobot = create((set) => ({
  open: false,
  history: [],
  mode: "guide",
  modelStatus: "idle",
  progress: 0,
  progressText: "",
  error: "",
  modelId: null,
  connection: null,
  openChat: () => set({ open: true }),
  closeChat: () => set({ open: false }),
  toggleChat: () => set((s) => ({ open: !s.open })),
  saveHistory: (history) => set({ history }),
  set: (patch) => set(patch),
}));
