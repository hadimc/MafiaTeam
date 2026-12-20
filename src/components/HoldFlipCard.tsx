"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { useLang } from "@/lib/lang";
import { randomBlueGreen } from "@/engine";

export function FlipCard({
  face,
  faceClassName = "bg-linear-to-b from-[#1b2a44] to-[#0b1220] text-white",
  hint,
  onFlipped,
  className = "h-[min(64dvh,480px)] w-full max-w-[300px]",
}: {
  face: React.ReactNode;
  faceClassName?: string;
  hint: string;
  onFlipped?: () => void;
  className?: string;
}) {
  const [flipped, setFlipped] = useState(false);
  const [seen, setSeen] = useState(false);

  return (
    <div className="w-full" style={{ perspective: "1400px" }}>
      <button
        type="button"
        onClick={() => {
          setFlipped((open) => !open);
          if (!seen) {
            setSeen(true);
            onFlipped?.();
          }
        }}
        className={`card-3d relative mx-auto block select-none ${className} ${flipped ? "flipped" : ""}`}
        aria-label={hint}
      >
        <div className="card-face playing-card card-pattern absolute inset-0 flex flex-col items-center justify-center rounded-[22px] text-accent">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-accent/40 bg-black/25 text-2xl font-bold">
            ?
          </div>
          <p className="px-8 text-center text-lg font-semibold">{hint}</p>
        </div>
        <div className={`card-face card-back playing-card absolute inset-0 overflow-hidden rounded-[22px] ${faceClassName}`}>
          {face}
        </div>
      </button>
    </div>
  );
}

export function CardShowShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useLang();
  return (
    <div className="safe-screen fixed inset-0 z-50 flex flex-col bg-bg px-5 pb-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-lg font-bold">{title}</p>
        <Button onClick={onClose} variant="secondary" size="sm" className="w-auto px-4">
          {t("close")}
        </Button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-5">{children}</div>
    </div>
  );
}

export function LotteryShow({
  onClose,
  onReveal,
}: {
  onClose: () => void;
  onReveal: (color: "blue" | "green") => void;
}) {
  const { t, pick } = useLang();
  const [color] = useState<"blue" | "green">(() => randomBlueGreen());
  const face =
    color === "green"
      ? { className: "bg-linear-to-b from-[#1c5c38] to-[#07140e] text-white", label: pick("سبز", "Green") }
      : { className: "bg-linear-to-b from-[#1a4a8a] to-[#071018] text-white", label: pick("آبی", "Blue") };

  return (
    <CardShowShell title={t("lottery")} onClose={onClose}>
      <FlipCard
        hint={t("tapToFlip")}
        faceClassName={face.className}
        onFlipped={() => onReveal(color)}
        face={
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <p className="text-5xl font-bold">{face.label}</p>
          </div>
        }
      />
      <p className="max-w-[300px] text-center text-[15px] text-muted">{t("tapAgainToHide")}</p>
    </CardShowShell>
  );
}

export function ExitCardShow({
  card,
  onClose,
  onDrawn,
  exitingPlayer,
}: {
  card: { id: string; key: string; name: string; nameEn: string; description: string; descriptionEn: string };
  onClose: () => void;
  onDrawn: () => void;
  exitingPlayer?: { name: string; role: string } | null;
}) {
  const { t, fa } = useLang();
  const reveal = card.key === "reveal" && exitingPlayer;
  return (
    <CardShowShell title={t("exitCard")} onClose={onClose}>
      <FlipCard
        hint={t("tapToFlip")}
        faceClassName="bg-linear-to-b from-[#2a1848] to-[#0c0818] text-white"
        onFlipped={onDrawn}
        face={
          <div className="flex h-full flex-col items-center justify-center gap-5 px-6 py-8 text-center">
            <p className="text-3xl font-bold leading-snug">{fa ? card.name : card.nameEn}</p>
            <p className="text-[15px] leading-7 text-white/85">{fa ? card.description : card.descriptionEn}</p>
            {reveal ? (
              <p className="text-lg font-semibold leading-7">
                {exitingPlayer.name}
                <span className="mt-1 block text-2xl">{exitingPlayer.role}</span>
              </p>
            ) : null}
          </div>
        }
      />
      <p className="max-w-[300px] text-center text-[15px] text-muted">{t("exitCardLeavesDeck")}</p>
    </CardShowShell>
  );
}
