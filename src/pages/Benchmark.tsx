import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Copy, Gauge, MessageCircle, Play, Send, Square, Trash2, TrendingDown, TrendingUp, Info } from "lucide-react";
import { useI18n } from "../i18n";
import { cx, formatDateTime, formatDuration, formatNumber, formatPercent, formatSigned } from "../lib/format";
import { api } from "../services/api";
import {
  buildBenchmarkShareText,
  copyText,
  shareToDiscord,
  shareToTelegram,
} from "../lib/share";
import { useAppStore } from "../store/useAppStore";
import type { BenchmarkComparison, BenchmarkRun, BenchmarkSample } from "../types";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  IconButton,
  Modal,
  inputClass,
  type Tone,
} from "../components/ui";

const VERDICT_TONE: Record<string, Tone> = {
  "bench.verdict.improved": "good",
  "bench.verdict.improved_cpu": "accent",
  "bench.verdict.regressed": "bad",
  "bench.verdict.neutral": "neutral",
  "bench.verdict.insufficient": "warn",
};

export default function Benchmark() {
  const { t } = useI18n();
  const snapshot = useAppStore((s) => s.snapshot);
  const toast = useAppStore((s) => s.toast);

  const [runs, setRuns] = useState<BenchmarkRun[]>([]);
  const [label, setLabel] = useState("");
  const [gameName, setGameName] = useState("");
  const [notes, setNotes] = useState("");
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [baselineId, setBaselineId] = useState<string>("");
  const [candidateId, setCandidateId] = useState<string>("");
  const [comparison, setComparison] = useState<BenchmarkComparison | null>(null);
  const [viewRun, setViewRun] = useState<BenchmarkRun | null>(null);
  const [samples, setSamples] = useState<BenchmarkSample[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<BenchmarkRun | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    api
      .listBenchmarks()
      .then(setRuns)
      .catch(() => {});
  }, []);

  useEffect(() => {
    reload();
    api
      .isBenchmarking()
      .then((r) => {
        setRunning(r);
      })
      .catch(() => {});
  }, [reload]);

  const activeGame = snapshot?.active_game ?? null;

  const start = async () => {
    setBusy(true);
    try {
      await api.startBenchmark(label.trim() || `Run ${runs.length + 1}`, gameName.trim() || activeGame?.name || null);
      setRunning(true);
      setStartedAt(Math.floor(Date.now() / 1000));
      setComparison(null);
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      const run = await api.stopBenchmark(notes.trim());
      setRunning(false);
      setStartedAt(null);
      setNotes("");
      toast(t("bench.saved"), "success");
      reload();
      if (run) {
        setCandidateId(String(run.id));
        loadSamples(run);
      }
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const loadSamples = (run: BenchmarkRun) => {
    setViewRun(run);
    api
      .benchmarkSamples(run.id)
      .then(setSamples)
      .catch(() => setSamples([]));
  };

  const compare = async () => {
    if (!baselineId || !candidateId) {
      toast(t("bench.needTwo"), "info");
      return;
    }
    setBusy(true);
    try {
      const res = await api.compareBenchmarks(Number(baselineId), Number(candidateId));
      setComparison(res);
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (run: BenchmarkRun) => {
    try {
      await api.deleteBenchmark(run.id);
      if (viewRun?.id === run.id) {
        setViewRun(null);
        setSamples([]);
      }
      reload();
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setConfirmDelete(null);
    }
  };

  const chartData = useMemo(
    () =>
      samples.map((s, i) => ({
        idx: i + 1,
        cpu: Number(s.cpu_percent.toFixed(1)),
        ram: Number(s.ram_percent.toFixed(1)),
        gpu: s.gpu_percent != null ? Number(s.gpu_percent.toFixed(1)) : null,
      })),
    [samples],
  );

  const shareRun = async (run: BenchmarkRun, target: "copy" | "telegram" | "discord") => {
    const text = buildBenchmarkShareText(run);
    if (target === "copy") {
      const ok = await copyText(text);
      toast(ok ? t("share.copied") : t("toast.failed"), ok ? "success" : "error");
    } else if (target === "telegram") {
      try {
        await shareToTelegram(text);
      } catch (err) {
        toast(String(err), "error");
      }
    } else {
      const ok = await shareToDiscord(text);
      toast(ok ? t("share.discordCopied") : t("toast.failed"), ok ? "success" : "info");
    }
  };

  const elapsed = startedAt ? Math.max(0, Math.floor(Date.now() / 1000) - startedAt) : 0;

  return (
    <div className="flex flex-col gap-4">
      <Card title={t("bench.title")} icon={<Gauge className="w-4 h-4" />}>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-end">
          <Field label={t("bench.label")}>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t("bench.labelPlaceholder")}
              disabled={running}
              className={inputClass}
            />
          </Field>
          <Field label={t("history.game")}>
            <input
              value={gameName}
              onChange={(e) => setGameName(e.target.value)}
              placeholder={activeGame?.name ?? t("games.namePlaceholder")}
              disabled={running}
              className={inputClass}
            />
          </Field>
          <div className="flex items-center gap-2">
            {!running ? (
              <Button variant="primary" icon={<Play />} disabled={busy} onClick={() => void start()}>
                {t("bench.start")}
              </Button>
            ) : (
              <Button variant="success" icon={<Square />} disabled={busy} onClick={() => void stop()}>
                {t("bench.stop")}
              </Button>
            )}
          </div>
        </div>

        {running && (
          <div className="mt-4 rounded-xl border border-good/30 bg-good/10 px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-[12.5px] text-good">
              <span className="w-2 h-2 rounded-full bg-good pulse-soft" />
              {t("bench.running")}
              <span className="ltr text-slate-300">
                {formatDuration(elapsed)} · {snapshot?.mode ?? "balanced"}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-[380px]">
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("bench.notes")}
                className={cx(inputClass, "py-1.5 text-[12px]")}
              />
            </div>
          </div>
        )}
        <p className="mt-3 text-[11.5px] text-slate-500 leading-5 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 shrink-0" />
          {t("bench.subtitle")} · {t("bench.fpsUnavailable")}
        </p>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] gap-4">
        <Card title={t("bench.runs")} icon={<Gauge className="w-4 h-4" />} bodyClassName="p-0">
          {runs.length === 0 ? (
            <Empty icon={<Gauge />} title={t("bench.noRuns")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-slate-500 text-[11px]">
                    <th className="text-start font-medium px-4 py-2.5">{t("bench.label")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("bench.mode")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("bench.duration")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("bench.avgCpu")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("bench.avgRam")}</th>
                    <th className="text-start font-medium px-3 py-2.5">FPS</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("common.status")}</th>
                    <th className="text-end font-medium px-4 py-2.5">{t("common.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr
                      key={r.id}
                      className={cx(
                        "border-t border-ink-700/35 row-hover cursor-pointer",
                        viewRun?.id === r.id && "bg-neon-400/8",
                      )}
                      onClick={() => loadSamples(r)}
                    >
                      <td className="px-4 py-2.5">
                        <div className="text-slate-100 font-medium">{r.label}</div>
                        <div className="text-[10.5px] text-slate-500 ltr">
                          {formatDateTime(r.started_at)}
                          {r.game_name ? ` · ${r.game_name}` : ""}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={r.mode === "advanced" ? "violet" : r.mode === "balanced" ? "accent" : "good"}>
                          {t(`mode.${r.mode}`)}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 ltr text-slate-300">{formatDuration(r.duration_secs)}</td>
                      <td className="px-3 py-2.5 ltr text-slate-200">{formatPercent(r.avg_cpu, 1)}</td>
                      <td className="px-3 py-2.5 ltr text-slate-200">{formatPercent(r.avg_ram_percent, 1)}</td>
                      <td className="px-3 py-2.5 ltr text-slate-400">
                        {r.fps_avg != null ? formatNumber(r.fps_avg, 1) : "N/A"}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={r.reliable ? "good" : "warn"}>
                          {r.reliable ? t("bench.reliable") : t("bench.unreliable")}
                        </Badge>
                        <span className="ltr text-[10.5px] text-slate-500 ms-1.5">{r.sample_count}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
                          <IconButton
                            title={t("bench.delete")}
                            className="hover:text-bad hover:bg-bad/10"
                            onClick={() => setConfirmDelete(r)}
                          >
                            <Trash2 />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title={t("bench.compare")} icon={<TrendingUp className="w-4 h-4" />}>
          <div className="flex flex-col gap-3">
            <Field label={t("bench.baseline")}>
              <select value={baselineId} onChange={(e) => setBaselineId(e.target.value)} className={inputClass}>
                <option value="">—</option>
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} · {t(`mode.${r.mode}`)} · {formatDateTime(r.started_at)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("bench.candidate")}>
              <select value={candidateId} onChange={(e) => setCandidateId(e.target.value)} className={inputClass}>
                <option value="">—</option>
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label} · {t(`mode.${r.mode}`)} · {formatDateTime(r.started_at)}
                  </option>
                ))}
              </select>
            </Field>
            <Button variant="primary" disabled={busy || !baselineId || !candidateId} onClick={() => void compare()}>
              {t("bench.compare")}
            </Button>
            <p className="text-[11px] text-slate-500 leading-5">{t("bench.selectHint")}</p>

            {comparison && (
              <div className="rounded-xl border border-ink-600/60 bg-ink-850/70 p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">{t("bench.verdict")}</span>
                  <Badge tone={VERDICT_TONE[comparison.verdict_key] ?? "neutral"}>{t(comparison.verdict_key)}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[12px]">
                  <Delta label={t("bench.cpuDelta")} value={comparison.cpu_delta} suffix="%" invert />
                  <Delta label={t("bench.ramDelta")} value={comparison.ram_delta} suffix="%" invert />
                  <Delta label={t("bench.gpuDelta")} value={comparison.gpu_delta} suffix="%" invert />
                  <Delta label={t("bench.fpsDelta")} value={comparison.fps_delta} suffix="" />
                </div>
                <p className="text-[11.5px] text-slate-400 leading-5">{comparison.explanation}</p>
              </div>
            )}
          </div>
        </Card>
      </div>

      {viewRun && (
        <Card
          title={`${t("bench.chart")} — ${viewRun.label}`}
          icon={<Gauge className="w-4 h-4" />}
          actions={
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500">
                <span className="ltr">{samples.length}</span> {t("bench.samples")}
              </span>
              <IconButton title={t("share.copy")} onClick={() => void shareRun(viewRun, "copy")}>
                <Copy />
              </IconButton>
              <IconButton title={t("share.telegram")} onClick={() => void shareRun(viewRun, "telegram")}>
                <Send />
              </IconButton>
              <IconButton title={t("share.discord")} onClick={() => void shareRun(viewRun, "discord")}>
                <MessageCircle />
              </IconButton>
            </div>
          }
        >
          {samples.length === 0 ? (
            <Empty title={t("bench.noSamples")} />
          ) : (
            <div className="ltr">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={chartData} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="var(--t-bg-700)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="idx" tick={{ fill: "var(--t-muted-2)", fontSize: 10 }} stroke="var(--t-bg-700)" />
                  <YAxis domain={[0, 100]} tick={{ fill: "var(--t-muted-2)", fontSize: 10 }} stroke="var(--t-bg-700)" width={40} />
                  <Tooltip
                    contentStyle={{ background: "var(--t-bg-850)", border: "1px solid var(--t-border)", borderRadius: 12, fontSize: 12 }}
                    labelStyle={{ color: "var(--t-muted)" }}
                  />
                  <Line type="monotone" dataKey="cpu" name="CPU %" stroke="var(--t-accent)" strokeWidth={1.8} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="ram" name="RAM %" stroke="var(--t-secondary)" strokeWidth={1.8} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="gpu" name="GPU %" stroke="var(--t-good)" strokeWidth={1.8} dot={false} isAnimationActive={false} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      )}

      <Modal
        open={confirmDelete !== null}
        title={t("bench.delete")}
        onClose={() => setConfirmDelete(null)}
        width={420}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" icon={<Trash2 />} onClick={() => confirmDelete && void remove(confirmDelete)}>
              {t("common.delete")}
            </Button>
          </>
        }
      >
        <p className="text-[12.5px] leading-5 text-slate-300">
          {t("bench.deleteConfirm")}
          {confirmDelete && <span className="block mt-2 text-slate-100 font-medium">{confirmDelete.label}</span>}
        </p>
      </Modal>
    </div>
  );
}

function Delta({
  label,
  value,
  suffix,
  invert,
}: {
  label: string;
  value: number | null;
  suffix: string;
  invert?: boolean;
}) {
  if (value === null) {
    return (
      <div className="rounded-lg bg-ink-900/70 px-2.5 py-2">
        <div className="text-[10.5px] text-slate-500">{label}</div>
        <div className="ltr text-slate-400 text-[13px]">N/A</div>
      </div>
    );
  }
  const good = invert ? value < 0 : value > 0;
  const bad = invert ? value > 0 : value < 0;
  return (
    <div className="rounded-lg bg-ink-900/70 px-2.5 py-2">
      <div className="text-[10.5px] text-slate-500">{label}</div>
      <div className={cx("ltr text-[13px] font-bold flex items-center gap-1", good && "text-good", bad && "text-bad", !good && !bad && "text-slate-300")}>
        {value > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : value < 0 ? <TrendingDown className="w-3.5 h-3.5" /> : null}
        {formatSigned(value, 2, suffix)}
      </div>
    </div>
  );
}
