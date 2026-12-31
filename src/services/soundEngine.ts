/**
 * Lightweight UI sound engine.
 *
 * Built-in packs are synthesized with WebAudio at play time (a few oscillators,
 * no audio files, no network, no extra dependency). Custom packs use the user's
 * own WAV/OGG/MP3 files, stored in IndexedDB and decoded lazily on first play.
 * Nothing is created until the first sound is actually played.
 */

export const SOUND_EVENTS = [
  "click",
  "success",
  "error",
  "warning",
  "boost",
  "gameDetected",
  "sessionStart",
  "sessionEnd",
  "optimized",
  "themeChanged",
  "settingsSaved",
  "dialogOpen",
  "dialogClose",
  "hover",
] as const;

export type SoundEvent = (typeof SOUND_EVENTS)[number];

export const BUILTIN_PACK_IDS = ["default", "cyber", "soft", "gaming", "christmas"] as const;
export type BuiltinPackId = (typeof BUILTIN_PACK_IDS)[number];

export const PACK_NAME_KEY: Record<string, string> = {
  default: "sound.pack.default",
  cyber: "sound.pack.cyber",
  soft: "sound.pack.soft",
  gaming: "sound.pack.gaming",
  christmas: "sound.pack.christmas",
};

export const MAX_SOUND_FILE_BYTES = 1.5 * 1024 * 1024;
export const SOUND_ACCEPT = ".wav,.ogg,.mp3,audio/wav,audio/ogg,audio/mpeg";

export function fileExtAllowed(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith(".wav") || lower.endsWith(".ogg") || lower.endsWith(".mp3");
}

interface Tone {
  f: number;
  to?: number;
  d: number;
  at?: number;
  type?: OscillatorType;
  v?: number;
}

const bell = (f: number, d = 0.45, v = 0.45): Tone[] => [
  { f, d, type: "sine", v },
  { f: f * 2.01, d: d * 0.55, type: "sine", v: v * 0.35 },
  { f: f * 3.02, d: d * 0.3, type: "sine", v: v * 0.14 },
];

function notes(freqs: number[], step: number, d: number, type: OscillatorType = "sine", v = 0.5): Tone[] {
  return freqs.map((f, i) => ({ f, at: i * step, d, type, v }));
}

const DEFAULT_RECIPES: Record<SoundEvent, Tone[]> = {
  click: [{ f: 880, to: 760, d: 0.045, type: "triangle", v: 0.45 }],
  success: notes([659.25, 880], 0.075, 0.12, "sine", 0.5),
  error: [
    { f: 220, to: 150, d: 0.16, type: "sawtooth", v: 0.32 },
    { f: 180, to: 130, d: 0.18, at: 0.11, type: "sawtooth", v: 0.28 },
  ],
  warning: [
    { f: 660, d: 0.08, type: "triangle", v: 0.5 },
    { f: 660, d: 0.08, at: 0.14, type: "triangle", v: 0.5 },
  ],
  boost: notes([523.25, 659.25, 783.99, 1046.5], 0.065, 0.11, "triangle", 0.5),
  gameDetected: notes([783.99, 987.77], 0.09, 0.14, "sine", 0.5),
  sessionStart: notes([440, 554.37, 659.25, 880], 0.085, 0.13, "triangle", 0.48),
  sessionEnd: notes([659.25, 554.37, 440], 0.09, 0.15, "triangle", 0.45),
  optimized: notes([587.33, 783.99, 1046.5], 0.07, 0.13, "sine", 0.5),
  themeChanged: [{ f: 740, to: 988, d: 0.12, type: "sine", v: 0.42 }],
  settingsSaved: notes([587.33, 880], 0.065, 0.12, "sine", 0.45),
  dialogOpen: [{ f: 520, to: 660, d: 0.08, type: "sine", v: 0.32 }],
  dialogClose: [{ f: 660, to: 520, d: 0.08, type: "sine", v: 0.32 }],
  hover: [{ f: 1200, d: 0.025, type: "sine", v: 0.18 }],
};

const CYBER_RECIPES: Record<SoundEvent, Tone[]> = {
  click: [{ f: 1400, to: 900, d: 0.045, type: "square", v: 0.22 }],
  success: [
    { f: 880, to: 1320, d: 0.09, type: "sawtooth", v: 0.25 },
    { f: 1320, d: 0.11, at: 0.07, type: "square", v: 0.16 },
  ],
  error: [{ f: 300, to: 110, d: 0.2, type: "square", v: 0.24 }],
  warning: [
    { f: 980, d: 0.05, type: "square", v: 0.24 },
    { f: 980, d: 0.05, at: 0.09, type: "square", v: 0.24 },
  ],
  boost: notes([440, 660, 880, 1320, 1760], 0.05, 0.08, "sawtooth", 0.25),
  gameDetected: notes([660, 990], 0.07, 0.1, "square", 0.22),
  sessionStart: notes([330, 495, 660, 990], 0.06, 0.1, "sawtooth", 0.24),
  sessionEnd: notes([990, 660, 330], 0.065, 0.1, "sawtooth", 0.22),
  optimized: notes([660, 880, 1320], 0.055, 0.09, "square", 0.22),
  themeChanged: [{ f: 990, to: 1980, d: 0.1, type: "sawtooth", v: 0.22 }],
  settingsSaved: notes([784, 1175], 0.055, 0.09, "square", 0.2),
  dialogOpen: [{ f: 990, to: 1320, d: 0.06, type: "square", v: 0.18 }],
  dialogClose: [{ f: 1320, to: 990, d: 0.06, type: "square", v: 0.18 }],
  hover: [{ f: 1760, d: 0.02, type: "square", v: 0.1 }],
};

const SOFT_RECIPES: Record<SoundEvent, Tone[]> = {
  click: [{ f: 600, to: 520, d: 0.05, type: "sine", v: 0.28 }],
  success: notes([523.25, 659.25], 0.09, 0.16, "sine", 0.3),
  error: [{ f: 196, to: 147, d: 0.2, type: "sine", v: 0.32 }],
  warning: [{ f: 440, d: 0.12, type: "sine", v: 0.34 }],
  boost: notes([392, 523.25, 659.25], 0.08, 0.15, "sine", 0.3),
  gameDetected: notes([523.25, 659.25], 0.1, 0.18, "sine", 0.28),
  sessionStart: notes([392, 493.88, 587.33], 0.095, 0.16, "sine", 0.28),
  sessionEnd: notes([587.33, 493.88, 392], 0.095, 0.16, "sine", 0.26),
  optimized: notes([523.25, 659.25], 0.085, 0.15, "sine", 0.3),
  themeChanged: [{ f: 659, to: 784, d: 0.14, type: "sine", v: 0.28 }],
  settingsSaved: [{ f: 587.33, d: 0.1, type: "sine", v: 0.28 }],
  dialogOpen: [{ f: 440, to: 523, d: 0.09, type: "sine", v: 0.2 }],
  dialogClose: [{ f: 523, to: 440, d: 0.09, type: "sine", v: 0.2 }],
  hover: [{ f: 900, d: 0.025, type: "sine", v: 0.1 }],
};

const GAMING_RECIPES: Record<SoundEvent, Tone[]> = {
  click: [{ f: 440, to: 330, d: 0.05, type: "sawtooth", v: 0.26 }],
  success: notes([392, 523.25, 659.25], 0.07, 0.1, "sawtooth", 0.26),
  error: [
    { f: 196, to: 146.83, d: 0.14, type: "sawtooth", v: 0.3 },
    { f: 146.83, d: 0.16, at: 0.12, type: "sawtooth", v: 0.28 },
  ],
  warning: [
    { f: 523.25, d: 0.09, type: "square", v: 0.26 },
    { f: 523.25, d: 0.09, at: 0.13, type: "square", v: 0.26 },
  ],
  boost: notes([392, 523.25, 659.25, 783.99, 1046.5], 0.06, 0.1, "sawtooth", 0.27),
  gameDetected: notes([523.25, 783.99], 0.08, 0.12, "square", 0.24),
  sessionStart: notes([329.63, 440, 523.25, 659.25], 0.075, 0.11, "sawtooth", 0.26),
  sessionEnd: notes([659.25, 523.25, 440, 329.63], 0.08, 0.12, "sawtooth", 0.24),
  optimized: notes([440, 554.37, 659.25, 880], 0.065, 0.1, "sawtooth", 0.26),
  themeChanged: [{ f: 440, to: 880, d: 0.1, type: "sawtooth", v: 0.24 }],
  settingsSaved: notes([523.25, 783.99], 0.065, 0.1, "square", 0.22),
  dialogOpen: [{ f: 330, to: 440, d: 0.07, type: "square", v: 0.2 }],
  dialogClose: [{ f: 440, to: 330, d: 0.07, type: "square", v: 0.2 }],
  hover: [{ f: 700, d: 0.02, type: "square", v: 0.1 }],
};

const CHRISTMAS_RECIPES: Record<SoundEvent, Tone[]> = {
  click: bell(1318.5, 0.12, 0.25),
  success: [...bell(659.25, 0.3, 0.35), ...bell(783.99, 0.28, 0.3).map((t) => ({ ...t, at: 0.11 }))],
  error: bell(293.66, 0.25, 0.35),
  warning: [...bell(880, 0.2, 0.3), ...bell(880, 0.2, 0.3).map((t) => ({ ...t, at: 0.15 }))],
  boost: [
    ...bell(523.25, 0.25, 0.3),
    ...bell(659.25, 0.25, 0.3).map((t) => ({ ...t, at: 0.09 })),
    ...bell(783.99, 0.25, 0.3).map((t) => ({ ...t, at: 0.18 })),
    ...bell(1046.5, 0.4, 0.34).map((t) => ({ ...t, at: 0.27 })),
  ],
  gameDetected: [...bell(783.99, 0.22, 0.3), ...bell(659.25, 0.22, 0.28).map((t) => ({ ...t, at: 0.1 }))],
  sessionStart: [
    ...bell(523.25, 0.2, 0.28),
    ...bell(659.25, 0.2, 0.28).map((t) => ({ ...t, at: 0.08 })),
    ...bell(783.99, 0.2, 0.28).map((t) => ({ ...t, at: 0.16 })),
    ...bell(1046.5, 0.32, 0.3).map((t) => ({ ...t, at: 0.24 })),
  ],
  sessionEnd: [
    ...bell(1046.5, 0.2, 0.28),
    ...bell(783.99, 0.2, 0.28).map((t) => ({ ...t, at: 0.09 })),
    ...bell(659.25, 0.34, 0.3).map((t) => ({ ...t, at: 0.18 })),
  ],
  optimized: [...bell(783.99, 0.22, 0.3), ...bell(1046.5, 0.36, 0.32).map((t) => ({ ...t, at: 0.1 }))],
  themeChanged: bell(1174.66, 0.28, 0.3),
  settingsSaved: [...bell(659.25, 0.18, 0.28), ...bell(987.77, 0.3, 0.3).map((t) => ({ ...t, at: 0.08 }))],
  dialogOpen: bell(987.77, 0.14, 0.22),
  dialogClose: bell(783.99, 0.14, 0.22),
  hover: [{ f: 1568, d: 0.03, type: "sine", v: 0.14 }],
};

export function recipe(pack: string, event: SoundEvent): Tone[] {
  switch (pack) {
    case "cyber":
      return CYBER_RECIPES[event];
    case "soft":
      return SOFT_RECIPES[event];
    case "gaming":
      return GAMING_RECIPES[event];
    case "christmas":
      return CHRISTMAS_RECIPES[event];
    default:
      return DEFAULT_RECIPES[event];
  }
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function ensureCtx(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Play synthesized tones. `volume` 0..1 (already squared for a natural curve). */
export function playTones(pack: string, event: SoundEvent, volume: number) {
  const ac = ensureCtx();
  if (!ac || !master) return;
  const tones = recipe(pack, event);
  const now = ac.currentTime;
  master.gain.value = Math.max(0, Math.min(1, volume)) * 0.55;
  for (const t of tones) {
    try {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      const start = now + (t.at ?? 0);
      const dur = Math.max(0.02, t.d);
      const peak = Math.max(0.0001, (t.v ?? 0.5) * 0.5);
      osc.type = t.type ?? "sine";
      osc.frequency.setValueAtTime(t.f, start);
      if (t.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, t.to), start + dur);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(peak, start + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    } catch {
      /* ignore a single failed tone */
    }
  }
}

// ---------------------------------------------------------------------------
// IndexedDB storage for custom sound files
// ---------------------------------------------------------------------------

const DB_NAME = "rasti-sounds";
const STORE = "files";
const bufferCache = new Map<string, AudioBuffer>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (e) {
      reject(e);
    }
  });
}

async function idbPut(key: string, value: Blob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  bufferCache.delete(key);
}

async function idbGet(key: string): Promise<Blob | null> {
  const db = await openDb();
  const value = await new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve((req.result as Blob) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return value;
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  db.close();
  bufferCache.delete(key);
}

/** Store an imported sound file (already validated) under a pack+event key. */
export async function storeSoundBlob(key: string, blob: Blob): Promise<void> {
  await idbPut(key, blob);
}

export async function deleteSoundBlob(key: string): Promise<void> {
  await idbDelete(key);
}

export async function readSoundBlob(key: string): Promise<Blob | null> {
  return idbGet(key);
}

/** Play a stored custom sound file (decoded lazily, cached in memory). */
export async function playCustomSound(key: string, volume: number) {
  const ac = ensureCtx();
  if (!ac || !master) return;
  try {
    let buffer = bufferCache.get(key);
    if (!buffer) {
      const blob = await idbGet(key);
      if (!blob) return;
      const data = await blob.arrayBuffer();
      buffer = await ac.decodeAudioData(data);
      bufferCache.set(key, buffer);
    }
    master.gain.value = Math.max(0, Math.min(1, volume)) * 0.7;
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.connect(master);
    src.start();
  } catch {
    /* unsupported or corrupt file: stays silent */
  }
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob | null> {
  try {
    const res = await fetch(dataUrl);
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}
