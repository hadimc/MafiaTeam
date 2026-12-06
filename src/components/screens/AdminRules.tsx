"use client";

import { useState } from "react";
import { useLang } from "@/lib/lang";
import { Button, Icon, Field, ListGroup, ListRow, Sheet, fieldClass } from "@/components/ui";
import { createRuleAction, deleteRuleAction, updateRuleAction } from "@/server/actions/rules";

type Rule = { id: string; title: string; titleEn: string; body: string; bodyEn: string };

export function AdminRules({ rules }: { rules: Rule[] }) {
  const { t, pick } = useLang();
  const [editing, setEditing] = useState<Rule | "new" | null>(null);
  const rule = editing && editing !== "new" ? editing : null;

  return (
    <div className="flex flex-1 flex-col gap-4">
      <Button onClick={() => setEditing("new")}>
        <Icon name="plus" className="h-5 w-5" />
        {t("newRule")}
      </Button>
      {rules.length ? (
        <ListGroup>
          {rules.map((row) => (
            <ListRow
              key={row.id}
              icon="book"
              label={pick(row.title, row.titleEn)}
              hint={pick(row.body, row.bodyEn)}
              onClick={() => setEditing(row)}
            />
          ))}
        </ListGroup>
      ) : null}

      <Sheet open={Boolean(editing)} onClose={() => setEditing(null)} title={rule ? t("editRule") : t("newRule")}>
        <form
          key={rule?.id ?? "new"}
          action={async (formData) => {
            if (rule) await updateRuleAction(rule.id, formData);
            else await createRuleAction(formData);
            setEditing(null);
          }}
          className="space-y-3 pb-4"
        >
          <Field label={`${t("ruleTitle")} · فارسی`}>
            <input name="title" required dir="rtl" defaultValue={rule?.title ?? ""} className={fieldClass} />
          </Field>
          <Field label={`${t("ruleBody")} · فارسی`}>
            <textarea name="body" required dir="rtl" rows={4} defaultValue={rule?.body ?? ""} className={`${fieldClass} h-auto py-3`} />
          </Field>
          <Field label={`${t("ruleTitle")} · English`}>
            <input name="titleEn" dir="ltr" defaultValue={rule?.titleEn ?? ""} className={fieldClass} />
          </Field>
          <Field label={`${t("ruleBody")} · English`}>
            <textarea name="bodyEn" dir="ltr" rows={4} defaultValue={rule?.bodyEn ?? ""} className={`${fieldClass} h-auto py-3`} />
          </Field>
          <Button type="submit" size="lg">
            {t("save")}
          </Button>
          {rule ? (
            <Button
              variant="danger"
              onClick={async () => {
                await deleteRuleAction(rule.id);
                setEditing(null);
              }}
            >
              {t("deleteRule")}
            </Button>
          ) : null}
        </form>
      </Sheet>
    </div>
  );
}
