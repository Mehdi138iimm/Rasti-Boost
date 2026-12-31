import { useCallback, useEffect, useState } from "react";
import { Check, Download, Pencil, Plus, Share2, SlidersHorizontal, Star, Trash2, X } from "lucide-react";
import { useI18n } from "../i18n";
import { cx } from "../lib/format";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { GameProfile, NewProfile, OptimizationMode, OverlayInfo } from "../types";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  IconButton,
  Modal,
  SwitchRow,
  inputClass,
  type Tone,
} from "../components/ui";

const MODE_TONE: Record<OptimizationMode, Tone> = { safe: "good", balanced: "accent", advanced: "violet" };
const MODES: OptimizationMode[] = ["safe", "balanced", "advanced"];

interface Draft {
  id: number | null;
  name: string;
  mode: OptimizationMode;
  targets: string[];
  overlays: string[];
  auto_apply: boolean;
  notes: string;
}

const emptyDraft: Draft = {
  id: null,
  name: "",
  mode: "balanced",
  targets: [],
  overlays: [],
  auto_apply: false,
  notes: "",
};

export default function Profiles() {
  const { t } = useI18n();
  const config = useAppStore((s) => s.config);
  const toast = useAppStore((s) => s.toast);
  const [profiles, setProfiles] = useState<GameProfile[]>([]);
  const [overlays, setOverlays] = useState<OverlayInfo[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [customTarget, setCustomTarget] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<GameProfile | null>(null);

  const reload = useCallback(() => {
    api
      .listProfiles()
      .then(setProfiles)
      .catch(() => {});
    api
      .getOverlays()
      .then(setOverlays)
      .catch(() => {});
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const approved = config?.approved_targets ?? [];
  const targetPool = Array.from(new Set([...approved, ...(draft?.targets ?? [])]));

  const openNew = () => {
    setCustomTarget("");
    setDraft({ ...emptyDraft });
  };

  const openEdit = (p: GameProfile) => {
    setCustomTarget("");
    setDraft({
      id: p.id,
      name: p.name,
      mode: p.mode,
      targets: [...p.targets],
      overlays: [...p.overlays],
      auto_apply: p.auto_apply,
      notes: p.notes,
    });
  };

  const toggleTarget = (name: string) => {
    if (!draft) return;
    setDraft({
      ...draft,
      targets: draft.targets.includes(name)
        ? draft.targets.filter((x) => x !== name)
        : [...draft.targets, name],
    });
  };

  const toggleOverlay = (id: string) => {
    if (!draft) return;
    setDraft({
      ...draft,
      overlays: draft.overlays.includes(id) ? draft.overlays.filter((x) => x !== id) : [...draft.overlays, id],
    });
  };

  const addCustomTarget = () => {
    const v = customTarget.trim();
    if (!draft || !v) return;
    if (!/^[A-Za-z0-9_.\- ]+\.exe$/i.test(v)) {
      toast(t("toast.failed") + ": *.exe", "error");
      return;
    }
    if (!draft.targets.includes(v)) setDraft({ ...draft, targets: [...draft.targets, v] });
    setCustomTarget("");
  };

  const save = async () => {
    if (!draft || !draft.name.trim()) return;
    setSaving(true);
    try {
      if (draft.id == null) {
        const payload: NewProfile = {
          name: draft.name.trim(),
          mode: draft.mode,
          targets: draft.targets,
          overlays: draft.overlays,
          auto_apply: draft.auto_apply,
          notes: draft.notes,
        };
        await api.createProfile(payload);
      } else {
        const existing = profiles.find((p) => p.id === draft.id);
        const payload: GameProfile = {
          id: draft.id,
          name: draft.name.trim(),
          mode: draft.mode,
          targets: draft.targets,
          overlays: draft.overlays,
          auto_apply: draft.auto_apply,
          is_default: existing?.is_default ?? false,
          notes: draft.notes,
          created_at: existing?.created_at ?? Math.floor(Date.now() / 1000),
        };
        await api.updateProfile(payload);
      }
      toast(t("profiles.saved"), "success");
      setDraft(null);
      reload();
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const makeDefault = async (p: GameProfile) => {
    try {
      await api.setDefaultProfile(p.id);
      reload();
    } catch (err) {
      toast(String(err), "error");
    }
  };

  const remove = async (p: GameProfile) => {
    try {
      await api.deleteProfile(p.id);
      reload();
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setConfirmDelete(null);
    }
  };

  const exportProfile = async (p: GameProfile) => {
    try {
      const path = await api.exportProfile(p.id);
      if (path) toast(t("profiles.exported"), "success");
    } catch (err) {
      toast(String(err), "error");
    }
  };

  const importProfile = async () => {
    try {
      const created = await api.importProfile();
      if (created) {
        toast(t("profiles.imported", { name: created.name }), "success");
        reload();
      }
    } catch (err) {
      toast(String(err), "error");
    }
  };

  const overlayName = (id: string) => overlays.find((o) => o.id === id)?.name ?? id;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-slate-500">{t("profiles.subtitle")}</p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" icon={<Download />} onClick={() => void importProfile()}>
            {t("profiles.import")}
          </Button>
          <Button variant="primary" size="sm" icon={<Plus />} onClick={openNew}>
            {t("profiles.new")}
          </Button>
        </div>
      </div>

      {profiles.length === 0 ? (
        <Card>
          <Empty icon={<SlidersHorizontal />} title={t("profiles.empty")} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
          {profiles.map((p) => (
            <div
              key={p.id}
              className={cx("glass rounded-2xl p-4 flex flex-col gap-3", p.is_default && "ring-1 ring-neon-400/30")}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-[13.5px] font-bold text-slate-50 truncate">{p.name}</h3>
                    <Badge tone={MODE_TONE[p.mode]}>{t(`mode.${p.mode}`)}</Badge>
                    {p.is_default && (
                      <Badge tone="accent">
                        <Star className="w-2.5 h-2.5" />
                        {t("profiles.default")}
                      </Badge>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">{t(`mode.${p.mode}.desc`)}</div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <IconButton title={t("profiles.export")} onClick={() => void exportProfile(p)}>
                    <Share2 />
                  </IconButton>
                  <IconButton title={t("profiles.edit")} onClick={() => openEdit(p)}>
                    <Pencil />
                  </IconButton>
                  <IconButton
                    title={t("profiles.delete")}
                    className="hover:text-bad hover:bg-bad/10"
                    onClick={() => setConfirmDelete(p)}
                  >
                    <Trash2 />
                  </IconButton>
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-500 mb-1.5">
                  {t("profiles.targets")} ({p.targets.length})
                </div>
                {p.targets.length === 0 ? (
                  <span className="text-[11.5px] text-slate-600">{t("profiles.noTargets")}</span>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {p.targets.map((name) => (
                      <Badge key={name} tone="neutral">
                        <span className="ltr">{name}</span>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="text-[11px] text-slate-500 mb-1.5">{t("profiles.overlays")}</div>
                {p.overlays.length === 0 ? (
                  <span className="text-[11.5px] text-slate-600">{t("common.none")}</span>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {p.overlays.map((id) => (
                      <Badge key={id} tone="warn">
                        {overlayName(id)}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {p.notes && (
                <p className="text-[11.5px] text-slate-400 leading-5 rounded-xl bg-ink-850/60 px-3 py-2">{p.notes}</p>
              )}

              <div className="flex items-center justify-between gap-2 mt-auto pt-1">
                <Badge tone={p.auto_apply ? "good" : "neutral"}>
                  {p.auto_apply ? t("profiles.autoApply") : t("common.no")}
                </Badge>
                {!p.is_default && (
                  <Button variant="outline" size="sm" icon={<Star />} onClick={() => void makeDefault(p)}>
                    {t("profiles.makeDefault")}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={draft !== null}
        title={draft?.id == null ? t("profiles.new") : t("profiles.edit")}
        onClose={() => setDraft(null)}
        width={640}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" icon={<Check />} disabled={saving || !draft?.name.trim()} onClick={() => void save()}>
              {t("common.save")}
            </Button>
          </>
        }
      >
        {draft && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t("profiles.name")}>
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <Field label={t("profiles.mode")} hint={t(`mode.${draft.mode}.desc`)}>
                <select
                  value={draft.mode}
                  onChange={(e) => setDraft({ ...draft, mode: e.target.value as OptimizationMode })}
                  className={inputClass}
                >
                  {MODES.map((m) => (
                    <option key={m} value={m}>
                      {t(`mode.${m}`)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-1.5">{t("profiles.targets")}</div>
              <p className="text-[11px] text-slate-500 leading-4 mb-2">{t("profiles.targetsHint")}</p>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {targetPool.map((name) => {
                  const on = draft.targets.includes(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => toggleTarget(name)}
                      className={cx(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] transition-colors",
                        on
                          ? "bg-neon-400/15 border-neon-400/40 text-neon-200"
                          : "bg-ink-850/60 border-ink-700/60 text-slate-400 hover:text-slate-200",
                      )}
                    >
                      {on && <Check className="w-3 h-3" />}
                      <span className="ltr">{name}</span>
                    </button>
                  );
                })}
                {targetPool.length === 0 && <span className="text-[11.5px] text-slate-600">{t("profiles.noTargets")}</span>}
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={customTarget}
                  onChange={(e) => setCustomTarget(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCustomTarget();
                    }
                  }}
                  placeholder={t("profiles.targetsAdd")}
                  className={cx(inputClass, "ltr")}
                />
                <Button variant="outline" icon={<Plus />} onClick={addCustomTarget}>
                  {t("common.add")}
                </Button>
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-400 mb-1.5">{t("profiles.overlays")}</div>
              <p className="text-[11px] text-slate-500 leading-4 mb-2">{t("profiles.overlaysHint")}</p>
              <div className="flex flex-wrap gap-1.5">
                {overlays.map((o) => {
                  const on = draft.overlays.includes(o.id);
                  return (
                    <button
                      key={o.id}
                      type="button"
                      disabled={!o.management_supported}
                      onClick={() => toggleOverlay(o.id)}
                      className={cx(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] transition-colors disabled:opacity-35 disabled:cursor-not-allowed",
                        on
                          ? "bg-warn/15 border-warn/40 text-warn"
                          : "bg-ink-850/60 border-ink-700/60 text-slate-400 hover:text-slate-200",
                      )}
                    >
                      {on && <Check className="w-3 h-3" />}
                      {o.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-ink-700/50 pt-1">
              <SwitchRow
                label={t("profiles.autoApply")}
                checked={draft.auto_apply}
                onChange={(v) => setDraft({ ...draft, auto_apply: v })}
              />
            </div>

            <Field label={t("profiles.notes")}>
              <textarea
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                rows={2}
                className={cx(inputClass, "resize-none")}
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={confirmDelete !== null}
        title={t("profiles.delete")}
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
          {t("profiles.deleteConfirm")}
          {confirmDelete && <span className="block mt-2 text-slate-100 font-medium">{confirmDelete.name}</span>}
        </p>
      </Modal>
    </div>
  );
}
