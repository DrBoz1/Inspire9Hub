"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { NoticeItem, TypeIcon } from "@/components/notice-item";
import {
  MESSAGE_MAX,
  NOTICEBOARD_LIMIT,
  TITLE_MAX,
  announcementState,
  dateKeyLabel,
  endDateKey,
  endLabel,
  endPresets,
  needsEndDate,
  postedLabel,
  validateAnnouncement,
  type Announcement,
  type AnnouncementErrors,
  type AnnouncementField,
} from "@/lib/admin-announcements";
import { ANNOUNCEMENT_TYPES } from "@/lib/announcement-types";
import type { AnnouncementResult, AnnouncementSaveResult } from "./actions";

export type AnnouncementActions = {
  save: (data: FormData) => Promise<AnnouncementSaveResult>;
  archive: (id: string) => Promise<AnnouncementResult>;
  again: (id: string) => Promise<AnnouncementResult>;
  remove: (id: string) => Promise<{ error?: string }>;
};
/** Where the opened one is: first of its kind, lower down, or out of members' sight. */
export type Place = "top" | "board" | "off";
type Shared = { now: Date; today: string; actions: AnnouncementActions; onSaved: (saved: Announcement) => void; onRemoved: (id: string) => void };

const OFFLINE = "Couldn’t reach the server. Check your connection and try again.";

/** Writes a new announcement, or opens one to change it, take it down or put it back. */
export function NoticePanel({ opened, place, onClose, returnTo, ...shared }: Shared & { opened: Announcement | "new" | null; place: Place; onClose: () => void; returnTo: () => void }) {
  const [asking, setAsking] = useState(false);
  const unsaved = useRef(false);
  // Kept while the panel slides away, so it doesn't empty out on the way. Each opening starts afresh.
  const [last, setLast] = useState<{ what: Announcement | "new"; place: Place; visit: number } | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (wasOpen !== (opened !== null)) {
    setWasOpen(opened !== null);
    if (opened) {
      setAsking(false);
      setLast({ what: opened, place, visit: (last?.visit ?? 0) + 1 });
    }
  }

  return (
    <Sheet open={opened !== null} onOpenChange={(next) => { if (!next) { if (unsaved.current) setAsking(true); else onClose(); } }}>
      <SheetContent
        className="hub-dialog admin-member-sheet admin-booking-sheet admin-notice-sheet"
        onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
        onCloseAutoFocus={(e) => { e.preventDefault(); returnTo(); }}
      >
        {last && <Editor key={last.visit} notice={last.what === "new" ? null : last.what} place={last.place} asking={asking} onKeep={() => setAsking(false)} onUnsaved={(is) => { unsaved.current = is; }} onClose={onClose} {...shared} />}
      </SheetContent>
    </Sheet>
  );
}

/** What each kind usually says: a title, and what the message should cover. */
const EXAMPLES: Record<string, [title: string, message: string]> = {
  general: ["New coffee in the kitchen", "What’s changed, and who to ask."],
  event: ["Friday drinks on the terrace", "When, where, and whether to bring anything."],
  maintenance: ["Lift out on Thursday morning", "What’s affected, from when to when, and what to do instead."],
  alert: ["Please keep the front door shut", "What’s happened, and what you need people to do."],
  hours: ["Closed on Monday", "Which days change, and who can still get in."],
  reminder: ["The fridge gets cleared on Friday", "What to do, and by when."],
};

type Busy = "save" | "archive" | "again" | "delete";

function Editor({ notice, place, asking, now, today, actions, onKeep, onUnsaved, onClose, onSaved, onRemoved }: Shared & { notice: Announcement | null; place: Place; asking: boolean; onKeep: () => void; onUnsaved: (is: boolean) => void; onClose: () => void }) {
  const id = useId();
  const [start] = useState<Record<AnnouncementField, string>>({
    type: notice?.type ?? "general",
    title: notice?.title ?? "",
    message: notice?.message ?? "",
    endsOn: notice?.expiresAt ? endDateKey(notice.expiresAt) : "",
  });
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<AnnouncementErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [deleting, setDeleting] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const question = useRef<HTMLHeadingElement>(null);

  const state = notice ? announcementState(notice, now) : null;
  const showing = place !== "off";
  const changed = (Object.keys(start) as AnnouncementField[]).some((field) => values[field] !== start[field]);
  const [titleHint, messageHint] = EXAMPLES[values.type] ?? EXAMPLES.general;
  const title = values.title.trim();
  const message = values.message.trim();

  useEffect(() => { onUnsaved(changed); return () => onUnsaved(false); }, [changed, onUnsaved]);
  useEffect(() => { if (asking || deleting) question.current?.focus(); }, [asking, deleting]);

  const set = (field: AnnouncementField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };
  const showErrors = (next: AnnouncementErrors) => {
    setErrors(next);
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  };

  async function run(what: Busy, work: () => Promise<AnnouncementSaveResult>, done: [title: string, description?: string]) {
    setBusy(what);
    setError(null);
    try {
      const result = await work();
      if (result.fieldErrors) showErrors(result.fieldErrors);
      if (result.error) return setError(result.error);
      if (result.saved) onSaved(result.saved);
      else if (notice) onRemoved(notice.id);
      toast.success(done[0], { description: done[1] });
      onClose();
    } catch {
      setError(OFFLINE);
    } finally {
      setBusy(null);
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    // The same rules the server applies, so mistakes show before the round trip.
    const checked = validateAnnouncement(values, today);
    if ("errors" in checked) return showErrors(checked.errors);
    const data = new FormData();
    if (notice) data.set("id", notice.id);
    for (const [field, value] of Object.entries(values)) data.set(field, value);
    run("save", () => actions.save(data), notice
      ? ["Changes saved", showing ? "Members see them now." : undefined]
      : ["It’s on the noticeboard", values.endsOn ? `Until ${dateKeyLabel(values.endsOn)}.` : "Until you take it down."]);
  }

  const spinner = <Loader2 size={15} className="hub-spin" aria-hidden />;
  const field = (name: AnnouncementField) => ({ id: `${id}-${name}`, "aria-invalid": errors[name] ? true : undefined, "aria-describedby": `${id}-${name}-note` });
  const noteFor = (name: AnnouncementField, text: string, warn = false) => (
    <p id={`${id}-${name}-note`} data-problem={errors[name] ? true : undefined} data-warn={(warn && !errors[name]) || undefined} aria-live="polite">{errors[name] ?? text}</p>
  );
  const counter = (value: string, max: number) => <small data-near={value.length > max * 0.9 || undefined} aria-hidden>{value.length}/{max}</small>;

  return (
    <form ref={form} className="admin-room-panel" onSubmit={save} noValidate>
      <div className="admin-room-panel-body">
        <header>
          <SheetTitle>{notice ? "Edit announcement" : "New announcement"}</SheetTitle>
          <SheetDescription>
            {!notice ? "Members see it as soon as you post it."
              : showing ? `On the noticeboard. ${postedLabel(notice, now)}.`
              : state === "live" ? `Live, but there are ${NOTICEBOARD_LIMIT} ahead of it, so members can’t see it.`
              : state === "ended" ? `${endLabel(notice, now)}, so members can’t see it.`
              : `Archived. ${postedLabel(notice, now)}.`}
          </SheetDescription>
        </header>

        {/* How it looks to members. Everything in it is in the fields below, so it isn't read out twice. */}
        <div className="admin-notice-preview" aria-hidden>
          <NoticeItem type={values.type} title={title || titleHint} message={message || messageHint} createdAt={notice?.createdAt ?? now.toISOString()} placeholder={{ title: !title, message: !message }} />
        </div>

        <fieldset disabled={busy !== null}>
          <legend>What kind?</legend>
          <div className="admin-notice-types">
            {ANNOUNCEMENT_TYPES.map((type) => (
              <label key={type.key} className="admin-typed" data-type={type.key}>
                <input type="radio" name="type" checked={values.type === type.key} onChange={() => set("type", type.key)} />
                <TypeIcon type={type.key} size={16} />
                <span>{type.label}</span>
              </label>
            ))}
          </div>
          {noteFor("type", values.type === "alert" ? "Goes across the top of every member’s overview." : "")}
        </fieldset>

        <section>
          <label htmlFor={`${id}-title`}>Title{counter(values.title, TITLE_MAX)}</label>
          <input {...field("title")} className="admin-text-input" value={values.title} onChange={(e) => set("title", e.target.value)} maxLength={TITLE_MAX} placeholder={titleHint} autoComplete="off" disabled={busy !== null} />
          {noteFor("title", "")}
          <label htmlFor={`${id}-message`}>Message{counter(values.message, MESSAGE_MAX)}</label>
          <textarea {...field("message")} className="admin-text-input" rows={5} value={values.message} onChange={(e) => set("message", e.target.value)} maxLength={MESSAGE_MAX} placeholder={messageHint} disabled={busy !== null} />
          {noteFor("message", "")}
        </section>

        <fieldset disabled={busy !== null}>
          <legend>Take it down</legend>
          <div className="admin-notice-ends">
            {endPresets(today).map((preset) => (
              <button key={preset.label} type="button" aria-pressed={values.endsOn === preset.value} onClick={() => set("endsOn", preset.value)}>{preset.label}</button>
            ))}
            <label>
              <span className="sr-only">On a day you pick</span>
              <input {...field("endsOn")} type="date" className="admin-text-input admin-date-input" min={today} value={values.endsOn} onChange={(e) => set("endsOn", e.target.value)} />
            </label>
          </div>
          {values.endsOn ? noteFor("endsOn", `Comes down at 11:59 pm on ${dateKeyLabel(values.endsOn)}, Melbourne time.`)
            : needsEndDate(values.type) ? noteFor("endsOn", "This stays up until you take it down. Pick the day it stops mattering.", true)
            : noteFor("endsOn", "Stays up until you take it down.")}
        </fieldset>
      </div>

      <footer className="admin-booking-foot">
        {asking ? (
          <>
            <h3 ref={question} tabIndex={-1}>Leave without {notice ? "saving" : "posting"}?</h3>
            <p>What you’ve written will be lost.</p>
          </>
        ) : deleting ? (
          <>
            <h3 ref={question} tabIndex={-1}>Delete this for good?</h3>
            <p>“{notice?.title}” will be gone, and it can’t be restored.</p>
          </>
        ) : notice && !changed && (
          <p>{showing ? "Take it down and it’s kept here, so you can put it back." : `Post it again and it goes to the top, dated today${state === "ended" ? ", with no end date" : ""}.`}</p>
        )}
        {error && <p className="hub-inline-error" role="alert">{error}</p>}
        <div className="admin-booking-buttons">
          {asking ? (
            <>
              <button type="button" className="hub-button hub-button-outline" onClick={onClose}>Leave</button>
              <button type="button" className="hub-button hub-button-primary" onClick={onKeep}>Keep writing</button>
            </>
          ) : deleting && notice ? (
            <>
              <button type="button" className="hub-button hub-button-outline" onClick={() => setDeleting(false)} disabled={busy !== null}>Keep it</button>
              <button type="button" className="hub-button hub-button-primary" onClick={() => run("delete", () => actions.remove(notice.id), ["Announcement deleted"])} disabled={busy !== null}>{busy === "delete" ? <>{spinner}Deleting…</> : "Delete for good"}</button>
            </>
          ) : notice && !changed ? (
            <>
              {state === "archived"
                ? <button type="button" className="hub-button hub-button-outline" onClick={() => setDeleting(true)} disabled={busy !== null}>Delete</button>
                : <button type="button" className="hub-button hub-button-outline" onClick={() => run("archive", () => actions.archive(notice.id), [showing ? "It’s off the noticeboard" : "Announcement archived"])} disabled={busy !== null}>{busy === "archive" ? <>{spinner}Archiving…</> : showing ? "Take it down" : "Archive"}</button>}
              {place !== "top" && (
                <button type="button" className="hub-button hub-button-primary" onClick={() => run("again", () => actions.again(notice.id), ["It’s at the top of the noticeboard", state === "ended" ? "Its end date had passed, so it stays up until you take it down." : undefined])} disabled={busy !== null}>{busy === "again" ? <>{spinner}Posting…</> : showing ? "Move to the top" : "Post again"}</button>
              )}
            </>
          ) : (
            <button type="submit" className="hub-button hub-button-primary" disabled={busy !== null}>{busy === "save" ? <>{spinner}{notice ? "Saving…" : "Posting…"}</> : notice ? "Save changes" : "Post announcement"}</button>
          )}
        </div>
      </footer>
    </form>
  );
}
