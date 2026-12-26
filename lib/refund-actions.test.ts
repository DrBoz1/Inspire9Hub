import { beforeEach, describe, expect, it, vi } from "vitest";

/** Everything that gives money back, or hears that it didn't arrive, run whole against a stand-in database and Stripe. */
type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({
  db: {} as Record<string, Row[]>,
  failUpdate: null as null | ((table: string, fields: Row) => boolean),
  refunds: [] as { amount: number; status: string; created: number }[],
  stripe: { refuse: false, loseReply: false, listDown: false, resend: false },
  emails: [] as unknown[][],
  alerts: [] as { headline: string; action?: string; facts?: Record<string, unknown> }[],
}));

vi.mock("@/lib/supabase/admin", () => {
  const from = (table: string) => {
    const tests: ((r: Row) => boolean)[] = [];
    let fields: Row | null = null;
    const run = () => {
      if (fields && h.failUpdate?.(table, fields)) return { data: null, error: { message: "not saved" } };
      const rows = (h.db[table] ??= []).filter((r) => tests.every((t) => t(r)));
      if (fields) rows.forEach((r) => Object.assign(r, fields));
      return { data: rows.map((r) => ({ ...r })), error: null };
    };
    const one = async () => {
      const { data, error } = run();
      return { data: data?.[0] ?? null, error };
    };
    const query = {
      select: () => query,
      update: (f: Row) => ((fields = f), query),
      insert: async (r: Row) => ((h.db[table] ??= []).push(r), { error: null }),
      eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), query),
      neq: (k: string, v: unknown) => (tests.push((r) => r[k] !== v), query),
      in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), query),
      single: one,
      maybeSingle: one,
      then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, no),
    };
    return query;
  };
  return { createAdminClient: () => ({ from }) };
});
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "member-1" } } }) } }) }));
vi.mock("@/lib/admin-guard", () => ({ requireAdmin: async () => ({ user: { id: "admin-1", email: "staff@example.com" } }) }));
vi.mock("@/lib/stripe", () => ({
  stripe: {
    refunds: {
      list: async () => {
        if (h.stripe.listDown) throw new Error("timeout");
        return { data: h.refunds.map((r) => ({ ...r })) };
      },
      create: async ({ amount }: { amount: number }) => {
        // As Stripe really does it: one refund turned down by the bank, and that card gets no more.
        if (!h.stripe.resend && h.refunds.some((r) => r.status === "failed")) throw Object.assign(new Error("A previous attempt to refund charge ch_1 to card card_1 failed"), { statusCode: 400, headers: {} });
        if (h.stripe.refuse) throw Object.assign(new Error("card network down"), { statusCode: 402, headers: {} });
        const refund = { amount, status: "succeeded", created: Math.floor(Date.now() / 1000) };
        h.refunds.push(refund);
        if (h.stripe.loseReply) throw new Error("socket hang up");
        return refund;
      },
    },
  },
}));
vi.mock("@/lib/notify-staff", () => ({ notifyStaff: async (alert: (typeof h.alerts)[number]) => void h.alerts.push(alert) }));
vi.mock("next/server", () => ({ after: (work: () => unknown) => void work() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("@/lib/email/booking-notices", () => ({
  emailBookingCancelled: async (...args: unknown[]) => void h.emails.push(["cancelled", ...args]),
  emailRefundIssued: async (...args: unknown[]) => void h.emails.push(["refunded", ...args]),
}));

import { cancelConfirmedBooking } from "@/app/(dashboard)/bookings/actions";
import type Stripe from "stripe";
import { recordFailedRefund } from "@/lib/refund-failed";
import { SLOT_TAKEN_REASON } from "@/lib/refund-policy";
import { cancelAndRefundBooking, cancelBookingAsAdmin, issueRefund, recordRefundByHand } from "@/app/(admin)/admin/bookings/actions";

const ID = "11111111-1111-4111-8111-111111111111";
const payment = () => h.db.payments[0];
const sentBack = () => h.refunds.reduce((t, r) => t + r.amount, 0);

/** A $60 booking starting this many hours from now. */
function booked(hours: number) {
  const start = Date.now() + hours * 3_600_000;
  const booking = { id: ID, member_id: "member-1", booking_status: "confirmed", start_date_time: new Date(start).toISOString(), end_date_time: new Date(start + 3_600_000).toISOString(), workspaces: { name: "Dream Room" }, members: { full_name: "Sam Lee", email: "sam@example.com" } };
  h.db = {
    bookings: [booking],
    payments: [{ id: "pay-1", bookings: booking, booking_id: ID, amount: 60, payment_status: "paid", stripe_payment_intent_id: "pi_1", refunded_amount: null }],
  };
}

beforeEach(() => {
  Object.assign(h, { refunds: [], stripe: { refuse: false, loseReply: false, listDown: false, resend: false }, emails: [], alerts: [], failUpdate: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("a member cancelling", () => {
  it.each([[72, 60], [24, 30], [2, 0]])("%i hours ahead gets $%i back", async (hours, dollars) => {
    booked(hours);
    expect(await cancelConfirmedBooking(ID)).toMatchObject({ success: true });
    expect(sentBack()).toBe(dollars * 100);
    expect(h.db.bookings[0].booking_status).toBe("cancelled");
    expect(payment()).toMatchObject(dollars ? { payment_status: "refunded", refunded_amount: dollars } : { payment_status: "paid" });
  });

  it("twice at once is one cancellation and one refund", async () => {
    booked(24);
    const results = await Promise.all([cancelConfirmedBooking(ID), cancelConfirmedBooking(ID)]);
    expect(results.filter((r) => "success" in r)).toHaveLength(1);
    expect(sentBack()).toBe(3000);
    expect(payment().payment_status).toBe("refunded");
    expect(h.emails).toHaveLength(1);
  });

  it("isn't paid again by staff when Stripe's reply was lost", async () => {
    booked(24);
    h.stripe.loseReply = true;
    await cancelConfirmedBooking(ID);
    expect(payment().payment_status).toBe("refund_failed");
    h.stripe.loseReply = false;
    const again = await issueRefund(ID);
    expect(again.message).toContain("already returned $30.00");
    expect(sentBack()).toBe(3000);
    expect(payment()).toMatchObject({ payment_status: "refunded", refunded_amount: 30 });
  });

  it("isn't told the refund failed when only our record did", async () => {
    booked(72);
    h.failUpdate = (table, fields) => table === "payments" && fields.payment_status === "refunded";
    await cancelConfirmedBooking(ID);
    expect(payment().payment_status).toBe("paid");
    expect(h.emails[0][3]).toMatchObject({ kind: "refunded", amountAUD: 60 });
    h.failUpdate = null;
    await issueRefund(ID);
    expect(sentBack()).toBe(6000);
    expect(payment().payment_status).toBe("refunded");
  });
});

describe("staff cancelling", () => {
  it("with a refund gives everything back, however late", async () => {
    booked(2);
    expect(await cancelAndRefundBooking(ID)).toMatchObject({ success: true, refunded: true });
    expect(sentBack()).toBe(6000);
    expect(payment()).toMatchObject({ payment_status: "refunded", refunded_amount: 60 });
  });

  it("can send it again in full after Stripe refuses", async () => {
    booked(24);
    h.stripe.refuse = true;
    expect(await cancelAndRefundBooking(ID)).toMatchObject({ success: true, refunded: false });
    expect(payment().payment_status).toBe("refund_failed");
    h.stripe.refuse = false;
    expect(await issueRefund(ID)).toMatchObject({ success: true, message: "Full Refund: $60.00 returned." });
    expect(sentBack()).toBe(6000);
  });

  it("without a refund sends nothing", async () => {
    booked(72);
    expect(await cancelBookingAsAdmin(ID)).toMatchObject({ success: true });
    expect(sentBack()).toBe(0);
    expect(payment().payment_status).toBe("paid");
  });
});

describe("a refund the bank turns down later", () => {
  const DAYS_LATER = new Date(Date.now() + 5 * 86_400_000);
  const seconds = (d: Date) => Math.floor(d.getTime() / 1000);
  /** The bank turns down the latest refund, and Stripe tells us. */
  const turnedDown = (now = DAYS_LATER) => {
    const refund = h.refunds.at(-1)!;
    refund.status = "failed";
    return recordFailedRefund({ id: "re_1", payment_intent: "pi_1", failure_reason: "expired_or_canceled_card", ...refund } as unknown as Stripe.Refund, seconds(now), now);
  };

  it("goes back on the schedule, tells the team, and says what to do when the card won't take it", async () => {
    booked(24);
    await cancelConfirmedBooking(ID);
    expect(await turnedDown()).toMatchObject({ ok: true });
    expect(payment()).toMatchObject({ payment_status: "refund_failed", refunded_amount: null });
    expect(h.alerts).toHaveLength(1);
    expect(h.alerts[0]).toMatchObject({ headline: "Sam Lee didn’t get their $30.00 back", facts: { "Why it failed": "expired or canceled card", Member: "sam@example.com" } });
    expect(await issueRefund(ID)).toMatchObject({ success: false, error: expect.stringContaining("Pay them back another way") });
    expect(payment().payment_status).toBe("refund_failed");
  });

  it("changes nothing when the news arrives after it was sent again", async () => {
    booked(24);
    await cancelConfirmedBooking(ID);
    const first = h.refunds[0];
    await turnedDown();
    h.stripe.resend = true;
    await issueRefund(ID);
    h.alerts = [];
    const repeat = { id: "re_1", payment_intent: "pi_1", ...first } as unknown as Stripe.Refund;
    expect(await recordFailedRefund(repeat, seconds(DAYS_LATER), DAYS_LATER)).toMatchObject({ ok: true });
    expect(payment()).toMatchObject({ payment_status: "refunded", refunded_amount: 30 });
    expect(h.alerts).toHaveLength(0);
  });

  it("waits when it fails before we've saved that it was sent", async () => {
    booked(24);
    await cancelConfirmedBooking(ID);
    payment().payment_status = "paid";
    expect(await turnedDown(new Date())).toMatchObject({ ok: false, retry: true });
    expect(payment().payment_status).toBe("paid");
    expect(h.alerts).toHaveLength(0);
    // Stripe asks again; by now it's saved.
    Object.assign(payment(), { payment_status: "refunded", refunded_amount: 30 });
    await turnedDown();
    expect(payment().payment_status).toBe("refund_failed");
  });

  it("asks Stripe to try again when the database can't save it", async () => {
    booked(24);
    await cancelConfirmedBooking(ID);
    h.failUpdate = (table) => table === "payments";
    expect(await turnedDown()).toMatchObject({ ok: false, retry: true });
    expect(h.alerts).toHaveLength(0);
  });

  it("keeps an earlier refund on the record, and owes only what bounced", async () => {
    booked(24);
    h.refunds.push({ amount: 1000, status: "succeeded", created: Math.floor(Date.now() / 1000) - 86_400 });
    await cancelConfirmedBooking(ID);
    expect(payment().refunded_amount).toBe(40);
    await turnedDown();
    expect(payment()).toMatchObject({ payment_status: "refund_failed", refunded_amount: 10 });
    await recordRefundByHand(ID, "");
    expect(payment()).toMatchObject({ payment_status: "refunded", refunded_amount: 40 });
  });

  it("owes a taken slot in full, however close the booking was", async () => {
    booked(1);
    Object.assign(h.db.bookings[0], { booking_status: "cancelled", cancelled_at: new Date(Date.now() - 60_000).toISOString(), cancel_reason: SLOT_TAKEN_REASON });
    Object.assign(payment(), { payment_status: "refunded", refunded_amount: 60 });
    h.refunds.push({ amount: 6000, status: "succeeded", created: Math.floor(Date.now() / 1000) });
    await turnedDown();
    await recordRefundByHand(ID, "");
    expect(payment()).toMatchObject({ payment_status: "refunded", refunded_amount: 60 });
  });

  it("isn't raised again by old news once staff have paid another way", async () => {
    booked(24);
    await cancelConfirmedBooking(ID);
    await turnedDown();
    expect(await recordRefundByHand(ID, "  Bank   transfer ")).toEqual({ success: true, refunded: true });
    expect(payment()).toMatchObject({ payment_status: "refunded", refunded_amount: 30 });
    expect(h.db.admin_audit.at(-1)).toMatchObject({ action: "booking.refund_by_hand", summary: expect.stringContaining("$30.00 paid back by hand (Bank transfer)") });
    h.alerts = [];
    const failedEarlier = new Date(Date.now() - 3_600_000);
    h.refunds[0].created = seconds(new Date(Date.now() - 7_200_000));
    expect(await turnedDown(failedEarlier)).toMatchObject({ ok: true });
    expect(payment().payment_status).toBe("refunded");
    expect(h.alerts).toHaveLength(0);
    expect(h.refunds).toHaveLength(1);
  });

  // The timings from a real run: staff recorded it 72 seconds after it failed.
  it("isn't raised again even when staff were quick", async () => {
    booked(72);
    await cancelConfirmedBooking(ID);
    const sent = Date.now() - 200_000;
    h.refunds[0].created = seconds(new Date(sent));
    const failed = new Date(sent + 127_000);
    Object.assign(payment(), { payment_status: "refunded", refunded_amount: 60, refunded_at: new Date(sent + 199_000).toISOString() });
    expect(await turnedDown(failed)).toMatchObject({ ok: true });
    expect(payment().payment_status).toBe("refunded");
  });

  it("is still raised when it failed before we'd saved that it was sent", async () => {
    booked(72);
    await cancelConfirmedBooking(ID);
    const sent = Date.parse(payment().refunded_at as string) - 5_000;
    h.refunds[0].created = seconds(new Date(sent));
    await turnedDown(new Date(sent + 2_000));
    expect(payment().payment_status).toBe("refund_failed");
  });

  it("only emails when the booking is still going ahead, or isn't ours", async () => {
    booked(72);
    h.refunds.push({ amount: 500, status: "succeeded", created: Math.floor(Date.now() / 1000) });
    expect(await turnedDown()).toMatchObject({ ok: true });
    expect(payment().payment_status).toBe("paid");
    h.db.payments = [];
    expect(await turnedDown()).toMatchObject({ ok: true });
    expect(h.alerts.map((a) => a.headline)).toEqual(["Sam Lee didn’t get their $5.00 back", "$5.00 came back, and it isn’t for a booking we know"]);
  });
});

describe("recording a refund paid another way", () => {
  it("warns when Stripe had sent it after all", async () => {
    booked(24);
    h.stripe.loseReply = true;
    await cancelConfirmedBooking(ID);
    const result = await recordRefundByHand(ID, "");
    expect(result).toMatchObject({ success: true, refunded: false });
    expect(result.message).toContain("paid twice");
    expect(payment()).toMatchObject({ payment_status: "refunded", refunded_amount: 30 });
  });

  it("records nothing when Stripe can't be asked", async () => {
    booked(24);
    h.stripe.refuse = true;
    await cancelConfirmedBooking(ID);
    h.stripe.listDown = true;
    expect(await recordRefundByHand(ID, "")).toMatchObject({ success: false });
    expect(payment().payment_status).toBe("refund_failed");
  });

  it("counts once when two people record it together", async () => {
    booked(24);
    h.stripe.refuse = true;
    await cancelConfirmedBooking(ID);
    const results = await Promise.all([recordRefundByHand(ID, ""), recordRefundByHand(ID, "")]);
    expect(results.filter((r) => r.success)).toHaveLength(1);
  });

  it("is refused when nothing is owed, or the booking is still on", async () => {
    booked(72);
    expect(await recordRefundByHand(ID, "")).toMatchObject({ success: false, error: expect.stringContaining("Cancel the booking") });
    booked(2);
    await cancelConfirmedBooking(ID);
    expect(await recordRefundByHand(ID, "")).toMatchObject({ success: false, error: expect.stringContaining("Nothing is owed") });
  });
});
