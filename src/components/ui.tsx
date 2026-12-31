import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { X } from "lucide-react";
import { clamp, cx } from "../lib/format";
import { playSound } from "../services/soundService";

export type Tone = "neutral" | "good" | "warn" | "bad" | "accent" | "violet";

export const toneText: Record<Tone, string> = {
  neutral: "text-slate-300",
  good: "text-good",
  warn: "text-warn",
  bad: "text-bad",
  accent: "text-neon-400",
  violet: "text-violet-400",
};

export const toneBg: Record<Tone, string> = {
  neutral: "bg-slate-400/15 text-slate-300 border-slate-400/25",
  good: "bg-good/15 text-good border-good/30",
  warn: "bg-warn/15 text-warn border-warn/30",
  bad: "bg-bad/15 text-bad border-bad/30",
  accent: "bg-neon-400/15 text-neon-400 border-neon-400/30",
  violet: "bg-violet-400/15 text-violet-400 border-violet-400/30",
};

// SVG-friendly CSS variables so charts and rings follow the active theme.
export const toneStroke: Record<Tone, string> = {
  neutral: "var(--t-muted)",
  good: "var(--t-good)",
  warn: "var(--t-warn)",
  bad: "var(--t-bad)",
  accent: "var(--t-accent)",
  violet: "var(--t-secondary)",
};

export function Card({
  title,
  icon,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx("glass rounded-2xl flex flex-col min-w-0", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-ink-700/60">
          <div className="flex items-center gap-2 min-w-0">
            {icon && <span className="text-neon-400 shrink-0">{icon}</span>}
            <h2 className="text-sm font-bold text-slate-100 truncate">{title}</h2>
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </header>
      )}
      <div className={cx("p-4 min-w-0", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Badge({
  tone = "neutral",
  children,
  className,
  title,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cx(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5 whitespace-nowrap",
        toneBg[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

type ButtonVariant = "default" | "primary" | "ghost" | "danger" | "success" | "outline";

export function Button({
  variant = "default",
  size = "md",
  icon,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  icon?: ReactNode;
}) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-neon-400/60 whitespace-nowrap";
  const sizes = {
    sm: "px-2.5 py-1.5 text-xs",
    md: "px-3.5 py-2 text-sm",
  };
  const variants: Record<ButtonVariant, string> = {
    default: "bg-ink-750 hover:bg-ink-700 text-slate-200 border border-ink-600/70",
    primary:
      "bg-gradient-to-l from-neon-500 to-violet-500 hover:brightness-110 text-white shadow-[0_8px_24px_-10px_rgba(56,189,248,0.8)]",
    ghost: "hover:bg-ink-750/70 text-slate-300",
    danger: "bg-bad/15 hover:bg-bad/25 text-bad border border-bad/30",
    success: "bg-good/15 hover:bg-good/25 text-good border border-good/30",
    outline: "border border-ink-600 hover:bg-ink-750/60 text-slate-200",
  };
  return (
    <button
      type="button"
      className={cx(base, sizes[size], variants[variant], className)}
      {...rest}
    >
      {icon && <span className="shrink-0 [&>svg]:w-4 [&>svg]:h-4">{icon}</span>}
      {children}
    </button>
  );
}

export function IconButton({
  title,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      title={title}
      className={cx(
        "inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-ink-700/70 transition-colors disabled:opacity-30 disabled:cursor-not-allowed [&>svg]:w-4 [&>svg]:h-4",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors disabled:opacity-40",
        checked ? "bg-neon-500" : "bg-ink-600",
      )}
      style={{ height: 22, width: 40 }}
    >
      <span
        className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all"
        style={{ left: checked ? 20 : 3 }}
      />
    </button>
  );
}

export function Progress({
  value,
  tone = "accent",
  className,
}: {
  value: number;
  tone?: Tone;
  className?: string;
}) {
  const v = clamp(value, 0, 100);
  return (
    <div className={cx("h-1.5 w-full rounded-full bg-ink-700/70 overflow-hidden", className)}>
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${v}%`, background: toneStroke[tone] }}
      />
    </div>
  );
}

export function Ring({
  value,
  size = 116,
  stroke = 10,
  tone = "accent",
  children,
}: {
  value: number | null;
  size?: number;
  stroke?: number;
  tone?: Tone;
  children?: ReactNode;
}) {
  const v = value === null ? 0 : clamp(value, 0, 100);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - v / 100);
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--t-bg-700)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={toneStroke[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 600ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

export function Sparkline({
  data,
  tone = "accent",
  height = 44,
  max = 100,
  className,
}: {
  data: Array<number | null>;
  tone?: Tone;
  height?: number;
  max?: number;
  className?: string;
}) {
  const w = 200;
  const h = height;
  const pts: string[] = [];
  const n = Math.max(1, data.length - 1);
  data.forEach((d, i) => {
    if (d === null) return;
    const x = (i / n) * w;
    const y = h - clamp((d / max) * 100, 0, 100) * (h / 100);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  });
  const poly = pts.join(" ");
  const area = pts.length > 1 ? `0,${h} ${poly} ${w},${h}` : "";
  const gid = `sg-${tone}`;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className={cx("w-full block", className)}
      style={{ height }}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={toneStroke[tone]} stopOpacity="0.35" />
          <stop offset="100%" stopColor={toneStroke[tone]} stopOpacity="0" />
        </linearGradient>
      </defs>
      {area && <polygon points={area} fill={`url(#${gid})`} />}
      {pts.length > 1 && (
        <polyline
          points={poly}
          fill="none"
          stroke={toneStroke[tone]}
          strokeWidth="1.6"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  width = 560,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) playSound("dialogOpen");
    if (!open && wasOpen.current) playSound("dialogClose");
    wasOpen.current = open;
  }, [open]);
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-6 fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="glass rounded-2xl flex flex-col max-h-[86vh] w-full pop-in"
        style={{ maxWidth: width }}
      >
        <header className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-ink-700/60">
          <h3 className="text-sm font-bold text-slate-100">{title}</h3>
          <IconButton title="close" onClick={onClose}>
            <X />
          </IconButton>
        </header>
        <div className="px-5 py-4 overflow-y-auto text-sm text-slate-300 leading-6">{children}</div>
        {footer && (
          <footer className="flex items-center justify-end gap-2 px-5 py-3 border-t border-ink-700/60">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

export function Empty({ icon, title, hint }: { icon?: ReactNode; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 px-4 text-center">
      {icon && <span className="text-ink-500 [&>svg]:w-9 [&>svg]:h-9">{icon}</span>}
      <p className="text-sm text-slate-400">{title}</p>
      {hint && <p className="text-xs text-slate-500 max-w-md leading-5">{hint}</p>}
    </div>
  );
}

export function StatCard({
  icon,
  label,
  value,
  sub,
  tone = "accent",
}: {
  icon?: ReactNode;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: Tone;
}) {
  return (
    <div className="glass rounded-2xl px-4 py-3.5 flex items-center gap-3 min-w-0">
      {icon && (
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 [&>svg]:w-5 [&>svg]:h-5"
          style={{ background: `${toneStroke[tone]}1f`, color: toneStroke[tone] }}
        >
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <div className="text-[11px] text-slate-400 truncate">{label}</div>
        <div className="text-lg font-bold text-slate-50 ltr leading-7 truncate">{value}</div>
        {sub && <div className="text-[11px] text-slate-500 truncate">{sub}</div>}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ key: T; label: string; count?: number }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex items-center gap-1 rounded-xl bg-ink-850/80 border border-ink-700/60 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => onChange(tab.key)}
          className={cx(
            "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5",
            value === tab.key
              ? "bg-ink-700 text-slate-50 shadow-sm"
              : "text-slate-400 hover:text-slate-200",
          )}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span className="ltr text-[10px] px-1.5 rounded-full bg-ink-600/70 text-slate-300">
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5 min-w-0">
      <span className="text-xs text-slate-400">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-slate-500 leading-4">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded-xl bg-ink-900/80 border border-ink-600/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-neon-400/70 focus:ring-2 focus:ring-neon-400/20 transition-colors";

export function SwitchRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="min-w-0">
        <div className="text-sm text-slate-200">{label}</div>
        {hint && <div className="text-[11px] text-slate-500 leading-4 mt-0.5">{hint}</div>}
      </div>
      <Toggle checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}
