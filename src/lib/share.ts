import type { BenchmarkRun, SessionReport } from "../types";
import { api, isTauri } from "../services/api";

export const REPO_URL = "https://github.com/Mehdi138iimm/Rasti-Boost";

function fmt(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "N/A";
  return n.toFixed(digits);
}

export function buildSessionShareText(s: SessionReport): string {
  const dur = Math.max(0, Math.floor(s.duration_secs));
  const mins = Math.floor(dur / 60);
  const secs = dur % 60;
  return [
    `RASTI BOOST — Session report`,
    `Game: ${s.game_name || "Unknown"}`,
    `Mode: ${s.mode} · Duration: ${mins}m ${secs}s`,
    `CPU avg ${fmt(s.avg_cpu)}% (peak ${fmt(s.peak_cpu, 0)}%)`,
    `RAM avg ${fmt(s.avg_ram_percent)}% (peak ${fmt(s.peak_ram_percent, 0)}%)`,
    `GPU avg ${fmt(s.avg_gpu)}%`,
    `Actions: ${s.actions_applied} · Restored: ${s.restored_count}`,
    REPO_URL,
  ].join("\n");
}

export function buildBenchmarkShareText(r: BenchmarkRun): string {
  return [
    `RASTI BOOST — Benchmark: ${r.label}`,
    r.game_name ? `Game: ${r.game_name}` : null,
    `Mode: ${r.mode} · Duration: ${r.duration_secs}s · Samples: ${r.sample_count}`,
    `Avg CPU ${fmt(r.avg_cpu)}% · Avg RAM ${fmt(r.avg_ram_percent)}% · Avg GPU ${fmt(r.avg_gpu)}%`,
    `FPS avg ${fmt(r.fps_avg)} · 1% low ${fmt(r.fps_low_1)} · Frame time ${fmt(r.frame_time_ms)} ms`,
    `Verdict data: ${r.reliable ? "reliable" : "too few samples"}`,
    REPO_URL,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back below */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function shareToTelegram(text: string): Promise<void> {
  const url = `https://t.me/share/url?url=${encodeURIComponent(REPO_URL)}&text=${encodeURIComponent(text)}`;
  if (isTauri()) {
    await api.openExternal(url);
  } else {
    window.open(url, "_blank", "noopener");
  }
}

export async function shareToDiscord(text: string): Promise<boolean> {
  // Discord has no public share URL: copy the report so it can be pasted.
  const ok = await copyText(text);
  if (ok && isTauri()) {
    try {
      await api.openExternal("https://discord.com/channels/@me");
    } catch {
      /* opening Discord is optional */
    }
  }
  return ok;
}
