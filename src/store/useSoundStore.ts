import { create } from "zustand";
import {
  blobToDataUrl,
  BUILTIN_PACK_IDS,
  dataUrlToBlob,
  deleteSoundBlob,
  fileExtAllowed,
  MAX_SOUND_FILE_BYTES,
  readSoundBlob,
  SOUND_EVENTS,
  storeSoundBlob,
  type SoundEvent,
} from "../services/soundEngine";

export interface CustomPack {
  id: string;
  name: string;
  events: Partial<Record<SoundEvent, { name: string }>>;
}

export interface SoundPrefs {
  enabled: boolean;
  volume: number;
  hover: boolean;
  gameMute: boolean;
  events: Record<string, boolean>;
  packId: string;
  customPacks: CustomPack[];
}

const STORAGE_KEY = "rasti.sound.v1";

function defaults(): SoundPrefs {
  const events: Record<string, boolean> = {};
  for (const e of SOUND_EVENTS) events[e] = true;
  events.hover = false;
  return { enabled: false, volume: 60, hover: false, gameMute: true, events, packId: "default", customPacks: [] };
}

function loadPrefs(): SoundPrefs {
  const base = defaults();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<SoundPrefs>;
    const packs: CustomPack[] = Array.isArray(p.customPacks)
      ? p.customPacks
          .filter((x) => x && typeof x === "object" && typeof x.id === "string" && typeof x.name === "string")
          .map((x) => ({
            id: x.id,
            name: String(x.name).slice(0, 40),
            events: x.events && typeof x.events === "object" ? x.events : {},
          }))
      : [];
    const packId = typeof p.packId === "string" && (BUILTIN_PACK_IDS.includes(p.packId as never) || p.packId.startsWith("custom:")) ? p.packId : "default";
    return {
      enabled: p.enabled === true,
      volume: typeof p.volume === "number" && Number.isFinite(p.volume) ? Math.max(0, Math.min(100, Math.round(p.volume))) : 60,
      hover: p.hover === true,
      gameMute: p.gameMute !== false,
      events: { ...base.events, ...(p.events && typeof p.events === "object" ? p.events : {}) },
      packId,
      customPacks: packs,
    };
  } catch {
    return base;
  }
}

interface SoundStore extends SoundPrefs {
  init: () => void;
  set: (patch: Partial<SoundPrefs>) => void;
  setEvent: (ev: SoundEvent, on: boolean) => void;
  selectPack: (packId: string) => void;
  createPack: (name: string) => string;
  renamePack: (id: string, name: string) => void;
  removePack: (id: string) => Promise<void>;
  assignFile: (packId: string, ev: SoundEvent, file: File) => Promise<{ ok: boolean; error?: string }>;
  clearFile: (packId: string, ev: SoundEvent) => Promise<void>;
  reset: () => void;
  exportPacks: () => Promise<string>;
  importPacks: (text: string) => Promise<{ ok: boolean; error?: string; count?: number }>;
}

export const useSoundStore = create<SoundStore>((set, get) => {
  const persist = (patch: Partial<SoundStore>) => {
    set(patch);
    const s = get();
    const prefs: SoundPrefs = {
      enabled: s.enabled,
      volume: s.volume,
      hover: s.hover,
      gameMute: s.gameMute,
      events: s.events,
      packId: s.packId,
      customPacks: s.customPacks,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* ignore quota errors */
    }
  };

  return {
    ...loadPrefs(),
    init: () => set(loadPrefs()),
    set: (patch) => persist(patch),
    setEvent: (ev, on) => persist({ events: { ...get().events, [ev]: on } }),
    selectPack: (packId) => persist({ packId }),
    createPack: (name) => {
      const id = `p${Date.now().toString(36)}${Math.floor(Math.random() * 99)}`;
      const pack: CustomPack = { id, name: name.trim().slice(0, 40) || "Custom", events: {} };
      persist({ customPacks: [...get().customPacks, pack] });
      return id;
    },
    renamePack: (id, name) =>
      persist({
        customPacks: get().customPacks.map((p) => (p.id === id ? { ...p, name: name.trim().slice(0, 40) || p.name } : p)),
      }),
    removePack: async (id) => {
      const pack = get().customPacks.find((p) => p.id === id);
      if (pack) {
        for (const ev of Object.keys(pack.events)) await deleteSoundBlob(`${id}:${ev}`);
      }
      const wasSelected = get().packId === `custom:${id}`;
      persist({
        customPacks: get().customPacks.filter((p) => p.id !== id),
        ...(wasSelected ? { packId: "default" } : {}),
      });
    },
    assignFile: async (packId, ev, file) => {
      if (!fileExtAllowed(file.name)) return { ok: false, error: "type" };
      if (file.size <= 0 || file.size > MAX_SOUND_FILE_BYTES) return { ok: false, error: "size" };
      try {
        await storeSoundBlob(`${packId}:${ev}`, file);
      } catch {
        return { ok: false, error: "storage" };
      }
      persist({
        customPacks: get().customPacks.map((p) =>
          p.id === packId ? { ...p, events: { ...p.events, [ev]: { name: file.name.slice(0, 60) } } } : p,
        ),
      });
      return { ok: true };
    },
    clearFile: async (packId, ev) => {
      await deleteSoundBlob(`${packId}:${ev}`);
      persist({
        customPacks: get().customPacks.map((p) => {
          if (p.id !== packId) return p;
          const events = { ...p.events };
          delete events[ev];
          return { ...p, events };
        }),
      });
    },
    reset: () => persist(defaults()),
    exportPacks: () => buildSoundPacksExport(get().customPacks),
    importPacks: async (text) => {
      // Implemented in a separate helper below to keep the store readable.
      return importPacksInto(text, get, persist);
    },
  };
});

// ---------------------------------------------------------------------------
// Export / import of custom sound packs (config + embedded audio as data URL)
// ---------------------------------------------------------------------------

async function importPacksInto(
  text: string,
  get: () => SoundStore,
  persist: (patch: Partial<SoundStore>) => void,
): Promise<{ ok: boolean; error?: string; count?: number }> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "invalid-json" };
  }
  const obj = data as { version?: unknown; packs?: unknown };
  if (obj.version !== 1 || !Array.isArray(obj.packs)) return { ok: false, error: "invalid-schema" };
  let count = 0;
  const next = get().customPacks.slice();
  for (const raw of obj.packs.slice(0, 20)) {
    if (!raw || typeof raw !== "object") continue;
    const p = raw as { id?: unknown; name?: unknown; events?: unknown };
    if (typeof p.name !== "string") continue;
    const id = `p${Date.now().toString(36)}${Math.floor(Math.random() * 999)}_${count}`;
    const pack: CustomPack = { id, name: p.name.trim().slice(0, 40) || "Imported", events: {} };
    if (p.events && typeof p.events === "object") {
      for (const ev of SOUND_EVENTS) {
        const item = (p.events as Record<string, { name?: unknown; file?: unknown }>)[ev];
        if (!item || typeof item !== "object") continue;
        if (typeof item.file !== "string" || !item.file.startsWith("data:")) continue;
        if (item.file.length > MAX_SOUND_FILE_BYTES * 1.5) continue;
        const blob = await dataUrlToBlob(item.file);
        if (!blob || blob.size === 0 || blob.size > MAX_SOUND_FILE_BYTES) continue;
        try {
          await storeSoundBlob(`${id}:${ev}`, blob);
          pack.events[ev] = { name: typeof item.name === "string" ? item.name.slice(0, 60) : ev };
        } catch {
          /* skip this sound */
        }
      }
    }
    next.push(pack);
    count++;
  }
  persist({ customPacks: next });
  return { ok: true, count };
}

/** Build an export document that includes audio files as data URLs. */
export async function buildSoundPacksExport(packs: CustomPack[]): Promise<string> {
  const out: { version: 1; packs: Array<{ name: string; events: Record<string, { name: string; file?: string }> }> } = {
    version: 1,
    packs: [],
  };
  for (const p of packs) {
    const events: Record<string, { name: string; file?: string }> = {};
    for (const [ev, meta] of Object.entries(p.events)) {
      if (!meta) continue;
      const blob = await readSoundBlob(`${p.id}:${ev}`);
      const entry: { name: string; file?: string } = { name: meta.name };
      if (blob) entry.file = await blobToDataUrl(blob);
      events[ev] = entry;
    }
    out.packs.push({ name: p.name, events });
  }
  return JSON.stringify(out);
}
