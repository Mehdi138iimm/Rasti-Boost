/**
 * Theme definitions and DOM theming.
 *
 * A theme is a plain set of colors. applyTheme() writes CSS variables on
 * <html>; styles.css maps Tailwind tokens (ink, neon, violet, slate, good...)
 * to those variables, so the whole UI follows the theme with one write and
 * zero React re-renders. Themes and preferences live in localStorage under
 * the "rasti.theme.v1" key (separate from the Rust optimization config).
 */

export interface ThemeColors {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  sidebar: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  good: string;
  warn: string;
  bad: string;
  chart: [string, string, string, string];
}

export interface ThemeDef {
  id: string;
  nameKey: string;
  seasonal?: boolean;
  light?: boolean;
  colors: ThemeColors;
}

export interface CustomTheme {
  id: string;
  name: string;
  version: 1;
  light: boolean;
  colors: ThemeColors;
}

export interface ThemePrefs {
  selectedId: string;
  previousId: string | null;
  customThemes: CustomTheme[];
  christmas: { decor: boolean; snow: boolean; density: number };
  animations: boolean;
  ultraLight: boolean;
  sidebarCollapsed: boolean;
}

export const THEME_STORAGE_KEY = "rasti.theme.v1";
export const CHRISTMAS_ID = "christmas";

export const BUILTIN_THEMES: ThemeDef[] = [
  {
    id: "midnight",
    nameKey: "theme.midnight",
    colors: {
      primary: "#38bdf8",
      secondary: "#8b5cf6",
      accent: "#38bdf8",
      background: "#05070f",
      sidebar: "#070b17",
      surface: "#111829",
      border: "#2a3556",
      text: "#e2e8f0",
      muted: "#94a3b8",
      good: "#34d399",
      warn: "#fbbf24",
      bad: "#f87171",
      chart: ["#38bdf8", "#8b5cf6", "#34d399", "#fbbf24"],
    },
  },
  {
    id: "obsidian",
    nameKey: "theme.obsidian",
    colors: {
      primary: "#e4e4e7",
      secondary: "#a1a1aa",
      accent: "#d4d4d8",
      background: "#060607",
      sidebar: "#09090b",
      surface: "#131316",
      border: "#2b2b31",
      text: "#ececef",
      muted: "#9a9aa3",
      good: "#4ade80",
      warn: "#fbbf24",
      bad: "#f87171",
      chart: ["#e4e4e7", "#a1a1aa", "#4ade80", "#fbbf24"],
    },
  },
  {
    id: "cyber",
    nameKey: "theme.cyber",
    colors: {
      primary: "#22e1ff",
      secondary: "#c026ff",
      accent: "#22e1ff",
      background: "#070313",
      sidebar: "#0a051b",
      surface: "#140a2b",
      border: "#3b1d6e",
      text: "#f1e9ff",
      muted: "#a48bd6",
      good: "#3ef2a1",
      warn: "#ffd23f",
      bad: "#ff5c7a",
      chart: ["#22e1ff", "#c026ff", "#3ef2a1", "#ffd23f"],
    },
  },
  {
    id: "aurora",
    nameKey: "theme.aurora",
    colors: {
      primary: "#2dd4bf",
      secondary: "#38bdf8",
      accent: "#4ade80",
      background: "#051412",
      sidebar: "#071a17",
      surface: "#0d2320",
      border: "#1d4a44",
      text: "#e3fbf6",
      muted: "#8fbdb5",
      good: "#4ade80",
      warn: "#fde047",
      bad: "#fb7185",
      chart: ["#4ade80", "#2dd4bf", "#38bdf8", "#a78bfa"],
    },
  },
  {
    id: "ocean",
    nameKey: "theme.ocean",
    colors: {
      primary: "#38bdf8",
      secondary: "#22d3ee",
      accent: "#0ea5e9",
      background: "#04101f",
      sidebar: "#061528",
      surface: "#0b2038",
      border: "#1c3f66",
      text: "#e0f2fe",
      muted: "#8ab3d4",
      good: "#34d399",
      warn: "#facc15",
      bad: "#fb7185",
      chart: ["#38bdf8", "#22d3ee", "#818cf8", "#34d399"],
    },
  },
  {
    id: "crimson",
    nameKey: "theme.crimson",
    colors: {
      primary: "#f43f5e",
      secondary: "#fb7185",
      accent: "#f43f5e",
      background: "#130609",
      sidebar: "#18080c",
      surface: "#240d12",
      border: "#521c25",
      text: "#fdecee",
      muted: "#c99aa1",
      good: "#34d399",
      warn: "#fbbf24",
      bad: "#ff6b6b",
      chart: ["#f43f5e", "#fb7185", "#fbbf24", "#34d399"],
    },
  },
  {
    id: "emerald",
    nameKey: "theme.emerald",
    colors: {
      primary: "#10b981",
      secondary: "#34d399",
      accent: "#10b981",
      background: "#03120b",
      sidebar: "#05180f",
      surface: "#0a2318",
      border: "#1a4a33",
      text: "#e6fbf0",
      muted: "#8fbfa8",
      good: "#4ade80",
      warn: "#fbbf24",
      bad: "#f87171",
      chart: ["#10b981", "#34d399", "#38bdf8", "#fbbf24"],
    },
  },
  {
    id: "amethyst",
    nameKey: "theme.amethyst",
    colors: {
      primary: "#a855f7",
      secondary: "#c084fc",
      accent: "#a78bfa",
      background: "#0c0717",
      sidebar: "#100a1f",
      surface: "#1b1030",
      border: "#3d2766",
      text: "#f3ecff",
      muted: "#b09bd4",
      good: "#4ade80",
      warn: "#fbbf24",
      bad: "#fb7185",
      chart: ["#a855f7", "#c084fc", "#38bdf8", "#f472b6"],
    },
  },
  {
    id: "solar",
    nameKey: "theme.solar",
    colors: {
      primary: "#f59e0b",
      secondary: "#fb923c",
      accent: "#fbbf24",
      background: "#160d04",
      sidebar: "#1b1005",
      surface: "#2a1908",
      border: "#5a3714",
      text: "#fff4e0",
      muted: "#d0b089",
      good: "#4ade80",
      warn: "#facc15",
      bad: "#f87171",
      chart: ["#f59e0b", "#fb923c", "#facc15", "#f87171"],
    },
  },
  {
    id: "minimal-light",
    nameKey: "theme.minimalLight",
    light: true,
    colors: {
      primary: "#2563eb",
      secondary: "#7c3aed",
      accent: "#0284c7",
      background: "#eef2f7",
      sidebar: "#f8fafc",
      surface: "#ffffff",
      border: "#cbd5e1",
      text: "#0f172a",
      muted: "#64748b",
      good: "#16a34a",
      warn: "#d97706",
      bad: "#dc2626",
      chart: ["#2563eb", "#7c3aed", "#16a34a", "#d97706"],
    },
  },
];

export const CHRISTMAS_THEME: ThemeDef = {
  id: CHRISTMAS_ID,
  nameKey: "theme.christmas",
  seasonal: true,
  colors: {
    primary: "#e11d48",
    secondary: "#22c55e",
    accent: "#7dd3fc",
    background: "#071226",
    sidebar: "#081530",
    surface: "#0f2140",
    border: "#23406e",
    text: "#eef6ff",
    muted: "#9fb8d9",
    good: "#34d399",
    warn: "#fbbf24",
    bad: "#fb7185",
    chart: ["#7dd3fc", "#e11d48", "#22c55e", "#fbbf24"],
  },
};

export const ALL_BUILTIN_THEMES: ThemeDef[] = [...BUILTIN_THEMES, CHRISTMAS_THEME];

export const DEFAULT_THEME_PREFS: ThemePrefs = {
  selectedId: "midnight",
  previousId: null,
  customThemes: [],
  christmas: { decor: true, snow: false, density: 40 },
  animations: true,
  ultraLight: false,
  sidebarCollapsed: false,
};

// ---------------------------------------------------------------------------
// Color helpers
// ---------------------------------------------------------------------------

export const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function normalizeHex(v: string): string | null {
  if (!HEX_RE.test(v)) return null;
  let h = v.slice(1).toLowerCase();
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return "#" + h;
}

function rgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex) ?? "#000000";
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

function toHex(r: number, g: number, b: number): string {
  const c = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Mix two hex colors: t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

// ---------------------------------------------------------------------------
// Apply theme
// ---------------------------------------------------------------------------

export function applyThemeToDom(id: string, colors: ThemeColors, light: boolean) {
  const root = document.documentElement;
  const s = root.style;
  const bg = colors.background;
  const surface = colors.surface;
  const border = colors.border;
  const text = colors.text;
  const muted = colors.muted;
  const towardText = light ? colors.background : "#ffffff";

  const set = (name: string, value: string) => s.setProperty(name, value);

  set("--t-bg-950", bg);
  set("--t-bg-900", mix(bg, surface, 0.3));
  set("--t-bg-850", mix(bg, surface, 0.55));
  set("--t-bg-800", surface);
  set("--t-bg-750", mix(surface, border, 0.5));
  set("--t-bg-700", border);
  set("--t-bg-600", mix(border, text, 0.16));
  set("--t-bg-500", mix(border, text, 0.32));

  set("--t-sidebar", colors.sidebar);
  set("--t-surface-1", mix(surface, towardText, light ? 0.0 : 0.02));
  set("--t-surface-2", mix(surface, bg, light ? 0.0 : 0.45));
  set("--t-border", border);

  set("--t-text-strong", light ? mix(text, "#000000", 0.1) : mix(text, "#ffffff", 0.45));
  set("--t-text", text);
  set("--t-text-soft", mix(text, muted, 0.45));
  set("--t-muted", muted);
  set("--t-muted-2", mix(muted, bg, light ? 0.3 : 0.42));

  set("--t-accent", colors.accent);
  set("--t-accent-2", mix(colors.accent, bg, light ? 0.18 : 0.14));
  set("--t-accent-soft", mix(colors.accent, light ? "#000000" : "#ffffff", light ? 0.25 : 0.35));
  set("--t-accent-softer", mix(colors.accent, light ? "#000000" : "#ffffff", light ? 0.42 : 0.6));

  set("--t-secondary", colors.secondary);
  set("--t-secondary-2", mix(colors.secondary, bg, light ? 0.18 : 0.14));
  set("--t-secondary-soft", mix(colors.secondary, light ? "#000000" : "#ffffff", light ? 0.25 : 0.35));
  set("--t-secondary-softer", mix(colors.secondary, light ? "#000000" : "#ffffff", light ? 0.42 : 0.6));

  set("--t-good", colors.good);
  set("--t-warn", colors.warn);
  set("--t-bad", colors.bad);

  set("--t-chart-1", colors.chart[0]);
  set("--t-chart-2", colors.chart[1]);
  set("--t-chart-3", colors.chart[2]);
  set("--t-chart-4", colors.chart[3]);
  set("--t-primary-red", colors.primary);

  s.colorScheme = light ? "light" : "dark";
  root.dataset.theme = id;
  root.dataset.light = light ? "true" : "false";
}

export function resolveTheme(id: string, custom: CustomTheme[]): { def: ThemeDef; light: boolean } | null {
  const builtin = ALL_BUILTIN_THEMES.find((t) => t.id === id);
  if (builtin) return { def: builtin, light: Boolean(builtin.light) };
  const c = custom.find((t) => t.id === id);
  if (c) return { def: { id: c.id, nameKey: c.name, light: c.light, colors: c.colors }, light: c.light };
  return null;
}

// ---------------------------------------------------------------------------
// Persistence + validation
// ---------------------------------------------------------------------------

export function loadThemePrefs(): ThemePrefs {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_THEME_PREFS, christmas: { ...DEFAULT_THEME_PREFS.christmas } };
    const parsed = JSON.parse(raw) as Partial<ThemePrefs>;
    const custom = Array.isArray(parsed.customThemes)
      ? parsed.customThemes.map((t) => sanitizeCustomTheme(t)).filter((t): t is CustomTheme => t !== null)
      : [];
    const selectedId =
      typeof parsed.selectedId === "string" && resolveTheme(parsed.selectedId, custom) ? parsed.selectedId : "midnight";
    return {
      selectedId,
      previousId: typeof parsed.previousId === "string" ? parsed.previousId : null,
      customThemes: custom,
      christmas: {
        decor: parsed.christmas?.decor !== false,
        snow: parsed.christmas?.snow === true,
        density: clampNumber(parsed.christmas?.density, 10, 120, 40),
      },
      animations: parsed.animations !== false,
      ultraLight: parsed.ultraLight === true,
      sidebarCollapsed: parsed.sidebarCollapsed === true,
    };
  } catch {
    return { ...DEFAULT_THEME_PREFS, christmas: { ...DEFAULT_THEME_PREFS.christmas } };
  }
}

export function saveThemePrefs(prefs: ThemePrefs) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* storage full or disabled: theme still works for this session */
  }
}

function clampNumber(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

const COLOR_KEYS: Array<keyof Omit<ThemeColors, "chart">> = [
  "primary",
  "secondary",
  "accent",
  "background",
  "sidebar",
  "surface",
  "border",
  "text",
  "muted",
  "good",
  "warn",
  "bad",
];

/** Validate an untrusted object (imported JSON) as a custom theme. Never executes content. */
export function sanitizeCustomTheme(raw: unknown): CustomTheme | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return null;
  const name = typeof obj.name === "string" ? obj.name.trim().slice(0, 60) : "";
  if (!name) return null;
  const c = obj.colors;
  if (!c || typeof c !== "object") return null;
  const src = c as Record<string, unknown>;
  const colors = {} as ThemeColors;
  for (const key of COLOR_KEYS) {
    const v = typeof src[key] === "string" ? normalizeHex(src[key] as string) : null;
    if (!v) return null;
    (colors as unknown as Record<string, string>)[key] = v;
  }
  const rawChart = Array.isArray(src.chart) ? src.chart : [];
  const chart: string[] = [];
  for (let i = 0; i < 4; i++) {
    const v = typeof rawChart[i] === "string" ? normalizeHex(rawChart[i] as string) : null;
    if (!v) return null;
    chart.push(v);
  }
  colors.chart = chart as [string, string, string, string];
  const id = typeof obj.id === "string" && /^[a-zA-Z0-9_-]{4,40}$/.test(obj.id) ? obj.id : `custom-${Date.now().toString(36)}`;
  return { id, name, version: 1, light: obj.light === true, colors };
}

export function themeToJson(theme: CustomTheme): string {
  return JSON.stringify({ name: theme.name, version: 1, light: theme.light, colors: theme.colors }, null, 2);
}

export function parseThemeJson(text: string): { theme?: CustomTheme; error?: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: "invalid-json" };
  }
  const theme = sanitizeCustomTheme(data);
  if (!theme) return { error: "invalid-schema" };
  return { theme };
}

export function downloadJson(filename: string, json: string) {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
