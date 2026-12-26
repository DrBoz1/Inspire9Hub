import { afterEach, describe, expect, it, vi } from "vitest";
import { HUB_FULL_REFUND_REASON, calcRefundCents, getRefundPolicy, refundOwed } from "./refund-policy";

describe("refund amount", () => {
  it("rounds to the cent, not the dollar", () => {
    // Rounding whole dollars first turned $12.50 into a $13 refund, more than was paid.
    expect(calcRefundCents(12.5, 100)).toBe(1250);
    expect(calcRefundCents(24.5, 50)).toBe(1225);
    expect(calcRefundCents(12, 50)).toBe(600);
    expect(calcRefundCents(19.99, 100)).toBe(1999);
    expect(calcRefundCents(24, 0)).toBe(0);
  });

  it("never refunds more than was paid", () => {
    for (const amount of [0.01, 6, 12.5, 19.99, 24.75, 99.95, 180]) {
      expect(calcRefundCents(amount, 100)).toBeLessThanOrEqual(Math.round(amount * 100));
      expect(calcRefundCents(amount, 50)).toBeLessThanOrEqual(Math.ceil(amount * 50));
    }
  });
});

describe("refund policy", () => {
  afterEach(() => vi.useRealTimers());
  const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

  it("follows the 48 hour and 4 hour tiers", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-15T00:00:00Z"));
    expect(getRefundPolicy(hoursFromNow(72)).percent).toBe(100);
    expect(getRefundPolicy(hoursFromNow(48)).percent).toBe(100);
    expect(getRefundPolicy(hoursFromNow(10)).percent).toBe(50);
    expect(getRefundPolicy(hoursFromNow(4)).percent).toBe(50);
    expect(getRefundPolicy(hoursFromNow(2))).toMatchObject({ percent: 0, label: "No Refund" });
    expect(getRefundPolicy(hoursFromNow(-1)).description).toContain("already started");
  });
});

describe("refund owed on a cancelled booking", () => {
  afterEach(() => vi.useRealTimers());
  const start = "2026-09-18T00:00:00Z";

  it("is settled when it was cancelled, however late it's sent", () => {
    vi.useFakeTimers();
    // A day after the booking: judged from now, all of these would be nothing.
    vi.setSystemTime(new Date("2026-09-19T00:00:00Z"));
    expect(refundOwed({ start, cancelledAt: "2026-09-15T00:00:00Z" }).percent).toBe(100);
    expect(refundOwed({ start, cancelledAt: "2026-09-17T10:00:00Z" }).percent).toBe(50);
    expect(refundOwed({ start, cancelledAt: "2026-09-17T22:00:00Z" }).percent).toBe(0);
  });

  it("is everything when the hub cancelled with a full refund, however short the notice", () => {
    expect(refundOwed({ start, cancelledAt: "2026-09-17T23:00:00Z", cancelReason: HUB_FULL_REFUND_REASON }).percent).toBe(100);
    expect(refundOwed({ start, cancelledAt: "2026-09-17T23:00:00Z", cancelReason: "Cancelled by an admin, no refund issued" }).percent).toBe(0);
  });

  it("falls back to now when nobody recorded the time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-17T10:00:00Z"));
    expect([refundOwed({ start }), refundOwed({ start, cancelledAt: null }), refundOwed({ start, cancelledAt: "nonsense" })].map((p) => p.percent)).toEqual([50, 50, 50]);
  });
});
