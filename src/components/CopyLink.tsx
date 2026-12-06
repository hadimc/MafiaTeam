"use client";

import { useState } from "react";
import { useLang } from "@/lib/lang";
import { Button, Icon } from "@/components/ui";

export function CopyLink({ url, label }: { url: string; label?: string }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);

  return (
    <div className="space-y-2">
      <p className="text-[15px] font-medium">{label ?? t("linkReady")}</p>
      <p dir="ltr" className="break-all rounded-2xl bg-bg-elev px-3 py-2 text-sm text-muted">
        {url}
      </p>
      <Button
        variant="secondary"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
        }}
      >
        <Icon name={copied ? "check" : "copy"} className="h-5 w-5" />
        {copied ? t("copied") : t("copyLink")}
      </Button>
    </div>
  );
}

export function CopyLinkIcon({ path, label }: { path: string; label?: string }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(`${window.location.origin}${path}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      title={copied ? t("copied") : (label ?? t("copyLink"))}
      aria-label={copied ? t("copied") : (label ?? t("copyLink"))}
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-accent active:bg-raised"
    >
      <Icon name={copied ? "check" : "copy"} className="h-5 w-5" />
    </button>
  );
}

export function ShareJoinLink({
  slug,
  path,
  label,
  hint,
}: {
  slug: string;
  path?: string;
  label?: string;
  hint?: string;
}) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const sharePath = path ?? `/events/${slug}`;

  async function copy() {
    await navigator.clipboard.writeText(`${window.location.origin}${sharePath}`);
    setCopied(true);
  }

  return (
    <div className="space-y-2">
      <p className="px-1 text-sm text-muted">{hint ?? t("shareLinkHint")}</p>
      <Button variant="secondary" onClick={() => void copy()}>
        <Icon name={copied ? "check" : "share"} className="h-5 w-5" />
        {copied ? t("copied") : (label ?? t("shareLink"))}
      </Button>
    </div>
  );
}
