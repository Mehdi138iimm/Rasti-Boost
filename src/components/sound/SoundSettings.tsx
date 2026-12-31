import { useRef, useState } from "react";
import { Download, Music, Play, Plus, RotateCcw, Trash2, Upload, Volume2, X } from "lucide-react";
import { useI18n } from "../../i18n";
import { cx } from "../../lib/format";
import { playSound } from "../../services/soundService";
import {
  BUILTIN_PACK_IDS,
  MAX_SOUND_FILE_BYTES,
  PACK_NAME_KEY,
  SOUND_ACCEPT,
  SOUND_EVENTS,
  type SoundEvent,
} from "../../services/soundEngine";
import { downloadJson } from "../../services/themeService";
import { useAppStore } from "../../store/useAppStore";
import { useSoundStore } from "../../store/useSoundStore";
import { Badge, Button, Card, Field, SwitchRow, Toggle, inputClass } from "../ui";

export default function SoundSettings() {
  const { t } = useI18n();
  const toast = useAppStore((s) => s.toast);
  const s = useSoundStore();
  const [newPackName, setNewPackName] = useState("");
  const [busyEvent, setBusyEvent] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingEvent = useRef<SoundEvent | null>(null);

  const selectedCustom = s.packId.startsWith("custom:")
    ? s.customPacks.find((p) => `custom:${p.id}` === s.packId)
    : undefined;

  const preview = (ev: SoundEvent) => {
    // Preview must work even when sounds are switched off.
    playSound(ev, { force: true });
  };

  const selectPack = (id: string) => {
    s.selectPack(id);
    playSound("success", { force: true });
  };

  const handleAssign = async (ev: SoundEvent, file: File | undefined) => {
    if (!selectedCustom || !file) return;
    setBusyEvent(ev);
    const res = await s.assignFile(selectedCustom.id, ev, file);
    setBusyEvent(null);
    if (!res.ok) {
      toast(t(res.error === "type" ? "sound.fileTypeError" : res.error === "size" ? "sound.fileSizeError" : "sound.fileStoreError"), "error");
      return;
    }
    playSound("settingsSaved", { force: true });
    if (selectedCustom.events[ev]) preview(ev);
  };

  const handleExport = async () => {
    if (!s.customPacks.length) {
      toast(t("sound.noCustomPacks"), "info");
      return;
    }
    const json = await s.exportPacks();
    downloadJson("rasti-sound-packs.json", json);
    toast(t("sound.exported"), "success");
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_SOUND_FILE_BYTES * 20) {
      toast(t("sound.importError"), "error");
      return;
    }
    try {
      const res = await s.importPacks(await file.text());
      if (!res.ok) toast(t("sound.importError"), "error");
      else toast(t("sound.importedCount", { count: res.count ?? 0 }), "success");
    } catch {
      toast(t("sound.importError"), "error");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={t("sound.title")}
        icon={<Volume2 className="w-4 h-4" />}
        actions={
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcw />}
            onClick={() => {
              s.reset();
              toast(t("sound.resetDone"), "info");
            }}
          >
            {t("sound.reset")}
          </Button>
        }
      >
        <p className="text-[11.5px] text-slate-500 leading-5 mb-2">{t("sound.subtitle")}</p>
        <div className="flex flex-col divide-y divide-ink-700/40">
          <SwitchRow label={t("sound.enabled")} hint={t("sound.enabledHint")} checked={s.enabled} onChange={(v) => s.set({ enabled: v })} />
          <SwitchRow label={t("sound.hover")} hint={t("sound.hoverHint")} checked={s.hover} onChange={(v) => s.set({ hover: v, events: { ...s.events, hover: v } })} />
          <SwitchRow
            label={t("sound.gameMute")}
            hint={t("sound.gameMuteHint")}
            checked={s.gameMute}
            onChange={(v) => s.set({ gameMute: v })}
          />
        </div>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label={`${t("sound.master")}: ${s.volume}%`}>
            <input
              type="range"
              min={0}
              max={100}
              value={s.volume}
              onChange={(e) => s.set({ volume: Number(e.target.value) })}
              onMouseUp={() => preview("success")}
              className="w-full"
            />
          </Field>
          <div className="flex items-end gap-2">
            <Button variant="outline" size="sm" icon={<Play />} onClick={() => preview("success")}>
              {t("sound.previewSuccess")}
            </Button>
            <Button variant="outline" size="sm" icon={<Play />} onClick={() => preview("error")}>
              {t("sound.previewError")}
            </Button>
          </div>
        </div>
      </Card>

      <Card title={t("sound.packs")} icon={<Music className="w-4 h-4" />}>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
          {BUILTIN_PACK_IDS.map((id) => {
            const active = s.packId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectPack(id)}
                className={cx(
                  "rounded-xl border px-3 py-2.5 text-start transition-colors",
                  active ? "border-neon-400/60 bg-neon-400/10" : "border-ink-700/60 bg-ink-850/50 hover:border-ink-600",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-slate-100">{t(PACK_NAME_KEY[id])}</span>
                  {active && <Badge tone="good">{t("theme.selected")}</Badge>}
                </div>
              </button>
            );
          })}
          {s.customPacks.map((p) => {
            const active = s.packId === `custom:${p.id}`;
            return (
              <div
                key={p.id}
                className={cx(
                  "rounded-xl border px-3 py-2.5 flex flex-col gap-1.5",
                  active ? "border-neon-400/60 bg-neon-400/10" : "border-ink-700/60 bg-ink-850/50",
                )}
              >
                <button type="button" onClick={() => selectPack(`custom:${p.id}`)} className="text-start flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-slate-100 truncate">{p.name}</span>
                  {active && <Badge tone="good">{t("theme.selected")}</Badge>}
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title={t("sound.renamePack")}
                    onClick={() => {
                      const name = window.prompt(t("sound.packName"), p.name);
                      if (name && name.trim()) s.renamePack(p.id, name);
                    }}
                    className="text-[11px] text-slate-400 hover:text-slate-200"
                  >
                    {t("theme.edit")}
                  </button>
                  <span className="text-slate-700">·</span>
                  <button
                    type="button"
                    title={t("sound.deletePack")}
                    onClick={() => {
                      if (window.confirm(t("sound.deletePackConfirm", { name: p.name }))) void s.removePack(p.id);
                    }}
                    className="text-[11px] text-slate-400 hover:text-bad"
                  >
                    {t("theme.delete")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label={t("sound.newPack")}>
            <input
              value={newPackName}
              maxLength={40}
              onChange={(e) => setNewPackName(e.target.value)}
              placeholder={t("sound.packName")}
              className={cx(inputClass, "w-[200px]")}
            />
          </Field>
          <Button
            variant="outline"
            icon={<Plus />}
            onClick={() => {
              const id = s.createPack(newPackName.trim() || t("sound.customPackDefault"));
              setNewPackName("");
              s.selectPack(`custom:${id}`);
              toast(t("sound.packCreated"), "success");
            }}
          >
            {t("sound.createPack")}
          </Button>
          <div className="flex-1" />
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              void handleImport(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button variant="outline" size="sm" icon={<Upload />} onClick={() => importRef.current?.click()}>
            {t("sound.importPacks")}
          </Button>
          <Button variant="outline" size="sm" icon={<Download />} onClick={() => void handleExport()}>
            {t("sound.exportPacks")}
          </Button>
        </div>
        <p className="mt-2 text-[11px] text-slate-500 leading-5">{t("sound.customHint")}</p>
      </Card>

      <Card title={t("sound.events")} icon={<Volume2 className="w-4 h-4" />}>
        {selectedCustom && (
          <p className="text-[11.5px] text-neon-300 mb-2">
            {t("sound.assignHint", { pack: selectedCustom.name })}
          </p>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={SOUND_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const ev = pendingEvent.current;
            const f = e.target.files?.[0];
            e.target.value = "";
            pendingEvent.current = null;
            if (ev) void handleAssign(ev, f);
          }}
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-6">
          {SOUND_EVENTS.map((ev) => {
            const on = s.events[ev] !== false;
            const custom = selectedCustom?.events[ev];
            return (
              <div key={ev} className="flex items-center justify-between gap-2 py-2 border-b border-ink-700/30">
                <div className="flex items-center gap-2 min-w-0">
                  <Toggle
                    checked={on}
                    onChange={(v) => {
                      s.setEvent(ev, v);
                      if (v) preview(ev);
                    }}
                  />
                  <div className="min-w-0">
                    <div className="text-[12.5px] text-slate-200">{t(`sound.evt.${ev}`)}</div>
                    {selectedCustom && (
                      <div className="text-[10.5px] text-slate-500 truncate">
                        {custom ? `${custom.name}` : t("sound.useBuiltin")}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {selectedCustom && (
                    <>
                      <button
                        type="button"
                        title={t("sound.assign")}
                        disabled={busyEvent === ev}
                        onClick={() => {
                          pendingEvent.current = ev;
                          fileRef.current?.click();
                        }}
                        className="px-2 h-7 rounded-lg inline-flex items-center justify-center text-[11px] text-slate-300 border border-ink-600 hover:bg-ink-700/60 disabled:opacity-40"
                      >
                        {t("sound.assign")}
                      </button>
                      {custom && (
                        <button
                          type="button"
                          title={t("sound.clear")}
                          onClick={() => {
                            if (selectedCustom) void s.clearFile(selectedCustom.id, ev);
                          }}
                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-bad hover:bg-bad/10"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    title={t("sound.preview")}
                    onClick={() => preview(ev)}
                    className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-neon-400 hover:bg-ink-700/60"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] text-slate-500 leading-5">{t("sound.fileLimits", { size: "1.5 MB" })}</p>
      </Card>
    </div>
  );
}
