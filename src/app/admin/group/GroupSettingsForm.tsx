"use client";

import { useActionState, useState } from "react";
import { useLang } from "@/lib/lang";
import { Button, Field, Note, Panel, fieldClass } from "@/components/ui";
import { GroupIcon } from "@/components/GroupIcon";
import { updateGroupAction } from "@/server/actions/groups";

export function GroupSettingsForm({
  group,
}: {
  group: {
    id: string;
    name: string;
    nameEn: string;
    iconPath: string | null;
  };
}) {
  const { t } = useLang();
  const [state, action, pending] = useActionState(updateGroupAction, null);
  const [preview, setPreview] = useState<string | null>(null);

  return (
    <form action={action} encType="multipart/form-data" className="space-y-4">
      <Panel className="space-y-4">
        <div className="flex items-center gap-4">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt=""
              className="h-16 w-16 rounded-2xl object-cover"
            />
          ) : (
            <GroupIcon
              groupId={group.id}
              iconPath={group.iconPath}
              name={group.nameEn || group.name}
              size={64}
              className="rounded-2xl"
            />
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <Field label={t("groupIcon")}>
              <input
                name="icon"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="block w-full text-sm text-muted file:mr-3 file:rounded-xl file:border-0 file:bg-accent file:px-3 file:py-2 file:text-sm file:font-semibold file:text-accent-ink"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) {
                    setPreview(null);
                    return;
                  }
                  setPreview(URL.createObjectURL(file));
                }}
              />
            </Field>
            <p className="text-xs text-muted">{t("groupIconHint")}</p>
          </div>
        </div>
        {group.iconPath ? (
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" name="clearIcon" className="h-5 w-5 accent-[var(--accent)]" />
            {t("removeGroupIcon")}
          </label>
        ) : null}
        <Field label={t("langFarsi")}>
          <input name="name" defaultValue={group.name} required className={fieldClass} />
        </Field>
        <Field label={t("langEnglish")}>
          <input name="nameEn" dir="ltr" defaultValue={group.nameEn} className={fieldClass} />
        </Field>
        {state?.error === "icon_type" ? <Note tone="danger">{t("groupIconType")}</Note> : null}
        {state?.error === "icon_size" ? <Note tone="danger">{t("groupIconSize")}</Note> : null}
        {state?.error === "missing" ? <Note tone="danger">{t("signupMissing")}</Note> : null}
        {state?.ok ? <Note tone="ok">{t("saved")}</Note> : null}
        <Button type="submit" size="lg" disabled={pending}>
          {t("save")}
        </Button>
      </Panel>
    </form>
  );
}
