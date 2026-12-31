import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Cpu,
  Gamepad2,
  HardDrive,
  MemoryStick,
  MonitorPlay,
  Network,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Thermometer,
  Trash2,
  Wifi,
  Zap,
} from "lucide-react";
import { playSound } from "../services/soundService";
import { useI18n } from "../i18n";
import {
  cx,
  formatBytes,
  formatClock,
  formatDuration,
  formatPercent,
  formatRate,
  formatUptime,
  loadTone,
} from "../lib/format";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { ChangeRecord, PlanItem } from "../types";
import { Badge, Button, Card, Empty, Modal, Progress, Ring, Sparkline, StatCard, toneStroke } from "../components/ui";

export default function Dashboard() {
  const { t } = useI18n();
  const snapshot = useAppStore((s) => s.snapshot);
  const history = useAppStore((s) => s.history);
  const setSnapshot = useAppStore((s) => s.setSnapshot);
  const setPage = useAppStore((s) => s.setPage);
  const toast = useAppStore((s) => s.toast);

  const [changes, setChanges] = useState<ChangeRecord[]>([]);
  const [planModal, setPlanModal] = useState<PlanItem[] | null>(null);
  const [working, setWorking] = useState(false);

  const refreshChanges = useCallback(() => {
    api
      .listChanges(8)
      .then(setChanges)
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshChanges();
    const id = window.setInterval(refreshChanges, 5000);
    return () => window.clearInterval(id);
  }, [refreshChanges]);

  const cpuSeries = useMemo(() => history.map((h) => h.cpu), [history]);
  const ramSeries = useMemo(() => history.map((h) => h.ram), [history]);
  const gpuSeries = useMemo(() => history.map((h) => h.gpu), [history]);

  const applyItems = useCallback(
    async (items: PlanItem[]) => {
      setWorking(true);
      try {
        const results = await api.applyPlan(items);
        const ok = results.filter((r) => r.success).length;
        const failed = results.filter((r) => !r.success);
        if (ok > 0) {
          playSound("optimized");
          toast(`${ok} ${t("toast.planApplied")}`, "success");
        }
        for (const f of failed) toast(`${f.process_name}: ${f.message}`, "error");
        const snap = await api.getSnapshot();
        if (snap) setSnapshot(snap);
        refreshChanges();
      } catch (err) {
        toast(String(err), "error");
      } finally {
        setWorking(false);
        setPlanModal(null);
      }
    },
    [refreshChanges, setSnapshot, t, toast],
  );

  const startOptimize = useCallback(async () => {
    try {
      const items = await api.planPreview();
      if (!items.length) {
        toast(t("toast.planNone"), "info");
        return;
      }
      setPlanModal(items);
    } catch (err) {
      toast(String(err), "error");
    }
  }, [t, toast]);

  const boostNow = useCallback(async () => {
    setWorking(true);
    playSound("boost");
    try {
      const results = await api.boostNow();
      const ok = results.filter((r) => r.success).length;
      toast(ok > 0 ? t("hotkey.applied", { applied: ok }) : t("hotkey.none"), ok > 0 ? "success" : "info");
      const snap = await api.getSnapshot();
      if (snap) setSnapshot(snap);
      refreshChanges();
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setWorking(false);
    }
  }, [refreshChanges, setSnapshot, t, toast]);

  const restoreAll = useCallback(async () => {
    setWorking(true);
    try {
      const res = await api.restoreAll();
      if (!res.length) {
        toast(t("toast.nothingToRestore"), "info");
      } else {
        const restored = res.filter((r) => r.status === "restored").length;
        toast(`${restored} ${t("toast.restoredCount")}`, restored > 0 ? "success" : "info");
      }
      const snap = await api.getSnapshot();
      if (snap) setSnapshot(snap);
      refreshChanges();
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setWorking(false);
    }
  }, [refreshChanges, setSnapshot, t, toast]);

  if (!snapshot) {
    return (
      <Card>
        <Empty icon={<MonitorPlay />} title={t("dash.monitoringOff")} />
      </Card>
    );
  }

  const { cpu, memory, gpu, disk, network, summary, active_game, session, pending_plan, app_self } = snapshot;
  const cpuTone = loadTone(cpu.usage_percent);
  const ramTone = loadTone(memory.percent);
  const gpuTone = gpu?.usage_percent != null ? loadTone(gpu.usage_percent) : "neutral";

  const topCpuMax = Math.max(1, ...summary.top_cpu.map((p) => p.cpu_usage));
  const topMemMax = Math.max(1, ...summary.top_memory.map((p) => p.memory_bytes));

  return (
    <div className="flex flex-col gap-4">
      {!snapshot.monitoring && (
        <div className="rounded-2xl border border-warn/30 bg-warn/10 px-4 py-3 text-[12.5px] text-warn flex items-center gap-2">
          <Activity className="w-4 h-4" />
          {t("dash.monitoringOff")}
        </div>
      )}

      {/* Hero gauges */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass rounded-2xl p-4 flex items-center gap-4">
          <Ring value={cpu.usage_percent} tone={cpuTone}>
            <span className="text-xl font-bold text-slate-50 ltr">{Math.round(cpu.usage_percent)}%</span>
            <span className="text-[10px] text-slate-400">CPU</span>
          </Ring>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-400">{t("common.cpu")}</span>
              <span className="text-[11px] text-slate-500 ltr">{cpu.core_count} cores</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400 ltr">
              {cpu.frequency_mhz > 0 ? `${cpu.frequency_mhz.toFixed(0)} MHz` : "—"}
            </div>
            <Sparkline data={cpuSeries} tone={cpuTone} height={40} className="mt-1" />
          </div>
        </div>

        <div className="glass rounded-2xl p-4 flex items-center gap-4">
          <Ring value={memory.percent} tone={ramTone}>
            <span className="text-xl font-bold text-slate-50 ltr">{Math.round(memory.percent)}%</span>
            <span className="text-[10px] text-slate-400">RAM</span>
          </Ring>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-400">{t("common.memory")}</span>
              <span className="text-[11px] text-slate-500 ltr">{formatBytes(memory.total_bytes, 0)}</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400 ltr">
              {formatBytes(memory.used_bytes)} / {formatBytes(memory.available_bytes)} free
            </div>
            <Sparkline data={ramSeries} tone={ramTone} height={40} className="mt-1" />
          </div>
        </div>

        <div className="glass rounded-2xl p-4 flex items-center gap-4">
          <Ring value={gpu?.usage_percent ?? null} tone={gpuTone}>
            <span className="text-xl font-bold text-slate-50 ltr">
              {gpu?.usage_percent != null ? `${Math.round(gpu.usage_percent)}%` : "N/A"}
            </span>
            <span className="text-[10px] text-slate-400">GPU</span>
          </Ring>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-slate-400 truncate" title={gpu?.name}>
              {gpu ? gpu.name : t("dash.gpuNa")}
            </div>
            <div className="mt-1 text-[11px] text-slate-400 ltr">
              {gpu?.dedicated_bytes != null ? formatBytes(gpu.dedicated_bytes) : "—"}
              {gpu?.temperature_c != null ? ` · ${gpu.temperature_c.toFixed(0)}°C` : ""}
            </div>
            <Sparkline data={gpuSeries} tone="violet" height={40} className="mt-1" />
          </div>
        </div>

        <div className="glass rounded-2xl p-4 flex flex-col justify-center gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-neon-400/12 text-neon-400 flex items-center justify-center">
              <HardDrive className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-slate-400">{t("dash.disk")}</div>
              <div className="text-[12px] text-slate-100 ltr">
                R {formatRate(disk.read_bytes_per_sec)} · W {formatRate(disk.write_bytes_per_sec)}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-400/12 text-violet-400 flex items-center justify-center">
              <Wifi className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-slate-400">{t("dash.network")}</div>
              <div className="text-[12px] text-slate-100 ltr">
                ↓ {formatRate(network.rx_bytes_per_sec)} · ↑ {formatRate(network.tx_bytes_per_sec)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <Card title={t("dash.quick")} icon={<Zap className="w-4 h-4" />}>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[
            { key: "games", icon: <Gamepad2 />, label: t("dash.quick.games") },
            { key: "cleaner", icon: <Trash2 />, label: t("dash.quick.clean") },
            { key: "ram", icon: <MemoryStick />, label: t("dash.quick.ram") },
            { key: "cpu", icon: <Cpu />, label: t("dash.quick.cpu") },
            { key: "profiles", icon: <SlidersHorizontal />, label: t("dash.quick.profiles") },
            { key: "tips", icon: <Sparkles />, label: t("dash.quick.tips") },
          ].map((q) => (
            <button
              key={q.key}
              type="button"
              onClick={() => setPage(q.key as never)}
              className="rounded-xl border border-ink-700/60 bg-ink-850/60 hover:bg-ink-800 px-3 py-2.5 flex items-center gap-2.5 text-start transition-colors"
            >
              <span className="w-8 h-8 rounded-lg bg-neon-400/12 text-neon-400 flex items-center justify-center shrink-0 [&>svg]:w-4 [&>svg]:h-4">
                {q.icon}
              </span>
              <span className="text-[12px] text-slate-200 truncate">{q.label}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* Active game + plan */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="glass rounded-2xl p-4 xl:col-span-2 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <Gamepad2 className="w-4 h-4 text-neon-400" />
              {t("dash.activeGame")}
            </div>
            {active_game && (
              <Badge tone="good">
                <span className="w-1.5 h-1.5 rounded-full bg-good pulse-soft" />
                PID <span className="ltr">{active_game.pid}</span>
              </Badge>
            )}
          </div>
          {active_game ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="min-w-0">
                  <div className="text-lg font-bold text-slate-50 truncate">{active_game.name}</div>
                  <div className="text-[11.5px] text-slate-400 ltr truncate">
                    {active_game.exe_name} · {active_game.source}
                    {active_game.profile_name ? ` · ${active_game.profile_name}` : ""}
                  </div>
                </div>
                {session && (
                  <div className="flex items-center gap-4 text-center">
                    <div>
                      <div className="text-[10.5px] text-slate-500">{t("dash.actionsApplied")}</div>
                      <div className="text-base font-bold text-neon-400 ltr">{session.actions_applied}</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-slate-500">{t("dash.restoredCount")}</div>
                      <div className="text-base font-bold text-good ltr">{session.restored_count}</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-slate-500">{t("history.duration")}</div>
                      <div className="text-base font-bold text-slate-100 ltr">
                        {formatDuration(snapshot.ts - session.started_at)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button variant="primary" size="sm" icon={<Sparkles />} disabled={working} onClick={() => void startOptimize()}>
                  {t("dash.optimize")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Zap />}
                  disabled={working}
                  title={t("settings.hotkey")}
                  onClick={() => void boostNow()}
                >
                  Boost Now
                </Button>
                <Button variant="outline" size="sm" icon={<RotateCcw />} disabled={working} onClick={() => void restoreAll()}>
                  {t("dash.restore")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-4 text-center gap-2">
              <Gamepad2 className="w-8 h-8 text-ink-500" />
              <div className="text-[13px] text-slate-300">{t("dash.noGame")}</div>
              <div className="text-[11.5px] text-slate-500 max-w-md leading-5">{t("dash.noGameHint")}</div>
              <div className="flex items-center gap-2 mt-1">
                <Button variant="primary" size="sm" icon={<Sparkles />} disabled={working} onClick={() => void startOptimize()}>
                  {t("dash.optimize")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Zap />}
                  disabled={working}
                  title={t("settings.hotkey")}
                  onClick={() => void boostNow()}
                >
                  Boost Now
                </Button>
                <Button variant="outline" size="sm" icon={<RotateCcw />} disabled={working} onClick={() => void restoreAll()}>
                  {t("dash.restore")}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setPage("games")}>
                  {t("nav.games")}
                </Button>
              </div>
            </div>
          )}
        </div>

        <Card title={t("dash.pending")} icon={<Zap className="w-4 h-4" />}>
          {pending_plan.length === 0 ? (
            <p className="text-[12px] text-slate-500 leading-5">{t("dash.planEmpty")}</p>
          ) : (
            <div className="flex flex-col gap-2 max-h-[190px] overflow-y-auto pe-1">
              {pending_plan.slice(0, 8).map((item, i) => (
                <div
                  key={`${item.pid}-${item.action}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-ink-850/70 px-2.5 py-1.5 text-[12px]"
                >
                  <span className="truncate text-slate-200">{item.process_name}</span>
                  <span className="text-[10.5px] text-slate-500 shrink-0 ltr">
                    {item.from ?? "—"} → {item.to ?? "—"}
                  </span>
                </div>
              ))}
              {pending_plan.length > 8 && (
                <div className="text-[11px] text-slate-500">
                  +{pending_plan.length - 8} {t("common.of")} {pending_plan.length}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Top consumers + system */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card title={t("dash.topCpu")} icon={<Cpu className="w-4 h-4" />}>
          {summary.top_cpu.length === 0 ? (
            <Empty title={t("history.empty")} />
          ) : (
            <div className="flex flex-col gap-2.5">
              {summary.top_cpu.slice(0, 6).map((p) => (
                <div key={p.pid} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="truncate text-slate-200">{p.name}</span>
                    <span className="ltr text-slate-400 text-[11px]">{formatPercent(p.cpu_usage, 1)}</span>
                  </div>
                  <Progress value={(p.cpu_usage / topCpuMax) * 100} tone={loadTone(p.cpu_usage)} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title={t("dash.topMemory")} icon={<MemoryStick className="w-4 h-4" />}>
          {summary.top_memory.length === 0 ? (
            <Empty title={t("history.empty")} />
          ) : (
            <div className="flex flex-col gap-2.5">
              {summary.top_memory.slice(0, 6).map((p) => (
                <div key={p.pid} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="truncate text-slate-200">{p.name}</span>
                    <span className="ltr text-slate-400 text-[11px]">{formatBytes(p.memory_bytes, 0)}</span>
                  </div>
                  <Progress value={(p.memory_bytes / topMemMax) * 100} tone="violet" />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title={t("dash.systemStatus")} icon={<ShieldCheck className="w-4 h-4" />}>
          <div className="grid grid-cols-2 gap-2.5">
            <StatCard icon={<Activity />} label={t("dash.processes")} value={summary.process_counts.total} />
            <StatCard icon={<ShieldCheck />} label={t("dash.protected")} value={summary.process_counts.protected} tone="good" />
            <StatCard icon={<Zap />} label={t("dash.manageable")} value={summary.process_counts.manageable} tone="accent" />
            <StatCard icon={<Gamepad2 />} label={t("nav.games")} value={summary.process_counts.games} tone="violet" />
          </div>
          <div className="mt-3 flex flex-col gap-1.5 text-[11.5px] text-slate-400">
            <div className="flex justify-between gap-2">
              <span>{t("dash.host")}</span>
              <span className="ltr text-slate-300 truncate">{summary.hostname}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>{t("dash.os")}</span>
              <span className="ltr text-slate-300 truncate">{summary.os_name} {summary.os_version}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>{t("dash.uptime")}</span>
              <span className="ltr text-slate-300">{formatUptime(summary.uptime_secs)}</span>
            </div>
            {app_self && (
              <div className="flex justify-between gap-2">
                <span>{t("dash.selfUsage")}</span>
                <span className="ltr text-slate-300">
                  {formatPercent(app_self.cpu_usage, 1)} · {formatBytes(app_self.memory_bytes, 0)}
                </span>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Recent actions */}
      <Card title={t("dash.recentActions")} icon={<Activity className="w-4 h-4" />}>
        {changes.length === 0 ? (
          <p className="text-[12px] text-slate-500">{t("dash.noActions")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="text-slate-500 text-[11px]">
                  <th className="text-start font-medium pb-2">{t("common.time")}</th>
                  <th className="text-start font-medium pb-2">{t("common.name")}</th>
                  <th className="text-start font-medium pb-2">{t("history.change")}</th>
                  <th className="text-start font-medium pb-2">{t("history.result")}</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((c) => (
                  <tr key={c.id} className="border-t border-ink-700/40">
                    <td className="py-2 ltr text-slate-400">{formatClock(c.applied_at)}</td>
                    <td className="py-2 text-slate-200">{c.process_name}</td>
                    <td className="py-2 ltr text-slate-400">
                      {c.setting}: {c.original_value} → {c.new_value}
                    </td>
                    <td className="py-2">
                      {c.restored_at ? (
                        <Badge tone="good">{c.restore_status ?? "restored"}</Badge>
                      ) : (
                        <Badge tone="accent">active</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={planModal !== null}
        title={t("dash.pending")}
        onClose={() => setPlanModal(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPlanModal(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              icon={<Sparkles />}
              disabled={working}
              onClick={() => planModal && void applyItems(planModal)}
            >
              {t("common.apply")} ({planModal?.length ?? 0})
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2">
          {(planModal ?? []).map((item, i) => (
            <div key={i} className="flex items-center justify-between gap-3 rounded-xl bg-ink-850/80 px-3 py-2">
              <div className="min-w-0">
                <div className="text-[13px] text-slate-100 truncate">{item.process_name}</div>
                <div className="text-[11px] text-slate-500">{t(item.reason_key)}</div>
              </div>
              <div className="text-[11px] text-slate-400 ltr shrink-0">
                {item.from ?? "—"} → {item.to ?? "—"}
              </div>
            </div>
          ))}
          <p className="text-[11.5px] text-slate-500 leading-5 mt-1">{t("cpu.plan.warning")}</p>
        </div>
      </Modal>
    </div>
  );
}
