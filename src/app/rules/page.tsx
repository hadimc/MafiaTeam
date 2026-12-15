import { cookies } from "next/headers";
import { requireActiveGroup } from "@/lib/auth";
import { listRules } from "@/lib/queries";
import { LANG_COOKIE, readLangCookie, t } from "@/lib/i18n";
import { PageHeader, Panel } from "@/components/ui";

export default async function Page() {
  const { groupId } = await requireActiveGroup();
  const [rules, store] = await Promise.all([listRules(groupId), cookies()]);
  const lang = readLangCookie(store.get(LANG_COOKIE)?.value);
  const fa = lang === "fa";
  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader title={t("houseRules", lang)} sub={t("houseRulesSub", lang)} backHref="/profile" />
      {rules.map((rule) => (
        <Panel key={rule.id} className="space-y-1.5">
          <h2 className="text-[17px] font-bold">{fa ? rule.title || rule.titleEn : rule.titleEn || rule.title}</h2>
          <p className="whitespace-pre-wrap text-[15px] leading-7 text-muted">
            {fa ? rule.body || rule.bodyEn : rule.bodyEn || rule.body}
          </p>
        </Panel>
      ))}
    </div>
  );
}
