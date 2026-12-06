"use client";

import Link from "next/link";
import { useLang } from "@/lib/lang";
import { Button, Icon, Panel, SectionTitle } from "@/components/ui";

type ScenarioRow = {
  id: string;
  name: string;
  nameEn: string;
  attendeeCount: number;
  narratorCount: number;
  supportedPlayerCount: number;
  eventCount: number;
  roles: { name: string; nameEn: string; quantity: number }[];
};

export function AdminScenarios({ scenarios }: { scenarios: ScenarioRow[] }) {
  const { t, n, pick } = useLang();
  const groups = new Map<number, ScenarioRow[]>();
  for (const scenario of scenarios) {
    const list = groups.get(scenario.supportedPlayerCount) ?? [];
    list.push(scenario);
    groups.set(scenario.supportedPlayerCount, list);
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <Button href="/admin/scenarios/new">
        <Icon name="plus" className="h-5 w-5" />
        {t("newScenario")}
      </Button>
      {[...groups.entries()]
        .sort(([a], [b]) => a - b)
        .map(([count, rows]) => (
          <section key={count} className="space-y-2">
            <SectionTitle>
              {n(count)} {t("playersWord")}
            </SectionTitle>
            {rows.map((scenario) => (
              <Link key={scenario.id} href={`/admin/scenarios/${scenario.id}`} className="block active:scale-[0.99]">
                <Panel className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-bold leading-snug">{pick(scenario.name, scenario.nameEn)}</h2>
                    {scenario.eventCount > 0 ? (
                      <span className="shrink-0 text-sm text-muted">
                        {n(scenario.eventCount)} {t("gamesWord")}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm leading-6 text-muted">
                    {scenario.roles
                      .filter((role) => role.quantity > 0)
                      .map((role) => `${role.quantity > 1 ? `${n(role.quantity)}× ` : ""}${pick(role.name, role.nameEn)}`)
                      .join("، ")}
                  </p>
                </Panel>
              </Link>
            ))}
          </section>
        ))}
    </div>
  );
}
