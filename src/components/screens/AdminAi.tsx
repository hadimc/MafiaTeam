"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/lang";
import { Button, Field, Note, Panel, PasswordField, fieldClass } from "@/components/ui";
import {
  saveAiSettingsAction,
  testAiSettingsAction,
  type AiSettingsResult,
  type AiTestResult,
} from "@/server/actions/ai";

type Settings = { baseUrl: string; model: string; hasKey: boolean };

export function AdminAi({ settings }: { settings: Settings }) {
  const { t, n } = useLang();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [saving, startSave] = useTransition();
  const [testing, startTest] = useTransition();
  const [saved, setSaved] = useState<AiSettingsResult | null>(null);
  const [test, setTest] = useState<AiTestResult | null>(null);

  return (
    <form
      ref={formRef}
      key={`${settings.baseUrl}|${settings.model}|${settings.hasKey}`}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setTest(null);
        startSave(async () => {
          const result = await saveAiSettingsAction(data);
          setSaved(result);
          if ("ok" in result) router.refresh();
        });
      }}
      className="flex flex-1 flex-col gap-4"
    >
      <p className="px-1 text-[15px] text-muted">{t("aiJudgeIntro")}</p>
      <Panel className="space-y-3">
        <Field label={t("aiBaseUrl")}>
          <input
            name="baseUrl"
            type="url"
            dir="ltr"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://api.openai.com/v1"
            defaultValue={settings.baseUrl}
            className={fieldClass}
          />
        </Field>
        <Field label={t("aiModel")}>
          <input
            name="model"
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            placeholder="gpt-4o-mini"
            defaultValue={settings.model}
            className={fieldClass}
          />
        </Field>
        <Field label={t("aiApiKey")}>
          <PasswordField name="apiKey" autoComplete="off" placeholder={settings.hasKey ? "••••••••••••" : "sk-…"} />
        </Field>
        <p className="text-sm text-muted">{settings.hasKey ? t("aiKeySaved") : t("aiKeyNone")}</p>
        {settings.hasKey ? (
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" name="clearKey" className="h-5 w-5 accent-danger" />
            {t("aiRemoveKey")}
          </label>
        ) : null}
      </Panel>
      <div className="space-y-1.5 px-1 text-sm leading-6 text-muted">
        <p>{t("aiRequestHint")}</p>
        <code dir="ltr" className="block break-all rounded-xl bg-bg-elev px-3 py-2 text-start text-xs">
          POST {settings.baseUrl || "{base URL}"}/chat/completions
        </code>
        <p>{t("aiOffHint")}</p>
      </div>

      {saved && "error" in saved ? <Note tone="danger">{t(saved.error === "url" ? "aiBadUrl" : "aiNeedModel")}</Note> : null}
      {saved && "ok" in saved && !test ? <Note tone="ok">{t("saved")}</Note> : null}
      {test && "ok" in test ? (
        <Note tone="ok" title={`${t("aiTestOk")} · ${n((test.ms / 1000).toFixed(1))}s`}>
          <span dir="auto" className="block text-start">
            {test.reply}
          </span>
        </Note>
      ) : null}
      {test && "error" in test ? (
        <Note tone="danger" title={t("aiTestFailed")}>
          <span dir="ltr" className="block break-words text-start">
            {test.error}
          </span>
        </Note>
      ) : null}

      <Button type="submit" size="lg" disabled={saving}>
        {t("save")}
      </Button>
      <Button
        variant="secondary"
        disabled={testing}
        onClick={() => {
          const form = formRef.current;
          if (!form) return;
          const data = new FormData(form);
          setSaved(null);
          startTest(async () => setTest(await testAiSettingsAction(data)));
        }}
      >
        {testing ? t("aiTesting") : t("aiTest")}
      </Button>
    </form>
  );
}
