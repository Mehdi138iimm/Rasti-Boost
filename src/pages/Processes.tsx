import { useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowDown,
  CheckCircle2,
  Eye,
  Lock,
  Search,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { useI18n } from "../i18n";
import { cx, filetimeToUnix, formatBytes, formatDateTime, formatPercent } from "../lib/format";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { ProcessCategory, ProcessInfo } from "../types";
import {
  Badge,
  Button,
  Card,
  Empty,
  IconButton,
  Modal,
  Progress,
  inputClass,
  type Tone,
} from "../components/ui";

type SortKey = "cpu" | "memory" | "name" | "pid";
type FilterKey = "all" | "eligible" | "protected" | "games" | "overlays" | "windows";

const CATEGORY_TONE: Record<ProcessCategory, Tone> = {
  essential_windows: "bad",
  system_service: "neutral",
  user_application: "accent",
  game: "violet",
  overlay: "warn",
  background_app: "good",
  unknown: "neutral",
};

const PRIORITY_RANK: Record<string, number> = {
  idle: 0,
  below_normal: 1,
  normal: 2,
  above_normal: 3,
  high: 4,
  realtime: 5,
};

function canLower(p: ProcessInfo): boolean {
  return p.optimization_eligible && !p.protection.protected && (PRIORITY_RANK[p.priority] ?? 2) >= 2;
}

export default function Processes() {
  const { t } = useI18n();
  const snapshot = useAppStore((s) => s.snapshot);
  const config = useAppStore((s) => s.config);
  const setConfig = useAppStore((s) => s.setConfig);
  const toast = useAppStore((s) => s.toast);

  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("cpu");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [detail, setDetail] = useState<ProcessInfo | null>(null);
  const [confirmKill, setConfirmKill] = useState<ProcessInfo | null>(null);
  const [busyPid, setBusyPid] = useState<number | null>(null);

  const processes = snapshot?.processes ?? [];
  const selfPid = snapshot?.app_self?.pid ?? -1;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = processes.filter((p) => {
      if (filter === "eligible" && !p.optimization_eligible) return false;
      if (filter === "protected" && !p.protection.protected) return false;
      if (filter === "games" && p.category !== "game" && !p.is_game_candidate) return false;
      if (filter === "overlays" && p.category !== "overlay") return false;
      if (filter === "windows" && p.category !== "essential_windows" && p.category !== "system_service")
        return false;
      if (q) {
        const hay = `${p.name} ${p.pid} ${p.exe_path ?? ""} ${p.publisher ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list = [...list].sort((a, b) => {
      switch (sort) {
        case "cpu":
          return b.cpu_usage - a.cpu_usage;
        case "memory":
          return b.memory_bytes - a.memory_bytes;
        case "name":
          return a.name.localeCompare(b.name);
        case "pid":
          return a.pid - b.pid;
      }
    });
    return list;
  }, [processes, query, filter, sort]);

  const lower = async (p: ProcessInfo) => {
    setBusyPid(p.pid);
    try {
      const res = await api.lowerPriority(p.pid);
      toast(res.success ? `${p.name}: ${res.message}` : res.message, res.success ? "success" : "error");
      const snap = await api.getSnapshot();
      if (snap) useAppStore.getState().setSnapshot(snap);
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setBusyPid(null);
    }
  };

  const kill = async (p: ProcessInfo) => {
    setBusyPid(p.pid);
    try {
      const res = await api.terminateProcess(p.pid);
      toast(res.success ? `${p.name}: ${res.message}` : res.message, res.success ? "success" : "error");
      const snap = await api.getSnapshot();
      if (snap) useAppStore.getState().setSnapshot(snap);
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setBusyPid(null);
      setConfirmKill(null);
    }
  };

  const addToList = async (p: ProcessInfo, field: "allowlist" | "approved_targets") => {
    if (!config) return;
    const list = config[field];
    if (list.includes(p.name)) {
      toast(`${p.name} ✓`, "info");
      return;
    }
    try {
      const next = await api.updateConfig({ ...config, [field]: [...list, p.name] });
      setConfig(next);
      toast(`${p.name} → ${t(field === "allowlist" ? "settings.allowlist" : "settings.targets")}`, "success");
    } catch (err) {
      toast(String(err), "error");
    }
  };

  const filters: Array<{ key: FilterKey; label: string }> = [
    { key: "all", label: t("common.all") },
    { key: "eligible", label: t("proc.onlyEligible") },
    { key: "protected", label: t("proc.onlyProtected") },
    { key: "games", label: t("proc.onlyGames") },
    { key: "overlays", label: t("proc.onlyOverlays") },
    { key: "windows", label: t("proc.onlyWindows") },
  ];

  const maxCpu = Math.max(1, ...rows.map((r) => r.cpu_usage));
  const maxMem = Math.max(1, ...rows.map((r) => r.memory_bytes));

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={t("proc.title")}
        icon={<Activity className="w-4 h-4" />}
        actions={
          <span className="text-[11px] text-slate-500">
            <span className="ltr text-slate-300">{rows.length}</span> {t("proc.count")}
          </span>
        }
        bodyClassName="p-0"
      >
        <div className="px-4 py-3 flex flex-wrap items-center gap-2 border-b border-ink-700/50">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-500 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("proc.searchPlaceholder")}
              className={cx(inputClass, "ps-9")}
            />
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className={cx(inputClass, "w-[240px] shrink-0")}
          >
            <option value="cpu">{t("proc.sort")}: {t("proc.sortCpu")}</option>
            <option value="memory">{t("proc.sort")}: {t("proc.sortMemory")}</option>
            <option value="name">{t("proc.sort")}: {t("proc.sortName")}</option>
            <option value="pid">{t("proc.sort")}: {t("proc.sortPid")}</option>
          </select>
          <div className="flex flex-wrap items-center gap-1.5">
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={cx(
                  "px-2.5 py-1.5 rounded-lg text-[11.5px] border transition-colors",
                  filter === f.key
                    ? "bg-neon-400/15 border-neon-400/40 text-neon-300"
                    : "bg-ink-850/60 border-ink-700/60 text-slate-400 hover:text-slate-200",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <Empty icon={<Search />} title={t("proc.empty")} />
        ) : (
          <div className="overflow-x-auto max-h-[calc(100vh-300px)] overflow-y-auto">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 z-10 bg-ink-900/95 backdrop-blur">
                <tr className="text-slate-500 text-[11px]">
                  <th className="text-start font-medium px-4 py-2.5">{t("common.name")}</th>
                  <th className="text-start font-medium px-3 py-2.5">{t("common.pid")}</th>
                  <th className="text-start font-medium px-3 py-2.5 w-[130px]">{t("common.cpu")}</th>
                  <th className="text-start font-medium px-3 py-2.5 w-[150px]">{t("common.memory")}</th>
                  <th className="text-start font-medium px-3 py-2.5">{t("common.priority")}</th>
                  <th className="text-start font-medium px-3 py-2.5">{t("common.status")}</th>
                  <th className="text-end font-medium px-4 py-2.5">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 500).map((p) => {
                  const isSelf = p.pid === selfPid;
                  const tone = CATEGORY_TONE[p.category] ?? "neutral";
                  return (
                    <tr
                      key={`${p.pid}-${p.start_time}`}
                      className="border-t border-ink-700/35 row-hover cursor-pointer"
                      onClick={() => setDetail(p)}
                    >
                      <td className="px-4 py-2.5 max-w-[300px]">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="truncate text-slate-100 font-medium">{p.name}</span>
                          {isSelf && <Badge tone="accent">{t("common.you")}</Badge>}
                          {p.is_foreground && <Badge tone="good">foreground</Badge>}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <Badge tone={tone}>{t(`cat.${p.category}`)}</Badge>
                          {p.protection.protected && (
                            <Badge tone="warn" title={t(p.protection.reason_key)}>
                              <Lock className="w-2.5 h-2.5" />
                              {t(`protection.${p.protection.category}`)}
                            </Badge>
                          )}
                          {p.signed === true && (
                            <ShieldCheck className="w-3.5 h-3.5 text-good" aria-label={t("proc.detail.signed")} />
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 ltr text-slate-400">{p.pid}</td>
                      <td className="px-3 py-2.5">
                        <div className="ltr text-slate-200 text-[12px]">{formatPercent(p.cpu_usage, 1)}</div>
                        <Progress
                          value={(p.cpu_usage / maxCpu) * 100}
                          tone={p.cpu_usage > 25 ? "bad" : p.cpu_usage > 5 ? "warn" : "accent"}
                          className="mt-1"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="ltr text-slate-200 text-[12px]">{formatBytes(p.memory_bytes, 0)}</div>
                        <Progress value={(p.memory_bytes / maxMem) * 100} tone="violet" className="mt-1" />
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={(PRIORITY_RANK[p.priority] ?? 2) > 2 ? "warn" : "neutral"}>
                          {t(`prio.${p.priority}`)}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-[11.5px] text-slate-400 max-w-[180px] truncate">
                        {p.protection.protected ? (
                          <span className="text-warn">{t("proc.protected")}</span>
                        ) : p.optimization_eligible ? (
                          <span className="text-good">{t("proc.eligible")}</span>
                        ) : (
                          <span className="text-slate-500">{p.status}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                          <IconButton
                            title={t("proc.act.lower")}
                            disabled={!canLower(p) || busyPid === p.pid}
                            onClick={() => void lower(p)}
                          >
                            <ArrowDown />
                          </IconButton>
                          <IconButton
                            title={t("proc.act.terminate")}
                            disabled={p.protection.protected || isSelf || busyPid === p.pid}
                            className="hover:text-bad hover:bg-bad/10"
                            onClick={() => setConfirmKill(p)}
                          >
                            <Trash2 />
                          </IconButton>
                          <IconButton title={t("proc.act.details")} onClick={() => setDetail(p)}>
                            <Eye />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Details modal */}
      <Modal
        open={detail !== null}
        title={t("proc.detail.title")}
        onClose={() => setDetail(null)}
        width={640}
        footer={
          detail && (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={config?.allowlist.includes(detail.name)}
                onClick={() => void addToList(detail, "allowlist")}
              >
                {t("proc.act.allow")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!detail.optimization_eligible || config?.approved_targets.includes(detail.name)}
                onClick={() => void addToList(detail, "approved_targets")}
              >
                {t("proc.act.target")}
              </Button>
              <Button variant="ghost" onClick={() => setDetail(null)}>
                {t("common.close")}
              </Button>
            </>
          )
        }
      >
        {detail && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div className="text-base font-bold text-slate-50">{detail.name}</div>
                <div className="text-[11.5px] text-slate-500 ltr">PID {detail.pid}</div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <Badge tone={CATEGORY_TONE[detail.category]}>{t(`cat.${detail.category}`)}</Badge>
                {detail.protection.protected ? (
                  <Badge tone="warn">
                    <Lock className="w-2.5 h-2.5" />
                    {t(`protection.${detail.protection.category}`)}
                  </Badge>
                ) : (
                  <Badge tone="good">{t("proc.eligible")}</Badge>
                )}
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-[12px]">
              <Row label={t("proc.detail.exe")} value={detail.exe_path ?? "—"} mono />
              <Row label={t("common.publisher")} value={detail.publisher ?? "—"} />
              <Row
                label={t("proc.detail.signature")}
                value={
                  detail.signed === true ? (
                    <span className="text-good inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {t("proc.detail.signed")}
                    </span>
                  ) : detail.signed === false ? (
                    <span className="text-warn inline-flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> {t("proc.detail.unsigned")}
                    </span>
                  ) : (
                    "—"
                  )
                }
              />
              <Row label={t("common.priority")} value={t(`prio.${detail.priority}`)} />
              <Row label={t("common.cpu")} value={formatPercent(detail.cpu_usage, 2)} mono />
              <Row label={t("common.memory")} value={formatBytes(detail.memory_bytes)} mono />
              <Row label={t("proc.detail.private")} value={formatBytes(detail.private_bytes)} mono />
              <Row
                label={t("proc.detail.disk")}
                value={`${formatBytes(detail.disk_read_bytes)} / ${formatBytes(detail.disk_written_bytes)}`}
                mono
              />
              <Row label={t("proc.detail.threads")} value={String(detail.threads)} mono />
              <Row label={t("proc.detail.parent")} value={detail.parent_pid ? String(detail.parent_pid) : "—"} mono />
              <Row
                label={t("proc.detail.started")}
                value={formatDateTime(detail.start_time ? filetimeToUnix(detail.start_time) : 0)}
                mono
              />
              <Row label={t("proc.detail.window")} value={detail.has_window ? t("common.yes") : t("common.no")} />
            </dl>

            <div className="rounded-xl bg-ink-850/80 px-3.5 py-3 text-[12px]">
              <div className="text-slate-400 text-[11px] mb-1">{t("proc.detail.classification")}</div>
              <div className="text-slate-200 ltr">{detail.classification_reason}</div>
            </div>

            <div className="rounded-xl bg-ink-850/80 px-3.5 py-3 text-[12px]">
              <div className="text-slate-400 text-[11px] mb-1">{t("proc.detail.protection")}</div>
              <div className="text-slate-200">{t(detail.protection.reason_key)}</div>
              {detail.protection.reason_detail && (
                <div className="text-slate-400 mt-1 ltr text-[11.5px]">{detail.protection.reason_detail}</div>
              )}
              {detail.protection.limitations.length > 0 && (
                <div className="mt-2">
                  <div className="text-slate-500 text-[11px] mb-1">{t("proc.detail.limitations")}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {detail.protection.limitations.map((l) => (
                      <Badge key={l} tone="bad">
                        {t(`protection.lim.${l}`)}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              {detail.protection.safe_alternatives.length > 0 && (
                <div className="mt-2">
                  <div className="text-slate-500 text-[11px] mb-1">{t("proc.detail.alternatives")}</div>
                  <ul className="list-disc ps-4 text-slate-300 text-[11.5px] leading-5">
                    {detail.protection.safe_alternatives.map((a) => (
                      <li key={a} className="ltr">
                        {a}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Terminate confirmation */}
      <Modal
        open={confirmKill !== null}
        title={t("proc.confirmTerminateTitle")}
        onClose={() => setConfirmKill(null)}
        width={440}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmKill(null)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" icon={<Trash2 />} onClick={() => confirmKill && void kill(confirmKill)}>
              {t("proc.act.terminate")}
            </Button>
          </>
        }
      >
        {confirmKill && (
          <div className="flex flex-col gap-2">
            <div className="text-slate-100 font-medium">
              {confirmKill.name} <span className="ltr text-slate-500 text-[11px]">PID {confirmKill.pid}</span>
            </div>
            <p className="text-slate-400 text-[12.5px] leading-5">{t("proc.terminateConfirm")}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

function Row({
  label,
  value,
  mono,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <dt className="text-slate-500 text-[11px]">{label}</dt>
      <dd className={cx("text-slate-200 break-words", mono && "ltr")}>{value}</dd>
    </div>
  );
}
