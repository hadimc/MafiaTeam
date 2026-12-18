"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLang } from "@/lib/lang";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "quiet";

type Props = {
  href?: string;
  onClick?: () => void;
  children: React.ReactNode;
  variant?: ButtonVariant;
  size?: "lg" | "md" | "sm";
  className?: string;
  type?: "button" | "submit";
  disabled?: boolean;
};

const styles: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-ink",
  secondary: "border border-line bg-raised text-ink",
  ghost: "border border-line bg-raised text-ink",
  danger: "border border-danger/40 bg-danger/10 text-danger",
  quiet: "text-accent",
};

const sizes = {
  lg: "min-h-14 text-[17px]",
  md: "min-h-12 text-base",
  sm: "min-h-10 text-sm",
};

export function Button({
  href,
  onClick,
  children,
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  disabled = false,
}: Props) {
  const width = /(^|\s)w-/.test(className) ? "" : "w-full";
  const cls = `flex ${width} items-center justify-center gap-2 rounded-2xl px-4 font-semibold transition active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100 ${sizes[size]} ${styles[variant]} ${className}`;
  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cls}>
      {children}
    </button>
  );
}

export const fieldClass =
  "min-h-12 w-full rounded-2xl border border-line bg-bg-elev px-4 text-base text-ink outline-none placeholder:text-muted/60 focus:border-accent";

export function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

export function PasswordField({
  name,
  autoComplete,
  required,
  minLength,
  placeholder,
  className = "",
}: {
  name: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  placeholder?: string;
  className?: string;
}) {
  const { t } = useLang();
  const [show, setShow] = useState(false);
  return (
    <div className="relative" dir="ltr">
      <input
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        placeholder={placeholder}
        className={`${fieldClass} pe-12 ${className}`}
      />
      <button
        type="button"
        onClick={() => setShow((open) => !open)}
        className="absolute inset-y-0 end-0 flex w-12 items-center justify-center text-muted"
        aria-label={show ? t("hidePassword") : t("showPassword")}
      >
        <Icon name={show ? "eyeOff" : "eye"} />
      </button>
    </div>
  );
}

export function Panel({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`rounded-3xl border border-line bg-card p-4 ${className}`}>{children}</div>;
}

export function FactionPill({
  faction,
}: {
  faction: "citizen" | "mafia" | "independent";
}) {
  const { t } = useLang();
  const cls = {
    citizen: "text-citizen bg-citizen/12 border-citizen/30",
    mafia: "text-mafia bg-mafia/12 border-mafia/30",
    independent: "text-indie bg-indie/12 border-indie/30",
  }[faction];
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {t(faction)}
    </span>
  );
}

export function StatusPill({ children, tone = "accent" }: { children: React.ReactNode; tone?: "accent" | "muted" | "live" }) {
  const cls =
    tone === "live"
      ? "bg-citizen/15 text-citizen"
      : tone === "muted"
        ? "bg-raised text-muted"
        : "bg-accent/15 text-accent";
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${cls}`}>
      {tone === "live" ? <span className="h-1.5 w-1.5 rounded-full bg-citizen" /> : null}
      {children}
    </span>
  );
}

export function SeatAvatar({
  name,
  seat,
  faction,
  alive = true,
  size = "md",
}: {
  name: string;
  seat?: number;
  faction?: "citizen" | "mafia" | "independent";
  alive?: boolean;
  size?: "md" | "sm";
}) {
  const { n } = useLang();
  const hue = [...name].reduce((h, c) => (h * 33 + c.charCodeAt(0)) % 360, 12);
  const ring =
    faction === "mafia"
      ? "ring-mafia"
      : faction === "citizen"
        ? "ring-citizen"
        : faction === "independent"
          ? "ring-indie"
          : "ring-line";
  const box = size === "sm" ? "h-9 w-9 text-sm" : "h-11 w-11 text-base";
  return (
    <div className={`relative shrink-0 ${alive ? "" : "opacity-40 grayscale"}`}>
      <div
        className={`flex items-center justify-center rounded-full font-bold text-white ring-2 ${ring} ${box}`}
        style={{ background: `hsl(${hue} 30% 32%)` }}
      >
        {name.slice(0, 1).toUpperCase()}
      </div>
      {seat != null ? (
        <span className="absolute -bottom-1 -end-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-card bg-accent px-0.5 text-[11px] font-bold leading-none text-accent-ink">
          {n(seat)}
        </span>
      ) : null}
    </div>
  );
}

export function BrandMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent ring-1 ring-accent/30 ${className}`}
    >
      <svg viewBox="0 0 32 32" className="h-[58%] w-[58%]" fill="currentColor" aria-hidden>
        <path d="M4 12.5 16 6l12 6.5v2.2L16 8.8 4 14.7v-2.2Z" />
        <path d="M7 14.2h3.2l2.4 7.4 3.4-9.2 3.4 9.2 2.4-7.4H25L20.2 27h-3.3L16 22.2 15.1 27h-3.3L7 14.2Z" />
      </svg>
    </span>
  );
}

/** Page title row with an optional back link and trailing action. */
export function PageHeader({
  title,
  sub,
  backHref,
  action,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  backHref?: string;
  action?: React.ReactNode;
}) {
  const { t } = useLang();
  return (
    <header className="flex items-start gap-3 pt-2">
      {backHref ? (
        <Link
          href={backHref}
          aria-label={t("back")}
          className="-ms-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink active:bg-raised"
        >
          <Icon name="back" className="h-6 w-6 rtl:-scale-x-100" />
        </Link>
      ) : null}
      <div className="min-w-0 flex-1 pt-1.5">
        <h1 className="display line-clamp-2 text-2xl">{title}</h1>
        {sub ? <p className="mt-0.5 text-sm text-muted">{sub}</p> : null}
      </div>
      {action ? <div className="shrink-0 pt-1">{action}</div> : null}
    </header>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <h2 className="text-base font-bold">{children}</h2>
      {action}
    </div>
  );
}

/** Tappable row: icon, label, optional hint, forward chevron. */
export function ListRow({
  href,
  onClick,
  icon,
  label,
  hint,
  tone = "default",
  trailing,
}: {
  href?: string;
  onClick?: () => void;
  icon?: IconName;
  label: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "default" | "danger";
  trailing?: React.ReactNode;
}) {
  const body = (
    <>
      {icon ? (
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            tone === "danger" ? "bg-danger/12 text-danger" : "bg-accent/12 text-accent"
          }`}
        >
          <Icon name={icon} />
        </span>
      ) : null}
      <span className="min-w-0 flex-1 text-start">
        <span className={`block font-semibold ${tone === "danger" ? "text-danger" : "text-ink"}`}>{label}</span>
        {hint ? <span className="block truncate text-sm text-muted">{hint}</span> : null}
      </span>
      {trailing ?? <Icon name="chevron" className="h-5 w-5 shrink-0 text-muted rtl:-scale-x-100" />}
    </>
  );
  const cls = "flex min-h-16 w-full min-w-0 items-center gap-3 px-4 py-3 active:bg-raised";
  if (href) {
    return (
      <Link href={href} className={cls}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

export function ListGroup({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card ${className}`}>
      {children}
    </div>
  );
}

export function Note({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warn" | "danger" | "ok";
  title?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const cls = {
    info: "border-accent/30 bg-accent/10",
    warn: "border-warn/40 bg-warn/10",
    danger: "border-danger/40 bg-danger/10",
    ok: "border-citizen/35 bg-citizen/10",
  }[tone];
  const titleCls = {
    info: "text-accent",
    warn: "text-warn",
    danger: "text-danger",
    ok: "text-citizen",
  }[tone];
  return (
    <div className={`rounded-2xl border px-4 py-3 ${cls}`}>
      {title ? <p className={`text-sm font-bold ${titleCls}`}>{title}</p> : null}
      {children ? <div className={`text-[15px] leading-7 ${title ? "mt-1" : ""}`}>{children}</div> : null}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className = "",
}: {
  value: T | null;
  options: { value: T; label: React.ReactNode; disabled?: boolean }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={`flex gap-1 rounded-2xl border border-line bg-bg-elev p-1 ${className}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={option.disabled}
          onClick={() => onChange(option.value)}
          className={`min-h-11 flex-1 rounded-xl px-2 text-[15px] font-semibold transition disabled:opacity-35 ${
            value === option.value ? "bg-accent text-accent-ink" : "text-muted"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Bottom sheet for menus and confirmations. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useLang();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center" role="dialog" aria-modal="true">
      <button type="button" aria-label={t("close")} onClick={onClose} className="absolute inset-0 bg-black/55" />
      <div className="sheet-up safe-bottom relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] border-t border-line bg-card px-4 pt-3">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
        {title ? <h2 className="mb-3 px-1 text-lg font-bold">{title}</h2> : null}
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ icon = "moon", children }: { icon?: IconName; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-line px-6 py-8 text-center text-muted">
      <Icon name={icon} className="h-8 w-8 opacity-60" />
      <p className="text-[15px]">{children}</p>
    </div>
  );
}

const ICONS = {
  home: "M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5V11Z",
  trophy: "M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3M12 13v3.5M8.5 20h7M9.5 20l.5-3.5h4l.5 3.5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0",
  shield: "M12 3.5 19 6v5.5c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6l7-2.5Z",
  chevron: "M9 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  moon: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  undo: "M9 7 4.5 11.5 9 16M5 11.5h9.5a5 5 0 0 1 0 10H11",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V12l3 2",
  check: "M5 12.5 10 17.5 19 7",
  x: "M6 6l12 12M18 6 6 18",
  history: "M4.8 12a7.2 7.2 0 1 0 2-5.1M4.8 5.2v4.2h4.2M12 8.2V12l2.6 1.6",
  book: "M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17V4.5ZM5 17a2.5 2.5 0 0 1 2.5-2.5H18",
  doc: "M7 3.5h7L18.5 8V20a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5.5 20V5A1.5 1.5 0 0 1 7 3.5ZM14 3.5V8h4.5M8.5 12.5h7M8.5 16h5",
  seats: "M12 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM5 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM19 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM7.5 20a4.5 4.5 0 0 1 9 0M2 19a3 3 0 0 1 5-2.2M22 19a3 3 0 0 0-5-2.2",
  logout: "M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15M10 8l-4 4 4 4M6 12h10",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3.5 9h17M3.5 15h17M12 3c2.5 2.6 3.5 5.6 3.5 9s-1 6.4-3.5 9c-2.5-2.6-3.5-5.6-3.5-9s1-6.4 3.5-9Z",
  copy: "M9 9h10v10H9V9ZM5 15V5h10",
  plus: "M12 5v14M5 12h14",
  play: "M8 5.5v13l10.5-6.5L8 5.5Z",
  pause: "M8 5v14M16 5v14",
  reset: "M5 12a7 7 0 1 0 2.2-5.1M5 4.5V9h4.5",
  flag: "M5 21V4M5 4h11l-2 4 2 4H5",
  star: "M12 4.5 13.9 9l4.8.4-3.7 3.1 1.2 4.7L12 14.7l-4.2 2.5L9 12.5 5.3 9.4l4.8-.4L12 4.5Z",
  calendar: "M5 6.5h14v13H5v-13ZM5 10.5h14M9 4v4M15 4v4",
  pin: "M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  cards: "M7 4.5h9a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 16 19.5H7A1.5 1.5 0 0 1 5.5 18V6A1.5 1.5 0 0 1 7 4.5ZM18 7.5l1.6.4a1.5 1.5 0 0 1 1 1.8l-2.4 9.5",
  eye: "M2.5 12s3.7-7 9.5-7 9.5 7 9.5 7-3.7 7-9.5 7-9.5-7-9.5-7ZM12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z",
  eyeOff: "M3 3l18 18M10.1 10.2A2.6 2.6 0 0 0 12 14.6c.5 0 1-.1 1.4-.4M6.1 6.5C4 8.1 2.5 12 2.5 12s3.7 7 9.5 7c2 0 3.8-.6 5.3-1.5M12 5c4.2 0 7.4 3.2 8.8 5.2-.5.7-1.1 1.5-1.9 2.3",
  mic: "M12 14.5a3 3 0 0 0 3-3v-5a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3ZM6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3.5",
  chat: "M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7A2.5 2.5 0 0 1 16.5 16H10l-4.5 3.2V16H7.5A2.5 2.5 0 0 1 5 13.5v-7Z",
  share: "M12 4v11M7.5 8.5 12 4l4.5 4.5M5 13.5V19h14v-5.5",
  trash: "M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7",
  edit: "M5 19h4L19 9l-4-4L5 15v4ZM13.5 6.5l4 4",
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className = "h-6 w-6" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "more" ? 3 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d={ICONS[name]} />
    </svg>
  );
}
