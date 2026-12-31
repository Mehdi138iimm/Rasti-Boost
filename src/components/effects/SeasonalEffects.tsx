import { useEffect, useRef } from "react";
import { useAppStore } from "../../store/useAppStore";
import { useThemeStore } from "../../store/useThemeStore";

/**
 * Subtle snowfall for the Christmas theme.
 *
 * Runs only when: Christmas theme is active, snow is enabled in settings,
 * decorative animations are on, Ultra Lightweight Mode is off, Windows reduced
 * motion is off and no game session is active. The loop pauses when the window
 * is hidden and stops completely when any condition is false.
 */
export default function SeasonalEffects() {
  const selectedId = useThemeStore((s) => s.selectedId);
  const previewId = useThemeStore((s) => s.previewId);
  const snow = useThemeStore((s) => s.christmas.snow);
  const density = useThemeStore((s) => s.christmas.density);
  const ultraLight = useThemeStore((s) => s.ultraLight);
  const animations = useThemeStore((s) => s.animations);
  const reducedMotion = useThemeStore((s) => s.reducedMotion);
  const gameActive = useAppStore((s) => Boolean(s.snapshot?.active_game || s.snapshot?.session));
  const active = (previewId ?? selectedId) === "christmas";
  const enabled = active && snow && !ultraLight && animations && !reducedMotion && !gameActive;

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = window.innerWidth;
    let h = window.innerHeight;
    let raf = 0;
    let running = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const count = Math.max(10, Math.min(120, Math.round(density)));
    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 1 + Math.random() * 2.2,
      speed: 12 + Math.random() * 26,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.3 + Math.random() * 0.45,
    }));

    let last = performance.now();
    const tick = (now: number) => {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#eef6ff";
      for (const f of flakes) {
        f.y += f.speed * dt;
        f.x += Math.sin(f.phase + now / 1500) * 9 * dt;
        if (f.y > h + 4) {
          f.y = -4;
          f.x = Math.random() * w;
        }
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (document.hidden && running) {
        running = false;
        cancelAnimationFrame(raf);
        ctx.clearRect(0, 0, w, h);
      } else if (!document.hidden && !running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(tick);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, density]);

  if (!enabled) return null;
  return <canvas ref={canvasRef} className="snow-canvas" aria-hidden="true" />;
}
