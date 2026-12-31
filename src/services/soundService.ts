/**
 * Sound glue: decides whether a sound may play (enabled, volume, event toggle,
 * Ultra Lightweight Mode, game auto-mute) and routes to a built-in pack or a
 * custom audio file.
 */
import { useThemeStore } from "../store/useThemeStore";
import { useSoundStore } from "../store/useSoundStore";
import { playCustomSound, playTones, type SoundEvent } from "./soundEngine";

/** Registered by App so the engine can mute itself during game sessions. */
let gameActive = false;
export function setGameActiveForSound(active: boolean) {
  gameActive = active;
}

const lastPlayed = new Map<string, number>();

export function playSound(event: SoundEvent, opts?: { force?: boolean }) {
  const s = useSoundStore.getState();
  if (!opts?.force) {
    if (!s.enabled) return;
    if (s.events[event] === false) return;
    if (event === "hover" && !s.hover) return;
    const ultra = useThemeStore.getState().ultraLight;
    if (ultra) return;
    if (gameActive && s.gameMute && event !== "sessionEnd") return;
  }
  const now = performance.now();
  const last = lastPlayed.get(event) ?? 0;
  if (!opts?.force && now - last < 35) return;
  lastPlayed.set(event, now);

  const vol = (s.volume / 100) ** 1.6;
  if (vol <= 0 && !opts?.force) return;

  const effective = opts?.force ? 0.8 : vol;
  if (s.packId.startsWith("custom:")) {
    const pack = s.customPacks.find((p) => `custom:${p.id}` === s.packId);
    if (pack && pack.events[event]) {
      void playCustomSound(`${pack.id}:${event}`, effective);
      return;
    }
  }
  playTones(s.packId, event, effective);
}
