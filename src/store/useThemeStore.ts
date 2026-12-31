import { create } from "zustand";
import {
  applyThemeToDom,
  BUILTIN_THEMES,
  CHRISTMAS_ID,
  CHRISTMAS_THEME,
  loadThemePrefs,
  parseThemeJson,
  resolveTheme,
  saveThemePrefs,
  themeToJson,
  type CustomTheme,
  type ThemeColors,
  type ThemeDef,
  type ThemePrefs,
} from "../services/themeService";

interface ThemeStore extends ThemePrefs {
  /** Theme currently shown for preview (not saved). */
  previewId: string | null;
  /** True when the OS asks for reduced motion. */
  reducedMotion: boolean;
  init: () => void;
  preview: (id: string | null) => void;
  apply: (id: string) => void;
  toggleChristmas: () => void;
  leaveChristmas: () => void;
  setChristmas: (patch: Partial<ThemePrefs["christmas"]>) => void;
  setAnimations: (v: boolean) => void;
  setUltraLight: (v: boolean) => void;
  setSidebarCollapsed: (v: boolean) => void;
  addCustom: (theme: CustomTheme) => void;
  deleteCustom: (id: string) => void;
  duplicateCustom: (id: string) => string | null;
  importThemeJson: (text: string) => { ok: boolean; error?: string; theme?: CustomTheme };
  exportThemeJson: (id: string) => string | null;
  activeTheme: () => ThemeDef | null;
}

let motionQuery: MediaQueryList | null = null;

function syncDom(state: ThemeStore) {
  const id = state.previewId ?? state.selectedId;
  const resolved = resolveTheme(id, state.customThemes) ?? resolveTheme("midnight", []);
  if (resolved) applyThemeToDom(resolved.def.id, resolved.def.colors, resolved.light);
  const root = document.documentElement;
  const motionOk = state.animations && !state.ultraLight && !state.reducedMotion;
  root.classList.toggle("anim-off", !motionOk);
  root.classList.toggle("ultra-light", state.ultraLight);
}

function snapshotPrefs(s: ThemeStore): ThemePrefs {
  return {
    selectedId: s.selectedId,
    previousId: s.previousId,
    customThemes: s.customThemes,
    christmas: s.christmas,
    animations: s.animations,
    ultraLight: s.ultraLight,
    sidebarCollapsed: s.sidebarCollapsed,
  };
}

export const useThemeStore = create<ThemeStore>((set, get) => {
  /** Update state, persist and re-apply the DOM theme. */
  const commit = (patch: Partial<ThemeStore>) => {
    set(patch);
    const next = get();
    saveThemePrefs(snapshotPrefs(next));
    syncDom(next);
  };

  return {
    ...loadThemePrefs(),
    previewId: null,
    reducedMotion: false,

    init: () => {
      try {
        motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
        set({ reducedMotion: motionQuery.matches });
        motionQuery.addEventListener("change", (e) => {
          set({ reducedMotion: e.matches });
          syncDom(get());
        });
      } catch {
        /* matchMedia missing: keep defaults */
      }
      syncDom(get());
    },

    preview: (id) => {
      set({ previewId: id });
      syncDom(get());
    },

    apply: (id) => {
      if (!resolveTheme(id, get().customThemes)) return;
      const isChristmas = id === CHRISTMAS_ID;
      commit({
        selectedId: id,
        previewId: null,
        previousId: isChristmas ? get().selectedId : get().previousId,
      });
    },

    toggleChristmas: () => {
      const { selectedId, previousId, customThemes } = get();
      if (selectedId === CHRISTMAS_ID) {
        const back = previousId && previousId !== CHRISTMAS_ID && resolveTheme(previousId, customThemes) ? previousId : "midnight";
        commit({ selectedId: back, previewId: null, previousId: CHRISTMAS_ID });
      } else {
        commit({ selectedId: CHRISTMAS_ID, previewId: null, previousId: selectedId });
      }
    },

    leaveChristmas: () => {
      const { previousId, selectedId, customThemes } = get();
      if (selectedId !== CHRISTMAS_ID) return;
      const back = previousId && previousId !== CHRISTMAS_ID && resolveTheme(previousId, customThemes) ? previousId : "midnight";
      commit({ selectedId: back, previewId: null });
    },

    setChristmas: (patch) => commit({ christmas: { ...get().christmas, ...patch } }),
    setAnimations: (v) => commit({ animations: v }),
    setUltraLight: (v) => commit({ ultraLight: v }),
    setSidebarCollapsed: (v) => commit({ sidebarCollapsed: v }),

    addCustom: (theme) => {
      const list = get().customThemes.slice();
      const i = list.findIndex((t) => t.id === theme.id);
      if (i >= 0) list[i] = theme;
      else list.push(theme);
      commit({ customThemes: list });
    },

    deleteCustom: (id) => {
      const list = get().customThemes.filter((t) => t.id !== id);
      const wasActive = get().selectedId === id || get().previewId === id;
      commit({
        customThemes: list,
        ...(wasActive ? { selectedId: "midnight", previewId: null } : {}),
      });
    },

    duplicateCustom: (id) => {
      const src = get().customThemes.find((t) => t.id === id);
      if (!src) return null;
      const copy: CustomTheme = {
        ...src,
        id: `custom-${Date.now().toString(36)}${Math.floor(Math.random() * 99)}`,
        name: `${src.name} (${get().customThemes.length + 1})`,
        colors: { ...src.colors, chart: [...src.colors.chart] as ThemeColors["chart"] },
      };
      commit({ customThemes: [...get().customThemes, copy] });
      return copy.id;
    },

    importThemeJson: (text) => {
      const { theme, error } = parseThemeJson(text);
      if (!theme) return { ok: false, error: error === "invalid-json" ? "invalid-json" : "invalid-schema" };
      // Avoid overwriting an existing custom theme on import: always give a new id.
      const fresh: CustomTheme = { ...theme, id: `custom-${Date.now().toString(36)}${Math.floor(Math.random() * 99)}` };
      commit({ customThemes: [...get().customThemes, fresh] });
      return { ok: true, theme: fresh };
    },

    exportThemeJson: (id) => {
      const custom = get().customThemes.find((t) => t.id === id);
      if (custom) return themeToJson(custom);
      const builtin = [...BUILTIN_THEMES, CHRISTMAS_THEME].find((t) => t.id === id);
      if (!builtin) return null;
      return themeToJson({ id, name: builtin.id, version: 1, light: Boolean(builtin.light), colors: builtin.colors });
    },

    activeTheme: () => {
      const { previewId, selectedId, customThemes } = get();
      const r = resolveTheme(previewId ?? selectedId, customThemes);
      return r ? r.def : null;
    },
  };
});
