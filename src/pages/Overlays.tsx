import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Info, Layers, Lock, Power, TriangleAlert } from "lucide-react";
import { useI18n } from "../i18n";
import { cx, formatBytes, formatPercent } from "../lib/format";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { OverlayInfo, OverlayPrefs } from "../types";
import { Badge, Button, Card, Empty, Modal, SwitchRow } from "../components/ui";

const ACTION_LABEL: Record<string, string> = {
  lower_priority: "overlay.lowerPriority",
  graceful_close: "overlay.closeNow",
  open_settings: "overlay.openSettings",
};

export default function Overlays() {
  const { t } = useI18n();
  const config = useAppStore((s) => s.config);
  const setConfig = useAppStore((s) => s.setConfig);
  const toast = useAppStore((s) => s.toast);
  const [overlays, setOverlays] = useState<OverlayInfo[]>([]);
  const [confirmClose, setConfirmClose] = useState<OverlayInfo | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .getOverlays()
      .then(setOverlays)
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 3000);
    return () => window.clearInterval(id);
  }, [load]);

  // Mirrors the Rust `OverlayPrefs::default()` so the UI and backend agree.
  const defaultPrefs: OverlayPrefs = { manage: true, lower_priority: true, close_when_gaming: false };

  const prefsFor = (o: OverlayInfo): OverlayPrefs => config?.overlay_prefs[o.id] ?? defaultPrefs;

  const updatePrefs = async (o: OverlayInfo, patch: Partial<OverlayPrefs>) => {
    if (!config) return;
    const current = config.overlay_prefs[o.id] ?? defaultPrefs;
    const next: OverlayPrefs = { ...current, ...patch };
    setSaving(o.id);
    try {
      const cfg = await api.updateConfig({
        ...config,
        overlay_prefs: { ...config.overlay_prefs, [o.id]: next },
      });
      setConfig(cfg);
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setSaving(null);
    }
  };

  const openSettings = async (o: OverlayInfo) => {
    try {
      await api.openOverlaySettings(o.id);
    } catch (err) {
      toast(String(err), "error");
    }
  };

  const closeNow = async (o: OverlayInfo) => {
    if (o.pid == null) return;
    try {
      const res = await api.terminateProcess(o.pid);
      toast(res.success ? `${o.name}: ${res.message}` : res.message, res.success ? "success" : "error");
      load();
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setConfirmClose(null);
    }
  };

  const detectedCount = overlays.filter((o) => o.detected).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="glass rounded-2xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-[12.5px] text-slate-300">
          <Layers className="w-4 h-4 text-neon-400" />
          {t("overlay.allManaged")}
          <Badge tone={detectedCount ? "good" : "neutral"}>
            <span className="ltr">{detectedCount}</span> {t("overlay.detected")}
          </Badge>
        </div>
        <p className="text-[11.5px] text-slate-500 max-w-[640px] leading-5">{t("overlay.subtitle")}</p>
      </div>

      {overlays.length === 0 ? (
        <Card>
          <Empty icon={<Layers />} title={t("common.loading")} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
          {overlays.map((o) => {
            const prefs = prefsFor(o);
            const canManage = o.management_supported;
            return (
              <div
                key={o.id}
                className={cx(
                  "glass rounded-2xl p-4 flex flex-col gap-3",
                  o.detected && "ring-1 ring-good/25",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[13.5px] font-bold text-slate-50 truncate">{o.name}</h3>
                      {o.detected ? (
                        <Badge tone="good">
                          <span className="w-1.5 h-1.5 rounded-full bg-good pulse-soft" />
                          {t("overlay.detected")}
                        </Badge>
                      ) : (
                        <Badge tone="neutral">{t("overlay.notDetected")}</Badge>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 ltr">{o.vendor}</div>
                  </div>
                  <div className="text-[11px] text-slate-400 ltr text-end shrink-0">
                    {o.detected && o.pid != null && <div>PID {o.pid}</div>}
                    {o.detected && (
                      <div className="text-slate-500">
                        CPU {o.cpu_usage != null ? formatPercent(o.cpu_usage, 1) : "—"} ·{" "}
                        {o.memory_bytes != null ? formatBytes(o.memory_bytes, 0) : "—"}
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-ink-850/70 px-3 py-2.5 flex flex-col gap-1">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <Info className="w-3 h-3" />
                    {t("overlay.notesTitle")}
                  </div>
                  <p className="text-[11.5px] leading-5 text-slate-300">{t(o.performance_notes_key)}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] text-slate-500">{t("overlay.supported")}:</span>
                  {o.supported_actions.map((a) => (
                    <Badge key={a} tone="accent">
                      {ACTION_LABEL[a] ? t(ACTION_LABEL[a]) : a}
                    </Badge>
                  ))}
                  {o.supported_actions.length === 0 && <span className="text-[11px] text-slate-500">—</span>}
                </div>

                <div className="border-t border-ink-700/50 pt-1">
                  <SwitchRow
                    label={t("overlay.manage")}
                    checked={prefs.manage && canManage}
                    disabled={!canManage || saving === o.id}
                    onChange={(v) => void updatePrefs(o, { manage: v })}
                  />
                  <SwitchRow
                    label={t("overlay.lowerPriority")}
                    checked={prefs.lower_priority && canManage}
                    disabled={!canManage || !prefs.manage || saving === o.id}
                    onChange={(v) => void updatePrefs(o, { lower_priority: v })}
                  />
                  <SwitchRow
                    label={t("overlay.closeWhenGaming")}
                    checked={prefs.close_when_gaming && canManage}
                    disabled={!canManage || !prefs.manage || saving === o.id}
                    onChange={(v) => void updatePrefs(o, { close_when_gaming: v })}
                  />
                </div>

                {!canManage && (
                  <div className="flex items-center gap-1.5 text-[11px] text-warn">
                    <Lock className="w-3 h-3" />
                    {t("overlay.notManageable")}
                  </div>
                )}

                {o.unsupported_notes.length > 0 && (
                  <div className="rounded-xl border border-warn/20 bg-warn/5 px-3 py-2">
                    <div className="text-[10.5px] text-warn flex items-center gap-1 mb-1">
                      <TriangleAlert className="w-3 h-3" />
                      {t("overlay.unsupported")}
                    </div>
                    <ul className="list-disc ps-4 text-[11px] text-slate-400 leading-5">
                      {o.unsupported_notes.map((n, i) => (
                        <li key={i} className="ltr">
                          {n}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-center gap-2 mt-auto pt-1">
                  {o.settings_uri && (
                    <Button variant="outline" size="sm" icon={<ExternalLink />} onClick={() => void openSettings(o)}>
                      {t("overlay.openSettings")}
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    size="sm"
                    icon={<Power />}
                    disabled={!o.detected || o.pid == null || !canManage}
                    onClick={() => setConfirmClose(o)}
                  >
                    {t("overlay.closeNow")}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={confirmClose !== null}
        title={t("overlay.closeNow")}
        onClose={() => setConfirmClose(null)}
        width={440}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmClose(null)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" icon={<Power />} onClick={() => confirmClose && void closeNow(confirmClose)}>
              {t("overlay.closeNow")}
            </Button>
          </>
        }
      >
        {confirmClose && (
          <div className="flex flex-col gap-2">
            <div className="text-slate-100 font-medium">
              {confirmClose.name} <span className="ltr text-slate-500 text-[11px]">PID {confirmClose.pid}</span>
            </div>
            <p className="text-slate-400 text-[12.5px] leading-5">{t("overlay.closeConfirm")}</p>
            <p className="text-slate-400 text-[12.5px] leading-5">{t(confirmClose.performance_notes_key)}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
