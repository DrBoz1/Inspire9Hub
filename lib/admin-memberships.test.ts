import { describe, expect, it } from "vitest";
import { incomeByPlan, peopleOn, toSubscriber, worthACall, type RawSubscriber, type Subscriber } from "./admin-memberships";
import { toPlan } from "./admin-plans";

const NOW = new Date("2026-09-20T02:00:00Z");
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();
const plan = (id: string, cents: number, active = true) => toPlan({ id, slug: id, name: id, stripe_price_id: `price_${id}`, amount_cents: cents, currency: "aud", billing_interval: "month", active });
const plans = [plan("resident", 45000), plan("flexi", 15000), plan("empty", 9000), plan("old", 40000, false)];

let n = 0;
const on = (name: string, planId: string | null, over: Partial<RawSubscriber> = {}): Subscriber => toSubscriber({
  id: `s${n++}`, created_at: day(-30), members: { id: name, full_name: name, member_status: "Active", induction_status: "Complete" },
  plan_id: planId, status: "active", current_period_end: day(10), unit_amount_cents: 45000, currency: "aud", billing_interval: "month", ...over,
})!;

describe("reading a membership", () => {
  it("knows whose it is, however the member comes back", () => {
    expect(on("Ada", "resident").member).toMatchObject({ id: "Ada", name: "Ada", status: "Active", induction: "complete", email: null });
    expect(on("Ada", "resident", { members: [{ id: "x", full_name: "Bo" }] }).member.name).toBe("Bo");
    expect(toSubscriber({ id: "s", created_at: day(0), members: null, status: "active", unit_amount_cents: 1, currency: "aud", billing_interval: "month" })).toBeNull();
  });
});

describe("who's on a plan", () => {
  it("lists people who can use the hub now, by name", () => {
    const subs = [on("Zoe", "resident"), on("Ada", "resident", { status: "past_due", current_period_end: day(-2) }), on("Gone", "resident", { status: "canceled" }), on("Late", "resident", { status: "past_due", current_period_end: day(-20) }), on("Hand", null)];
    expect(peopleOn(subs, "resident", NOW).map((s) => s.member.name)).toEqual(["Ada", "Zoe"]);
    expect(peopleOn(subs, null, NOW).map((s) => s.member.name)).toEqual(["Hand"]);
  });
});

describe("what plans bring in", () => {
  it("puts the biggest first, with people set up by hand on their own line", () => {
    const subs = [on("A", "flexi", { unit_amount_cents: 15000 }), on("B", "resident"), on("C", "resident"), on("D", null, { unit_amount_cents: 45000 }), on("E", "old", { unit_amount_cents: 30000 })];
    expect(incomeByPlan(plans, subs, NOW).map((r) => [r.name, r.members, r.cents, r.share])).toEqual([
      ["resident", 2, 90000, 50],
      ["Set up by hand", 1, 45000, 25],
      ["old", 1, 30000, 17],
      ["flexi", 1, 15000, 8],
    ]);
  });

  it("has no shares to give when everyone's on a trial, and nothing at all when nobody's joined", () => {
    expect(incomeByPlan(plans, [on("A", "flexi", { status: "trialing" })], NOW)).toEqual([{ id: "flexi", name: "flexi", members: 1, cents: 0, share: null }]);
    expect(incomeByPlan(plans, [], NOW)).toEqual([]);
  });
});

describe("worth a call", () => {
  it("leads with failed payments, then lapsed, unfinished and leaving, soonest first", () => {
    const subs = [
      on("Leaving later", "flexi", { cancel_at_period_end: true, current_period_end: day(9) }),
      on("Leaving soon", "flexi", { cancel_at_period_end: true, current_period_end: "2026-09-22T00:00:00Z" }),
      on("Fine", "flexi"),
      on("Trial", "flexi", { status: "trialing" }),
      on("Ended", "flexi", { status: "canceled" }),
      on("Unfinished", "flexi", { status: "incomplete", current_period_end: null }),
      on("Lapsed", "flexi", { status: "unpaid" }),
      on("Failed", "flexi", { status: "past_due", current_period_end: "2026-09-18T00:00:00Z" }),
    ];
    expect(worthACall(subs, NOW).map((c) => [c.subscriber.member.name, c.reason, c.text])).toEqual([
      ["Failed", "failed", "Payment failed. Still a member until 25 September"],
      ["Lapsed", "lapsed", "Payment never went through, so their membership has lapsed"],
      ["Unfinished", "unfinished", "Started joining, but the first payment didn’t finish"],
      ["Leaving soon", "leaving", "Leaving on 22 September"],
      ["Leaving later", "leaving", "Leaving on 29 September"],
    ]);
  });

  it("goes by the member's current membership, not one they've since replaced", () => {
    const rejoined = [on("Ada", "flexi", { status: "unpaid", created_at: day(-90) }), on("Ada", "resident", { created_at: day(-5) })];
    expect(worthACall(rejoined, NOW)).toEqual([]);
    const triedAgain = [on("Bo", "flexi", { status: "incomplete", created_at: day(-1) }), on("Bo", "flexi", { status: "canceled", created_at: day(-60) })];
    expect(worthACall(triedAgain, NOW).map((c) => c.reason)).toEqual(["unfinished"]);
  });

  it("says the day in Melbourne", () => {
    expect(worthACall([on("Ada", "flexi", { cancel_at_period_end: true, current_period_end: "2026-09-24T20:00:00Z" })], NOW)[0].text).toBe("Leaving on 25 September");
  });
});
