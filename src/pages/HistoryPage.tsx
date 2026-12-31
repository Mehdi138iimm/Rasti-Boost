import { useCallback, useEffect, useState } from "react";
import { History as HistoryIcon, ScrollText, FileText, RefreshCw, Copy, Send, MessageCircle } from "lucide-react";
import { useI18n } from "../i18n";
import { cx, formatClock, formatDateTime, formatDuration, formatPercent } from "../lib/format";
import { api } from "../services/api";
import { buildSessionShareText, copyText, shareToDiscord, shareToTelegram } from "../lib/share";
import { useAppStore } from "../store/useAppStore";
import type { ChangeRecord, LogEntry, SessionReport } from "../types";
import { Badge, Button, Card, Empty, IconButton, Tabs } from "../components/ui";

type TabKey = "sessions" | "changes" | "logs";

export default function HistoryPage() {
  const { t } = useI18n();
  const toast = useAppStore((s) => s.toast);
  const [tab, setTab] = useState<TabKey>("sessions");
  const [sessions, setSessions] = useState<SessionReport[]>([]);
  const [changes, setChanges] = useState<ChangeRecord[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(() => {
    setLoading(true);
    Promise.allSettled([api.listSessions(60), api.listChanges(120), api.listLogs(200)])
      .then(([s, c, l]) => {
        if (s.status === "fulfilled") setSessions(s.value);
        if (c.status === "fulfilled") setChanges(c.value);
        if (l.status === "fulfilled") setLogs(l.value);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
    const id = window.setInterval(reload, 6000);
    return () => window.clearInterval(id);
  }, [reload]);

  const shareSession = async (s: SessionReport, target: "copy" | "telegram" | "discord") => {
    const text = buildSessionShareText(s);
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Tabs<TabKey>
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "sessions", label: t("history.sessions"), count: sessions.length },
            { key: "changes", label: t("history.changes"), count: changes.length },
            { key: "logs", label: t("history.logs"), count: logs.length },
          ]}
        />
        <Button variant="outline" size="sm" icon={<RefreshCw />} disabled={loading} onClick={reload}>
          {t("common.refresh")}
        </Button>
      </div>

      {tab === "sessions" && (
        <Card title={t("history.sessions")} icon={<HistoryIcon className="w-4 h-4" />} bodyClassName="p-0">
          {sessions.length === 0 ? (
            <Empty icon={<HistoryIcon />} title={t("history.empty")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-slate-500 text-[11px]">
                    <th className="text-start font-medium px-4 py-2.5">{t("history.game")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("bench.mode")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("common.time")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("history.duration")}</th>
                    <th className="text-start font-medium px-3 py-2.5">CPU</th>
                    <th className="text-start font-medium px-3 py-2.5">RAM</th>
                    <th className="text-start font-medium px-3 py-2.5">GPU</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("history.actions")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("history.restored")}</th>
                    <th className="text-end font-medium px-4 py-2.5">{t("share.title")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.id} className="border-t border-ink-700/35 row-hover">
                      <td className="px-4 py-2.5">
                        <div className="text-slate-100 font-medium">{s.game_name || "—"}</div>
                        {s.notes && <div className="text-[10.5px] text-slate-500 truncate max-w-[220px]">{s.notes}</div>}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={s.mode === "advanced" ? "violet" : s.mode === "balanced" ? "accent" : "good"}>
                          {t(`mode.${s.mode}`)}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 ltr text-slate-400 text-[11.5px]">{formatDateTime(s.started_at)}</td>
                      <td className="px-3 py-2.5 ltr text-slate-300">{formatDuration(s.duration_secs)}</td>
                      <td className="px-3 py-2.5 ltr text-slate-200">
                        {formatPercent(s.avg_cpu, 1)}
                        <span className="text-slate-500 text-[11px]"> / {formatPercent(s.peak_cpu, 0)}</span>
                      </td>
                      <td className="px-3 py-2.5 ltr text-slate-200">
                        {formatPercent(s.avg_ram_percent, 1)}
                        <span className="text-slate-500 text-[11px]"> / {formatPercent(s.peak_ram_percent, 0)}</span>
                      </td>
                      <td className="px-3 py-2.5 ltr text-slate-400">
                        {s.avg_gpu != null ? formatPercent(s.avg_gpu, 1) : "N/A"}
                      </td>
                      <td className="px-3 py-2.5 ltr text-neon-300">{s.actions_applied}</td>
                      <td className="px-3 py-2.5 ltr text-good">{s.restored_count}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-0.5">
                          <IconButton title={t("share.copy")} onClick={() => void shareSession(s, "copy")}>
                            <Copy />
                          </IconButton>
                          <IconButton title={t("share.telegram")} onClick={() => void shareSession(s, "telegram")}>
                            <Send />
                          </IconButton>
                          <IconButton title={t("share.discord")} onClick={() => void shareSession(s, "discord")}>
                            <MessageCircle />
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
      )}

      {tab === "changes" && (
        <Card title={t("history.changes")} icon={<FileText className="w-4 h-4" />} bodyClassName="p-0">
          {changes.length === 0 ? (
            <Empty icon={<FileText />} title={t("history.empty")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-slate-500 text-[11px]">
                    <th className="text-start font-medium px-4 py-2.5">{t("common.time")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("common.name")}</th>
                    <th className="text-start font-medium px-3 py-2.5">PID</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("history.change")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("proc.detail.reason")}</th>
                    <th className="text-start font-medium px-4 py-2.5">{t("history.result")}</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map((c) => (
                    <tr key={c.id} className="border-t border-ink-700/35 row-hover">
                      <td className="px-4 py-2.5 ltr text-slate-400 text-[11.5px]">{formatDateTime(c.applied_at)}</td>
                      <td className="px-3 py-2.5 text-slate-100">{c.process_name}</td>
                      <td className="px-3 py-2.5 ltr text-slate-400">{c.pid}</td>
                      <td className="px-3 py-2.5 ltr text-slate-300">
                        <span className="text-slate-500">{c.setting}:</span> {c.original_value} → {c.new_value}
                      </td>
                      <td className="px-3 py-2.5 text-slate-400 text-[11.5px] max-w-[260px] truncate" title={c.reason}>
                        {c.reason}
                      </td>
                      <td className="px-4 py-2.5">
                        {c.restored_at ? (
                          <div className="flex flex-col gap-0.5 items-start">
                            <Badge tone="good">{c.restore_status ?? "restored"}</Badge>
                            <span className="ltr text-[10px] text-slate-500">{formatClock(c.restored_at)}</span>
                          </div>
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
      )}

      {tab === "logs" && (
        <Card title={t("history.logs")} icon={<ScrollText className="w-4 h-4" />} bodyClassName="p-0">
          {logs.length === 0 ? (
            <Empty icon={<ScrollText />} title={t("history.empty")} />
          ) : (
            <div className="overflow-x-auto max-h-[calc(100vh-260px)] overflow-y-auto">
              <table className="w-full text-[12px]">
                <thead className="sticky top-0 bg-ink-900/95 backdrop-blur">
                  <tr className="text-slate-500 text-[11px]">
                    <th className="text-start font-medium px-4 py-2.5 w-[150px]">{t("common.time")}</th>
                    <th className="text-start font-medium px-3 py-2.5 w-[110px]">{t("history.kind")}</th>
                    <th className="text-start font-medium px-3 py-2.5 w-[180px]">{t("history.target")}</th>
                    <th className="text-start font-medium px-3 py-2.5">{t("history.detail")}</th>
                    <th className="text-start font-medium px-4 py-2.5 w-[90px]">{t("history.result")}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id} className="border-t border-ink-700/35 row-hover">
                      <td className="px-4 py-2 ltr text-slate-500 text-[11px]">{formatDateTime(l.ts)}</td>
                      <td className="px-3 py-2">
                        <Badge tone={l.result === "error" || l.result === "failed" ? "bad" : l.kind === "optimize" ? "accent" : "neutral"}>
                          {l.kind}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-slate-200 truncate max-w-[180px]">{l.target}</td>
                      <td className="px-3 py-2 ltr text-slate-400 text-[11.5px] break-all">{l.detail}</td>
                      <td className={cx("px-4 py-2 ltr text-[11.5px]", l.result === "ok" ? "text-good" : l.result === "error" ? "text-bad" : "text-slate-400")}>
                        {l.result}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
