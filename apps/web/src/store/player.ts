import { create } from "zustand";

interface PlayerState {
  currentSlug?: string;
  isPlaying: boolean;
  progress: number;
  setCurrent: (slug: string) => void;
  toggle: (slug: string) => void;
  seek: (progress: number) => void;
}

export const usePlayerStore = create<PlayerState>((set) => ({
  currentSlug: undefined,
  isPlaying: false,
  progress: 0.42,
  setCurrent: (slug) => set({ currentSlug: slug, isPlaying: true }),
  toggle: (slug) =>
    set((state) => ({
      currentSlug: slug,
      isPlaying: state.currentSlug === slug ? !state.isPlaying : true
    })),
  seek: (progress) => set({ progress: Math.min(1, Math.max(0, progress)) })
}));
