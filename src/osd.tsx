import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, isTauri, onConfig, onSnapshot } from "./services/api";
import type { AppConfig, Snapshot } from "./types";

function Osd() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);

  useEffect(() => {
    let disposed = false;
    const un: Array<() => void> = [];

    api
      .getConfig()
      .then((c) => {
        if (!disposed) setConfig(c);
      })
      .catch(() => {});
    api
      .getSnapshot()
      .then((s) => {
        if (!disposed && s) setSnap(s);
      })
      .catch(() => {});

    if (isTauri()) {
      onSnapshot((s) => setSnap(s)).then((fn) => (disposed ? fn() : un.push(fn)));
      onConfig((c) => setConfig(c)).then((fn) => (disposed ? fn() : un.push(fn)));
    } else {
      const id = window.setInterval(() => {
        api
          .getSnapshot()
          .then((s) => s && setSnap(s))
          .catch(() => {});
      }, 1500);
      un.push(() => window.clearInterval(id));
    }

    return () => {
      disposed = true;
      un.forEach((fn) => fn());
    };
  }, []);

  const osd = config?.osd;

  const rows = useMemo(() => {
    if (!snap || !osd) return [];
    const out: Array<{ label: string; value: string; color: string; big?: boolean }> = [];
    const fps = snap.fps?.fps ?? null;
    if (osd.show_fps) {
      out.push({
        label: "FPS",
        value: fps != null ? fps.toFixed(0) : "—",
        color: fps == null ? "#94a3b8" : fps >= 60 ? "#4ade80" : fps >= 30 ? "#facc15" : "#f87171",
        big: true,
      });
    }
    if (osd.show_frametime) {
      const ft = snap.fps?.frame_time_ms ?? null;
      out.push({
        label: "FRAMETIME",
        value: ft != null ? `${ft.toFixed(1)} ms` : "—",
        color: "#e2e8f0",
      });
    }
    if (osd.show_fps_low) {
      const low = snap.fps?.fps_low_1 ?? null;
      out.push({ label: "1% LOW", value: low != null ? low.toFixed(0) : "—", color: "#e2e8f0" });
    }
    if (osd.show_cpu) {
      out.push({ label: "CPU", value: `${snap.cpu.usage_percent.toFixed(0)} %`, color: "#38bdf8" });
    }
    if (osd.show_cpu_clock && snap.cpu.frequency_mhz > 0) {
      out.push({ label: "CPU CLK", value: `${(snap.cpu.frequency_mhz / 1000).toFixed(2)} GHz`, color: "#38bdf8" });
    }
    if (osd.show_temperature && snap.cpu.temperature_c != null) {
      out.push({ label: "CPU TEMP", value: `${snap.cpu.temperature_c.toFixed(0)} °C`, color: "#fbbf24" });
    }
    const gpu = snap.gpu;
    if (osd.show_gpu) {
      const g = gpu?.usage_percent ?? null;
      out.push({ label: "GPU", value: g != null ? `${g.toFixed(0)} %` : "—", color: "#34d399" });
    }
    if (osd.show_temperature && gpu?.temperature_c != null) {
      out.push({ label: "GPU TEMP", value: `${gpu.temperature_c.toFixed(0)} °C`, color: "#fbbf24" });
    }
    if (osd.show_gpu_details && gpu?.clock_mhz) {
      out.push({ label: "GPU CLK", value: `${gpu.clock_mhz} MHz`, color: "#34d399" });
    }
    if (osd.show_gpu_details && gpu?.dedicated_bytes != null) {
      const used = gpu.dedicated_bytes / 1024 ** 3;
      const total = gpu.memory_total_bytes ? gpu.memory_total_bytes / 1024 ** 3 : null;
      out.push({
        label: "VRAM",
        value: total ? `${used.toFixed(1)} / ${total.toFixed(0)} GB` : `${used.toFixed(1)} GB`,
        color: "#34d399",
      });
    }
    if (osd.show_fan) {
      const fan = gpu?.fan_percent ?? null;
      out.push({ label: "FAN", value: fan != null ? `${fan.toFixed(0)} %` : "—", color: "#fbbf24" });
    }
    if (osd.show_ram) {
      const usedGb = snap.memory.used_bytes / 1024 ** 3;
      const totalGb = snap.memory.total_bytes / 1024 ** 3;
      out.push({
        label: "RAM",
        value: `${snap.memory.percent.toFixed(0)} % · ${usedGb.toFixed(1)}/${totalGb.toFixed(0)} GB`,
        color: "#c4b5fd",
      });
    }
    if (osd.show_ping) {
      const ping = snap.ping ?? null;
      out.push({
        label: "PING",
        value: ping != null ? `${ping.toFixed(0)} ms` : "—",
        color: ping == null ? "#94a3b8" : ping < 60 ? "#4ade80" : ping < 120 ? "#facc15" : "#f87171",
      });
    }
    if (osd.show_clock) {
      const d = new Date();
      const p = (n: number) => String(n).padStart(2, "0");
      out.push({
        label: "TIME",
        value: `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`,
        color: "#94a3b8",
      });
    }
    return out;
  }, [snap, osd]);

  if (!osd || !osd.enabled) return null;

  const scale = osd.scale || 1;
  const game = osd.show_game ? snap?.active_game?.name ?? snap?.fps?.process_name ?? null : null;
  const pos = osd.position || "top_left";
  const justify = pos.endsWith("right") ? "flex-end" : pos === "top_center" ? "center" : "flex-start";
  const align = pos.startsWith("bottom") ? "flex-end" : "flex-start";

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        boxSizing: "border-box",
        padding: 4,
        display: "flex",
        justifyContent: justify,
        alignItems: align,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "inline-block",
          padding: `${8 * scale}px ${12 * scale}px`,
          borderRadius: 10,
          background: `rgba(8, 12, 22, ${osd.opacity})`,
          border: "1px solid rgba(139, 92, 246, 0.35)",
          fontFamily: "Consolas, 'Courier New', monospace",
          fontSize: 14 * scale,
          lineHeight: 1.45,
          color: "#e2e8f0",
          textShadow: "0 1px 2px rgba(0,0,0,0.8)",
          direction: "ltr",
          whiteSpace: "nowrap",
        }}
      >
        {game && (
          <div style={{ color: "#a78bfa", fontSize: "0.82em", marginBottom: 3, fontWeight: 600 }}>{game}</div>
        )}
        {rows.length === 0 ? (
          <div style={{ color: "#94a3b8" }}>RASTI OSD</div>
        ) : (
          rows.map((r) => (
            <div
              key={r.label}
              style={{
                color: r.color,
                fontWeight: r.big ? 700 : 500,
                fontSize: r.big ? "1.45em" : undefined,
                display: "flex",
                justifyContent: "space-between",
                gap: 14,
              }}
            >
              <span style={{ opacity: 0.85 }}>{r.label}</span>
              <span>{r.value}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

createRoot(document.getElementById("osd-root") as HTMLElement).render(
  <React.StrictMode>
    <Osd />
  </React.StrictMode>,
);
