import { useEffect, useState } from "react";
import { Cloud, FolderOpen, Globe, Info, RefreshCw, RotateCcw, Save, Settings, ShieldCheck, SlidersHorizontal, Upload, Download, X, Zap, Plus } from "lucide-react";
import { useI18n } from "../i18n";
import { cx } from "../lib/format";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { AppConfig } from "../types";
import { Badge, Button, Card, Field, SwitchRow, inputClass } from "../components/ui";

const INTERVALS = [500, 1000, 1500, 2000, 3000];
const GRAPH_INTERVALS = [1000, 2000, 3000, 5000];

export default function SettingsPage() {
  const { t, lang, setLang } = useI18n();
  const config = useAppStore((s) => s.config);
  const meta = useAppStore((s) => s.meta);
  const setConfig = useAppStore((s) => s.setConfig);
  const snapshot = useAppStore((s) => s.snapshot);
  const setSnapshot = useAppStore((s) => s.setSnapshot);
  const toast = useAppStore((s) => s.toast);
  const update = useAppStore((s) => s.update);
  const setUpdate = useAppStore((s) => s.setUpdate);

  const [draft, setDraft] = useState<AppConfig | null>(config);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [targetInput, setTargetInput] = useState("");
  const [allowInput, setAllowInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  if (!config || !draft) {
    return (
      <Card>
        <div className="text-sm text-slate-400 py-10 text-center">{t("common.loading")}</div>
      </Card>
    );
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(config);

  const patch = (p: Partial<AppConfig>) => setDraft({ ...draft, ...p });

  const save = async () => {
    setSaving(true);
    try {
      const payload: AppConfig = {
        ...draft,
        sync_dir: draft.sync_dir?.trim() ? draft.sync_dir.trim() : null,
      };
      const next = await api.updateConfig(payload);
      setConfig(next);
      toast(t("settings.saved"), "success");
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const addTo = (field: "approved_targets" | "allowlist", raw: string, clear: () => void) => {
    const v = raw.trim();
    if (!v) return;
    if (!draft[field].includes(v)) patch({ [field]: [...draft[field], v] } as Partial<AppConfig>);
    clear();
  };

  const removeFrom = (field: "approved_targets" | "allowlist", name: string) => {
    patch({ [field]: draft[field].filter((x) => x !== name) } as Partial<AppConfig>);
  };

  const pickCloudFolder = async () => {
    if (!draft) return;
    try {
      const dir = await api.pickFolder();
      if (!dir) return;
      const next = await api.updateConfig({ ...draft, sync_dir: dir });
      setConfig(next);
      setDraft(next);
    } catch (err) {
      toast(String(err), "error");
    }
  };

  const cloudExport = async () => {
    const dir = (draft.sync_dir ?? "").trim();
    if (!dir) {
      toast(t("settings.cloudNoDir"), "info");
      return;
    }
    setCloudBusy(true);
    try {
      const res = await api.cloudExport(dir);
      toast(t("settings.cloudExported", { profiles: res.profiles, games: res.games }), "success");
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setCloudBusy(false);
    }
  };

  const cloudImport = async () => {
    const dir = (draft.sync_dir ?? "").trim();
    if (!dir) {
      toast(t("settings.cloudNoDir"), "info");
      return;
    }
    setCloudBusy(true);
    try {
      const res = await api.cloudImport(dir);
      toast(t("settings.cloudImported", { profiles: res.profiles, games: res.games }), "success");
      const next = await api.getConfig();
      if (next) {
        setConfig(next);
        setDraft(next);
      }
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setCloudBusy(false);
    }
  };

  const checkUpdate = async () => {
    setUpdateChecking(true);
    setUpdateMsg(null);
    try {
      const info = await api.checkUpdate();
      if (info.available) {
        setUpdate(info);
        setUpdateMsg(t("settings.updateAvailable", { version: info.latest_version }));
      } else {
        setUpdate(null);
        setUpdateMsg(t("settings.upToDate", { version: info.current_version }));
      }
    } catch {
      setUpdateMsg(t("settings.updateError"));
    } finally {
      setUpdateChecking(false);
    }
  };

  const restoreNow = async () => {
    try {
      const res = await api.restoreAll();
      toast(res.length ? t("settings.restoreDone") : t("toast.nothingToRestore"), res.length ? "success" : "info");
      const snap = await api.getSnapshot();
      if (snap) setSnapshot(snap);
    } catch (err) {
      toast(String(err), "error");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="glass rounded-2xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap sticky top-0 z-20">
        <div className="flex items-center gap-2 text-[12.5px] text-slate-300">
          <Settings className="w-4 h-4 text-neon-400" />
          {t("settings.subtitle")}
          {dirty && <Badge tone="warn">{t("common.applyChanges")}</Badge>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" icon={<RotateCcw />} disabled={!dirty || saving} onClick={() => setDraft(config)}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" size="sm" icon={<Save />} disabled={!dirty || saving} onClick={() => void save()}>
            {t("common.save")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card title={t("settings.language")} icon={<Globe className="w-4 h-4" />}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang("fa")}
              className={cx(
                "flex-1 rounded-xl border px-3 py-2.5 text-[13px] transition-colors",
                lang === "fa"
                  ? "bg-neon-400/15 border-neon-400/40 text-neon-200"
                  : "bg-ink-850/60 border-ink-700/60 text-slate-400 hover:text-slate-200",
              )}
            >
              {t("settings.languageFa")}
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              className={cx(
                "flex-1 rounded-xl border px-3 py-2.5 text-[13px] transition-colors ltr",
                lang === "en"
                  ? "bg-neon-400/15 border-neon-400/40 text-neon-200"
                  : "bg-ink-850/60 border-ink-700/60 text-slate-400 hover:text-slate-200",
              )}
            >
              {t("settings.languageEn")}
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="text-[11px] text-slate-500">{t("top.mode")}:</span>
            <Badge tone={draft.mode === "advanced" ? "violet" : draft.mode === "balanced" ? "accent" : "good"}>
              {t(`mode.${draft.mode}`)}
            </Badge>
            <span className="text-[11px] text-slate-500">{t(`mode.${draft.mode}.desc`)}</span>
          </div>
        </Card>

        <Card title={t("settings.monitoring")} icon={<SlidersHorizontal className="w-4 h-4" />}>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("settings.interval")}>
              <select
                value={draft.monitoring_interval_ms}
                onChange={(e) => patch({ monitoring_interval_ms: Number(e.target.value) })}
                className={inputClass}
              >
                {INTERVALS.map((v) => (
                  <option key={v} value={v}>
                    {v} ms
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("settings.graphInterval")}>
              <select
                value={draft.graph_interval_ms}
                onChange={(e) => patch({ graph_interval_ms: Number(e.target.value) })}
                className={inputClass}
              >
                {GRAPH_INTERVALS.map((v) => (
                  <option key={v} value={v}>
                    {v} ms
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("settings.cpuThreshold")}>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={50}
                  max={99}
                  value={draft.cpu_warn_threshold}
                  onChange={(e) => patch({ cpu_warn_threshold: Number(e.target.value) })}
                  className="flex-1"
                />
                <span className="ltr w-9 text-end text-[12px] text-slate-300">{draft.cpu_warn_threshold}</span>
              </div>
            </Field>
            <Field label={t("settings.ramThreshold")}>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={50}
                  max={99}
                  value={draft.ram_warn_threshold}
                  onChange={(e) => patch({ ram_warn_threshold: Number(e.target.value) })}
                  className="flex-1"
                />
                <span className="ltr w-9 text-end text-[12px] text-slate-300">{draft.ram_warn_threshold}</span>
              </div>
            </Field>
          </div>
        </Card>

        <Card title={t("settings.automation")} icon={<Zap className="w-4 h-4" />}>
          <div className="flex flex-col divide-y divide-ink-700/40">
            <SwitchRow
              label={t("settings.autoDetect")}
              checked={draft.auto_detect_games}
              onChange={(v) => patch({ auto_detect_games: v })}
            />
            <SwitchRow
              label={t("settings.autoOptimize")}
              hint={t("mode.balanced.desc")}
              checked={draft.auto_optimize}
              onChange={(v) => patch({ auto_optimize: v })}
            />
            <SwitchRow
              label={t("settings.requireApproval")}
              checked={draft.require_approval}
              onChange={(v) => patch({ require_approval: v })}
            />
            <SwitchRow
              label={t("settings.startMinimized")}
              checked={draft.start_minimized}
              onChange={(v) => patch({ start_minimized: v })}
            />
            <SwitchRow
              label={t("settings.autostart")}
              checked={draft.autostart}
              onChange={(v) => patch({ autostart: v })}
            />
            <SwitchRow
              label={t("settings.notifications")}
              checked={draft.notifications}
              onChange={(v) => patch({ notifications: v })}
            />
            <SwitchRow
              label={t("settings.hotkey")}
              checked={draft.hotkey_enabled}
              onChange={(v) => patch({ hotkey_enabled: v })}
            />
          </div>
        </Card>

        <Card title={t("settings.targets")} icon={<ShieldCheck className="w-4 h-4" />}>
          <p className="text-[11px] text-slate-500 leading-4 mb-2">{t("settings.targetsHint")}</p>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {draft.approved_targets.map((name) => (
              <span
                key={name}
                className="inline-flex items-center gap-1 rounded-full border border-neon-400/30 bg-neon-400/10 px-2.5 py-1 text-[11.5px] text-neon-200"
              >
                <span className="ltr">{name}</span>
                <button type="button" onClick={() => removeFrom("approved_targets", name)} className="text-neon-300/70 hover:text-neon-100">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {draft.approved_targets.length === 0 && <span className="text-[11.5px] text-slate-600">{t("common.none")}</span>}
          </div>
          <div className="flex items-center gap-2">
            <input
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTo("approved_targets", targetInput, () => setTargetInput(""));
                }
              }}
              placeholder={t("settings.addPlaceholder")}
              className={cx(inputClass, "ltr")}
            />
            <Button variant="outline" icon={<Plus />} onClick={() => addTo("approved_targets", targetInput, () => setTargetInput(""))}>
              {t("settings.add")}
            </Button>
          </div>
        </Card>

        <Card title={t("settings.allowlist")} icon={<ShieldCheck className="w-4 h-4" />}>
          <p className="text-[11px] text-slate-500 leading-4 mb-2">{t("settings.allowlistHint")}</p>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {draft.allowlist.map((name) => (
              <span
                key={name}
                className="inline-flex items-center gap-1 rounded-full border border-warn/30 bg-warn/10 px-2.5 py-1 text-[11.5px] text-warn"
              >
                <span className="ltr">{name}</span>
                <button type="button" onClick={() => removeFrom("allowlist", name)} className="text-warn/70 hover:text-warn">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {draft.allowlist.length === 0 && <span className="text-[11.5px] text-slate-600">{t("common.none")}</span>}
          </div>
          <div className="flex items-center gap-2">
            <input
              value={allowInput}
              onChange={(e) => setAllowInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTo("allowlist", allowInput, () => setAllowInput(""));
                }
              }}
              placeholder={t("settings.addPlaceholder")}
              className={cx(inputClass, "ltr")}
            />
            <Button variant="outline" icon={<Plus />} onClick={() => addTo("allowlist", allowInput, () => setAllowInput(""))}>
              {t("settings.add")}
            </Button>
          </div>
        </Card>

        <Card title={t("settings.cloud")} icon={<Cloud className="w-4 h-4" />}>
          <p className="text-[11px] text-slate-500 leading-4 mb-2">{t("settings.cloudHint")}</p>
          <div className="rounded-xl border border-ink-700/60 bg-ink-850/70 px-3 py-2 text-[11.5px] text-slate-300 ltr truncate" title={draft.sync_dir ?? ""}>
            {draft.sync_dir || t("settings.cloudAuto")}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" icon={<FolderOpen />} onClick={() => void pickCloudFolder()}>
              {t("settings.cloudPick")}
            </Button>
            <Button variant="outline" size="sm" icon={<Upload />} disabled={cloudBusy || !draft.sync_dir} onClick={() => void cloudExport()}>
              {t("settings.cloudExport")}
            </Button>
            <Button variant="outline" size="sm" icon={<Download />} disabled={cloudBusy || !draft.sync_dir} onClick={() => void cloudImport()}>
              {t("settings.cloudImport")}
            </Button>
          </div>
        </Card>

        <Card title={t("settings.updateCard")} icon={<RefreshCw className="w-4 h-4" />}>
          <div className="flex flex-col divide-y divide-ink-700/40">
            <SwitchRow
              label={t("settings.autoUpdate")}
              checked={draft.auto_update}
              onChange={(v) => patch({ auto_update: v })}
            />
            <SwitchRow
              label={t("settings.autoElevate")}
              checked={draft.auto_elevate}
              onChange={(v) => patch({ auto_elevate: v })}
            />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
            <div className="text-[11.5px] text-slate-400">
              {t("settings.currentVersion")}: <span className="ltr text-slate-200">{meta?.version ?? "—"}</span>
              {update?.available && (
                <span className="ms-2 text-neon-300">
                  {t("settings.updateAvailable", { version: update.latest_version })}
                </span>
              )}
              {updateMsg && !update?.available && <span className="ms-2 text-slate-400">{updateMsg}</span>}
            </div>
            <Button
              variant="outline"
              size="sm"
              icon={<RefreshCw />}
              disabled={updateChecking}
              onClick={() => void checkUpdate()}
            >
              {updateChecking ? t("settings.checking") : t("settings.checkUpdate")}
            </Button>
          </div>
          {update?.available && (
            <p className="mt-2 text-[11px] text-slate-500 leading-5">
              {t("update.banner", { version: update.latest_version })}
            </p>
          )}
        </Card>

        <Card title={t("settings.about")} icon={<Info className="w-4 h-4" />}>
          <div className="flex flex-col gap-1.5 text-[12px] text-slate-300">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t("settings.version")}</span>
              <span className="ltr">{meta?.version ?? "0.1.0"}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t("settings.dataDir")}</span>
              <span className="ltr truncate max-w-[300px]" title={meta?.data_dir}>
                {meta?.data_dir ?? "—"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t("dash.os")}</span>
              <span className="ltr truncate max-w-[300px]">{meta?.os ?? "—"}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t("common.cpu")}</span>
              <span className="ltr truncate max-w-[300px]">{meta?.cpu_name ?? "—"}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t("settings.driver")}</span>
              <span className="ltr truncate max-w-[300px]">
                {meta?.gpu_driver_version
                  ? `${meta.gpu_driver_version}${meta.gpu_driver_date ? ` (${meta.gpu_driver_date})` : ""}`
                  : "—"}
              </span>
            </div>
            {meta?.driver_age_days != null && (
              <div className="flex justify-end">
                <Badge tone={meta.driver_age_days > 365 ? "warn" : "good"}>
                  {meta.driver_age_days > 365 ? t("settings.driverOld") : t("settings.driverOk")}
                </Badge>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t("settings.portable")}</span>
              <span>{meta?.portable ? t("settings.portableYes") : t("settings.portableNo")}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t("settings.elevated")}</span>
              <span>
                {(snapshot?.summary.elevated ?? meta?.elevated) ? (
                  <Badge tone="good">{t("top.elevated")}</Badge>
                ) : (
                  <Badge tone="neutral">{t("top.notElevated")}</Badge>
                )}
              </span>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-ink-700/50 flex items-center justify-between gap-3">
            <div>
              <div className="text-[12px] text-slate-200">{t("settings.dangerZone")}</div>
              <div className="text-[11px] text-slate-500">{t("settings.restoreNow")}</div>
            </div>
            <Button variant="outline" size="sm" icon={<RotateCcw />} onClick={() => void restoreNow()}>
              {t("common.restore")}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
