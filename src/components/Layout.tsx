import { useState, type ComponentType, type ReactNode } from "react";
import {
  Activity,
  Download,
  CircleAlert,
  CircleCheck,
  Cpu,
  Gamepad2,
  Gauge,
  History,
  Info,
  Layers,
  Lightbulb,
  LayoutDashboard,
  MemoryStick,
  MonitorPlay,
  Pause,
  Play,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useI18n } from "../i18n";
import { cx, formatPercent } from "../lib/format";
import { api } from "../services/api";
import { useAppStore } from "../store/useAppStore";
import type { OptimizationMode, PageKey } from "../types";

export const NAV: Array<{ key: PageKey; icon: ComponentType<{ className?: string }>; labelKey: string }> = [
  { key: "dashboard", icon: LayoutDashboard, labelKey: "nav.dashboard" },
  { key: "processes", icon: Activity, labelKey: "nav.processes" },
  { key: "cpu", icon: Cpu, labelKey: "nav.cpu" },
  { key: "ram", icon: MemoryStick, labelKey: "nav.ram" },
  { key: "overlays", icon: Layers, labelKey: "nav.overlays" },
  { key: "games", icon: Gamepad2, labelKey: "nav.games" },
  { key: "profiles", icon: SlidersHorizontal, labelKey: "nav.profiles" },
  { key: "benchmark", icon: Gauge, labelKey: "nav.benchmark" },
  { key: "osd", icon: MonitorPlay, labelKey: "nav.osd" },
  { key: "cleaner", icon: Trash2, labelKey: "nav.cleaner" },
  { key: "tips", icon: Lightbulb, labelKey: "nav.tips" },
  { key: "history", icon: History, labelKey: "nav.history" },
  { key: "settings", icon: Settings, labelKey: "nav.settings" },
];

export const MODES: OptimizationMode[] = ["safe", "balanced", "advanced"];

function Sidebar() {
  const { t } = useI18n();
  const page = useAppStore((s) => s.page);
  const setPage = useAppStore((s) => s.setPage);
  const meta = useAppStore((s) => s.meta);

  return (
    <aside className="w-[228px] shrink-0 flex flex-col border-e border-ink-700/50 bg-ink-950/55 backdrop-blur">
      <div className="flex items-center gap-3 px-4 pt-5 pb-4">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-neon-400 to-violet-500 flex items-center justify-center shadow-[0_10px_30px_-10px_rgba(139,92,246,0.9)]">
          <Zap className="w-5 h-5 text-white" strokeWidth={2.4} />
        </div>
        <div className="min-w-0">
          <div className="text-[13px] font-bold tracking-wide text-slate-50 ltr">RASTI BOOST</div>
          <div className="text-[10.5px] text-slate-400 truncate">{t("app.subtitle")}</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-2 flex flex-col gap-0.5">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = page === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setPage(item.key)}
              className={cx(
                "group relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] transition-all duration-150 text-start",
                active
                  ? "bg-gradient-to-l from-neon-400/16 to-violet-500/10 text-slate-50 font-medium"
                  : "text-slate-400 hover:text-slate-100 hover:bg-ink-800/60",
              )}
            >
              {active && (
                <span className="absolute start-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-gradient-to-b from-neon-400 to-violet-400" />
              )}
              <Icon
                className={cx(
                  "w-4 h-4 shrink-0 transition-colors",
                  active ? "text-neon-400" : "text-slate-500 group-hover:text-slate-300",
                )}
              />
              <span className="truncate">{t(item.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-ink-700/50 flex items-center justify-between text-[11px] text-slate-500">
        <span className="ltr">v{meta?.version ?? "0.1.0"}</span>
        <span className="flex items-center gap-1">
          <Shield className="w-3 h-3" />
          {t("app.name")}
        </span>
      </div>
    </aside>
  );
}

function TopBar({
  onToggleMonitoring,
  onModeChange,
  busy,
}: {
  onToggleMonitoring: () => void;
  onModeChange: (m: OptimizationMode) => void;
  busy: boolean;
}) {
  const { t } = useI18n();
  const snapshot = useAppStore((s) => s.snapshot);
  const config = useAppStore((s) => s.config);
  const page = useAppStore((s) => s.page);

  const monitoring = snapshot?.monitoring ?? false;
  const mode: OptimizationMode = config?.mode ?? snapshot?.mode ?? "balanced";
  const elevated = snapshot?.summary.elevated ?? false;
  const self = snapshot?.app_self ?? null;
  const nav = NAV.find((n) => n.key === page);

  return (
    <header className="h-[62px] shrink-0 flex items-center justify-between gap-4 px-6 border-b border-ink-700/50 bg-ink-950/35 backdrop-blur">
      <div className="flex items-center gap-2.5 min-w-0">
        <h1 className="text-[15px] font-bold text-slate-50 truncate">
          {nav ? t(nav.labelKey) : ""}
        </h1>
        {snapshot && (
          <span className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-500">
            <span
              className={cx(
                "w-1.5 h-1.5 rounded-full",
                monitoring ? "bg-good pulse-soft" : "bg-slate-600",
              )}
            />
            <span className="ltr">
              CPU {formatPercent(snapshot.cpu.usage_percent)} · RAM {formatPercent(snapshot.memory.percent)}
            </span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        {self && (
          <span
            className="hidden lg:inline-flex items-center gap-1.5 text-[11px] text-slate-500"
            title={t("dash.selfUsage")}
          >
            <Zap className="w-3 h-3 text-neon-400" />
            <span className="ltr">
              {formatPercent(self.cpu_usage, 1)} · {(self.memory_bytes / 1024 / 1024).toFixed(0)} MB
            </span>
          </span>
        )}

        <div
          className={cx(
            "inline-flex items-center gap-1 rounded-xl px-2 py-1 text-[11px] border",
            elevated
              ? "border-violet-400/35 bg-violet-400/10 text-violet-300"
              : "border-ink-600/70 bg-ink-800/60 text-slate-400",
          )}
          title={elevated ? t("top.elevated") : t("top.notElevated")}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {elevated ? t("top.elevated") : t("top.notElevated")}
        </div>

        <div className="flex items-center rounded-xl bg-ink-850/80 border border-ink-700/60 p-0.5">
          {MODES.map((m) => (
            <button
              key={m}
              type="button"
              title={t(`mode.${m}.desc`)}
              onClick={() => onModeChange(m)}
              disabled={busy}
              className={cx(
                "px-2.5 py-1.5 rounded-[10px] text-[11.5px] font-medium transition-colors disabled:opacity-50",
                mode === m
                  ? m === "advanced"
                    ? "bg-violet-500/25 text-violet-200"
                    : m === "balanced"
                      ? "bg-neon-400/20 text-neon-300"
                      : "bg-good/20 text-good"
                  : "text-slate-400 hover:text-slate-200",
              )}
            >
              {t(`mode.${m}`)}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleMonitoring}
          disabled={busy}
          className={cx(
            "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium border transition-all disabled:opacity-50",
            monitoring
              ? "border-good/35 bg-good/12 text-good hover:bg-good/20"
              : "border-ink-600 bg-ink-750 text-slate-200 hover:bg-ink-700",
          )}
        >
          {monitoring ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {monitoring ? t("top.stop") : t("top.start")}
        </button>
      </div>
    </header>
  );
}

function Toasts() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);
  if (!toasts.length) return null;
  return (
    <div className="fixed bottom-4 end-4 z-[70] flex flex-col gap-2 w-[340px] max-w-[90vw]">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cx(
            "glass rounded-xl px-3.5 py-2.5 flex items-start gap-2.5 text-[12.5px] fade-in",
            toast.kind === "success" && "border-good/40",
            toast.kind === "error" && "border-bad/40",
          )}
        >
          <span className="mt-0.5 shrink-0">
            {toast.kind === "success" ? (
              <CircleCheck className="w-4 h-4 text-good" />
            ) : toast.kind === "error" ? (
              <CircleAlert className="w-4 h-4 text-bad" />
            ) : (
              <Info className="w-4 h-4 text-neon-400" />
            )}
          </span>
          <span className="flex-1 text-slate-200 leading-5 break-words">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            className="text-slate-500 hover:text-slate-200 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

function UpdateBanner() {
  const { t } = useI18n();
  const update = useAppStore((s) => s.update);
  const setUpdate = useAppStore((s) => s.setUpdate);
  const toast = useAppStore((s) => s.toast);
  const [busy, setBusy] = useState(false);
  if (!update || !update.available) return null;

  const install = async () => {
    setBusy(true);
    toast(t("update.downloading"), "info");
    try {
      await api.installUpdate(update);
      toast(t("update.started"), "success");
    } catch (err) {
      toast(String(err), "error");
      setBusy(false);
    }
  };

  return (
    <div className="mb-4 rounded-2xl border border-neon-400/35 bg-gradient-to-l from-neon-400/12 to-violet-500/10 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
      <div className="flex items-center gap-2.5 text-[12.5px] text-slate-100">
        <Download className="w-4 h-4 text-neon-400 shrink-0" />
        <span>{t("update.banner", { version: update.latest_version })}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void install()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-neon-400/25 border border-neon-400/40 px-3 py-1.5 text-[12px] text-neon-100 hover:bg-neon-400/35 disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          {busy ? t("update.downloading") : t("update.install")}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setUpdate(null)}
          className="rounded-xl px-2.5 py-1.5 text-[12px] text-slate-400 hover:text-slate-200 disabled:opacity-50"
        >
          {t("update.later")}
        </button>
      </div>
    </div>
  );
}

export function Layout({
  children,
  onToggleMonitoring,
  onModeChange,
  busy,
}: {
  children: ReactNode;
  onToggleMonitoring: () => void;
  onModeChange: (m: OptimizationMode) => void;
  busy: boolean;
}) {
  const page = useAppStore((s) => s.page);
  return (
    <div className="h-full flex overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar onToggleMonitoring={onToggleMonitoring} onModeChange={onModeChange} busy={busy} />
        <main className="flex-1 overflow-y-auto px-6 py-5">
          <div className="max-w-[1500px] mx-auto">
            <UpdateBanner />
            <div className="fade-in" key={page}>
              {children}
            </div>
          </div>
        </main>
      </div>
      <Toasts />
    </div>
  );
}
