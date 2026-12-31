import { useEffect, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, AlertTriangle, Info, MemoryStick, TrendingUp } from "lucide-react";
import { useI18n } from "../i18n";
import { formatBytes, formatClock, formatPercent, loadTone } from "../lib/format";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { MemoryInsight } from "../types";
import { Badge, Card, Empty, Progress, Ring, StatCard } from "../components/ui";

export default function RamManager() {
  const { t } = useI18n();
  const snapshot = useAppStore((s) => s.snapshot);
  const history = useAppStore((s) => s.history);
  const config = useAppStore((s) => s.config);
  const [insights, setInsights] = useState<MemoryInsight[]>([]);

  useEffect(() => {
    let alive = true;
    const load = () => {
      api
        .getInsights()
        .then((list) => {
          if (alive) setInsights(list);
        })
        .catch(() => {});
    };
    load();
    const id = window.setInterval(load, 3000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  const chartData = useMemo(
    () => history.map((h) => ({ time: formatClock(h.ts), ram: Number(h.ram.toFixed(1)) })),
    [history],
  );

  if (!snapshot) {
    return (
      <Card>
        <Empty icon={<MemoryStick />} title={t("dash.monitoringOff")} />
      </Card>
    );
  }

  const { memory, summary } = snapshot;
  const tone = loadTone(memory.percent);
  const threshold = config?.ram_warn_threshold ?? 85;
  const warning = memory.percent >= threshold;
  const maxMem = Math.max(1, ...summary.top_memory.map((p) => p.memory_bytes));

  return (
    <div className="flex flex-col gap-4">
      {warning && (
        <div className="rounded-2xl border border-bad/30 bg-bad/10 px-4 py-3 text-[12.5px] text-bad flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          {t("ram.warning")}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4">
        <div className="glass rounded-2xl p-5 flex flex-col items-center gap-3">
          <Ring value={memory.percent} size={150} stroke={12} tone={tone}>
            <span className="text-3xl font-bold text-slate-50 ltr">{Math.round(memory.percent)}%</span>
            <span className="text-[11px] text-slate-400">{t("ram.percent")}</span>
          </Ring>
          <div className="grid grid-cols-2 gap-2 w-full">
            <StatCard icon={<MemoryStick />} label={t("ram.total")} value={formatBytes(memory.total_bytes, 0)} />
            <StatCard icon={<Activity />} label={t("ram.used")} value={formatBytes(memory.used_bytes, 0)} tone={tone} />
            <StatCard icon={<TrendingUp />} label={t("ram.available")} value={formatBytes(memory.available_bytes, 0)} tone="good" />
            <StatCard
              icon={<MemoryStick />}
              label={t("ram.swap")}
              value={formatBytes(memory.swap_used_bytes, 0)}
              sub={`/ ${formatBytes(memory.swap_total_bytes, 0)}`}
              tone="violet"
            />
          </div>
          <div className="w-full rounded-xl bg-ink-850/70 px-3 py-2 text-[11.5px] text-slate-400 flex justify-between gap-2">
            <span>{t("ram.commit")}</span>
            <span className="ltr text-slate-200">
              {formatBytes(memory.commit_used_bytes, 0)} / {formatBytes(memory.commit_limit_bytes, 0)}
            </span>
          </div>
        </div>

        <Card title={t("ram.title")} icon={<MemoryStick className="w-4 h-4" />}>
          <div className="ltr">
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={chartData} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="ramFill2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--t-secondary)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="var(--t-secondary)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--t-bg-700)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" tick={{ fill: "var(--t-muted-2)", fontSize: 10 }} minTickGap={40} stroke="var(--t-bg-700)" />
                <YAxis domain={[0, 100]} tick={{ fill: "var(--t-muted-2)", fontSize: 10 }} stroke="var(--t-bg-700)" width={40} />
                <Tooltip
                  contentStyle={{ background: "var(--t-bg-850)", border: "1px solid var(--t-border)", borderRadius: 12, fontSize: 12 }}
                  labelStyle={{ color: "var(--t-muted)" }}
                />
                <ReferenceLine y={threshold} stroke="#fbbf24" strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="ram"
                  name="RAM %"
                  stroke="var(--t-secondary)"
                  strokeWidth={2}
                  fill="url(#ramFill2)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 text-[11.5px] text-slate-500 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5" />
            {t("ram.subtitle")}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
        <Card title={t("ram.insights")} icon={<Activity className="w-4 h-4" />} bodyClassName="p-0">
          {insights.length === 0 ? (
            <Empty icon={<Activity />} title={t("ram.noInsights")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-slate-500 text-[11px]">
                    <th className="text-start font-medium px-4 py-2.5">{t("common.name")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("common.memory")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("ram.growth")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("ram.window")}</th>
                    <th className="text-start font-medium px-4 py-2.5">{t("common.status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {insights.map((ins) => (
                    <tr key={ins.pid} className="border-t border-ink-700/35 row-hover">
                      <td className="px-4 py-2.5">
                        <div className="text-slate-100 font-medium truncate">{ins.name}</div>
                        <div className="text-[10.5px] text-slate-500 ltr">PID {ins.pid}</div>
                      </td>
                      <td className="px-3 py-2.5 ltr text-slate-200">{formatBytes(ins.memory_bytes, 0)}</td>
                      <td className="px-3 py-2.5 ltr text-slate-300">
                        {ins.growth_bytes > 0 ? "+" : ""}
                        {formatBytes(ins.growth_bytes, 0)}
                        <span className="text-slate-500 text-[11px]"> ({ins.growth_percent.toFixed(1)}%)</span>
                      </td>
                      <td className="px-3 py-2.5 ltr text-slate-400">{Math.round(ins.window_secs)}s</td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-col gap-1 items-start">
                          <Badge tone={ins.leak_suspected ? "warn" : "good"}>
                            {ins.leak_suspected ? t("ram.leak") : t("ram.stable")}
                          </Badge>
                          <span className="text-[11px] text-slate-500 leading-4 max-w-[300px]">
                            {t(ins.note_key)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title={t("ram.guidance.title")} icon={<Info className="w-4 h-4" />}>
          <p className="text-[12px] leading-6 text-slate-300">{t("ram.guidance.body")}</p>
        </Card>
      </div>

      <Card title={t("ram.topConsumers")} icon={<MemoryStick className="w-4 h-4" />}>
        {summary.top_memory.length === 0 ? (
          <Empty title={t("history.empty")} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
            {summary.top_memory.slice(0, 10).map((p) => (
              <div key={p.pid} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="truncate text-slate-200">{p.name}</span>
                  <span className="ltr text-slate-400 text-[11px]">
                    {formatBytes(p.memory_bytes, 0)} · {formatPercent(p.cpu_usage, 1)} CPU
                  </span>
                </div>
                <Progress value={(p.memory_bytes / maxMem) * 100} tone="violet" />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
