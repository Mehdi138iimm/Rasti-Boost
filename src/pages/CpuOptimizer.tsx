import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Check, Cpu, Gauge, Info, RotateCcw, Sparkles, Thermometer, Zap } from "lucide-react";
import { useI18n } from "../i18n";
import { cx, formatClock, formatPercent, loadTone } from "../lib/format";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { PlanItem } from "../types";
import { Badge, Button, Card, Empty, Progress, Ring, StatCard } from "../components/ui";

export default function CpuOptimizer() {
  const { t } = useI18n();
  const snapshot = useAppStore((s) => s.snapshot);
  const history = useAppStore((s) => s.history);
  const setSnapshot = useAppStore((s) => s.setSnapshot);
  const toast = useAppStore((s) => s.toast);

  const [preview, setPreview] = useState<PlanItem[]>([]);
  const pending = snapshot?.pending_plan ?? [];
  const plan = pending.length > 0 ? pending : preview;
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [working, setWorking] = useState(false);
  const lastPreviewAt = useRef(0);

  // Outside a game session the snapshot has no pending plan, so ask the engine
  // for a live preview of what the current mode would do.
  useEffect(() => {
    if (!snapshot || snapshot.session) return;
    const now = Date.now();
    if (now - lastPreviewAt.current < 2500) return;
    lastPreviewAt.current = now;
    let cancelled = false;
    api
      .planPreview()
      .then((items) => {
        if (!cancelled) setPreview(items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [snapshot?.ts, snapshot?.session]);

  const keyOf = (item: PlanItem, i: number) => `${item.pid}-${item.action}-${i}`;

  const isSelected = useCallback(
    (item: PlanItem, i: number) => {
      const k = keyOf(item, i);
      return selected[k] === undefined ? true : selected[k];
    },
    [selected],
  );

  const toggle = (item: PlanItem, i: number) => {
    const k = keyOf(item, i);
    setSelected((prev) => {
      const current = prev[k] === undefined ? true : prev[k];
      return { ...prev, [k]: !current };
    });
  };

  const allSelected = plan.length > 0 && plan.every((item, i) => isSelected(item, i));

  const toggleAll = () => {
    const next: Record<string, boolean> = {};
    plan.forEach((item, i) => {
      next[keyOf(item, i)] = !allSelected;
    });
    setSelected(next);
  };

  const chartData = useMemo(
    () => history.map((h) => ({ time: formatClock(h.ts), cpu: Number(h.cpu.toFixed(1)), ram: Number(h.ram.toFixed(1)) })),
    [history],
  );

  const applySelected = async () => {
    const items = plan.filter((item, i) => isSelected(item, i));
    if (!items.length) {
      toast(t("cpu.plan.noneSelected"), "info");
      return;
    }
    setWorking(true);
    try {
      const results = await api.applyPlan(items);
      const ok = results.filter((r) => r.success).length;
      if (ok > 0) toast(`${ok} ${t("toast.planApplied")}`, "success");
      for (const f of results.filter((r) => !r.success)) toast(`${f.process_name}: ${f.message}`, "error");
      const snap = await api.getSnapshot();
      if (snap) setSnapshot(snap);
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setWorking(false);
    }
  };

  const restoreAll = async () => {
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
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setWorking(false);
    }
  };

  if (!snapshot) {
    return (
      <Card>
        <Empty icon={<Cpu />} title={t("dash.monitoringOff")} />
      </Card>
    );
  }

  const { cpu } = snapshot;
  const tone = loadTone(cpu.usage_percent);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4">
        <div className="glass rounded-2xl p-5 flex flex-col items-center gap-3">
          <Ring value={cpu.usage_percent} size={150} stroke={12} tone={tone}>
            <span className="text-3xl font-bold text-slate-50 ltr">{Math.round(cpu.usage_percent)}%</span>
            <span className="text-[11px] text-slate-400">{t("cpu.total")}</span>
          </Ring>
          <div className="grid grid-cols-2 gap-2 w-full">
            <StatCard icon={<Cpu />} label={t("cpu.perCore")} value={cpu.core_count} />
            <StatCard
              icon={<Gauge />}
              label={t("cpu.freq")}
              value={cpu.frequency_mhz > 0 ? `${Math.round(cpu.frequency_mhz)}` : "—"}
              sub="MHz"
              tone="violet"
            />
            <StatCard
              icon={<Thermometer />}
              label={t("cpu.temp")}
              value={cpu.temperature_c != null ? `${cpu.temperature_c.toFixed(0)}°C` : "N/A"}
              sub={cpu.temperature_c == null ? t("cpu.tempNa") : cpu.temperature_source ?? undefined}
              tone={cpu.temperature_c != null && cpu.temperature_c > 80 ? "bad" : "warn"}
            />
            <StatCard
              icon={<Zap />}
              label={t("cpu.threshold")}
              value={useAppStore.getState().config?.cpu_warn_threshold ?? 85}
              sub="%"
            />
          </div>
        </div>

        <Card title={t("cpu.title")} icon={<Cpu className="w-4 h-4" />}>
          <div className="ltr">
            <ResponsiveContainer width="100%" height={230}>
              <AreaChart data={chartData} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="cpuFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--t-accent)" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="var(--t-accent)" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="ramFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--t-secondary)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="var(--t-secondary)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--t-bg-700)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" tick={{ fill: "var(--t-muted-2)", fontSize: 10 }} minTickGap={40} stroke="var(--t-bg-700)" />
                <YAxis domain={[0, 100]} tick={{ fill: "var(--t-muted-2)", fontSize: 10 }} stroke="var(--t-bg-700)" width={40} />
                <Tooltip
                  contentStyle={{
                    background: "var(--t-bg-850)",
                    border: "1px solid var(--t-border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                  labelStyle={{ color: "var(--t-muted)" }}
                />
                <Area type="monotone" dataKey="ram" name="RAM %" stroke="var(--t-secondary)" strokeWidth={1.6} fill="url(#ramFill)" isAnimationActive={false} />
                <Area type="monotone" dataKey="cpu" name="CPU %" stroke="var(--t-accent)" strokeWidth={2} fill="url(#cpuFill)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4">
            <div className="text-[11px] text-slate-500 mb-2">{t("cpu.perCoreLoad")}</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-2.5">
              {cpu.per_core.map((v, i) => (
                <div key={i} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 ltr">Core {i}</span>
                    <span className="ltr text-slate-300">{formatPercent(v, 0)}</span>
                  </div>
                  <Progress value={v} tone={loadTone(v)} />
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
        <Card
          title={t("cpu.plan.title")}
          icon={<Sparkles className="w-4 h-4" />}
          actions={
            plan.length > 0 ? (
              <button
                type="button"
                onClick={toggleAll}
                className="text-[11.5px] text-neon-300 hover:text-neon-200 flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                {t("cpu.plan.selectAll")}
              </button>
            ) : null
          }
        >
          {plan.length === 0 ? (
            <Empty icon={<Sparkles />} title={t("cpu.plan.empty")} />
          ) : (
            <div className="flex flex-col gap-2">
              {plan.map((item, i) => {
                const on = isSelected(item, i);
                return (
                  <button
                    key={keyOf(item, i)}
                    type="button"
                    onClick={() => toggle(item, i)}
                    className={cx(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 border text-start transition-colors",
                      on
                        ? "bg-neon-400/10 border-neon-400/35"
                        : "bg-ink-850/60 border-ink-700/60 opacity-60 hover:opacity-90",
                    )}
                  >
                    <span
                      className={cx(
                        "w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0",
                        on ? "bg-neon-400 border-neon-400 text-ink-950" : "border-ink-500",
                      )}
                      style={{ width: 18, height: 18 }}
                    >
                      {on && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] text-slate-100 truncate">{item.process_name}</span>
                        <span className="ltr text-[10.5px] text-slate-500">PID {item.pid}</span>
                        {item.requires_admin && <Badge tone="warn">admin</Badge>}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{t(item.reason_key)}</div>
                    </div>
                    <div className="text-[11px] text-slate-400 ltr shrink-0 text-end">
                      <div>{t(`prio.${item.from ?? "normal"}`)}</div>
                      <div className="text-neon-300">→ {t(`prio.${item.to ?? "below_normal"}`)}</div>
                    </div>
                  </button>
                );
              })}

              <div className="flex items-center justify-between gap-3 mt-2 flex-wrap">
                <p className="text-[11.5px] text-slate-500 leading-5 flex items-start gap-1.5 max-w-[420px]">
                  <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  {t("cpu.plan.warning")}
                </p>
                <div className="flex items-center gap-2">
                  <Button variant="outline" icon={<RotateCcw />} disabled={working} onClick={() => void restoreAll()}>
                    {t("cpu.plan.restore")}
                  </Button>
                  <Button variant="primary" icon={<Sparkles />} disabled={working} onClick={() => void applySelected()}>
                    {t("cpu.plan.apply")} ({plan.filter((it, i) => isSelected(it, i)).length})
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-4">
          <Card title={t("cpu.priorityExplain")} icon={<Info className="w-4 h-4" />}>
            <div className="flex flex-col gap-3 text-[12px] leading-6 text-slate-300">
              <div className="rounded-xl bg-neon-400/8 border border-neon-400/20 px-3 py-2.5">
                <div className="text-[11px] text-neon-300 font-medium mb-1">Priority Class</div>
                {t("cpu.explain.priority")}
              </div>
              <div className="rounded-xl bg-violet-400/8 border border-violet-400/20 px-3 py-2.5">
                <div className="text-[11px] text-violet-300 font-medium mb-1">Job Object · CpuRate</div>
                {t("cpu.explain.quota")}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
