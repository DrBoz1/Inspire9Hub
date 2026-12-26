import type Stripe from "stripe";

/** The two Stripe calls this needs, so tests can stand in for them. */
type RefundsList = {
  list(params: Stripe.RefundListParams): PromiseLike<{ data: Pick<Stripe.Refund, "amount" | "status" | "created">[] }>;
};
type RefundsApi = RefundsList & {
  create(params: Stripe.RefundCreateParams, options: Stripe.RequestOptions): PromiseLike<Pick<Stripe.Refund, "status">>;
};

export type RefundRequest = {
  paymentIntentId: string;
  /** Everything the member paid. */
  paidCents: number;
  /** What cancelling gives back. */
  owedCents: number;
  /** When the booking was cancelled; unknown for older bookings. */
  cancelledAt?: string | null;
};

export type RefundSent = {
  /** What went out just now. Zero when Stripe had already sent it. */
  sentCents: number;
  /** What the member has back for this cancellation. */
  returnedCents: number;
  /** Everything ever refunded on the payment, which is what the payment record holds. */
  totalCents: number;
};

/** Stripe's clock and ours differ a little, and Stripe drops the fraction of a second. */
const CLOCK_ALLOWANCE_MS = 60_000;
const MAX_KEYS = 20;

/** Stripe repeating the answer to an earlier request that it definitely turned down. */
function isRepeatedRefusal(err: unknown): boolean {
  const { statusCode, headers } = (err ?? {}) as { statusCode?: number; headers?: Record<string, string> };
  return headers?.["idempotent-replayed"] === "true" && statusCode !== undefined && statusCode >= 400 && statusCode < 500;
}

/** What Stripe has already given back on a payment. Refunds that didn't arrive don't count. */
export async function refundsSoFar(refunds: RefundsList, paymentIntentId: string, cancelledAt?: string | null) {
  const { data } = await refunds.list({ payment_intent: paymentIntentId, limit: 100 });
  const live = data.filter((r) => r.status !== "failed" && r.status !== "canceled");
  const sum = (list: typeof live) => list.reduce((total, r) => total + r.amount, 0);
  // Money returned before the cancellation was for something else, such as a missed
  // member rate, so it doesn't count towards what cancelling gives back.
  const since = cancelledAt ? Date.parse(cancelledAt) - CLOCK_ALLOWANCE_MS : NaN;
  return {
    /** Since the booking was cancelled. */
    returnedCents: sum(Number.isNaN(since) ? live : live.filter((r) => r.created * 1000 >= since)),
    totalCents: sum(live),
    /** Every refund there's ever been, failed ones included. */
    count: data.length,
  };
}

/**
 * Sends a cancelled booking's refund, however many times it's asked to.
 *
 * "It failed" doesn't always mean the money stayed: Stripe can take a refund and
 * the reply get lost. So Stripe is asked what has already gone back, and only the
 * rest is sent. That also covers a refund staff made by hand in the Dashboard.
 * Throws when the refund didn't go through.
 */
export async function sendRefund(refunds: RefundsApi, { paymentIntentId, paidCents, owedCents, cancelledAt }: RefundRequest): Promise<RefundSent> {
  const { returnedCents: already, totalCents: total, count } = await refundsSoFar(refunds, paymentIntentId, cancelledAt);
  const sentCents = Math.max(0, Math.min(owedCents - already, paidCents - total));
  if (sentCents === 0) return { sentCents, returnedCents: already, totalCents: total };

  // The same key until something changes at Stripe, so a double click, or a retry
  // after a lost reply, gets the first refund back instead of making a second.
  const base = `booking-refund-${paymentIntentId}-${count}-${sentCents}`;
  for (let n = 0; ; n++) {
    try {
      const refund = await refunds.create({ payment_intent: paymentIntentId, amount: sentCents }, { idempotencyKey: n ? `${base}-${n}` : base });
      if (refund.status === "failed" || refund.status === "canceled") throw new Error("Stripe couldn’t complete the refund.");
      return { sentCents, returnedCents: already + sentCents, totalCents: total + sentCents };
    } catch (err) {
      // Stripe repeats a saved refusal for a day or more, even once the cause is
      // fixed. Nothing was sent that time, so it's safe to ask again as new.
      if (n < MAX_KEYS && isRepeatedRefusal(err)) continue;
      throw err;
    }
  }
}
