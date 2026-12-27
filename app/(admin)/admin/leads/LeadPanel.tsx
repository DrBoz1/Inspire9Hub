"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertCircle, ArrowRightLeft, CalendarClock, Check, CircleCheck, CircleX, Footprints, Inbox, Loader2, Mail, Phone, PhoneCall, Send, StickyNote } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { addDaysToKey, weekdayOfKey } from "@/features/booking-map/zoned-time";
import {
  HEARD_VIA,
  INTERESTS,
  LOST_REASONS,
  NOTE_KINDS,
  PIPELINE,
  SOURCES,
  STAGE_LABELS,
  dayLabel,
  isOpen,
  logMovesOn,
  nextStep,
  whenLabel,
  type Lead,
  type LeadNote,
  type LeadStage,
  type NextState,
  type NoteKind,
  type PipelineStage,
} from "@/lib/admin-leads";
import { initialsOf } from "@/lib/member-forms";
import type { LeadUpdate, LogResult } from "./actions";
import type { StaffOption } from "./leads-data";

export type LeadActions = {
  timeline: (id: string) => Promise<{ error: string } | { notes: LeadNote[] }>;
  move: (id: string, to: LeadStage, lostReason?: string) => Promise<LeadUpdate>;
  log: (id: string, kind: string, body: string, nextFollowUp: string | null) => Promise<LogResult>;
  details: (id: string, details: { ownerId: string | null; nextFollowUp: string | null }) => Promise<LeadUpdate>;
  convert: (id: string) => Promise<LeadUpdate & { linked?: string | null }>;
};

type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; notes: LeadNote[] };
type Changed = { saved: Lead; note?: LeadNote | null; notes?: LeadNote[]; linked?: string | null };
/** Runs one change and says whether it worked. Any problem shows beside the part that caused it. */
type Run = (part: Part, work: () => Promise<{ error: string } | Changed>, done: (result: Changed) => [title: string, detail?: string]) => Promise<boolean>;
type Part = "log" | "stage" | "owner";

const OFFLINE = "Couldn’t reach the server. Check your connection and try again.";
const firstName = (name: string) => name.split(" ")[0];

/** One lead, opened: what they asked for, then what to do about it. */
export function LeadPanel({ lead, onClose, returnTo, ...rest }: { lead: Lead | null; staff: StaffOption[]; today: string; now: Date; actions: LeadActions; onSaved: (lead: Lead) => void; onClose: () => void; returnTo: () => void }) {
  // Kept while the panel slides away, so it doesn't empty out on the way.
  const [last, setLast] = useState<Lead | null>(null);
  if (lead && lead !== last) setLast(lead);
  return (
    <Sheet open={lead !== null} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        className="hub-dialog admin-member-sheet admin-booking-sheet admin-person-sheet admin-lead-sheet"
        onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
        onCloseAutoFocus={(e) => { e.preventDefault(); returnTo(); }}
      >
        {last && <Opened key={last.id} lead={last} {...rest} />}
      </SheetContent>
    </Sheet>
  );
}

function Opened({ lead, staff, today, now, actions, onSaved }: { lead: Lead; staff: StaffOption[]; today: string; now: Date; actions: LeadActions; onSaved: (lead: Lead) => void }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<Part | null>(null);
  const [problem, setProblem] = useState<{ part: Part; message: string } | null>(null);
  const name = firstName(lead.name);

  useEffect(() => {
    let gone = false;
    actions.timeline(lead.id).then(
      (result) => { if (!gone) setLoad("error" in result ? { status: "error", message: result.error } : { status: "ready", notes: result.notes }); },
      () => { if (!gone) setLoad({ status: "error", message: OFFLINE }); },
    );
    return () => { gone = true; };
  }, [lead.id, attempt, actions]);

  const run: Run = async (part, work, done) => {
    setBusy(part);
    setProblem(null);
    try {
      const result = await work();
      if ("error" in result) {
        setProblem({ part, message: result.error });
        return false;
      }
      onSaved(result.saved);
      const added = result.notes ?? (result.note ? [result.note] : []);
      setLoad((current) => (current.status === "ready" ? { status: "ready", notes: [...added, ...current.notes] } : current));
      const [title, description] = done(result);
      toast.success(title, { description });
      return true;
    } catch {
      setProblem({ part, message: OFFLINE });
      return false;
    } finally {
      setBusy(null);
    }
  };
  const errorAt = (part: Part) => problem?.part === part && <p className="hub-inline-error" role="alert">{problem.message}</p>;
  const log = <LogForm lead={lead} today={today} busy={busy} run={run} actions={actions} error={errorAt("log")} />;

  return (
    <>
      <header className="admin-person-head">
        <span className="admin-booking-face" data-size="large" aria-hidden>{initialsOf(lead.name)}</span>
        <div>
          <SheetTitle>{lead.name}</SheetTitle>
          <SheetDescription>{[lead.company, STAGE_LABELS[lead.stage]].filter(Boolean).join(", ")}</SheetDescription>
        </div>
      </header>

      <div className="admin-booking-body admin-person-body">
        <Standing lead={lead} now={now} />
        <ul className="admin-person-contact">
          <li><a href={`mailto:${lead.email}`}><Mail size={16} aria-hidden /><span>{lead.email}</span></a></li>
          <li>{lead.phone ? <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}><Phone size={16} aria-hidden /><span>{lead.phone}</span></a> : <span><Phone size={16} aria-hidden />No phone number given</span>}</li>
        </ul>

        <Section title={`What ${name}’s after`}>
          {lead.message && <blockquote className="admin-lead-said">{lead.message}</blockquote>}
          <dl>
            <div><dt>Looking for</dt><dd>{INTERESTS[lead.interest]}{lead.teamSize && <small>Team of {lead.teamSize}</small>}</dd></div>
            <div><dt>Came in through</dt><dd>{SOURCES[lead.source]}<small>{whenLabel(lead.createdAt, now)}</small></dd></div>
            <div><dt>Heard about us</dt><dd>{lead.heardVia ? HEARD_VIA[lead.heardVia] : "Didn’t say"}</dd></div>
          </dl>
        </Section>

        {isOpen(lead.stage) && log}
        <StagePath lead={lead} busy={busy} run={run} actions={actions} error={errorAt("stage")} />
        <OwnerForm key={`${lead.ownerId}|${lead.nextFollowUp}`} lead={lead} staff={staff} today={today} busy={busy} run={run} actions={actions} error={errorAt("owner")} />

        <Section title="History">
          {load.status === "loading" && <div role="status" aria-busy="true" aria-label="Loading history"><Skeleton className="mt-3 h-3.5 w-3/4" /><Skeleton className="mt-3 h-3.5 w-1/2" /></div>}
          {load.status === "error" && (
            <>
              <p className="hub-inline-error" role="alert">{load.message}</p>
              <button type="button" className="hub-button hub-button-outline" onClick={() => { setLoad({ status: "loading" }); setAttempt((n) => n + 1); }}>Try again</button>
            </>
          )}
          {load.status === "ready" && (load.notes.length === 0 ? <p>Nothing logged yet.</p> : (
            <ol className="admin-lead-history">
              {load.notes.map((note) => {
                const Icon = NOTE_ICONS[note.kind];
                return (
                  <li key={note.id}>
                    <i aria-hidden><Icon size={15} /></i>
                    <div>
                      <p>{note.body}</p>
                      <small>{[note.kind === "stage" ? null : NOTE_KINDS[note.kind], note.author].filter(Boolean).map((part) => `${part}, `)}<time dateTime={note.createdAt}>{whenLabel(note.createdAt, now)}</time></small>
                    </div>
                  </li>
                );
              })}
            </ol>
          ))}
        </Section>
        {!isOpen(lead.stage) && log}
      </div>
    </>
  );
}

const STANDING_ICONS: Record<NextState, typeof AlertCircle> = { overdue: AlertCircle, today: AlertCircle, reply: AlertCircle, quiet: AlertCircle, booked: CalendarClock, waiting: CalendarClock, won: CircleCheck, lost: CircleX };
const NOTE_ICONS: Record<NoteKind, typeof StickyNote> = { note: StickyNote, call: PhoneCall, email: Send, tour: Footprints, stage: ArrowRightLeft, enquiry: Inbox };

/** The one thing to do about them, first. */
function Standing({ lead, now }: { lead: Lead; now: Date }) {
  const next = nextStep(lead, now);
  const Icon = STANDING_ICONS[next.state];
  return (
    <p className="admin-person-standing admin-lead-standing" data-state={next.state}>
      <Icon size={18} aria-hidden />
      <strong>{lead.stage === "lost" && lead.lostReason ? `Lost: ${next.text.toLowerCase()}` : next.text}</strong>
    </p>
  );
}

const KINDS: NoteKind[] = ["email", "call", "tour", "note"];
const PROMPTS: Partial<Record<NoteKind, string>> = {
  email: "What you sent or what they replied",
  call: "Who you spoke to and what was agreed",
  tour: "Who came, what they saw, what they thought",
  note: "Anything the team should know",
};

/** What happened, and when to get back to them: one thought, so one button. */
function LogForm({ lead, today, busy, run, actions, error }: { lead: Lead; today: string; busy: Part | null; run: Run; actions: LeadActions; error: ReactNode }) {
  const [kind, setKind] = useState<NoteKind>(lead.stage === "new" ? "email" : "call");
  const [body, setBody] = useState("");
  const [date, setDate] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const open = isOpen(lead.stage);
  const name = firstName(lead.name);
  const movesOn = logMovesOn(lead, kind);
  // Matches followUpAfterLog: one still to come stays unless a new day is picked.
  const kept = lead.nextFollowUp && lead.nextFollowUp > today ? lead.nextFollowUp : null;
  const nextMonday = addDaysToKey(today, (8 - weekdayOfKey(today)) % 7 || 7);
  const picks = [["Tomorrow", addDaysToKey(today, 1)], ["In 3 days", addDaysToKey(today, 3)], ["Next Monday", nextMonday]] as const;
  const named = picks.find(([, day]) => day === date);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const worked = await run("log", () => actions.log(lead.id, kind, body, date), ({ saved }) => [
      `${NOTE_KINDS[kind]} saved`,
      [saved.stage !== lead.stage && `${name} is now ${STAGE_LABELS[saved.stage]}.`, date && `Follow up ${dayLabel(date)}.`].filter(Boolean).join(" ") || undefined,
    ]);
    if (worked) {
      setBody("");
      setDate(null);
      setPicking(false);
    }
  }

  return (
    <Section title={lead.stage === "new" ? "Get back to them" : open ? "What happened?" : "Add to the history"}>
      <form className="admin-lead-log" onSubmit={submit}>
        <div className="admin-segmented" role="group" aria-label="What kind of update">
          {KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{NOTE_KINDS[k]}</button>)}
        </div>
        <label htmlFor="lead-log" className="sr-only">What happened</label>
        <textarea id="lead-log" className="admin-text-input" rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={PROMPTS[kind]} disabled={busy === "log"} />
        {open && (
          <div className="admin-lead-again" role="group" aria-labelledby="lead-again">
            <span id="lead-again">Follow up again</span>
            {picks.map(([label, day]) => <button key={label} type="button" aria-pressed={named?.[0] === label} onClick={() => { setPicking(false); setDate(named?.[0] === label ? null : day); }}>{label}</button>)}
            <button type="button" aria-pressed={date !== null && !named} aria-expanded={picking} onClick={() => setPicking(!picking)}>{date && !named ? dayLabel(date) : "Pick a day"}</button>
            {picking && <input type="date" className="admin-text-input admin-date-input" min={today} value={date ?? ""} onChange={(e) => setDate(e.target.value || null)} aria-label="Follow up on" autoFocus />}
          </div>
        )}
        {error}
        <button type="submit" className="hub-button hub-button-primary" disabled={busy !== null || !body.trim()}>
          {busy === "log" ? <><Loader2 size={15} className="hub-spin" aria-hidden />Saving…</> : `Save ${NOTE_KINDS[kind].toLowerCase()}`}
        </button>
        {open && (movesOn || !date) && (
          <p>{[movesOn && `Saving also moves ${name} to Contacted.`, !date && (kept ? `The follow-up on ${dayLabel(kept)} stays.` : lead.nextFollowUp ? "Saving clears the follow-up that was due." : null)].filter(Boolean).join(" ")}</p>
        )}
      </form>
    </Section>
  );
}

function StagePath({ lead, busy, run, actions, error }: { lead: Lead; busy: Part | null; run: Run; actions: LeadActions; error: ReactNode }) {
  const [losing, setLosing] = useState(false);
  const [reason, setReason] = useState("");
  const [going, setGoing] = useState<PipelineStage | null>(null);
  const why = useRef<HTMLFieldSetElement>(null);
  const at = PIPELINE.indexOf(lead.stage as PipelineStage);
  const reached = PIPELINE.indexOf(lead.furthestStage);
  useEffect(() => { if (losing) why.current?.querySelector("input")?.focus(); }, [losing]);

  async function move(to: PipelineStage) {
    setGoing(to);
    if (to === "won") {
      await run("stage", () => actions.convert(lead.id), ({ linked }) =>
        linked ? [`Won, and linked to ${linked === "their" ? "their" : `${linked}’s`} account`] : ["Marked as won", "No member account uses this email yet. Link it once they’ve signed up."]);
    } else {
      await run("stage", () => actions.move(lead.id, to), () => [`Moved to ${STAGE_LABELS[to]}`]);
    }
    setGoing(null);
  }
  async function lose(e: FormEvent) {
    e.preventDefault();
    if (await run("stage", () => actions.move(lead.id, "lost", reason), () => ["Marked as lost"])) {
      setLosing(false);
      setReason("");
    }
  }

  return (
    <Section title="Stage" aside={lead.stage !== "lost" && !losing && <button type="button" className="admin-lead-text-button" onClick={() => setLosing(true)}>Mark as lost</button>}>
      <ol className="admin-lead-path">
        {PIPELINE.map((stage, i) => {
          const on = lead.stage === stage;
          const passed = lead.stage === "lost" ? i <= reached : i < at;
          return (
            <li key={stage} data-on={on || undefined} data-passed={passed || undefined}>
              <button type="button" aria-pressed={on} disabled={busy !== null} onClick={() => { if (!on) move(stage); }}>
                <i aria-hidden>{going === stage ? <Loader2 size={13} className="hub-spin" /> : (passed || (on && stage === "won")) && <Check size={13} />}</i>
                {STAGE_LABELS[stage]}
              </button>
            </li>
          );
        })}
      </ol>
      {losing && lead.stage !== "lost" && (
        <form className="admin-lead-why" onSubmit={lose}>
          <fieldset ref={why}>
            <legend>Why was it lost?</legend>
            {Object.entries(LOST_REASONS).map(([key, label]) => (
              <label key={key}><input type="radio" name="lost-reason" checked={reason === key} onChange={() => setReason(key)} /><span>{label}</span></label>
            ))}
          </fieldset>
          <div className="admin-booking-buttons">
            <button type="button" className="hub-button hub-button-outline" onClick={() => setLosing(false)} disabled={busy !== null}>Keep it open</button>
            <button type="submit" className="hub-button hub-button-primary" disabled={!reason || busy !== null}>{busy === "stage" ? <><Loader2 size={15} className="hub-spin" aria-hidden />Saving…</> : "Mark as lost"}</button>
          </div>
        </form>
      )}
      {lead.stage === "won" && (
        <p>{lead.memberId ? "Linked to their member account." : <>Not linked to a member account yet. <button type="button" className="admin-lead-text-button" disabled={busy !== null} onClick={() => move("won")}>Look again</button></>}</p>
      )}
      {lead.stage === "lost" && <p>Pick a stage to open it again.</p>}
      {error}
    </Section>
  );
}

function OwnerForm({ lead, staff, today, busy, run, actions, error }: { lead: Lead; staff: StaffOption[]; today: string; busy: Part | null; run: Run; actions: LeadActions; error: ReactNode }) {
  const [owner, setOwner] = useState(lead.ownerId ?? "");
  const [follow, setFollow] = useState(lead.nextFollowUp ?? "");
  const changed = owner !== (lead.ownerId ?? "") || follow !== (lead.nextFollowUp ?? "");
  return (
    <Section title="Looking after them">
      <form className="admin-lead-owner" onSubmit={(e) => { e.preventDefault(); run("owner", () => actions.details(lead.id, { ownerId: owner || null, nextFollowUp: follow || null }), () => ["Saved"]); }}>
        <label>
          <span>Who</span>
          <select className="admin-text-input" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Nobody yet</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>
          <span>Follow up on</span>
          <input type="date" className="admin-text-input admin-date-input" min={lead.nextFollowUp && lead.nextFollowUp < today ? lead.nextFollowUp : today} value={follow} onChange={(e) => setFollow(e.target.value)} />
        </label>
        {changed && (
          <div className="admin-booking-buttons">
            <button type="button" className="hub-button hub-button-outline" disabled={busy !== null} onClick={() => { setOwner(lead.ownerId ?? ""); setFollow(lead.nextFollowUp ?? ""); }}>Undo</button>
            <button type="submit" className="hub-button hub-button-primary" disabled={busy !== null}>{busy === "owner" ? <><Loader2 size={15} className="hub-spin" aria-hidden />Saving…</> : "Save"}</button>
          </div>
        )}
      </form>
      {error}
    </Section>
  );
}

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return <section className="admin-person-part"><header><h3>{title}</h3>{aside}</header>{children}</section>;
}
