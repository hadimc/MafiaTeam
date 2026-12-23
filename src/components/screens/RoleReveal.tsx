"use client";

import { useState } from "react";
import { useLang } from "@/lib/lang";
import { Button, FactionPill, Icon } from "@/components/ui";
import { CATALOG_BY_KEY, roleImage } from "@/lib/catalog";
import { revealMyRoleAction } from "@/server/actions/games";

const faces = {
  citizen: "from-[#123a2a] to-[#07140e]",
  mafia: "from-[#4a1220] to-[#14060a]",
  independent: "from-[#2a1848] to-[#0c0818]",
} as const;

export function RoleReveal({
  gameId,
  roleKey,
  roleName,
  roleNameEn,
  faction,
  description,
  descriptionEn,
  backHref = "/dashboard",
  onClose,
}: {
  gameId: string;
  roleKey: string;
  roleName: string;
  roleNameEn: string;
  faction: "citizen" | "mafia" | "independent";
  description: string;
  descriptionEn: string;
  backHref?: string;
  onClose?: () => void;
}) {
  const { t, fa } = useLang();
  const [shown, setShown] = useState(false);
  const [seen, setSeen] = useState(false);
  const catalog = CATALOG_BY_KEY[roleKey];
  const about = fa ? description || catalog?.description || "" : descriptionEn || description || catalog?.descriptionEn || "";

  function toggle() {
    if (!shown && !seen) {
      setSeen(true);
      void revealMyRoleAction(gameId);
    }
    setShown((open) => !open);
  }

  return (
    <div className="safe-screen fixed inset-0 z-50 flex flex-col bg-bg px-5 pb-6">
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3">
        <p className="text-lg font-bold">{t("yourRole")}</p>
        {onClose ? (
          <Button onClick={onClose} variant="secondary" size="sm" className="w-auto px-4">
            {t("close")}
          </Button>
        ) : (
          <Button href={backHref} variant="secondary" size="sm" className="w-auto px-4">
            {t("close")}
          </Button>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5">
        <div className="w-full" style={{ perspective: "1400px" }}>
          <button
            type="button"
            onClick={toggle}
            className={`card-3d relative mx-auto block h-[min(60dvh,460px)] w-full max-w-[300px] select-none ${
              shown ? "flipped" : ""
            }`}
            aria-label={shown ? t("hideRole") : t("tapToReveal")}
          >
            <div
              aria-hidden={shown}
              className="card-face playing-card card-pattern absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-[22px] text-accent"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-accent/40 bg-black/25 text-3xl font-bold">
                ?
              </div>
              <p className="px-8 text-center text-[15px] leading-7 text-ink/80">{t("roleReadyHint")}</p>
            </div>
            <div
              aria-hidden={!shown}
              className={`card-face card-back playing-card absolute inset-0 flex flex-col overflow-hidden rounded-[22px] bg-linear-to-b ${faces[faction]} text-white`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={roleImage(roleKey)} alt="" draggable={false} className="h-[44%] w-full object-cover object-top" />
              <div className="flex flex-1 flex-col items-center justify-center gap-3 px-5 py-4 text-center">
                <FactionPill faction={faction} />
                <p className="text-3xl font-bold leading-tight">{fa ? roleName : roleNameEn}</p>
                <p className="text-sm leading-6 text-white/85">{about}</p>
              </div>
            </div>
          </button>
        </div>

        <Button size="lg" variant={shown ? "secondary" : "primary"} onClick={toggle} className="max-w-[300px]">
          <Icon name={shown ? "eyeOff" : "eye"} className="h-5 w-5" />
          {shown ? t("hideRole") : t("tapToReveal")}
        </Button>
      </div>
    </div>
  );
}
