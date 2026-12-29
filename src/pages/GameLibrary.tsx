import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  FolderOpen,
  Gamepad2,
  MonitorPlay,
  Plus,
  Radio,
  Star,
  Trash2,
} from "lucide-react";
import { useI18n } from "../i18n";
import { cx, formatDateTime } from "../lib/format";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { GameEntry, GameProfile } from "../types";
import { Badge, Button, Card, Empty, Field, IconButton, Modal, inputClass } from "../components/ui";

export default function GameLibrary() {
  const { t } = useI18n();
  const snapshot = useAppStore((s) => s.snapshot);
  const toast = useAppStore((s) => s.toast);

  const [games, setGames] = useState<GameEntry[]>([]);
  const [profiles, setProfiles] = useState<GameProfile[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [exePath, setExePath] = useState("");
  const [profileId, setProfileId] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<GameEntry | null>(null);

  const reload = useCallback(() => {
    api
      .listGames()
      .then(setGames)
      .catch(() => {});
    api
      .listProfiles()
      .then(setProfiles)
      .catch(() => {});
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const detected = useMemo(() => {
    const procs = snapshot?.processes ?? [];
    const seen = new Set<string>();
    const out: Array<{ name: string; pid: number; exe: string; path: string | null; registered: boolean }> = [];
    for (const p of procs) {
      if (!p.is_game_candidate && p.category !== "game") continue;
      const key = p.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        name: p.name.replace(/\.exe$/i, ""),
        pid: p.pid,
        exe: p.name,
        path: p.exe_path,
        registered: games.some((g) => g.exe_name.toLowerCase() === key),
      });
    }
    return out;
  }, [snapshot, games]);

  const active = snapshot?.active_game ?? null;

  const pick = async () => {
    try {
      const picked = await api.pickExecutable();
      if (!picked) return;
      setExePath(picked);
      if (!name.trim()) {
        const base = picked.split(/[\\/]/).pop() ?? "";
        setName(base.replace(/\.exe$/i, ""));
      }
    } catch (err) {
      toast(String(err), "error");
    }
  };

  const submit = async () => {
    if (!name.trim() || !exePath.trim()) return;
    setSaving(true);
    try {
      await api.addGame(name.trim(), exePath.trim(), profileId ? Number(profileId) : null);
      toast(t("games.registered"), "success");
      setAddOpen(false);
      setName("");
      setExePath("");
      setProfileId("");
      reload();
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setSaving(false);
    }
  };

  const changeProfile = async (game: GameEntry, value: string) => {
    const next: GameEntry = { ...game, profile_id: value ? Number(value) : null };
    try {
      await api.updateGame(next);
      reload();
    } catch (err) {
      toast(String(err), "error");
    }
  };

  const remove = async (game: GameEntry) => {
    try {
      await api.deleteGame(game.id);
      reload();
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setConfirmDelete(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {active && (
        <div className="rounded-2xl border border-violet-400/30 bg-violet-400/10 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-violet-400/20 text-violet-300 flex items-center justify-center">
              <MonitorPlay className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[13px] font-bold text-slate-50">{active.name}</div>
              <div className="text-[11px] text-slate-400 ltr">
                {active.exe_name} · PID {active.pid}
                {active.profile_name ? ` · ${active.profile_name}` : ""}
              </div>
            </div>
          </div>
          <Badge tone="violet">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-300 pulse-soft" />
            {t("games.active")}
          </Badge>
        </div>
      )}

      <Card
        title={t("games.title")}
        icon={<Gamepad2 className="w-4 h-4" />}
        actions={
          <Button variant="primary" size="sm" icon={<Plus />} onClick={() => setAddOpen(true)}>
            {t("games.add")}
          </Button>
        }
        bodyClassName="p-0"
      >
        {games.length === 0 ? (
          <Empty icon={<Gamepad2 />} title={t("games.empty")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-slate-500 text-[11px]">
                  <th className="text-start font-medium px-4 py-2.5">{t("games.name")}</th>
                  <th className="text-start font-medium px-3 py-2.5">{t("games.path")}</th>
                  <th className="text-start font-medium px-3 py-2.5">{t("games.profile")}</th>
                  <th className="text-start font-medium px-3 py-2.5">{t("games.launchCount")}</th>
                  <th className="text-start font-medium px-3 py-2.5">{t("games.lastPlayed")}</th>
                  <th className="text-end font-medium px-4 py-2.5">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {games.map((g) => (
                  <tr key={g.id} className="border-t border-ink-700/35 row-hover">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-100 font-medium">{g.name}</span>
                        {g.source === "auto" && <Badge tone="neutral">{t("games.source.auto")}</Badge>}
                      </div>
                      <div className="text-[10.5px] text-slate-500 ltr">{g.exe_name}</div>
                    </td>
                    <td className="px-3 py-2.5 ltr text-slate-400 max-w-[280px] truncate" title={g.exe_path}>
                      {g.exe_path}
                    </td>
                    <td className="px-3 py-2.5">
                      <select
                        value={g.profile_id ? String(g.profile_id) : ""}
                        onChange={(e) => void changeProfile(g, e.target.value)}
                        className={cx(inputClass, "py-1.5 text-[12px] min-w-[170px]")}
                      >
                        <option value="">{t("games.noProfile")}</option>
                        {profiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                            {p.is_default ? ` (${t("profiles.default")})` : ""}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2.5 ltr text-slate-300">{g.launch_count}</td>
                    <td className="px-3 py-2.5 ltr text-slate-400 text-[11.5px]">
                      {g.last_played_at ? formatDateTime(g.last_played_at) : t("common.never")}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end">
                        <IconButton
                          title={t("games.remove")}
                          className="hover:text-bad hover:bg-bad/10"
                          onClick={() => setConfirmDelete(g)}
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

      <Card title={t("games.detected")} icon={<Radio className="w-4 h-4" />}>
        {detected.length === 0 ? (
          <p className="text-[12px] text-slate-500">{t("games.detectedHint")}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {detected.map((d) => (
              <div
                key={`${d.exe}-${d.pid}`}
                className="rounded-xl bg-ink-850/70 border border-ink-700/50 px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] text-slate-100 truncate">{d.name}</span>
                    {d.registered && (
                      <Badge tone="good">
                        <Star className="w-2.5 h-2.5" />
                        {t("games.source.library")}
                      </Badge>
                    )}
                  </div>
                  <div className="text-[10.5px] text-slate-500 ltr truncate">
                    {d.exe} · PID {d.pid}
                  </div>
                  {d.path && (
                    <div className="text-[10.5px] text-slate-600 ltr truncate" title={d.path}>
                      {d.path}
                    </div>
                  )}
                </div>
                {!d.registered && d.path && (
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Plus />}
                    onClick={() => {
                      setName(d.name);
                      setExePath(d.path ?? "");
                      setProfileId("");
                      setAddOpen(true);
                    }}
                  >
                    {t("common.add")}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={addOpen}
        title={t("games.addTitle")}
        onClose={() => setAddOpen(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              icon={<Plus />}
              disabled={saving || !name.trim() || !exePath.trim()}
              onClick={() => void submit()}
            >
              {t("common.save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3.5">
          <Field label={t("games.name")}>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("games.namePlaceholder")}
              className={inputClass}
            />
          </Field>
          <Field label={t("games.path")}>
            <div className="flex items-center gap-2">
              <input
                value={exePath}
                onChange={(e) => setExePath(e.target.value)}
                placeholder="C:\\Games\\...\\game.exe"
                className={cx(inputClass, "ltr")}
              />
              <Button variant="outline" icon={<FolderOpen />} onClick={() => void pick()}>
                {t("games.pick")}
              </Button>
            </div>
          </Field>
          <Field label={t("games.profile")}>
            <select value={profileId} onChange={(e) => setProfileId(e.target.value)} className={inputClass}>
              <option value="">{t("games.noProfile")}</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.is_default ? ` (${t("profiles.default")})` : ""}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <Clock className="w-3 h-3" />
            {t("games.subtitle")}
          </div>
        </div>
      </Modal>

      <Modal
        open={confirmDelete !== null}
        title={t("games.remove")}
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
          {t("games.deleteConfirm")}
          {confirmDelete && <span className="block mt-2 text-slate-100 font-medium">{confirmDelete.name}</span>}
        </p>
      </Modal>
    </div>
  );
}
