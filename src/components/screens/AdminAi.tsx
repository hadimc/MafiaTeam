"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/lang";
import type { Msg } from "@/lib/i18n";
import { Button, Field, Note, Panel, PasswordField, fieldClass } from "@/components/ui";
import {
  saveAiSettingsAction,
  testAiSettingsAction,
  testSttSettingsAction,
  testTtsSettingsAction,
  type AiSettingsResult,
  type AiTestResult,
} from "@/server/actions/ai";

type Channel = { baseUrl: string; model: string; hasKey: boolean };
type Settings = { text: Channel; stt: Channel; tts: Channel };

const saveErrorKey: Record<Exclude<AiSettingsResult, { ok: true }>["error"], Msg> = {
  url: "aiBadUrl",
  model: "aiNeedModel",
  sttUrl: "aiBadSttUrl",
  sttModel: "aiNeedSttModel",
  ttsUrl: "aiBadTtsUrl",
  ttsModel: "aiNeedTtsModel",
};

function ChannelFields({
  prefix,
  settings,
  urlPlaceholder,
  modelPlaceholder,
}: {
  prefix: "" | "stt" | "tts";
  settings: Channel;
  urlPlaceholder: string;
  modelPlaceholder: string;
}) {
  const { t } = useLang();
  const urlName = prefix ? `${prefix}BaseUrl` : "baseUrl";
  const modelName = prefix ? `${prefix}Model` : "model";
  const keyName = prefix ? `${prefix}ApiKey` : "apiKey";
  const clearName = prefix ? `clear${prefix[0]!.toUpperCase()}${prefix.slice(1)}Key` : "clearKey";

  return (
    <Panel className="space-y-3">
      <Field label={t("aiBaseUrl")}>
        <input
          name={urlName}
          type="url"
          dir="ltr"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={urlPlaceholder}
          defaultValue={settings.baseUrl}
          className={fieldClass}
        />
      </Field>
      <Field label={t("aiModel")}>
        <input
          name={modelName}
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          placeholder={modelPlaceholder}
          defaultValue={settings.model}
          className={fieldClass}
        />
      </Field>
      <Field label={t("aiApiKey")}>
        <PasswordField name={keyName} autoComplete="off" placeholder={settings.hasKey ? "••••••••••••" : "sk-…"} />
      </Field>
      <p className="text-sm text-muted">{settings.hasKey ? t("aiKeySaved") : t("aiKeyNone")}</p>
      {settings.hasKey ? (
        <label className="flex min-h-11 items-center gap-3 text-[15px]">
          <input type="checkbox" name={clearName} className="h-5 w-5 accent-danger" />
          {t("aiRemoveKey")}
        </label>
      ) : null}
    </Panel>
  );
}

export function AdminAi({ settings }: { settings: Settings }) {
  const { t, n } = useLang();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [saving, startSave] = useTransition();
  const [testing, startTest] = useTransition();
  const [saved, setSaved] = useState<AiSettingsResult | null>(null);
  const [test, setTest] = useState<AiTestResult | null>(null);
  const [testKind, setTestKind] = useState<"text" | "stt" | "tts" | null>(null);

  function runTest(kind: "text" | "stt" | "tts") {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    setSaved(null);
    setTestKind(kind);
    startTest(async () => {
      const action = kind === "stt" ? testSttSettingsAction : kind === "tts" ? testTtsSettingsAction : testAiSettingsAction;
      setTest(await action(data));
    });
  }

  return (
    <form
      ref={formRef}
      key={`${settings.text.baseUrl}|${settings.text.model}|${settings.stt.baseUrl}|${settings.tts.baseUrl}|${settings.text.hasKey}|${settings.stt.hasKey}|${settings.tts.hasKey}`}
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

      <h2 className="px-1 text-[17px] font-semibold">{t("aiTextTitle")}</h2>
      <ChannelFields prefix="" settings={settings.text} urlPlaceholder="https://api.corvic.ai/openai/v1" modelPlaceholder="corvic/rook" />
      <div className="space-y-1.5 px-1 text-sm leading-6 text-muted">
        <p>{t("aiRequestHint")}</p>
        <code dir="ltr" className="block break-all rounded-xl bg-bg-elev px-3 py-2 text-start text-xs">
          POST {settings.text.baseUrl || "{base URL}"}/chat/completions
        </code>
        <p>{t("aiOffHint")}</p>
      </div>
      <Button variant="secondary" disabled={testing} onClick={() => runTest("text")}>
        {testing && testKind === "text" ? t("aiTesting") : t("aiTest")}
      </Button>

      <h2 className="px-1 text-[17px] font-semibold">{t("aiSttTitle")}</h2>
      <p className="px-1 text-sm text-muted">{t("aiSttHint")}</p>
      <ChannelFields prefix="stt" settings={settings.stt} urlPlaceholder="https://api.corvic.ai/openai/v1" modelPlaceholder="gpt-transcribe" />
      <Button variant="secondary" disabled={testing} onClick={() => runTest("stt")}>
        {testing && testKind === "stt" ? t("aiTesting") : t("aiTestStt")}
      </Button>

      <h2 className="px-1 text-[17px] font-semibold">{t("aiTtsTitle")}</h2>
      <p className="px-1 text-sm text-muted">{t("aiTtsHint")}</p>
      <ChannelFields prefix="tts" settings={settings.tts} urlPlaceholder="https://api.corvic.ai/openai/v1" modelPlaceholder="gpt-live-1.2" />
      <Button variant="secondary" disabled={testing} onClick={() => runTest("tts")}>
        {testing && testKind === "tts" ? t("aiTesting") : t("aiTestTts")}
      </Button>

      {saved && "error" in saved ? <Note tone="danger">{t(saveErrorKey[saved.error])}</Note> : null}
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
    </form>
  );
}
