import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Layout } from "./components/Layout";
import { I18nContext, makeTranslator, type I18n, type Lang } from "./i18n";

import { api, isTauri, onBoostNow, onGameEvent, onSnapshot } from "./services/api";
import { playSound, setGameActiveForSound } from "./services/soundService";
import { useAppStore } from "./store/useAppStore";
import { useSoundStore } from "./store/useSoundStore";
import { useThemeStore } from "./store/useThemeStore";
import type { HistoryPoint, OptimizationMode, Snapshot } from "./types";
import Dashboard from "./pages/Dashboard";
import Processes from "./pages/Processes";
import CpuOptimizer from "./pages/CpuOptimizer";
import RamManager from "./pages/RamManager";
import Overlays from "./pages/Overlays";
import GameLibrary from "./pages/GameLibrary";
import Profiles from "./pages/Profiles";
import Benchmark from "./pages/Benchmark";
import OsdPage from "./pages/Osd";
import Cleaner from "./pages/Cleaner";
import Tips from "./pages/Tips";
import HistoryPage from "./pages/HistoryPage";
import SettingsPage from "./pages/SettingsPage";

function pointFromSnapshot(s: Snapshot): HistoryPoint {
  return {
    ts: s.ts,
    cpu: s.cpu.usage_percent,
    ram: s.memory.percent,
    gpu: s.gpu?.usage_percent ?? null,
    disk_read: s.disk.read_bytes_per_sec,
    disk_write: s.disk.write_bytes_per_sec,
    net_rx: s.network.rx_bytes_per_sec,
    net_tx: s.network.tx_bytes_per_sec,
  };
}

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem("rasti.lang");
    if (saved === "fa" || saved === "en") return saved;
  } catch {
    /* ignore */
  }
  return "fa";
}

export default function App() {
  const setSnapshot = useAppStore((s) => s.setSnapshot);
  const setHistory = useAppStore((s) => s.setHistory);
  const setConfig = useAppStore((s) => s.setConfig);
  const setMeta = useAppStore((s) => s.setMeta);
  const setEvent = useAppStore((s) => s.setEvent);
  const toast = useAppStore((s) => s.toast);
  const page = useAppStore((s) => s.page);

  const [lang, setLangState] = useState<Lang>(initialLang);
  const [busy, setBusy] = useState(false);
  const [booted, setBooted] = useState(false);
  const langRef = useRef(lang);

  const t = useMemo(() => makeTranslator(lang), [lang]);
  const dir: "rtl" | "ltr" = lang === "fa" ? "rtl" : "ltr";

  useEffect(() => {
    langRef.current = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  // One delegated click listener gives every button a UI click sound, and a
  // hover listener (off by default) handles optional hover sounds. No page
  // needs its own audio code.
  useEffect(() => {
    let lastHover: Element | null = null;
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const btn = target?.closest?.("button, [role='switch']");
      if (btn && !btn.hasAttribute("data-no-sound") && !(btn as HTMLButtonElement).disabled) {
        playSound("click");
      }
    };
    const onOver = (e: PointerEvent) => {
      if (!useSoundStore.getState().hover) return;
      const target = e.target as Element | null;
      const btn = target?.closest?.("button");
      if (btn && btn !== lastHover) {
        lastHover = btn;
        playSound("hover");
      }
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("pointerover", onOver, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointerover", onOver, true);
    };
  }, []);

  // Tell the sound engine when a game session is active so it can mute itself.
  useEffect(() => {
    const sync = () => {
      const s = useAppStore.getState().snapshot;
      setGameActiveForSound(Boolean(s?.session || s?.active_game));
    };
    sync();
    return useAppStore.subscribe(sync);
  }, []);

  // Initial load: config, meta, first snapshot, history.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cfg = await api.getConfig();
        if (cancelled) return;
        setConfig(cfg);
        if ((cfg.language === "fa" || cfg.language === "en") && cfg.language !== langRef.current) {
          setLangState(cfg.language);
        }
        const [meta, snap, hist] = await Promise.all([
          api.getMeta().catch(() => null),
          api.getSnapshot().catch(() => null),
          api.getHistory().catch(() => []),
        ]);
        if (cancelled) return;
        if (meta) setMeta(meta);
        if (snap) setSnapshot(snap);
        if (hist?.length) setHistory(hist);
        if (cfg.auto_update) {
          api
            .checkUpdate()
            .then((info) => {
              if (!cancelled && info.available) useAppStore.getState().setUpdate(info);
            })
            .catch(() => {
              /* offline or rate limited: silent */
            });
        }
      } catch (err) {
        if (!cancelled) toast(String(err), "error");
      } finally {
        if (!cancelled) setBooted(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live updates from the Rust monitor loop (or a simulated loop in browser preview).
  useEffect(() => {
    let disposed = false;
    let unSnap: (() => void) | undefined;
    let unEvent: (() => void) | undefined;
    let timer: number | undefined;

    const push = (s: Snapshot) => {
      if (disposed) return;
      setSnapshot(s);
      setHistory((prev) => {
        if (prev.length && prev[prev.length - 1].ts >= s.ts) return prev;
        // Ultra Lightweight Mode: keep fewer chart points to cut repaint work.
        if (useThemeStore.getState().ultraLight && prev.length) {
          const lastTs = prev[prev.length - 1].ts;
          if (s.ts - lastTs < 3) return prev;
        }
        return [...prev.slice(-299), pointFromSnapshot(s)];
      });
    };

    if (isTauri()) {
      (async () => {
        const fnSnap = await onSnapshot(push);
        if (disposed) {
          fnSnap();
          return;
        }
        unSnap = fnSnap;
        const fnEvent = await onGameEvent((ev) => {
          setEvent(ev);
          playSound(ev.kind === "ended" ? "sessionEnd" : "sessionStart");
          const st = useAppStore.getState();
          if (st.config?.notifications !== false) {
            const tr = makeTranslator(langRef.current);
            const text =
              ev.kind === "ended"
                ? tr("gameEvent.ended", { count: Number(/(\d+)/.exec(ev.message)?.[1] ?? 0) })
                : tr("gameEvent.started", {
                    game: ev.game_name,
                    mode: tr(`mode.${st.snapshot?.mode ?? "balanced"}`),
                  });
            toast(text, ev.kind === "ended" ? "info" : "success");
          }
          api
            .getSnapshot()
            .then((s) => {
              if (s) push(s);
            })
            .catch(() => {});
        });
        if (disposed) {
          fnEvent();
          return;
        }
        unEvent = fnEvent;
      })();
    } else {
      timer = window.setInterval(() => {
        api
          .getSnapshot()
          .then((s) => {
            if (s) push(s);
          })
          .catch(() => {});
      }, 1500);
    }

    return () => {
      disposed = true;
      unSnap?.();
      unEvent?.();
      if (timer) window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global Ctrl+Alt+B hotkey feedback ("Boost Now").
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let un: (() => void) | undefined;
    onBoostNow((e) => {
      const tr = makeTranslator(langRef.current);
      toast(e.applied > 0 ? tr("hotkey.applied", { applied: e.applied }) : tr("hotkey.none"), e.applied > 0 ? "success" : "info");
      api
        .getSnapshot()
        .then((s) => {
          if (!s) return;
          const st = useAppStore.getState();
          st.setSnapshot(s);
          st.setHistory((prev) => {
            if (prev.length && prev[prev.length - 1].ts >= s.ts) return prev;
            return [...prev.slice(-299), pointFromSnapshot(s)];
          });
        })
        .catch(() => {});
    }).then((fn) => (disposed ? fn() : (un = fn)));
    return () => {
      disposed = true;
      un?.();
    };
  }, [toast]);

  // One-time notice when the GPU driver looks old.
  useEffect(() => {
    if (!booted) return;
    const m = useAppStore.getState().meta;
    if (!m || m.driver_age_days == null || m.driver_age_days <= 365) return;
    const key = `rasti.driverNotice.${m.gpu_driver_version ?? "unknown"}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      /* ignore storage errors */
    }
    if (useAppStore.getState().config?.notifications !== false) {
      toast(t("driver.outdated", { days: m.driver_age_days }), "info");
    }
  }, [booted, t, toast]);

  const toggleMonitoring = useCallback(async () => {
    const cur = useAppStore.getState().snapshot?.monitoring ?? false;
    setBusy(true);
    try {
      await api.setMonitoring(!cur);
      const snap = await api.getSnapshot();
      if (snap) setSnapshot(snap);
    } catch (err) {
      toast(String(err), "error");
    } finally {
      setBusy(false);
    }
  }, [setSnapshot, toast]);

  const changeMode = useCallback(
    async (m: OptimizationMode) => {
      const cfg = useAppStore.getState().config;
      if (!cfg || cfg.mode === m) return;
      setBusy(true);
      try {
        const next = await api.updateConfig({ ...cfg, mode: m });
        setConfig(next);
        const snap = await api.getSnapshot();
        if (snap) setSnapshot(snap);
        toast(`${t("top.mode")}: ${t(`mode.${m}`)}`, "info");
      } catch (err) {
        toast(String(err), "error");
      } finally {
        setBusy(false);
      }
    },
    [setConfig, setSnapshot, t, toast],
  );

  useEffect(() => {
    const target = page === "dashboard" ? "#/" : `#/${page}`;
    if (window.location.hash !== target) {
      try {
        window.history.replaceState(null, "", target);
      } catch {
        /* ignore */
      }
    }
  }, [page]);

  const changeLang = useCallback(
    async (l: Lang) => {
      setLangState(l);
      try {
        localStorage.setItem("rasti.lang", l);
      } catch {
        /* ignore */
      }
      const cfg = useAppStore.getState().config;
      if (cfg && cfg.language !== l) {
        try {
          const next = await api.updateConfig({ ...cfg, language: l });
          setConfig(next);
        } catch {
          /* non-fatal: language still switches for this session */
        }
      }
    },
    [setConfig],
  );

  const i18n: I18n = useMemo(
    () => ({ lang, t, dir, setLang: (l) => void changeLang(l) }),
    [lang, t, dir, changeLang],
  );

  return (
    <I18nContext.Provider value={i18n}>
      <Layout onToggleMonitoring={() => void toggleMonitoring()} onModeChange={(m) => void changeMode(m)} busy={busy}>
        {!booted ? (
          <div className="text-sm text-slate-400 py-20 text-center">{t("common.loading")}</div>
        ) : page === "dashboard" ? (
          <Dashboard />
        ) : page === "processes" ? (
          <Processes />
        ) : page === "cpu" ? (
          <CpuOptimizer />
        ) : page === "ram" ? (
          <RamManager />
        ) : page === "overlays" ? (
          <Overlays />
        ) : page === "games" ? (
          <GameLibrary />
        ) : page === "profiles" ? (
          <Profiles />
        ) : page === "benchmark" ? (
          <Benchmark />
        ) : page === "osd" ? (
          <OsdPage />
        ) : page === "cleaner" ? (
          <Cleaner />
        ) : page === "tips" ? (
          <Tips />
        ) : page === "history" ? (
          <HistoryPage />
        ) : (
          <SettingsPage />
        )}
      </Layout>
    </I18nContext.Provider>
  );
}
