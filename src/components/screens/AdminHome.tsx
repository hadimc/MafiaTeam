"use client";

import { useLang } from "@/lib/lang";
import { ListGroup, ListRow } from "@/components/ui";

export function AdminHome({
  users,
  events,
  scenarios,
  rules,
  aiModel,
}: {
  users: number;
  events: number;
  scenarios: number;
  rules: number;
  /** Null when the AI judge is off. */
  aiModel: string | null;
}) {
  const { t, n } = useLang();
  return (
    <div className="flex flex-1 flex-col gap-4">
      <p className="px-1 text-[15px] text-muted">{t("adminIntro")}</p>
      <ListGroup>
        <ListRow href="/admin/group" icon="flag" label={t("groupSettings")} hint={t("groupSettingsHint")} />
        <ListRow href="/admin/events" icon="calendar" label={t("events")} hint={`${n(events)} ${t("gamesWord")}`} />
        <ListRow href="/admin/users" icon="user" label={t("users")} hint={`${n(users)} ${t("accountsWord")}`} />
        <ListRow href="/admin/scenarios" icon="cards" label={t("scenarios")} hint={`${n(scenarios)} ${t("scenarios")}`} />
        <ListRow href="/admin/rules" icon="book" label={t("rules")} hint={`${n(rules)} ${t("rules")}`} />
        <ListRow
          href="/admin/ai"
          icon="star"
          label={t("aiNav")}
          hint={aiModel ? `${t("aiOn")} · ${aiModel}` : t("aiOff")}
        />
      </ListGroup>
    </div>
  );
}
