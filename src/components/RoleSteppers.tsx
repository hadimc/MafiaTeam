"use client";

import { DEALABLE_ROLES, maxQuantity } from "@/lib/catalog";
import { useLang } from "@/lib/lang";

const FACTION_DOT = {
  citizen: "bg-citizen",
  mafia: "bg-mafia",
  independent: "bg-indie",
} as const;

export function RoleSteppers({
  qty,
  onChange,
}: {
  qty: Record<string, number>;
  onChange: (key: string, next: number) => void;
}) {
  const { pick } = useLang();
  return (
    <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg-elev">
      {DEALABLE_ROLES.map((role) => (
        <div key={role.key} className="flex min-h-14 items-center justify-between gap-3 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${FACTION_DOT[role.faction]}`} />
            <p className="truncate font-medium">{pick(role.name, role.nameEn)}</p>
          </div>
          <Stepper value={qty[role.key] ?? 0} onChange={(n) => onChange(role.key, n)} max={maxQuantity(role.key)} />
          <input type="hidden" name={`qty_${role.key}`} value={qty[role.key] ?? 0} />
        </div>
      ))}
    </div>
  );
}

function Stepper({ value, onChange, max }: { value: number; onChange: (n: number) => void; max: number }) {
  const { n, pick } = useLang();
  const btn =
    "flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-raised text-xl font-semibold disabled:opacity-25";
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        className={btn}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        aria-label={pick("بیشتر", "Increase")}
      >
        +
      </button>
      <span className={`min-w-7 text-center text-lg font-bold ${value ? "text-accent" : "text-muted"}`}>{n(value)}</span>
      <button
        type="button"
        className={btn}
        disabled={value <= 0}
        onClick={() => onChange(value - 1)}
        aria-label={pick("کمتر", "Decrease")}
      >
        −
      </button>
    </div>
  );
}
