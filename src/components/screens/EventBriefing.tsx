"use client";

import { useState } from "react";
import { FactionPill, PageHeader, Panel, Segmented } from "@/components/ui";
import { useLang } from "@/lib/lang";
import { CopyLinkIcon } from "@/components/CopyLink";
import { EXIT_CARDS, HOUSE_RULES } from "@/lib/catalog";
import { displayScenarioName, lockInBriefingRoles, briefingPlayerCount } from "@/lib/briefing";
import { withTableRoleCopy } from "@/lib/roleCard";
import { asFaction } from "@/lib/stats";

const FACTIONS = ["citizen", "mafia", "independent"] as const;

type RoleRow = {
  key: string;
  name: string;
  nameEn: string;
  faction: string;
  description: string;
  descriptionEn: string;
  quantity: number;
};

type ExitRow = {
  key: string;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
};

type RuleRow = {
  title: string;
  titleEn: string;
  body: string;
  bodyEn: string;
};

export function EventBriefing({
  event,
  rules,
}: {
  event: {
    slug: string;
    title: string;
    titleEn: string;
    scenarioSnapshot?: string | null;
    scenario: {
      name: string;
      nameEn: string;
      description: string;
      descriptionEn: string;
      supportedPlayerCount: number;
      configuration?: string;
      roles: RoleRow[];
      exitCards: ExitRow[];
    };
  };
  rules: RuleRow[];
}) {
  const { t, n, pick, lang } = useLang();
  const [tab, setTab] = useState<"roles" | "rules" | "cards">("roles");
  const scenario = event.scenario;
  const roles = withTableRoleCopy(
    lockInBriefingRoles(scenario.roles, event.scenarioSnapshot),
    event.scenarioSnapshot || scenario.configuration || null,
  );
  const playerCount = briefingPlayerCount(roles);
  const grouped = FACTIONS.map((faction) => ({
    faction,
    roles: roles.filter((role) => role.faction === faction),
  })).filter((group) => group.roles.length);
  const extra = roles.filter((role) => !FACTIONS.includes(role.faction as (typeof FACTIONS)[number]));
  const houseRules = rules.length ? rules : HOUSE_RULES;
  const exitCards =
    scenario.exitCards.length > 0
      ? scenario.exitCards
      : EXIT_CARDS.map(([key, name, nameEn, description, descriptionEn]) => ({ key, name, nameEn, description, descriptionEn }));
  const notes = pick(scenario.description, scenario.descriptionEn).trim();

  return (
    <div className="flex flex-1 flex-col gap-5">
      <PageHeader
        title={displayScenarioName(scenario, event.slug, lang, event)}
        sub={`${pick(event.title, event.titleEn)} · ${n(playerCount)} ${t("playersWord")}`}
        backHref={`/events/${event.slug}`}
        action={<CopyLinkIcon path={`/events/${event.slug}/briefing`} label={t("copyLink")} />}
      />

      {notes ? <p className="whitespace-pre-wrap px-1 text-[15px] leading-7 text-muted">{notes}</p> : null}

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "roles", label: t("characters") },
          { value: "rules", label: t("rules") },
          { value: "cards", label: t("exitCards") },
        ]}
      />

      {tab === "roles" ? (
        <div className="space-y-5">
          {grouped.map((group) => {
            const faction = asFaction(group.faction);
            return (
              <section key={group.faction} className="space-y-2">
                <div className="flex items-center gap-2 px-1">
                  {faction ? <FactionPill faction={faction} /> : null}
                  <span className="text-sm text-muted">
                    {n(group.roles.reduce((sum, role) => sum + role.quantity, 0))} {t("playersWord")}
                  </span>
                </div>
                {group.roles.map((role) => (
                  <InfoCard key={role.key} title={pick(role.name, role.nameEn)} body={pick(role.description, role.descriptionEn)} count={role.quantity} />
                ))}
              </section>
            );
          })}
          {extra.map((role) => (
            <InfoCard key={role.key} title={pick(role.name, role.nameEn)} body={pick(role.description, role.descriptionEn)} count={role.quantity} />
          ))}
        </div>
      ) : null}

      {tab === "rules" ? (
        <div className="space-y-2">
          {houseRules.map((rule) => (
            <InfoCard key={`${rule.titleEn}-${rule.title}`} title={pick(rule.title, rule.titleEn)} body={pick(rule.body, rule.bodyEn)} />
          ))}
        </div>
      ) : null}

      {tab === "cards" ? (
        <div className="space-y-2">
          {exitCards.map((card) => (
            <InfoCard key={card.key} title={pick(card.name, card.nameEn)} body={pick(card.description, card.descriptionEn)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function InfoCard({ title, body, count }: { title: string; body: string; count?: number }) {
  const { n } = useLang();
  return (
    <Panel className="space-y-1.5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[17px] font-bold leading-snug">{title}</h3>
        {count && count > 1 ? <span className="shrink-0 rounded-full bg-raised px-2.5 py-0.5 text-sm font-bold">×{n(count)}</span> : null}
      </div>
      {body ? <p className="whitespace-pre-wrap text-[15px] leading-7 text-muted">{body}</p> : null}
    </Panel>
  );
}
