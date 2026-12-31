import { useMemo, useRef, useState } from "react";
import {
  Check,
  Download,
  Eye,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Snowflake,
  Trash2,
  Copy,
  Upload,
} from "lucide-react";
import { useI18n } from "../../i18n";
import { cx } from "../../lib/format";
import { playSound } from "../../services/soundService";
import {
  ALL_BUILTIN_THEMES,
  applyThemeToDom,
  CHRISTMAS_ID,
  downloadJson,
  themeToJson,
  type CustomTheme,
  type ThemeColors,
} from "../../services/themeService";
import { useAppStore } from "../../store/useAppStore";
import { useThemeStore } from "../../store/useThemeStore";
import { Badge, Button, Card, Field, SwitchRow, inputClass } from "../ui";

const EDITABLE_COLORS: Array<{ key: keyof Omit<ThemeColors, "chart">; labelKey: string }> = [
  { key: "primary", labelKey: "theme.color.primary" },
  { key: "secondary", labelKey: "theme.color.secondary" },
  { key: "accent", labelKey: "theme.color.accent" },
  { key: "background", labelKey: "theme.color.background" },
  { key: "sidebar", labelKey: "theme.color.sidebar" },
  { key: "surface", labelKey: "theme.color.surface" },
  { key: "border", labelKey: "theme.color.border" },
  { key: "text", labelKey: "theme.color.text" },
  { key: "muted", labelKey: "theme.color.muted" },
  { key: "good", labelKey: "theme.color.good" },
  { key: "warn", labelKey: "theme.color.warn" },
  { key: "bad", labelKey: "theme.color.bad" },
];

const DEFAULT_DRAFT: ThemeColors = {
  primary: "#38bdf8",
  secondary: "#8b5cf6",
  accent: "#38bdf8",
  background: "#070b14",
  sidebar: "#0a0f1c",
  surface: "#131b2e",
  border: "#2b3a5e",
  text: "#e5edf8",
  muted: "#93a3c0",
  good: "#34d399",
  warn: "#fbbf24",
  bad: "#f87171",
  chart: ["#38bdf8", "#8b5cf6", "#34d399", "#fbbf24"],
};

function MiniDashboard({ colors, light }: { colors: ThemeColors; light?: boolean }) {
  const bg = colors.background;
  const card = colors.surface;
  const border = colors.border;
  return (
    <div
      className="rounded-xl overflow-hidden border p-2 flex flex-col gap-1.5"
      style={{ background: bg, borderColor: border, height: 96 }}
    >
      <div className="flex items-center gap-1.5">
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: colors.primary }} />
        <span className="h-1.5 rounded-full flex-1 max-w-[46%]" style={{ background: colors.text, opacity: 0.85 }} />
        <span className="h-1.5 w-6 rounded-full" style={{ background: colors.accent, opacity: 0.9 }} />
      </div>
      <div className="grid grid-cols-3 gap-1.5 flex-1">
        {[colors.primary, colors.secondary, colors.accent].map((c, i) => (
          <div key={i} className="rounded-lg border p-1.5 flex flex-col justify-between" style={{ background: card, borderColor: border }}>
            <span className="h-1 rounded-full w-2/3" style={{ background: colors.muted, opacity: 0.7 }} />
            <span className="h-2 rounded-full w-1/2" style={{ background: c }} />
            <span className="h-1 rounded-full w-full" style={{ background: c, opacity: 0.35 }} />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 items-center">
        <span className="h-3.5 w-10 rounded-md" style={{ background: colors.primary }} />
        <span className="h-3.5 w-8 rounded-md" style={{ background: colors.good, opacity: 0.85 }} />
        <span className="h-3.5 w-6 rounded-md" style={{ background: colors.warn, opacity: 0.7 }} />
        <span className="h-1.5 flex-1 rounded-full" style={{ background: colors.muted, opacity: 0.35 }} />
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: light ? colors.bad : colors.chart[0] }} />
      </div>
    </div>
  );
}

function Swatches({ colors }: { colors: ThemeColors }) {
  const list = [colors.primary, colors.secondary, colors.accent, colors.good, colors.warn, colors.bad, colors.text, colors.surface];
  return (
    <div className="flex items-center gap-1">
      {list.map((c, i) => (
        <span key={i} className="w-3 h-3 rounded-full border" style={{ background: c, borderColor: "rgba(255,255,255,0.14)" }} />
      ))}
    </div>
  );
}

export default function ThemeStudio() {
  const { t } = useI18n();
  const toast = useAppStore((s) => s.toast);
  const store = useThemeStore();
  const {
    selectedId,
    previousId,
    previewId,
    customThemes,
    christmas,
    apply,
    preview,
    toggleChristmas,
    leaveChristmas,
    setChristmas,
    addCustom,
    deleteCustom,
    duplicateCustom,
    importThemeJson,
    exportThemeJson,
  } = store;

  const activeId = previewId ?? selectedId;
  const activeBuiltin = ALL_BUILTIN_THEMES.find((th) => th.id === activeId);
  const activeName = activeBuiltin
    ? t(activeBuiltin.seasonal ? "theme.christmas" : activeBuiltin.nameKey)
    : customThemes.find((c) => c.id === activeId)?.name ?? t("theme.midnight");

  const [draft, setDraft] = useState<CustomTheme | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const applyAndSound = (id: string) => {
    apply(id);
    playSound("themeChanged");
  };

  const startNew = () => {
    setDraft({
      id: `custom-${Date.now().toString(36)}`,
      name: t("theme.newDefaultName"),
      version: 1,
      light: false,
      colors: { ...DEFAULT_DRAFT, chart: [...DEFAULT_DRAFT.chart] as ThemeColors["chart"] },
    });
  };

  const startEdit = (theme: CustomTheme) => {
    setDraft({ ...theme, colors: { ...theme.colors, chart: [...theme.colors.chart] as ThemeColors["chart"] } });
  };

  const cancelDraft = () => {
    setDraft(null);
    preview(null);
  };

  const updateDraftColor = (key: keyof Omit<ThemeColors, "chart">, value: string) => {
    if (!draft) return;
    const next: CustomTheme = { ...draft, colors: { ...draft.colors, [key]: value } };
    setDraft(next);
    applyThemeToDom("theme-draft", next.colors, next.light);
  };

  const updateDraftChart = (i: number, value: string) => {
    if (!draft) return;
    const chart = [...draft.colors.chart] as [string, string, string, string];
    chart[i] = value;
    const next: CustomTheme = { ...draft, colors: { ...draft.colors, chart } };
    setDraft(next);
    applyThemeToDom("theme-draft", next.colors, next.light);
  };

  const updateDraftMeta = (patch: Partial<Pick<CustomTheme, "name" | "light">>) => {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    applyThemeToDom("theme-draft", next.colors, next.light);
  };

  const saveDraft = () => {
    if (!draft) return;
    const name = draft.name.trim().slice(0, 60);
    if (!name) {
      toast(t("theme.nameRequired"), "error");
      return;
    }
    const existed = customThemes.some((c) => c.id === draft.id);
    addCustom({ ...draft, name });
    setDraft(null);
    apply(draft.id);
    playSound("settingsSaved");
    toast(t(existed ? "theme.updated" : "theme.saved", { name }), "success");
  };

  const handleImport = async (file: File) => {
    setFileError(null);
    if (file.size > 64 * 1024) {
      setFileError(t("theme.importError"));
      return;
    }
    try {
      const text = await file.text();
      const res = importThemeJson(text);
      if (!res.ok || !res.theme) {
        setFileError(t("theme.importError"));
        toast(t("theme.importError"), "error");
        return;
      }
      toast(t("theme.imported", { name: res.theme.name }), "success");
      applyAndSound(res.theme.id);
    } catch {
      setFileError(t("theme.importError"));
    }
  };

  const exportOne = (id: string, name: string) => {
    const json = exportThemeJson(id);
    if (!json) return;
    downloadJson(`rasti-theme-${name.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase() || "theme"}.json`, json);
    toast(t("theme.exported"), "success");
  };

  const isSelected = (id: string) => selectedId === id;

  const christmasDef = useMemo(() => ALL_BUILTIN_THEMES.find((th) => th.id === CHRISTMAS_ID)!, []);

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={t("theme.studio")}
        icon={<Snowflake className="w-4 h-4" />}
        actions={
          previewId ? (
            <div className="flex items-center gap-2">
              <Badge tone="warn">{t("theme.previewing", { name: activeName })}</Badge>
              <Button size="sm" variant="primary" icon={<Check />} onClick={() => applyAndSound(activeId)}>
                {t("theme.previewApply")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => preview(null)}>
                {t("theme.cancelPreview")}
              </Button>
            </div>
          ) : undefined
        }
      >
        <p className="text-[11.5px] text-slate-500 leading-5">{t("theme.studioHint")}</p>
        <div className="mt-3 grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
          {ALL_BUILTIN_THEMES.filter((th) => !th.seasonal).map((th) => {
            const active = isSelected(th.id);
            const previewing = previewId === th.id;
            return (
              <div
                key={th.id}
                className={cx(
                  "rounded-2xl border p-2.5 flex flex-col gap-2 transition-colors",
                  active || previewing ? "border-neon-400/60 bg-ink-800/70" : "border-ink-700/60 bg-ink-850/50 hover:border-ink-600",
                )}
              >
                <MiniDashboard colors={th.colors} light={th.light} />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[12.5px] font-medium text-slate-100 truncate">{t(th.nameKey)}</span>
                    {active && (
                      <Badge tone="good">
                        <Check className="w-3 h-3" />
                        {t("theme.selected")}
                      </Badge>
                    )}
                  </div>
                  {th.light && <Badge tone="neutral">{t("theme.light")}</Badge>}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Swatches colors={th.colors} />
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Eye />}
                      title={t("theme.preview")}
                      onClick={() => preview(th.id === previewId ? null : th.id)}
                    >
                      {t("theme.preview")}
                    </Button>
                    <Button
                      size="sm"
                      variant={active ? "outline" : "primary"}
                      onClick={() => applyAndSound(th.id)}
                      disabled={active}
                    >
                      {t("theme.apply")}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Seasonal: Christmas */}
      <Card title={t("theme.seasonal")} icon={<Snowflake className="w-4 h-4" />}>
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="lg:w-[300px] shrink-0">
            <div className={cx("rounded-2xl border p-2.5", selectedId === CHRISTMAS_ID ? "border-neon-400/60" : "border-ink-700/60")}>
              <MiniDashboard colors={christmasDef.colors} />
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-slate-100 truncate">{t("theme.christmas")}</div>
                  <div className="text-[10.5px] text-slate-500">{t("theme.christmasSub")}</div>
                </div>
                <Badge tone={selectedId === CHRISTMAS_ID ? "good" : "neutral"}>
                  {selectedId === CHRISTMAS_ID ? t("theme.selected") : t("theme.seasonal")}
                </Badge>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <Swatches colors={christmasDef.colors} />
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Eye />}
                  onClick={() => preview(previewId === CHRISTMAS_ID ? null : CHRISTMAS_ID)}
                >
                  {t("theme.preview")}
                </Button>
              </div>
            </div>
          </div>
          <div className="flex-1 flex flex-col gap-1">
            <p className="text-[11.5px] text-slate-500 leading-5 mb-1">{t("theme.christmasHint")}</p>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <Button
                size="sm"
                variant={selectedId === CHRISTMAS_ID ? "outline" : "primary"}
                icon={<Snowflake />}
                onClick={() => {
                  toggleChristmas();
                  playSound("themeChanged");
                }}
              >
                {selectedId === CHRISTMAS_ID ? t("theme.xmasDisable") : t("theme.xmasEnable")}
              </Button>
              {selectedId === CHRISTMAS_ID && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<RotateCcw />}
                  onClick={() => {
                    leaveChristmas();
                    playSound("themeChanged");
                  }}
                >
                  {t("theme.xmasBack")}
                </Button>
              )}
            </div>
            <div className="flex flex-col divide-y divide-ink-700/40">
              <SwitchRow
                label={t("theme.xmasDeco")}
                hint={t("theme.xmasDecoHint")}
                checked={christmas.decor}
                onChange={(v) => setChristmas({ decor: v })}
              />
              <SwitchRow
                label={t("theme.xmasSnow")}
                hint={t("theme.xmasSnowHint")}
                checked={christmas.snow}
                onChange={(v) => setChristmas({ snow: v })}
              />
            </div>
            <Field label={t("theme.xmasDensity")}>
              <select
                value={christmas.density}
                onChange={(e) => setChristmas({ density: Number(e.target.value) })}
                className={cx(inputClass, "max-w-[220px]")}
                disabled={!christmas.snow}
              >
                <option value={20}>{t("theme.densityLow")}</option>
                <option value={40}>{t("theme.densityMedium")}</option>
                <option value={80}>{t("theme.densityHigh")}</option>
              </select>
            </Field>
            <p className="text-[11px] text-slate-500 leading-5 mt-2">{t("theme.xmasPerfNote")}</p>
          </div>
        </div>
      </Card>

      {/* Custom themes */}
      <Card
        title={t("theme.custom")}
        icon={<Pencil className="w-4 h-4" />}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImport(f);
                e.target.value = "";
              }}
            />
            <Button size="sm" variant="outline" icon={<Upload />} onClick={() => importRef.current?.click()}>
              {t("theme.import")}
            </Button>
            <Button size="sm" variant="primary" icon={<Plus />} onClick={startNew}>
              {t("theme.new")}
            </Button>
          </div>
        }
      >
        {fileError && <p className="text-[11.5px] text-bad mb-2">{fileError}</p>}
        {customThemes.length === 0 && !draft && (
          <p className="text-[12px] text-slate-500 leading-5">{t("theme.customEmpty")}</p>
        )}
        <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
          {customThemes.map((ct) => {
            const active = isSelected(ct.id);
            return (
              <div
                key={ct.id}
                className={cx(
                  "rounded-2xl border p-2.5 flex flex-col gap-2",
                  active ? "border-neon-400/60 bg-ink-800/70" : "border-ink-700/60 bg-ink-850/50",
                )}
              >
                <MiniDashboard colors={ct.colors} light={ct.light} />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-slate-100 truncate" title={ct.name}>
                    {ct.name}
                  </span>
                  {active && (
                    <Badge tone="good">
                      <Check className="w-3 h-3" />
                      {t("theme.selected")}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <Swatches colors={ct.colors} />
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      title={t("theme.edit")}
                      onClick={() => startEdit(ct)}
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-ink-700/60"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={t("theme.duplicate")}
                      onClick={() => {
                        const id = duplicateCustom(ct.id);
                        if (id) toast(t("theme.duplicated"), "success");
                      }}
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-ink-700/60"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={t("theme.export")}
                      onClick={() => exportOne(ct.id, ct.name)}
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-ink-700/60"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={t("theme.delete")}
                      onClick={() => {
                        if (window.confirm(t("theme.deleteConfirm", { name: ct.name }))) {
                          deleteCustom(ct.id);
                          toast(t("theme.deleted"), "info");
                        }
                      }}
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-bad hover:bg-bad/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <Button size="sm" variant={active ? "outline" : "primary"} disabled={active} onClick={() => applyAndSound(ct.id)}>
                  {t("theme.apply")}
                </Button>
              </div>
            );
          })}
        </div>
      </Card>

      {draft && (
        <Card title={t("theme.editor")} icon={<Pencil className="w-4 h-4" />}>
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4">
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label={t("theme.name")}>
                  <input
                    value={draft.name}
                    maxLength={60}
                    onChange={(e) => updateDraftMeta({ name: e.target.value })}
                    className={inputClass}
                  />
                </Field>
                <div className="flex items-end">
                  <SwitchRow
                    label={t("theme.light")}
                    hint={t("theme.lightHint")}
                    checked={draft.light}
                    onChange={(v) => updateDraftMeta({ light: v })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {EDITABLE_COLORS.map(({ key, labelKey }) => (
                  <div key={key} className="flex items-center gap-2 rounded-xl border border-ink-700/60 bg-ink-850/60 px-2 py-1.5">
                    <input
                      type="color"
                      aria-label={t(labelKey)}
                      value={draft.colors[key]}
                      onChange={(e) => updateDraftColor(key, e.target.value)}
                      className="w-8 h-8 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10.5px] text-slate-500 truncate">{t(labelKey)}</div>
                      <input
                        value={draft.colors[key]}
                        onChange={(e) => {
                          const v = e.target.value.trim();
                          if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v)) updateDraftColor(key, v);
                        }}
                        className="w-full bg-transparent text-[11.5px] text-slate-200 ltr outline-none"
                        spellCheck={false}
                      />
                    </div>
                  </div>
                ))}
                {draft.colors.chart.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-xl border border-ink-700/60 bg-ink-850/60 px-2 py-1.5">
                    <input
                      type="color"
                      aria-label={`${t("theme.color.chart")} ${i + 1}`}
                      value={c}
                      onChange={(e) => updateDraftChart(i, e.target.value)}
                      className="w-8 h-8 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10.5px] text-slate-500 truncate">
                        {t("theme.color.chart")} {i + 1}
                      </div>
                      <div className="text-[11.5px] text-slate-200 ltr">{c}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" icon={<Save />} onClick={saveDraft}>
                  {t("theme.save")}
                </Button>
                <Button variant="outline" icon={<RotateCcw />} onClick={() => {
                  const next: CustomTheme = { ...draft, colors: { ...DEFAULT_DRAFT, chart: [...DEFAULT_DRAFT.chart] as ThemeColors["chart"] } };
                  setDraft(next);
                  applyThemeToDom("theme-draft", next.colors, next.light);
                }}>
                  {t("theme.reset")}
                </Button>
                <Button variant="ghost" onClick={cancelDraft}>
                  {t("common.cancel")}
                </Button>
                <span className="text-[11px] text-slate-500">{t("theme.livePreviewNote")}</span>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <div className="text-[11px] text-slate-500">{t("theme.livePreview")}</div>
              <MiniDashboard colors={draft.colors} light={draft.light} />
              <div className="text-[10.5px] text-slate-500 ltr break-all">
                {themeToJson({ ...draft, id: draft.id }).slice(0, 220)}…
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
