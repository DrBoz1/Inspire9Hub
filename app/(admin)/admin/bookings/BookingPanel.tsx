"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import { Loader2, Mail, Phone, RotateCcw } from "lucide-react";
import Link from "@/components/hub-link";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { bookingPhase, formatLongDay, formatRange, hubDateKey, startsIn } from "@/lib/admin-dashboard";
import { bookingFlag, dollars, durationLabel, refundQuote, scheduleActions, scheduleHref, type ScheduleRow } from "@/lib/admin-bookings";
import { STALE_HOLD_MINUTES } from "@/lib/booking-rules";
import { initialsOf } from "@/lib/member-forms";
import { getRefundPolicy } from "@/lib/refund-policy";
import { cancelAndRefundBooking, cancelBookingAsAdmin, issueRefund, recordRefundByHand, type BookingActionResult } from "./actions";

const OpenContext = createContext<(id: string) => void>(() => {});

/** Any part of the schedule that opens a booking. */
export function OpenBooking({ id, ...props }: Omit<ComponentProps<"button">, "id" | "onClick" | "type"> & { id: string }) {
  const open = useContext(OpenContext);
  return <button {...props} type="button" onClick={() => open(id)} />;
}

/** Holds the one panel every booking on the page opens in. */
export function BookingPanel({ rows, now, children }: { rows: ScheduleRow[]; now: string; children: ReactNode }) {
  const [opened, setOpened] = useState<{ id: string; now: Date } | null>(null);
  const opener = useRef<Element | null>(null);
  const loadedAt = useRef(0);
  useEffect(() => { loadedAt.current = Date.now(); }, [now]);

  // The refund rules turn on the hour, so the clock is read when the panel opens, not when the page loaded.
  function open(id: string) {
    opener.current = document.activeElement;
    setOpened({ id, now: new Date(Date.parse(now) + Date.now() - loadedAt.current) });
  }

  const row = opened ? rows.find((r) => r.id === opened.id) ?? null : null;
  // Cancelling can take a booking out of the list being shown; the panel leaves with it.
  if (opened && !row) setOpened(null);
  // Kept while the panel slides away, so it doesn't empty out on the way.
  const [last, setLast] = useState<{ row: ScheduleRow; now: Date } | null>(null);
  if (opened && row && (row !== last?.row || opened.now !== last.now)) setLast({ row, now: opened.now });

  return (
    <OpenContext.Provider value={open}>
      {children}
      <Sheet open={row !== null} onOpenChange={(next) => !next && setOpened(null)}>
        <SheetContent
          className="hub-dialog admin-member-sheet admin-booking-sheet"
          onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
          onCloseAutoFocus={(e) => { e.preventDefault(); if (opener.current instanceof HTMLElement) opener.current.focus(); }}
        >
          {last && <Booking key={last.row.id} row={last.row} now={last.now} onClose={() => setOpened(null)} />}
        </SheetContent>
      </Sheet>
    </OpenContext.Provider>
  );
}

function Booking({ row, now, onClose }: { row: ScheduleRow; now: Date; onClose: () => void }) {
  const [cancelling, setCancelling] = useState(false);
  const [byHand, setByHand] = useState(false);
  const [how, setHow] = useState("");
  const [refund, setRefund] = useState<"full" | "none" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const question = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (cancelling || byHand) question.current?.focus(); }, [cancelling, byHand]);

  const allowed = scheduleActions(row, now);
  const { state, amount, refunded, canRefundOnline } = row.payment;
  const flag = bookingFlag(row, now);
  const name = row.member.split(" ")[0];
  const cancelled = row.status === "cancelled";
  const due = allowed.refund || allowed.refundOffline ? refundQuote(row) : null;
  const dueAmount = due ? due.cents / 100 : 0;
  const ifCancelledNow = refundQuote({ ...row, cancelledAt: now.toISOString(), cancelReason: null });
  const back = ifCancelledNow.cents / 100;

  function run(action: () => Promise<BookingActionResult>, done: (result: BookingActionResult) => void) {
    startTransition(async () => {
      setError(null);
      try {
        const result = await action();
        if (!result.success) return setError(result.error ?? "That didn’t work. Please try again.");
        setCancelling(false);
        setByHand(false);
        setRefund(null);
        done(result);
      } catch {
        setError("Couldn’t reach the server. Check your connection and try again.");
      }
    });
  }

  const cancel = () =>
    refund === "full"
      ? run(() => cancelAndRefundBooking(row.id), (result) => {
          if (result.refunded) toast.success(`Cancelled, and ${dollars(amount)} is on its way back`, { description: result.message ?? `We’ve let ${name} know by email.` });
          else toast.warning("Cancelled, but not refunded", { description: result.error ?? result.message });
        })
      : run(() => cancelBookingAsAdmin(row.id), () => toast.success("Booking cancelled", { description: `We’ve let ${name} know by email.` }));
  const recordByHand = () =>
    run(() => recordRefundByHand(row.id, how), (result) => {
      if (result.refunded) toast.success(`Recorded: ${name} has their ${dollars(dueAmount)} back`);
      else toast.warning("Check what you’ve paid", { description: result.message, duration: 15000 });
    });
  const sendRefund = () => run(() => issueRefund(row.id), () => toast.success(`${dollars(dueAmount)} is on its way back to ${name}`));

  return (
    <>
      <header className="admin-booking-head">
        <SheetTitle>{row.room}</SheetTitle>
        <SheetDescription>
          {formatLongDay(new Date(row.start))}
          <br />
          {row.desk ? `Day pass, ${formatRange(row.start, row.end)}` : `${formatRange(row.start, row.end)}, ${durationLabel(row.start, row.end)}`}
        </SheetDescription>
        {(flag || allowed.cancel) && (
          <div>
            {flag && <span className="admin-flag" data-tone={flag.tone}>{flag.text}</span>}
            {allowed.cancel && hubDateKey(new Date(row.start)) === hubDateKey(now) && <span className="admin-flag">{startsIn(row.start, now)}</span>}
          </div>
        )}
      </header>

      <div className="admin-booking-body">
        <section className="admin-booking-person" aria-label="Booked by">
          <span className="admin-booking-face" data-size="large" aria-hidden>{initialsOf(row.member)}</span>
          <div>
            <h3>{row.member}</h3>
            {row.email && <Link href={scheduleHref({ filter: "all", q: row.email })} onClick={onClose}>All of {name}’s bookings</Link>}
          </div>
          <ul>
            {row.email && <li><a href={`mailto:${row.email}`}><Mail size={16} aria-hidden /><span>{row.email}</span></a></li>}
            {row.mobile && <li><a href={`tel:${row.mobile.replace(/[^\d+]/g, "")}`}><Phone size={16} aria-hidden /><span>{row.mobile}</span></a></li>}
          </ul>
        </section>

        <dl className="admin-booking-money">
          {state === "unpaid"
            ? <Line label="Payment" value={cancelled ? "Never paid" : "Not paid yet"} note={row.status === "pending" ? `${name} started checkout but hasn’t finished. The room is held for up to ${STALE_HOLD_MINUTES / 60} hours.` : undefined} />
            : <Line label="Paid" value={dollars(amount)} />}
          {state === "refunded" && <Line label="Refunded" value={dollars(refunded ?? amount)} note={refunded === null || refunded === amount ? "In full." : `The hub kept ${dollars((amount ?? 0) - refunded)} under the refund rules.`} />}
          {due && <Line label="Refund due" value={dueAmount > 0 ? dollars(dueAmount) : "None"} strong={dueAmount > 0} note={state === "refund_failed" ? "Stripe tried to send it, but it didn’t go through." : due.description} />}
          {allowed.cancelAndRefund && !cancelling && <Line label={`If ${name} cancels now`} value={back > 0 ? `${dollars(back)} back` : "No refund"} note={getRefundPolicy(row.start, now).percent === 100 ? "More than 48 hours’ notice, so all of it." : back > 0 ? "Between 4 and 48 hours’ notice, so half." : "Less than 4 hours’ notice."} />}
        </dl>

        {!cancelled && !allowed.cancel && <p className="admin-booking-note">{bookingPhase(row, now) === "in_use" ? "This booking has started, so it can’t be cancelled." : "This booking has finished."}</p>}
        {allowed.refundOffline && dueAmount > 0 && <p className="admin-booking-note">This wasn’t paid through the hub’s checkout, so pay them back yourself, then record it here.</p>}
      </div>

      {(allowed.cancel || ((allowed.refund || allowed.refundOffline) && dueAmount > 0)) && (
        <footer className="admin-booking-foot">
          {cancelling && (
            <>
              <h3 ref={question} tabIndex={-1}>{allowed.cancelAndRefund ? `What happens to ${name}’s ${dollars(amount)}?` : "Cancel this booking?"}</h3>
              {allowed.cancelAndRefund ? (
                <div className="admin-refund-choice" role="radiogroup" aria-label="Refund">
                  <Choice checked={refund === "full"} onPick={() => setRefund("full")} disabled={busy} title={`Refund all ${dollars(amount)}`}>
                    {canRefundOnline ? "For when the hub is the one cancelling." : "For when the hub is the one cancelling. You’ll need to send it from the Stripe Dashboard."}
                  </Choice>
                  <Choice checked={refund === "none"} onPick={() => setRefund("none")} disabled={busy} title="Don’t refund now">
                    {back > 0 ? `You can still refund the ${dollars(back)} they’re due from here.` : "Nothing is due this close to the start."}
                  </Choice>
                </div>
              ) : (
                <p>Nothing has been paid, so there’s nothing to refund. The {row.desk ? "desk" : "room"} is free again straight away.</p>
              )}
            </>
          )}
          {byHand && (
            <>
              <h3 ref={question} tabIndex={-1}>Have you paid {name} the {dollars(dueAmount)}?</h3>
              <p>This only writes it down. Pay them first, by bank transfer for example, and let them know, because we won’t email them.</p>
              <div className="hub-field">
                <label className="hub-field-label" htmlFor="paid-how">How you paid them<small>Optional</small></label>
                <input id="paid-how" className="admin-text-input" value={how} onChange={(e) => setHow(e.target.value)} maxLength={120} disabled={busy} autoComplete="off" placeholder="e.g. Bank transfer" />
              </div>
            </>
          )}
          {error && <p className="hub-inline-error" role="alert">{error}</p>}
          <div className="admin-booking-buttons">
            {byHand ? (
              <>
                <button type="button" className="hub-button hub-button-outline" onClick={() => { setByHand(false); setError(null); }} disabled={busy}>Not yet</button>
                <button type="button" className="hub-button hub-button-primary" onClick={recordByHand} disabled={busy}>
                  {busy ? <><Loader2 size={16} className="hub-spin" aria-hidden />Saving…</> : "Yes, record it"}
                </button>
              </>
            ) : allowed.refundOffline ? (
              <button type="button" className="hub-button hub-button-primary" onClick={() => setByHand(true)}>I’ve paid them back</button>
            ) : allowed.refund ? (
              <button type="button" className="hub-button hub-button-primary" onClick={sendRefund} disabled={busy}>
                {busy ? <><Loader2 size={16} className="hub-spin" aria-hidden />Refunding…</> : <><RotateCcw size={15} aria-hidden />{state === "refund_failed" ? `Try the ${dollars(dueAmount)} refund again` : `Refund ${dollars(dueAmount)}`}</>}
              </button>
            ) : cancelling ? (
              <>
                <button type="button" className="hub-button hub-button-outline" onClick={() => { setCancelling(false); setRefund(null); setError(null); }} disabled={busy}>Keep booking</button>
                <button type="button" className="hub-button hub-button-primary" onClick={cancel} disabled={busy || (allowed.cancelAndRefund && !refund)}>
                  {busy ? <><Loader2 size={16} className="hub-spin" aria-hidden />Cancelling…</> : refund === "full" ? "Cancel and refund" : "Cancel booking"}
                </button>
              </>
            ) : (
              <button type="button" className="hub-button hub-button-outline" onClick={() => setCancelling(true)}>Cancel booking</button>
            )}
          </div>
          {allowed.refund && state === "refund_failed" && !byHand && (
            <button type="button" className="hub-text-link admin-booking-byhand" onClick={() => { setByHand(true); setError(null); }} disabled={busy}>I’ve paid them back another way</button>
          )}
        </footer>
      )}
    </>
  );
}

function Line({ label, value, note, strong }: { label: string; value: string; note?: string; strong?: boolean }) {
  return <div data-strong={strong || undefined}><dt>{label}</dt><dd>{value}</dd>{note && <dd>{note}</dd>}</div>;
}

function Choice({ checked, onPick, disabled, title, children }: { checked: boolean; onPick: () => void; disabled: boolean; title: string; children: ReactNode }) {
  return (
    <label data-on={checked || undefined}>
      <input type="radio" name="refund" checked={checked} onChange={onPick} disabled={disabled} />
      <span><strong>{title}</strong><small>{children}</small></span>
    </label>
  );
}
