import { describe, expect, it } from "vitest";
import { sendRefund } from "./refund-send";

type Refund = { amount: number; status: string; created: number };
type Saved = { ok: Refund } | { refusal: number };

const CANCELLED = "2026-12-20T01:00:00.500Z";
const at = (iso: string) => Math.floor(Date.parse(iso) / 1000);

/** Behaves as Stripe documents it: a key's first answer, refusals included, is repeated. */
function fakeStripe(refunds: Refund[] = []) {
  const saved = new Map<string, Saved>();
  const next: { refuse?: number; loseReply?: boolean; status?: string } = {};
  const refusal = (statusCode: number, replayed: boolean) =>
    Object.assign(new Error("Stripe said no"), { statusCode, headers: replayed ? { "idempotent-replayed": "true" } : {} });
  return {
    refunds,
    next,
    keys: saved,
    paidBack: () => refunds.filter((r) => r.status !== "failed").reduce((t, r) => t + r.amount, 0),
    async list() {
      return { data: refunds.map((r) => ({ ...r })) };
    },
    async create({ amount }: { amount?: number }, { idempotencyKey = "" }: { idempotencyKey?: string }) {
      const before = saved.get(idempotencyKey);
      if (before) {
        if ("refusal" in before) throw refusal(before.refusal, true);
        return before.ok;
      }
      if (next.refuse) {
        saved.set(idempotencyKey, { refusal: next.refuse });
        throw refusal(next.refuse, false);
      }
      const ok = { amount: amount!, status: next.status ?? "succeeded", created: at(CANCELLED) };
      refunds.push(ok);
      saved.set(idempotencyKey, { ok });
      if (next.loseReply) throw new Error("socket hang up");
      return ok;
    },
  };
}

type Fake = ReturnType<typeof fakeStripe>;
const send = (stripe: Fake, over: Partial<Parameters<typeof sendRefund>[1]> = {}) =>
  sendRefund(stripe as unknown as Parameters<typeof sendRefund>[0], { paymentIntentId: "pi_1", paidCents: 6000, owedCents: 3000, cancelledAt: CANCELLED, ...over });

describe("sending a refund", () => {
  it("sends what's owed", async () => {
    const stripe = fakeStripe();
    expect(await send(stripe)).toEqual({ sentCents: 3000, returnedCents: 3000, totalCents: 3000 });
    expect(stripe.paidBack()).toBe(3000);
  });

  it("doesn't pay twice when Stripe took the refund but the reply was lost", async () => {
    const stripe = fakeStripe();
    stripe.next.loseReply = true;
    await expect(send(stripe)).rejects.toThrow("socket hang up");
    stripe.next.loseReply = false;
    expect(await send(stripe)).toEqual({ sentCents: 0, returnedCents: 3000, totalCents: 3000 });
    expect(stripe.paidBack()).toBe(3000);
  });

  it("doesn't pay twice on a double click", async () => {
    const stripe = fakeStripe();
    await Promise.all([send(stripe), send(stripe)]);
    expect(stripe.paidBack()).toBe(3000);
  });

  it("goes through once the cause of a refusal is fixed, however often it was tried", async () => {
    const stripe = fakeStripe();
    stripe.next.refuse = 402;
    for (let i = 0; i < 3; i++) await expect(send(stripe)).rejects.toThrow("Stripe said no");
    stripe.next.refuse = undefined;
    expect((await send(stripe)).sentCents).toBe(3000);
    expect(stripe.paidBack()).toBe(3000);
  });

  it("stops at a repeated server error, which may have moved the money", async () => {
    const stripe = fakeStripe();
    stripe.next.refuse = 500;
    await expect(send(stripe)).rejects.toThrow();
    stripe.next.refuse = undefined;
    await expect(send(stripe)).rejects.toThrow();
    expect(stripe.keys.size).toBe(1);
    expect(stripe.paidBack()).toBe(0);
  });

  it("counts a refund made by hand, and sends only the rest", async () => {
    const byHand = (amount: number) => fakeStripe([{ amount, status: "succeeded", created: at("2026-12-21T00:00:00Z") }]);
    expect(await send(byHand(3000))).toEqual({ sentCents: 0, returnedCents: 3000, totalCents: 3000 });
    expect(await send(byHand(1000))).toEqual({ sentCents: 2000, returnedCents: 3000, totalCents: 3000 });
  });

  it("counts everything when nobody recorded when it was cancelled", async () => {
    const stripe = fakeStripe([{ amount: 3000, status: "succeeded", created: at("2026-12-01T00:00:00Z") }]);
    expect((await send(stripe, { cancelledAt: null })).sentCents).toBe(0);
  });

  it("keeps money returned before the cancellation separate, but never sends back more than was paid", async () => {
    const earlier = () => fakeStripe([{ amount: 1000, status: "succeeded", created: at("2026-12-01T00:00:00Z") }]);
    expect(await send(earlier())).toEqual({ sentCents: 3000, returnedCents: 3000, totalCents: 4000 });
    expect(await send(earlier(), { owedCents: 6000 })).toEqual({ sentCents: 5000, returnedCents: 5000, totalCents: 6000 });
  });

  it("ignores refunds that failed at the bank, and doesn't report one as sent", async () => {
    const stripe = fakeStripe([{ amount: 3000, status: "failed", created: at("2026-12-21T00:00:00Z") }]);
    expect((await send(stripe)).sentCents).toBe(3000);
    const failing = fakeStripe();
    failing.next.status = "failed";
    await expect(send(failing)).rejects.toThrow("couldn’t complete");
  });
});
