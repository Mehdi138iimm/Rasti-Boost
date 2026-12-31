import { useCallback, useEffect, useMemo, useState } from "react";
import { Info, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { useI18n } from "../i18n";
import { formatBytes } from "../lib/format";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { CleanReport } from "../types";
import { Button, Card, Empty } from "../components/ui";
import { cx } from "../lib/format";

export default function Cleaner() {
  const { t } = useI18n();
  const toast = useAppStore((s) => s.toast);
  const [report, setReport] = useState<CleanReport | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [scanning, setScanning] = useState(false);
  const [cleaning, setCleaning] = useState(false);

  const scan = useCallback(async () => {
    setScanning(true);
    try {
      const res = await api.scanCleaner();
      setReport(res);
      const next: Record<string, boolean> = {};
      for (const c of res.categories) next[c.id] = c.bytes > 0;
      setSelected(next);
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setScanning(false);
    }
  }, [toast]);

  useEffect(() => {
    void scan();
  }, [scan]);

  const chosen = useMemo(
    () => (report ? report.categories.filter((c) => selected[c.id] && c.bytes > 0).map((c) => c.id) : []),
    [report, selected],
  );
  const chosenBytes = useMemo(
    () => (report ? report.categories.filter((c) => selected[c.id]).reduce((a, c) => a + c.bytes, 0) : 0),
    [report, selected],
  );

  const clean = async () => {
    if (!chosen.length) {
      toast(t("cleaner.noSelection"), "info");
      return;
    }
    setCleaning(true);
    try {
      const res = await api.cleanCleaner(chosen);
      toast(t("cleaner.done", { freed: formatBytes(res.freed_bytes), files: res.deleted_files }), "success");
      await scan();
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setCleaning(false);
    }
  };

  const toggle = (id: string) => setSelected((s) => ({ ...s, [id]: !s[id] }));

  return (
    <div className="flex flex-col gap-4">
      <div className="glass rounded-2xl px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[11.5px] text-slate-500 max-w-[720px] leading-5">{t("cleaner.subtitle")}</p>
        <Button variant="outline" size="sm" icon={<RefreshCw />} disabled={scanning || cleaning} onClick={() => void scan()}>
          {scanning ? t("cleaner.scanning") : t("cleaner.scan")}
        </Button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
        <Card title={t("cleaner.title")} icon={<Trash2 className="w-4 h-4" />}>
          {!report ? (
            <div className="text-sm text-slate-400 py-10 text-center">{t("common.loading")}</div>
          ) : report.total_files === 0 ? (
            <Empty icon={<Trash2 />} title={t("cleaner.empty")} />
          ) : (
            <div className="flex flex-col gap-2">
              {report.categories.map((c) => {
                const on = !!selected[c.id];
                return (
                  <label
                    key={c.id}
                    className={cx(
                      "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 cursor-pointer transition-colors",
                      on ? "border-neon-400/35 bg-neon-400/8" : "border-ink-700/60 bg-ink-850/50 hover:border-ink-600/70",
                      c.bytes === 0 && "opacity-50",
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={c.bytes === 0}
                        onChange={() => toggle(c.id)}
                        className="accent-neon-400 w-4 h-4"
                      />
                      <span className="text-[12.5px] text-slate-200 truncate">{t(`cleaner.cat.${c.id}`)}</span>
                    </span>
                    <span className="ltr text-[12px] text-slate-300 shrink-0">
                      {formatBytes(c.bytes)} <span className="text-slate-500">· {c.files}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-4">
          <Card title={t("cleaner.total")} icon={<Trash2 className="w-4 h-4" />}>
            <div className="text-3xl font-bold text-slate-50 ltr">{formatBytes(chosenBytes)}</div>
            <div className="text-[11.5px] text-slate-500 mt-1 ltr">
              {report ? report.total_files : 0} {t("cleaner.files")}
            </div>
            <Button
              variant="primary"
              icon={<Trash2 />}
              disabled={cleaning || scanning || !chosen.length}
              onClick={() => void clean()}
              className="mt-4 w-full justify-center"
            >
              {cleaning ? t("cleaner.cleaning") : t("cleaner.clean")}
            </Button>
          </Card>

          <div className="rounded-xl border border-ink-700/60 bg-ink-850/70 px-3.5 py-3 text-[11.5px] leading-5 text-slate-400 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-good" />
            <span>{t("cleaner.safety")}</span>
          </div>
          <div className="rounded-xl border border-ink-700/60 bg-ink-850/70 px-3.5 py-3 text-[11.5px] leading-5 text-slate-400 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-neon-400" />
            <span>{t("cleaner.note")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
