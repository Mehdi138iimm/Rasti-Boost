import { create } from "zustand";
import { playSound } from "../services/soundService";
import type {
  AppConfig,
  GameSessionEvent,
  HistoryPoint,
  MetaInfo,
  PageKey,
  Snapshot,
  UpdateInfo,
} from "../types";

export interface Toast {
  id: number;
  message: string;
  kind: "info" | "success" | "error";
}

interface AppStore {
  snapshot: Snapshot | null;
  history: HistoryPoint[];
  config: AppConfig | null;
  meta: MetaInfo | null;
  page: PageKey;
  toasts: Toast[];
  event: GameSessionEvent | null;
  update: UpdateInfo | null;
  setUpdate: (u: UpdateInfo | null) => void;
  setPage: (p: PageKey) => void;
  setSnapshot: (s: Snapshot) => void;
  setHistory: (h: HistoryPoint[] | ((prev: HistoryPoint[]) => HistoryPoint[])) => void;
  setConfig: (c: AppConfig) => void;
  setMeta: (m: MetaInfo) => void;
  setEvent: (e: GameSessionEvent | null) => void;
  toast: (message: string, kind?: Toast["kind"]) => void;
  dismissToast: (id: number) => void;
}

const PAGES: PageKey[] = ["dashboard", "processes", "cpu", "ram", "overlays", "games", "profiles", "benchmark", "osd", "cleaner", "tips", "history", "settings"];

function pageFromHash(): PageKey {
  try {
    const h = window.location.hash.replace(/^#\/?/, "").split("?")[0];
    if ((PAGES as string[]).includes(h)) return h as PageKey;
  } catch {
    /* ignore */
  }
  return "dashboard";
}

let toastId = 1;

export const useAppStore = create<AppStore>((set) => ({
  snapshot: null,
  history: [],
  config: null,
  meta: null,
  page: pageFromHash(),
  toasts: [],
  event: null,
  update: null,
  setUpdate: (update) => set({ update }),
  setPage: (page) => set({ page }),
  setSnapshot: (snapshot) => set({ snapshot }),
  setHistory: (history) =>
    set((s) => ({ history: typeof history === "function" ? history(s.history) : history })),
  setConfig: (config) => set({ config }),
  setMeta: (meta) => set({ meta }),
  setEvent: (event) => set({ event }),
  toast: (message, kind = "info") => {
    playSound(kind === "success" ? "success" : kind === "error" ? "error" : "warning");
    const id = toastId++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, kind }] }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
