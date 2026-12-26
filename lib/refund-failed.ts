import { after } from "next/server";
import type Stripe from "stripe";
import type { SyncOutcome } from "@/lib/billing/sync";
import { hubLongDay, hubTime } from "@/lib/email/format";
import { notifyStaff } from "@/lib/notify-staff";
import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

type One<T> = T | T[] | null;
const one = <T,>(value: One<T> | undefined): T | null => (Array.isArray(value) ? (value[0] ?? null) : (value ?? null));

type BookingFacts = {
  booking_status: string | null;
  start_date_time: string;
  workspaces: One<{ name: string | null }>;
  members: One<{ full_name: string | null; email: string | null }>;
};

/** Long enough for the code that sent a refund to have saved that it did. */
const SETTLE_SECONDS = 120;

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/**
 * Stripe accepted a refund, and the bank turned it down, often days later. The
 * money is back with the hub, and the member was told it's on its way.
 *
 * Marks the payment refund_failed, which puts it back at the top of the booking
 * schedule to be sent again, and emails the team. Safe to run twice, and late:
 * it goes by what Stripe says now, not by what the event said when it was sent.
 * `failedAt` is when the bank turned it down, in Stripe's seconds.
 */
export async function recordFailedRefund(refund: Stripe.Refund, failedAt: number, now = new Date()): Promise<SyncOutcome> {
  const paymentIntentId = typeof refund.payment_intent === "string" ? refund.payment_intent : (refund.payment_intent?.id ?? null);
  const facts = {
    Amount: dollars(refund.amount),
    "Why it failed": refund.failure_reason?.replaceAll("_", " "),
    Refund: refund.id,
    "Payment intent": paymentIntentId,
  };
  const unmatched = (): SyncOutcome => {
    after(() =>
      notifyStaff({
        kind: "refund-failed",
        headline: `${dollars(refund.amount)} came back, and it isn’t for a booking we know`,
        ref: refund.id,
        facts,
        action: "Open the refund in Stripe to see who it was for, then pay them back another way.",
      }),
    );
    return { ok: true, detail: "failed refund with no booking payment" };
  };
  if (!paymentIntentId) return unmatched();

  const db = createAdminClient();
  const { data: payment, error } = await db
    .from("payments")
    // `*` because refunded_at only exists once add_payment_columns.sql has run.
    .select("*, bookings(booking_status, start_date_time, workspaces(name), members(full_name, email))")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .maybeSingle();
  if (error) return { ok: false, retry: true, detail: `reading payment: ${error.message}` };
  if (!payment) return unmatched();

  // It can fail within seconds, before whoever sent it has saved "refunded".
  // Flagging it now would be overwritten, so let Stripe send this again.
  const refunded = payment.payment_status === "refunded";
  if (!refunded && now.getTime() / 1000 - refund.created < SETTLE_SECONDS) {
    return { ok: false, retry: true, detail: "refund only just sent, its record may still be saving" };
  }

  // Old news: it has been put right since, perhaps by bank transfer, which Stripe can't see.
  // Saved after it failed, and too long after it was sent to be the record of sending it:
  // a refund can fail in seconds, before "refunded" is saved, and that one is still owed.
  const savedAt = refunded && payment.refunded_at ? Date.parse(payment.refunded_at) / 1000 : NaN;
  if (savedAt > failedAt && savedAt > refund.created + SETTLE_SECONDS) {
    return { ok: true, detail: "refund has since been put right" };
  }

  let all: Stripe.Refund[];
  try {
    ({ data: all } = await stripe.refunds.list({ payment_intent: paymentIntentId, limit: 100 }));
  } catch (err) {
    return { ok: false, retry: true, detail: `asking Stripe: ${err instanceof Error ? err.message : String(err)}` };
  }
  const returnedCents = all.filter((r) => r.status !== "failed" && r.status !== "canceled").reduce((total, r) => total + r.amount, 0);
  // Already sent again since: the member has everything our record says they have.
  if (refunded && payment.refunded_amount !== null && returnedCents >= Math.round(Number(payment.refunded_amount) * 100)) {
    return { ok: true, detail: "refund has since been sent again" };
  }

  const booking = one(payment.bookings as unknown as One<BookingFacts>);
  // A refund on a booking that's still going ahead has nothing to retry from the schedule; the email covers it.
  const onSchedule = refunded || booking?.booking_status === "cancelled";
  if (onSchedule && payment.payment_status !== "refund_failed") {
    const { data: flagged, error: flagError } = await db
      .from("payments")
      .update({ payment_status: "refund_failed", refunded_amount: returnedCents ? returnedCents / 100 : null })
      .eq("id", payment.id)
      .eq("payment_status", payment.payment_status) // staff may be sending it again right now
      .select("id");
    if (flagError) return { ok: false, retry: true, detail: `flagging payment: ${flagError.message}` };
    if (!flagged?.length) return { ok: false, retry: true, detail: "payment changed while flagging it" };
  }

  const member = one(booking?.members);
  after(() =>
    notifyStaff({
      kind: "refund-failed",
      headline: `${member?.full_name?.trim() || "A member"} didn’t get their ${dollars(refund.amount)} back`,
      ref: refund.id,
      facts: {
        Member: member?.email,
        Booking: booking ? `${one(booking.workspaces)?.name?.trim() || "Room"}, ${hubLongDay(booking.start_date_time)}, ${hubTime(booking.start_date_time)}` : null,
        ...facts,
      },
      action: onSchedule
        ? "They were told it was on its way, so let them know. Then send it again from Admin → Booking schedule, where it’s at the top of the page. If their card is closed or lost it will fail again, so pay them back another way and record it there."
        : "Open the payment in Stripe and send the refund again. If their card is closed or lost it will fail again, so pay them back another way.",
    }),
  );
  return { ok: true, detail: onSchedule ? "refund marked as failed" : "team told about a failed refund" };
}
