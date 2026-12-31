"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AlertCircle, ArrowRight, ChevronDown, CircleCheck, HeartPulse, Mail, Phone } from "lucide-react";
import Link from "@/components/hub-link";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { STATUS_LABELS, dollars, scheduleHref } from "@/lib/admin-bookings";
import { formatRange, hubDateKey } from "@/lib/admin-dashboard";
import { canBook, passStatus, visitDay, type MemberDetails, type MemberIdentity } from "@/lib/admin-members";
import { renewalNotice } from "@/lib/billing/state";
import { formatDateOnly, initialsOf } from "@/lib/member-forms";
import { CallableText } from "../approvals/CallableText";
import type { MemberDetailsResult } from "./actions";

type LoadDetails = (id: string) => Promise<MemberDetailsResult>;
type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; details: MemberDetails };

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ");
const firstName = (name: string) => name.split(" ")[0];

/** One member, opened from the list: whether they can book, then everything about them in one scroll. */
export function MemberPanel({ member, now, loadDetails, onClose, returnTo }: { member: MemberIdentity | null; now: Date; loadDetails: LoadDetails; onClose: () => void; returnTo: () => void }) {
  // Kept while the panel slides away, so it doesn't empty out on the way. Each opening starts afresh.
  const [last, setLast] = useState<{ member: MemberIdentity; visit: number } | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (wasOpen !== (member !== null)) {
    setWasOpen(member !== null);
    if (member) setLast({ member, visit: (last?.visit ?? 0) + 1 });
  }

  return (
    <Sheet open={member !== null} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        className="hub-dialog admin-member-sheet admin-booking-sheet admin-person-sheet"
        onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
        onCloseAutoFocus={(e) => { e.preventDefault(); returnTo(); }}
      >
        {last && <Person key={last.visit} member={last.member} now={now} loadDetails={loadDetails} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function Person({ member, now, loadDetails, onClose }: { member: MemberIdentity; now: Date; loadDetails: LoadDetails; onClose: () => void }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const name = firstName(member.name);

  useEffect(() => {
    let gone = false;
    loadDetails(member.id).then(
      (result) => { if (!gone) setLoad("error" in result ? { status: "error", message: result.error } : { status: "ready", details: result.details }); },
      () => { if (!gone) setLoad({ status: "error", message: "Couldn’t reach the server. Check your connection and try again." }); },
    );
    return () => { gone = true; };
  }, [member.id, attempt, loadDetails]);

  return (
    <>
      <header className="admin-person-head">
        <span className="admin-booking-face" data-size="large" aria-hidden>{initialsOf(member.name)}</span>
        <div>
          <SheetTitle>{member.name}</SheetTitle>
          <SheetDescription>{member.company ?? "No company given"}</SheetDescription>
        </div>
      </header>

      <div className="admin-booking-body admin-person-body">
        <Standing member={member} />
        <ul className="admin-person-contact">
          <li>{member.email ? <a href={`mailto:${member.email}`}><Mail size={16} aria-hidden /><span>{member.email}</span></a> : <span><Mail size={16} aria-hidden />No email on file</span>}</li>
          <li>{member.mobile ? <a href={`tel:${member.mobile.replace(/[^\d+]/g, "")}`}><Phone size={16} aria-hidden /><span>{member.mobile}</span></a> : <span><Phone size={16} aria-hidden />No phone number given</span>}</li>
        </ul>

        {load.status === "loading" && (
          <div aria-busy="true" role="status" aria-label={`Loading ${name}’s history`}>
            {[0, 1, 2].map((i) => <div key={i} className="admin-person-part"><Skeleton className="h-4 w-24" /><Skeleton className="mt-4 h-3.5 w-full" /><Skeleton className="mt-3 h-3.5 w-3/4" /></div>)}
          </div>
        )}
        {load.status === "error" && (
          <div className="admin-person-part">
            <p className="hub-inline-error" role="alert">{load.message}</p>
            <button type="button" className="hub-button hub-button-outline" onClick={() => { setLoad({ status: "loading" }); setAttempt((n) => n + 1); }}>Try again</button>
          </div>
        )}
        {load.status === "ready" && <History member={member} details={load.details} now={now} onClose={onClose} />}
      </div>

      {member.induction === "under_review" && (
        <footer className="admin-booking-foot">
          <div className="admin-booking-buttons">
            <Link href="/admin/approvals" className="hub-button hub-button-primary">Review {name}’s induction<ArrowRight size={16} aria-hidden /></Link>
          </div>
        </footer>
      )}
    </>
  );
}

/** The first thing anyone asks: can they come in? */
function Standing({ member }: { member: MemberIdentity }) {
  const name = firstName(member.name);
  const suspended = member.status === "Suspended";
  const ok = canBook(member) && !suspended;
  const [title, detail] = suspended ? ["Suspended", `${name}’s account is marked as suspended.`]
    : member.induction === "under_review" ? ["Can’t book yet", `${name}’s induction is waiting for you to review it.`]
    : member.induction === "not_started" ? ["Can’t book yet", `${name} hasn’t done the induction.`]
    : ["Ready to book", `${member.status} member, inducted.`];
  return (
    <p className="admin-person-standing" data-ok={ok || undefined}>
      {ok ? <CircleCheck size={18} aria-hidden /> : <AlertCircle size={18} aria-hidden />}
      <span><strong>{title}</strong>{detail}</span>
    </p>
  );
}

const RECENT = 3;

function History({ member, details, now, onClose }: { member: MemberIdentity; details: MemberDetails; now: Date; onClose: () => void }) {
  const [everyVisit, setEveryVisit] = useState(false);
  const [medical, setMedical] = useState(false);
  const { bookings, bookingCount, payments, passes, induction, membership } = details;
  const ahead = bookings.filter((b) => new Date(b.end) > now && b.status !== "cancelled").reverse();
  const past = bookings.filter((b) => !ahead.includes(b));
  const visits = everyVisit ? [...ahead, ...past] : [...ahead.slice(0, RECENT), ...past.slice(0, RECENT)];
  const plan = membership ? renewalNotice(membership, now) : null;
  const today = hubDateKey(now);

  return (
    <>
      <Part title="Bookings" aside={bookingCount > 0 && member.email && <Link href={scheduleHref({ filter: "all", q: member.email })} onClick={onClose}>{bookingCount === 1 ? "See it" : `All ${bookingCount}`} in the schedule</Link>}>
        {bookings.length === 0 ? <p>No bookings yet.</p> : (
          <>
            <ul className="admin-person-visits">
              {visits.map((b) => (
                <li key={b.id} data-next={ahead.includes(b) || undefined} data-off={b.status === "cancelled" || undefined}>
                  <span><strong>{capitalise(visitDay(b.start, now))}</strong><small>{formatRange(b.start, b.end)}</small></span>
                  <span>{b.room}<small>{STATUS_LABELS[b.status] ?? capitalise(b.status)}</small></span>
                </li>
              ))}
            </ul>
            {(ahead.length > RECENT || past.length > RECENT) && <MoreButton open={everyVisit} onToggle={() => setEveryVisit(!everyVisit)} more={bookingCount > bookings.length ? `the latest ${bookings.length}` : `all ${bookings.length}`} />}
          </>
        )}
      </Part>

      <Part title="Money">
        <dl>
          <div><dt>Membership</dt><dd>{membership ? <>{membership.planName ?? "Set up in Stripe"}<small data-bad={plan?.tone === "danger" || undefined}>{plan?.label}</small></> : "Not on a plan"}</dd></div>
          {payments.length > 0 && <div><dt>Spent on bookings</dt><dd>${details.spent.toLocaleString("en-AU", { maximumFractionDigits: 2 })}</dd></div>}
        </dl>
        {payments.length === 0 ? <p>No payments yet.</p> : (
          <More label={`${payments.length} payment${payments.length === 1 ? "" : "s"}`}>
            <dl>
              {payments.map((p) => (
                <div key={p.id}>
                  <dt>{formatDateOnly(p.date) ?? "No date"}{p.method && <small>{capitalise(p.method)}</small>}</dt>
                  <dd>{dollars(p.amount)}<small data-bad={p.status === "refund_failed" || undefined}>{p.status === "refunded" ? `${dollars(p.refunded ?? p.amount)} refunded` : capitalise(p.status)}</small></dd>
                </div>
              ))}
            </dl>
          </More>
        )}
      </Part>

      <Part title="Induction">
        {!induction ? <p>No induction on file.</p> : (
          <>
            <dl>
              <div><dt>Submitted</dt><dd>{formatDateOnly(induction.submittedOn) ?? "Unknown"}</dd></div>
              <div><dt>House guide</dt><dd>{induction.acknowledged ? "Acknowledged" : "Not acknowledged"}</dd></div>
            </dl>
            {/* Medical details: shown when someone asks for them, not just for opening the panel. */}
            <button type="button" className="admin-people-more" aria-expanded={medical} onClick={() => setMedical(!medical)}>
              <HeartPulse size={16} aria-hidden />{medical ? "Hide" : "Show"} emergency details<ChevronDown size={15} aria-hidden />
            </button>
            {medical && <p className="admin-person-emergency">{induction.emergency ? <CallableText text={induction.emergency} /> : `${firstName(member.name)} didn’t give an emergency contact or any medical details.`}</p>}
          </>
        )}
      </Part>

      <Part title="Access passes">
        {passes.length === 0 ? <p>No access passes issued.</p> : (
          <More label={`${passes.length} pass${passes.length === 1 ? "" : "es"}`}>
            <dl>
              {passes.map((p) => (
                <div key={p.id}>
                  <dt>{capitalise(p.type)}<small>Issued {formatDateOnly(p.issued) ?? "—"}</small></dt>
                  <dd>{capitalise(passStatus(p, today))}<small>Expires {formatDateOnly(p.expires) ?? "—"}</small></dd>
                </div>
              ))}
            </dl>
          </More>
        )}
      </Part>
    </>
  );
}

function Part({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return <section className="admin-person-part"><header><h3>{title}</h3>{aside}</header>{children}</section>;
}

function MoreButton({ open, onToggle, more }: { open: boolean; onToggle: () => void; more: string }) {
  return <button type="button" className="admin-people-more" aria-expanded={open} onClick={onToggle}>{open ? "Show fewer" : `Show ${more}`}<ChevronDown size={15} aria-hidden /></button>;
}

function More({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="admin-people-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide" : "Show"} {label}<ChevronDown size={15} aria-hidden /></button>
      {open && children}
    </>
  );
}
