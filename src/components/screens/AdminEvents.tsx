"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/lang";
import { formatWhen } from "@/lib/i18n";
import { Button, EmptyState, Icon, Field, ListGroup, ListRow, Note, Panel, SectionTitle, Sheet, StatusPill, fieldClass } from "@/components/ui";
import { CopyLinkIcon } from "@/components/CopyLink";
import { createEventAction, deleteEventAction, setEventShowHintsAction } from "@/server/actions/events";
import { eventLane, eventStatusKey } from "@/lib/stats";

type AdminEvent = {
  id: string;
  slug: string;
  title: string;
  titleEn: string;
  status: string;
  date: string;
  showHints: boolean;
};

export function AdminEvents({ events }: { events: AdminEvent[] }) {
  const { t, pick, lang } = useLang();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AdminEvent | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const upcoming = events
    .filter((event) => eventLane(event.status) !== "past")
    .slice()
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const past = events
    .filter((event) => eventLane(event.status) === "past")
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  async function toggleHints(event: AdminEvent) {
    setBusy(event.id);
    await setEventShowHintsAction(event.id, !event.showHints);
    setBusy(null);
    router.refresh();
  }

  async function create(formData: FormData) {
    setError(null);
    formData.set("tzOffset", String(new Date().getTimezoneOffset()));
    const result = await createEventAction(formData);
    if (result?.error) {
      setError(t("eventNeedsTitleDate"));
      return;
    }
    if (result?.slug) router.push(`/events/${result.slug}`);
  }

  async function remove(event: AdminEvent) {
    setBusy(event.id);
    await deleteEventAction(event.id);
    setBusy(null);
    setRemoving(null);
    router.refresh();
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <Button size="lg" onClick={() => setCreating(true)}>
        <Icon name="plus" className="h-5 w-5" />
        {t("createNewEvent")}
      </Button>

      <section className="space-y-3">
        <SectionTitle>{t("upcoming")}</SectionTitle>
        {upcoming.length === 0 ? <EmptyState icon="calendar">{t("noUpcomingEvents")}</EmptyState> : null}
        {upcoming.map((event) => (
          <Panel key={event.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-lg font-bold leading-snug">{pick(event.title, event.titleEn)}</h3>
                <p className="text-sm text-muted">{formatWhen(event.date, lang)}</p>
              </div>
              <CopyLinkIcon path={`/events/${event.slug}`} label={t("shareLink")} />
            </div>
            <StatusPill>{t(eventStatusKey(event.status))}</StatusPill>
            <Button href={`/events/${event.slug}`}>{t("openEvent")}</Button>
            <button
              type="button"
              role="switch"
              aria-checked={event.showHints}
              disabled={busy === event.id}
              onClick={() => void toggleHints(event)}
              className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-line px-4 text-start"
            >
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold">{t("showHints")}</span>
                <span className="block text-sm text-muted">{t("showHintsSub")}</span>
              </span>
              <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${event.showHints ? "bg-accent" : "bg-line"}`}>
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${
                    event.showHints ? "start-6" : "start-1"
                  }`}
                />
              </span>
            </button>
            <Button variant="quiet" size="sm" className="text-danger" onClick={() => setRemoving(event)}>
              {t("removeEvent")}
            </Button>
          </Panel>
        ))}
      </section>

      <section className="space-y-3">
        <SectionTitle>{t("pastEvents")}</SectionTitle>
        {past.length === 0 ? <EmptyState icon="history">{t("noPastNights")}</EmptyState> : null}
        {past.length ? (
          <ListGroup>
            {past.map((event) => (
              <div key={event.id} className="flex items-center">
                <ListRow href={`/events/${event.slug}`} label={pick(event.title, event.titleEn)} hint={formatWhen(event.date, lang)} />
                <button
                  type="button"
                  onClick={() => setRemoving(event)}
                  aria-label={t("removeFromHistory")}
                  className="flex h-12 w-12 shrink-0 items-center justify-center text-muted active:bg-raised"
                >
                  <Icon name="trash" className="h-5 w-5" />
                </button>
              </div>
            ))}
          </ListGroup>
        ) : null}
      </section>

      <Sheet open={creating} onClose={() => setCreating(false)} title={t("createNewEvent")}>
        <form action={create} className="space-y-3 pb-4">
          <Field label={t("eventTitle")}>
            <input name="title" required className={fieldClass} />
          </Field>
          <Field label={t("location")}>
            <input name="location" className={fieldClass} />
          </Field>
          <Field label={t("date")}>
            <input name="date" type="datetime-local" required className={fieldClass} />
          </Field>
          <label className="flex min-h-12 items-start gap-3 text-[15px]">
            <input type="checkbox" name="showHints" defaultChecked className="mt-1 h-5 w-5 accent-[var(--accent)]" />
            <span>
              <span className="block font-semibold">{t("showHints")}</span>
              <span className="block text-sm text-muted">{t("showHintsSub")}</span>
            </span>
          </label>
          {error ? <Note tone="danger">{error}</Note> : null}
          <Button type="submit" size="lg">
            {t("createNewEvent")}
          </Button>
        </form>
      </Sheet>

      <Sheet open={Boolean(removing)} onClose={() => setRemoving(null)} title={t("removeEvent")}>
        <p className="mb-4 px-1 text-[15px] leading-7">{t("removeEventWarn")}</p>
        <div className="space-y-2 pb-3">
          <Button variant="danger" size="lg" disabled={busy === removing?.id} onClick={() => removing && void remove(removing)}>
            {t("yesRemoveEvent")}
          </Button>
          <Button variant="quiet" onClick={() => setRemoving(null)}>
            {t("cancel")}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
