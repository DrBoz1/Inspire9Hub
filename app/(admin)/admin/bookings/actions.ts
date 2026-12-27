"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe";
import { HUB_FULL_REFUND_REASON, calcRefundCents, refundOwed } from "@/lib/refund-policy";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { isUuid } from "@/lib/admin-compliance";
import { formatLongDay, formatRange } from "@/lib/admin-dashboard";
import { refundsSoFar, sendRefund, type RefundSent } from "@/lib/refund-send";
import { recordAudit, stampRow, type AuditActor } from "@/lib/audit";
import { emailBookingCancelled, emailRefundIssued } from "@/lib/email/booking-notices";

export type BookingActionResult = { success: boolean; error?: string; refunded?: boolean; message?: string };

const NOT_FOUND = "That booking couldn’t be found.";

type CancelledBooking = { room: string; start: string; end: string; cancelledAt: string };

/** "Dream Room, Tuesday 16 September 9:00 am – 11:00 am" */
function describeBooking(b: Omit<CancelledBooking, "cancelledAt">) {
  return `${b.room}, ${formatLongDay(new Date(b.start))} ${formatRange(b.start, b.end)}`;
}

function revalidateSchedule() {
  revalidatePath("/admin", "layout");
  revalidatePath("/bookings");
}

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Shared by both cancel actions. The caller has already passed the admin check. */
async function cancelBooking(
  bookingId: string,
  actor: AuditActor,
  reason: string,
): Promise<{ error?: string; booking?: CancelledBooking }> {
  if (!isUuid(bookingId)) return { error: NOT_FOUND };
  const supabase = createAdminClient();

  const { data: booking } = await supabase
    .from("bookings")
    .select("booking_status, start_date_time, end_date_time, workspaces(name)")
    .eq("id", bookingId)
    .maybeSingle();
  if (!booking) return { error: NOT_FOUND };
  if (booking.booking_status === "cancelled") return { error: "This booking is already cancelled." };
  if (new Date(booking.start_date_time) <= new Date()) return { error: "This booking has already started, so it can’t be cancelled here." };

  const { data: updated, error } = await supabase
    .from("bookings")
    .update({ booking_status: "cancelled" })
    .eq("id", bookingId)
    .neq("booking_status", "cancelled")
    .select("id");
  if (error || !updated?.length) {
    console.error("[admin] cancel booking:", error?.message ?? "no rows updated");
    return { error: "Couldn’t cancel this booking. Please try again." };
  }
  // booking_status is overwritten in place, so without these the timing and the
  // actor are lost for good. Stamped after, so they can never block the cancel.
  const cancelledAt = new Date().toISOString();
  await stampRow("bookings", bookingId, { cancelled_at: cancelledAt, cancelled_by: actor?.id ?? null, cancel_reason: reason });

  // Supabase returns an embedded relation as an object or a one-item array.
  const room = Array.isArray(booking.workspaces) ? booking.workspaces[0] : booking.workspaces;
  return {
    booking: {
      room: (room as { name?: string | null } | null)?.name?.trim() || "Room",
      start: booking.start_date_time,
      end: booking.end_date_time,
      cancelledAt,
    },
  };
}

export async function cancelBookingAsAdmin(bookingId: string): Promise<BookingActionResult> {
  const guard = await requireAdmin();
  if ("error" in guard) return { success: false, error: guard.error };
  const actor = { id: guard.user.id, email: guard.user.email };

  const cancelled = await cancelBooking(bookingId, actor, "Cancelled by an admin, no refund issued");
  if (cancelled.error || !cancelled.booking) return { success: false, error: cancelled.error ?? NOT_FOUND };

  await recordAudit({
    actor,
    action: "booking.cancel",
    entity: "booking",
    entityId: bookingId,
    summary: `Cancelled ${describeBooking(cancelled.booking)} without a refund`,
    meta: { refunded: false },
  });

  after(async () => {
    const { data: paid } = await createAdminClient().from("payments").select("id").eq("booking_id", bookingId).eq("payment_status", "paid").maybeSingle();
    await emailBookingCancelled(bookingId, "team", paid ? { kind: "none" } : { kind: "unpaid" });
  });

  revalidateSchedule();
  return { success: true };
}

// Cancel + full refund in one action.
// Admin-initiated cancellations always warrant a 100% refund (the venue cancelled, not the member).
export async function cancelAndRefundBooking(bookingId: string): Promise<BookingActionResult> {
  const guard = await requireAdmin();
  if ("error" in guard) return { success: false, error: guard.error };
  const actor = { id: guard.user.id, email: guard.user.email };

  const cancelled = await cancelBooking(bookingId, actor, HUB_FULL_REFUND_REASON);
  if (cancelled.error || !cancelled.booking) return { success: false, error: cancelled.error ?? NOT_FOUND };
  const description = describeBooking(cancelled.booking);
  revalidateSchedule();

  const supabase = createAdminClient();
  const { data: payment } = await supabase
    .from("payments")
    .select("id, amount, stripe_payment_intent_id")
    .eq("booking_id", bookingId)
    .eq("payment_status", "paid")
    .maybeSingle();

  if (!payment) {
    after(() => emailBookingCancelled(bookingId, "team", { kind: "unpaid" }));
    await recordAudit({ actor, action: "booking.cancel", entity: "booking", entityId: bookingId, summary: `Cancelled ${description}, nothing had been paid`, meta: { refunded: false } });
    return { success: true, refunded: false, message: "Booking cancelled. There was no payment to refund." };
  }
  // Owed in full whatever happens next; staff finish it by hand if Stripe can't.
  const owed = { amountAUD: Number(payment.amount), percent: 100 };
  if (!payment.stripe_payment_intent_id) {
    after(() => emailBookingCancelled(bookingId, "team", { kind: "pending", ...owed }));
    await recordAudit({ actor, action: "booking.cancel", entity: "booking", entityId: bookingId, summary: `Cancelled ${description}, refund must be issued by hand in Stripe`, meta: { refunded: false, paymentId: payment.id } });
    return { success: true, refunded: false, message: "Booking cancelled. Refund the payment manually in the Stripe Dashboard." };
  }

  const paidCents = calcRefundCents(Number(payment.amount), 100);
  try {
    await sendRefund(stripe.refunds, { paymentIntentId: payment.stripe_payment_intent_id, paidCents, owedCents: paidCents, cancelledAt: cancelled.booking.cancelledAt });
  } catch (err) {
    console.error("[admin] Stripe refund error:", errorMessage(err));
    // Flagged like a member's failed refund, so it shows as money still owed and can be sent again.
    const { error: flagError } = await supabase.from("payments").update({ payment_status: "refund_failed" }).eq("id", payment.id);
    if (flagError) console.error("[admin] flag failed refund:", flagError.message);
    after(() => emailBookingCancelled(bookingId, "team", { kind: "pending", ...owed }));
    await recordAudit({ actor, action: "booking.cancel", entity: "booking", entityId: bookingId, summary: `Cancelled ${description}, but the Stripe refund failed`, meta: { refunded: false, paymentId: payment.id, error: errorMessage(err) } });
    return { success: true, refunded: false, error: `Booking cancelled, but the Stripe refund failed: ${errorMessage(err)}` };
  }

  // The money has gone back whether or not the record below saves.
  after(() => emailBookingCancelled(bookingId, "team", { kind: "refunded", ...owed }));

  const { error: recordError } = await supabase
    .from("payments")
    .update({ payment_status: "refunded", refunded_amount: payment.amount })
    .eq("id", payment.id);
  if (!recordError) await stampRow("payments", payment.id, { refunded_at: new Date().toISOString() });
  if (recordError) {
    console.error("[admin] refund record:", recordError.message);
    await recordAudit({ actor, action: "booking.cancel_refund", entity: "booking", entityId: bookingId, summary: `Refunded ${description} in Stripe, but the payment record didn’t update`, meta: { refunded: true, paymentId: payment.id, amount: Number(payment.amount) } });
    return { success: true, refunded: true, message: "Refunded in Stripe, but the payment record didn’t update. Check it in Stripe." };
  }

  await recordAudit({ actor, action: "booking.cancel_refund", entity: "booking", entityId: bookingId, summary: `Cancelled ${description} and refunded $${Number(payment.amount).toFixed(2)} in full`, meta: { refunded: true, paymentId: payment.id, amount: Number(payment.amount) } });

  revalidateSchedule();
  return { success: true, refunded: true };
}

/**
 * For a refund the card won't take: staff paid it another way, such as a bank
 * transfer, and this writes that down. It never moves money itself.
 */
export async function recordRefundByHand(bookingId: string, how: string): Promise<BookingActionResult> {
  const guard = await requireAdmin();
  if ("error" in guard) return { success: false, error: guard.error };
  if (!isUuid(bookingId)) return { success: false, error: NOT_FOUND };
  const actor = { id: guard.user.id, email: guard.user.email };
  const method = String(how ?? "").replace(/\s+/g, " ").trim().slice(0, 120);

  const supabase = createAdminClient();
  const [{ data: booking }, { data: payment }] = await Promise.all([
    supabase.from("bookings").select("*, workspaces(name)").eq("id", bookingId).maybeSingle(),
    supabase.from("payments").select("id, amount, payment_status, stripe_payment_intent_id").eq("booking_id", bookingId).in("payment_status", ["paid", "refund_failed"]).maybeSingle(),
  ]);
  if (!booking) return { success: false, error: NOT_FOUND };
  if (booking.booking_status !== "cancelled") return { success: false, error: "Cancel the booking before recording a refund." };
  if (!payment) return { success: false, error: "There’s no refund outstanding on this booking." };

  const policy = refundOwed({ start: booking.start_date_time, cancelledAt: booking.cancelled_at, cancelReason: booking.cancel_reason });
  const owedCents = calcRefundCents(Number(payment.amount), policy.percent);
  if (owedCents === 0) return { success: false, error: `Nothing is owed on this booking. ${policy.description}` };

  // "Failed" can be wrong, so Stripe is asked first: otherwise staff could pay someone who already has it.
  let stripeSent = { returnedCents: 0, totalCents: 0 };
  if (payment.stripe_payment_intent_id) {
    try {
      stripeSent = await refundsSoFar(stripe.refunds, payment.stripe_payment_intent_id, booking.cancelled_at);
    } catch (err) {
      console.error("[refund] checking Stripe:", errorMessage(err));
      return { success: false, error: "Couldn’t check with Stripe whether this was already refunded, so nothing was recorded. Please try again." };
    }
  }
  const byHandCents = Math.max(0, owedCents - stripeSent.returnedCents);

  const { data: updated, error } = await supabase
    .from("payments")
    .update({ payment_status: "refunded", refunded_amount: (stripeSent.totalCents + byHandCents) / 100 })
    .eq("id", payment.id)
    .eq("payment_status", payment.payment_status) // someone else may have just dealt with it
    .select("id");
  if (error || !updated?.length) {
    if (error) console.error("[refund] record by hand:", error.message);
    return { success: false, error: error ? "Couldn’t save that. Please try again." : "This refund has just been dealt with. Refresh to see it." };
  }
  await stampRow("payments", payment.id, { refunded_at: new Date().toISOString() });

  const room = Array.isArray(booking.workspaces) ? booking.workspaces[0] : booking.workspaces;
  const description = describeBooking({ room: (room as { name?: string | null } | null)?.name?.trim() || "Room", start: booking.start_date_time, end: booking.end_date_time });
  const byHand = `$${(byHandCents / 100).toFixed(2)}`;
  const byStripe = `$${(stripeSent.returnedCents / 100).toFixed(2)}`;
  await recordAudit({
    actor,
    action: "booking.refund_by_hand",
    entity: "payment",
    entityId: payment.id,
    summary: byHandCents ? `Recorded ${byHand} paid back by hand${method ? ` (${method})` : ""} on ${description}` : `Recorded a refund Stripe had already sent: ${byStripe} on ${description}`,
    meta: { bookingId, percent: policy.percent, byHand: byHandCents / 100, byStripe: stripeSent.returnedCents / 100, how: method || null },
  });

  revalidateSchedule();
  // `refunded` is false when the money turned out to have come from Stripe, which staff need to hear.
  if (!byHandCents) return { success: true, refunded: false, message: `Stripe had already returned ${byStripe}. If you’ve paid them as well, they’ve been paid twice.` };
  if (stripeSent.returnedCents) return { success: true, refunded: false, message: `Stripe had already returned ${byStripe}, so only ${byHand} was left to pay by hand. Check you didn’t send more.` };
  return { success: true, refunded: true };
}

export async function issueRefund(bookingId: string): Promise<BookingActionResult> {
  const guard = await requireAdmin();
  if ("error" in guard) return { success: false, error: guard.error };
  if (!isUuid(bookingId)) return { success: false, error: NOT_FOUND };
  const actor = { id: guard.user.id, email: guard.user.email };

  const supabase = createAdminClient();
  const [{ data: booking }, { data: payment }] = await Promise.all([
    // `*` because cancelled_at and cancel_reason only exist once add_booking_audit_columns.sql has run.
    supabase.from("bookings").select("*, workspaces(name)").eq("id", bookingId).maybeSingle(),
    // refund_failed: Stripe couldn't send it when the booking was cancelled; this is where it gets retried.
    supabase
      .from("payments")
      .select("id, amount, stripe_payment_intent_id")
      .eq("booking_id", bookingId)
      .in("payment_status", ["paid", "refund_failed"])
      .maybeSingle(),
  ]);

  if (!booking) return { success: false, error: NOT_FOUND };
  if (booking.booking_status !== "cancelled") return { success: false, error: "Cancel the booking before refunding it." };
  if (!payment) return { success: false, error: "There’s no payment to refund for this booking." };
  if (!payment.stripe_payment_intent_id) {
    return { success: false, error: "There’s no Stripe payment on record. Refund it manually in the Stripe Dashboard." };
  }

  // Judged from when it was cancelled, not from now: a late retry must not cost the member money.
  const policy = refundOwed({ start: booking.start_date_time, cancelledAt: booking.cancelled_at, cancelReason: booking.cancel_reason });
  if (policy.percent === 0) {
    return { success: false, error: `No refund issued: ${policy.description} To override, use the Stripe Dashboard.` };
  }

  let sent: RefundSent;
  try {
    sent = await sendRefund(stripe.refunds, {
      paymentIntentId: payment.stripe_payment_intent_id,
      paidCents: calcRefundCents(Number(payment.amount), 100),
      owedCents: calcRefundCents(Number(payment.amount), policy.percent),
      cancelledAt: booking.cancelled_at,
    });
  } catch (err) {
    console.error("[refund] Stripe error:", errorMessage(err));
    // Once a bank has turned a refund down, Stripe won't send another to that card.
    if (/previous attempt to refund/i.test(errorMessage(err))) {
      return { success: false, error: "Their bank has already turned this refund down, and Stripe won’t send it to that card again. Pay them back another way, then record it here." };
    }
    return { success: false, error: `Stripe refund failed: ${errorMessage(err)}` };
  }

  const returned = sent.returnedCents / 100;
  after(() => emailRefundIssued(bookingId, returned, policy.percent));

  const { error: recordError } = await supabase
    .from("payments")
    .update({ payment_status: "refunded", refunded_amount: sent.totalCents / 100 })
    .eq("id", payment.id);
  if (recordError) console.error("[refund] record:", recordError.message);
  else await stampRow("payments", payment.id, { refunded_at: new Date().toISOString() });

  const room = Array.isArray(booking.workspaces) ? booking.workspaces[0] : booking.workspaces;
  await recordAudit({
    actor,
    action: "booking.refund",
    entity: "payment",
    entityId: payment.id,
    summary: `${sent.sentCents ? "Refunded" : "Recorded a refund Stripe had already sent:"} $${returned.toFixed(2)} (${policy.label}) on ${describeBooking({ room: (room as { name?: string | null } | null)?.name?.trim() || "Room", start: booking.start_date_time, end: booking.end_date_time })}`,
    meta: { bookingId, percent: policy.percent, amount: returned, sentNow: sent.sentCents / 100, recorded: !recordError },
  });

  revalidateSchedule();
  if (recordError) return { success: true, refunded: true, message: "Refunded in Stripe, but the payment record didn’t update. Send it again to fix the record; it won’t pay twice." };
  if (!sent.sentCents) return { success: true, refunded: true, message: `Stripe had already returned $${returned.toFixed(2)}, so nothing more was sent. The record is up to date now.` };
  return { success: true, refunded: true, message: `${policy.label}: $${returned.toFixed(2)} returned.` };
}
