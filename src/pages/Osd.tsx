import { useEffect, useMemo, useState } from "react";
import { Info, MonitorPlay, Radio } from "lucide-react";
import { useI18n } from "../i18n";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { OsdConfig } from "../types";
import { Badge, Card, Field, SwitchRow, inputClass } from "../components/ui";
import { formatClock } from "../lib/format";

const POSITIONS: OsdConfig["position"][] = [
  "top_left",
  "top_center",
  "top_right",
  "bottom_left",
  "bottom_right",
];

const TOGGLES: Array<{ key: keyof OsdConfig; label: string }> = [
  { key: "show_fps", label: "osd.show_fps" },
  { key: "show_frametime", label: "osd.show_frametime" },
  { key: "show_fps_low", label: "osd.show_fps_low" },
  { key: "show_cpu", label: "osd.show_cpu" },
  { key: "show_cpu_clock", label: "osd.show_cpu_clock" },
  { key: "show_gpu", label: "osd.show_gpu" },
  { key: "show_gpu_details", label: "osd.show_gpu_details" },
  { key: "show_temperature", label: "osd.show_temperature" },
  { key: "show_fan", label: "osd.show_fan" },
  { key: "show_ram", label: "osd.show_ram" },
  { key: "show_ping", label: "osd.show_ping" },
  { key: "show_clock", label: "osd.show_clock" },
  { key: "show_game", label: "osd.show_game" },
];

export default function OsdPage() {
  const { t, lang } = useI18n();
  const snapshot = useAppStore((s) => s.snapshot);
  const config = useAppStore((s) => s.config);
  const meta = useAppStore((s) => s.meta);
  const setConfig = useAppStore((s) => s.setConfig);
  const toast = useAppStore((s) => s.toast);

  const osd = config?.osd;
  const [pingHost, setPingHost] = useState(osd?.ping_host ?? "8.8.8.8");
  const [adminBusy, setAdminBusy] = useState(false);
  const elevated = snapshot?.summary.elevated ?? meta?.elevated ?? false;

  const requestAdmin = async () => {
    setAdminBusy(true);
    try {
      await api.relaunchAsAdmin();
    } catch {
      toast(t("osd.adminDeclined"), "error");
      setAdminBusy(false);
    }
  };

  useEffect(() => {
    if (osd?.ping_host != null) setPingHost(osd.ping_host);
  }, [osd?.ping_host]);

  const patch = async (p: Partial<OsdConfig>) => {
    if (!config || !config.osd) return;
    try {
      const next = await api.updateConfig({ ...config, osd: { ...config.osd, ...p } });
      setConfig(next);
    } catch (err) {
      toast(String(err), "error");
    }
  };

  const preview = useMemo(() => {
    if (!snapshot || !osd) return null;
    const fps = snapshot.fps?.fps ?? null;
    return {
      fps,
      frameTime: snapshot.fps?.frame_time_ms ?? null,
      low: snapshot.fps?.fps_low_1 ?? null,
      cpu: snapshot.cpu.usage_percent,
      cpuClock: snapshot.cpu.frequency_mhz,
      cpuTemp: snapshot.cpu.temperature_c,
      gpu: snapshot.gpu?.usage_percent ?? null,
      gpuTemp: snapshot.gpu?.temperature_c ?? null,
      gpuClock: snapshot.gpu?.clock_mhz ?? null,
      gpuFan: snapshot.gpu?.fan_percent ?? null,
      vramUsed: snapshot.gpu?.dedicated_bytes ?? null,
      vramTotal: snapshot.gpu?.memory_total_bytes ?? null,
      ram: snapshot.memory.percent,
      ramUsed: snapshot.memory.used_bytes,
      ramTotal: snapshot.memory.total_bytes,
      ping: snapshot.ping,
      clock: formatClock(Math.floor(Date.now() / 1000)),
      game: snapshot.active_game?.name ?? null,
    };
  }, [snapshot, osd]);

  if (!config || !osd) {
    return (
      <Card>
        <div className="text-sm text-slate-400 py-10 text-center">{t("common.loading")}</div>
      </Card>
    );
  }

  const fpsColor = (v: number | null) =>
    v == null ? "#94a3b8" : v >= 60 ? "#4ade80" : v >= 30 ? "#facc15" : "#f87171";

  return (
    <div className="flex flex-col gap-4">
      <div className="glass rounded-2xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-[12.5px] text-slate-300">
          <MonitorPlay className="w-4 h-4 text-neon-400" />
          {t("osd.title")}
          {meta?.fps_ready ? (
            <Badge tone="good">
              <Radio className="w-3 h-3" />
              {t("osd.monitorActive")}
            </Badge>
          ) : (
            <Badge tone="warn">{t("osd.monitorInactive")}</Badge>
          )}
        </div>
        <p className="text-[11.5px] text-slate-500 max-w-[680px] leading-5">{t("osd.subtitle")}</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_460px] gap-4">
        <Card title={t("osd.title")} icon={<MonitorPlay className="w-4 h-4" />}>
          <div className="flex flex-col gap-1">
            <SwitchRow
              label={t("osd.enable")}
              checked={osd.enabled}
              onChange={(v) => void patch({ enabled: v })}
            />
            <SwitchRow
              label={t("osd.keepOnTop")}
              checked={true}
              disabled
              onChange={() => {}}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              <Field label={t("osd.position")}>
                <select
                  value={osd.position}
                  onChange={(e) => void patch({ position: e.target.value as OsdConfig["position"] })}
                  className="w-full rounded-xl bg-ink-850/80 border border-ink-700/70 px-3 py-2 text-[12.5px] text-slate-100 outline-none focus:border-neon-400/60"
                >
                  {POSITIONS.map((p) => (
                    <option key={p} value={p}>
                      {t(`osd.${p}`)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("osd.pingHost")}>
                <input
                  value={pingHost}
                  onChange={(e) => setPingHost(e.target.value)}
                  onBlur={() => {
                    const v = pingHost.trim() || "8.8.8.8";
                    setPingHost(v);
                    if (v !== osd.ping_host) void patch({ ping_host: v });
                  }}
                  className={`${inputClass} ltr`}
                />
              </Field>
              <div className="flex flex-col gap-2 justify-end sm:col-span-2">
                <label className="text-[11px] text-slate-400">
                  {t("osd.opacity")}: <span className="ltr text-slate-200">{Math.round(osd.opacity * 100)}%</span>
                </label>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={Math.round(osd.opacity * 100)}
                  onChange={(e) => void patch({ opacity: Number(e.target.value) / 100 })}
                  className="w-full accent-neon-400"
                />
                <label className="text-[11px] text-slate-400">
                  {t("osd.scale")}: <span className="ltr text-slate-200">{osd.scale.toFixed(2)}×</span>
                </label>
                <input
                  type="range"
                  min={60}
                  max={200}
                  value={Math.round(osd.scale * 100)}
                  onChange={(e) => void patch({ scale: Number(e.target.value) / 100 })}
                  className="w-full accent-neon-400"
                />
              </div>
            </div>

            <div className="mt-4 text-[11px] text-slate-500">{t("osd.metrics")}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
              {TOGGLES.map((tg) => (
                <SwitchRow
                  key={tg.key}
                  label={t(tg.label)}
                  checked={Boolean(osd[tg.key])}
                  onChange={(v) => void patch({ [tg.key]: v } as Partial<OsdConfig>)}
                />
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-ink-700/60 bg-ink-850/70 px-3.5 py-3 text-[11.5px] leading-5 text-slate-400 flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-neon-400" />
              <div>
                <div className="text-slate-300 mb-1">
                  {t("osd.fpsSource")}: {meta?.fps_ready ? t("osd.fpsReady") : t("osd.fpsMissing")}
                </div>
                <div className="text-slate-500">
                  {snapshot?.fps?.source
                    ? `${snapshot.fps.source}${snapshot.fps.process_name ? " · " + snapshot.fps.process_name : ""}`
                    : meta?.fps_reason ?? "—"}
                </div>
                {!meta?.fps_ready && !elevated && (
                  <div className="mt-2.5">
                    <div className="text-[11px] text-slate-500 mb-1.5">{t("osd.adminHint")}</div>
                    <button
                      type="button"
                      disabled={adminBusy}
                      onClick={() => void requestAdmin()}
                      className="rounded-xl bg-neon-400/25 border border-neon-400/40 px-3 py-1.5 text-[11.5px] text-neon-100 hover:bg-neon-400/35 disabled:opacity-50"
                    >
                      {t("osd.adminButton")}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Card>

        <Card title={t("osd.preview")} icon={<MonitorPlay className="w-4 h-4" />}>
          <div
            className="rounded-xl p-3.5 ltr"
            style={{
              background: `rgba(8, 12, 22, ${osd.opacity})`,
              border: "1px solid rgba(139, 92, 246, 0.35)",
              fontFamily: "Consolas, 'Courier New', monospace",
              fontSize: 13 * osd.scale,
              lineHeight: 1.5,
              minHeight: 150,
            }}
          >
            {!preview ? (
              <div className="text-slate-400">{t("osd.noData")}</div>
            ) : (
              <>
                {osd.show_game && preview.game && (
                  <div style={{ color: "#a78bfa", fontSize: "0.85em", marginBottom: 4 }}>{preview.game}</div>
                )}
                {osd.show_fps && (
                  <div style={{ color: fpsColor(preview.fps), fontWeight: 700, fontSize: "1.5em" }}>
                    FPS {preview.fps != null ? preview.fps.toFixed(0) : "—"}
                  </div>
                )}
                {osd.show_frametime && (
                  <div style={{ color: "#e2e8f0" }}>
                    FRAMETIME {preview.frameTime != null ? preview.frameTime.toFixed(1) + " ms" : "—"}
                  </div>
                )}
                {osd.show_fps_low && (
                  <div style={{ color: "#e2e8f0" }}>1% LOW {preview.low != null ? preview.low.toFixed(0) : "—"}</div>
                )}
                {osd.show_cpu && <div style={{ color: "#38bdf8" }}>CPU {preview.cpu.toFixed(0)} %</div>}
                {osd.show_cpu_clock && preview.cpuClock > 0 && (
                  <div style={{ color: "#38bdf8" }}>CPU CLK {(preview.cpuClock / 1000).toFixed(2)} GHz</div>
                )}
                {osd.show_temperature && preview.cpuTemp != null && (
                  <div style={{ color: "#fbbf24" }}>CPU TEMP {preview.cpuTemp.toFixed(0)} °C</div>
                )}
                {osd.show_gpu && (
                  <div style={{ color: "#34d399" }}>
                    GPU {preview.gpu != null ? preview.gpu.toFixed(0) + " %" : "—"}
                  </div>
                )}
                {osd.show_temperature && preview.gpuTemp != null && (
                  <div style={{ color: "#fbbf24" }}>GPU TEMP {preview.gpuTemp.toFixed(0)} °C</div>
                )}
                {osd.show_gpu_details && preview.gpuClock != null && (
                  <div style={{ color: "#34d399" }}>GPU CLK {preview.gpuClock} MHz</div>
                )}
                {osd.show_gpu_details && preview.vramUsed != null && (
                  <div style={{ color: "#34d399" }}>
                    VRAM {(preview.vramUsed / 1024 ** 3).toFixed(1)}
                    {preview.vramTotal ? ` / ${(preview.vramTotal / 1024 ** 3).toFixed(0)} GB` : " GB"}
                  </div>
                )}
                {osd.show_fan && (
                  <div style={{ color: "#fbbf24" }}>
                    FAN {preview.gpuFan != null ? preview.gpuFan.toFixed(0) + " %" : "—"}
                  </div>
                )}
                {osd.show_ram && (
                  <div style={{ color: "#c4b5fd" }}>
                    RAM {preview.ram.toFixed(0)} % · {(preview.ramUsed / 1024 ** 3).toFixed(1)}/
                    {(preview.ramTotal / 1024 ** 3).toFixed(0)} GB
                  </div>
                )}
                {osd.show_ping && (
                  <div style={{ color: "#e2e8f0" }}>
                    PING {preview.ping != null ? preview.ping.toFixed(0) + " ms" : "—"}
                  </div>
                )}
                {osd.show_clock && <div style={{ color: "#94a3b8" }}>{preview.clock}</div>}
              </>
            )}
          </div>
          <p className="mt-3 text-[11px] text-slate-500 leading-5">
            {lang === "fa"
              ? "پنجره اورلی روی صفحه بازی نمایش داده می‌شود و روی کلیک‌ها اثر ندارد. برای دیدن FPS برنامه را با دسترسی ادمین اجرا کنید."
              : "The overlay window sits on top of your game and never intercepts clicks. Run RASTI BOOST as administrator to see FPS."}
          </p>
        </Card>
      </div>
    </div>
  );
}
