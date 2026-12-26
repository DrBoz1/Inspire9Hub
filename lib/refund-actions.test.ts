import { beforeEach, describe, expect, it, vi } from "vitest";

/** The three buttons that give money back, run whole against a stand-in database and Stripe. */
type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({
  db: {} as Record<string, Row[]>,
  failUpdate: null as null | ((table: string, fields: Row) => boolean),
  refunds: [] as { amount: number; status: string; created: number }[],
  stripe: { refuse: false, loseReply: false },
  emails: [] as unknown[][],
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
      list: async () => ({ data: h.refunds.map((r) => ({ ...r })) }),
      create: async ({ amount }: { amount: number }) => {
        if (h.stripe.refuse) throw Object.assign(new Error("card network down"), { statusCode: 402, headers: {} });
        const refund = { amount, status: "succeeded", created: Math.floor(Date.now() / 1000) };
        h.refunds.push(refund);
        if (h.stripe.loseReply) throw new Error("socket hang up");
        return refund;
      },
    },
  },
}));
vi.mock("next/server", () => ({ after: (work: () => unknown) => void work() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("@/lib/email/booking-notices", () => ({
  emailBookingCancelled: async (...args: unknown[]) => void h.emails.push(["cancelled", ...args]),
  emailRefundIssued: async (...args: unknown[]) => void h.emails.push(["refunded", ...args]),
}));

import { cancelConfirmedBooking } from "@/app/(dashboard)/bookings/actions";
import { cancelAndRefundBooking, cancelBookingAsAdmin, issueRefund } from "@/app/(admin)/admin/bookings/actions";

const ID = "11111111-1111-4111-8111-111111111111";
const payment = () => h.db.payments[0];
const sentBack = () => h.refunds.reduce((t, r) => t + r.amount, 0);

/** A $60 booking starting this many hours from now. */
function booked(hours: number) {
  const start = Date.now() + hours * 3_600_000;
  h.db = {
    bookings: [{ id: ID, member_id: "member-1", booking_status: "confirmed", start_date_time: new Date(start).toISOString(), end_date_time: new Date(start + 3_600_000).toISOString(), workspaces: { name: "Dream Room" } }],
    payments: [{ id: "pay-1", booking_id: ID, amount: 60, payment_status: "paid", stripe_payment_intent_id: "pi_1" }],
  };
}

beforeEach(() => {
  Object.assign(h, { refunds: [], stripe: { refuse: false, loseReply: false }, emails: [], failUpdate: null });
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
