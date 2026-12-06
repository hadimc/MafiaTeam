"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/lang";
import { Button, Icon, Field, Note, PageHeader, Sheet, fieldClass } from "@/components/ui";
import { CATALOG_ROLES, maxQuantity, playerCount } from "@/lib/catalog";
import { createScenarioAction, deleteScenarioAction, updateScenarioAction } from "@/server/actions/scenarios";

type ScenarioPayload = {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  narratorCount: number;
  eventCount: number;
  roles: { key: string; quantity: number }[];
};

const FACTION_DOT = {
  citizen: "bg-citizen",
  mafia: "bg-mafia",
  independent: "bg-indie",
} as const;

function initialQty(scenario?: ScenarioPayload) {
  const qty: Record<string, number> = {};
  for (const role of CATALOG_ROLES) qty[role.key] = 0;
  qty.host = 1;
  if (!scenario) return qty;
  qty.host = scenario.narratorCount >= 1 ? 1 : 0;
  qty.assistant = scenario.narratorCount >= 2 ? 1 : 0;
  for (const role of scenario.roles) qty[role.key] = role.quantity;
  return qty;
}

export function ScenarioEditor({ scenario }: { scenario?: ScenarioPayload }) {
  const { t, n, pick } = useLang();
  const router = useRouter();
  const [qty, setQty] = useState(() => initialQty(scenario));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const narrators = Math.min(2, Math.max(0, (qty.host ?? 0) + (qty.assistant ?? 0)));
  const players = playerCount(qty);
  const canSave = players > 0 && narrators >= 1;

  function setRole(key: string, next: number) {
    const value = Math.min(maxQuantity(key), Math.max(0, next));
    const nextQty = { ...qty, [key]: value };
    if ((nextQty.host ?? 0) + (nextQty.assistant ?? 0) < 1) return;
    setQty(nextQty);
  }

  function explain(code: string) {
    if (code === "exists") return t("scenarioExists");
    if (code === "missing") return t("scenarioName");
    if (code === "roles") return t("needRoles");
    return t("checkFields");
  }

  async function submit(formData: FormData) {
    setError(null);
    setBusy(true);
    const result = scenario ? await updateScenarioAction(scenario.id, formData) : await createScenarioAction(formData);
    setBusy(false);
    if ("error" in result && result.error) {
      setError(explain(result.error));
      return;
    }
    router.push("/admin/scenarios");
  }

  async function remove() {
    if (!scenario) return;
    setBusy(true);
    const result = await deleteScenarioAction(scenario.id);
    setBusy(false);
    setConfirmDelete(false);
    if (result?.error === "in_use") setError(t("scenarioInUse"));
    else router.push("/admin/scenarios");
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader title={scenario ? t("editScenario") : t("newScenario")} sub={t("charactersHint")} backHref="/admin/scenarios" />

      <form action={submit} className="flex flex-col gap-4">
        <Field label={`${t("scenarioName")} · فارسی`}>
          <input name="name" required dir="rtl" defaultValue={scenario?.name ?? ""} className={fieldClass} />
        </Field>
        <Field label={`${t("scenarioName")} · English`}>
          <input name="nameEn" dir="ltr" defaultValue={scenario?.nameEn ?? ""} className={fieldClass} />
        </Field>
        <Field label={`${t("scenarioNotes")} · فارسی`}>
          <textarea name="notes" dir="rtl" defaultValue={scenario?.description ?? ""} rows={2} className={`${fieldClass} h-auto py-3`} />
        </Field>
        <Field label={`${t("scenarioNotes")} · English`}>
          <textarea name="notesEn" dir="ltr" defaultValue={scenario?.descriptionEn ?? ""} rows={2} className={`${fieldClass} h-auto py-3`} />
        </Field>

        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg-elev">
          {CATALOG_ROLES.map((role) => (
            <div key={role.key} className="flex min-h-14 items-center justify-between gap-3 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${role.dealable ? FACTION_DOT[role.faction] : "bg-accent"}`} />
                <p className="truncate font-medium">{pick(role.name, role.nameEn)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <StepButton label="+" disabled={(qty[role.key] ?? 0) >= maxQuantity(role.key)} onClick={() => setRole(role.key, (qty[role.key] ?? 0) + 1)} />
                <span className={`min-w-7 text-center text-lg font-bold ${qty[role.key] ? "text-accent" : "text-muted"}`}>
                  {n(qty[role.key] ?? 0)}
                </span>
                <StepButton label="−" disabled={(qty[role.key] ?? 0) <= 0} onClick={() => setRole(role.key, (qty[role.key] ?? 0) - 1)} />
              </div>
              <input type="hidden" name={`qty_${role.key}`} value={qty[role.key] ?? 0} />
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-accent/10 px-4 py-3 text-center text-[15px] font-semibold text-accent">
          {n(players)} {t("playersWord")} · {n(narrators)} {t("narrator")}
        </div>
        {error ? <Note tone="danger">{error}</Note> : null}
        <Button type="submit" size="lg" disabled={busy || !canSave}>
          {t("save")}
        </Button>
        {scenario ? (
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => (scenario.eventCount > 0 ? setError(t("scenarioInUse")) : setConfirmDelete(true))}
          >
            <Icon name="trash" className="h-5 w-5" />
            {t("deleteScenario")}
          </Button>
        ) : null}
      </form>

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title={t("deleteScenario")}>
        <div className="space-y-2 pb-3">
          <Button variant="danger" size="lg" disabled={busy} onClick={() => void remove()}>
            {t("deleteScenario")}
          </Button>
          <Button variant="quiet" onClick={() => setConfirmDelete(false)}>
            {t("cancel")}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

function StepButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-raised text-xl font-semibold disabled:opacity-25"
    >
      {label}
    </button>
  );
}
