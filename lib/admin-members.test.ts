import { describe, expect, it } from "vitest";
import { bookedToday, isQuiet, matchesFilter, memberCounts, passStatus, searchMembers, toMemberDetails, toMemberRow, todayNote, visitDay, visitSummary, type MemberRow, type RawMember } from "./admin-members";

/** Tuesday 9 February 2027, 11:20 am in Melbourne. */
const NOW = new Date("2027-02-09T00:20:00Z");

const rows: MemberRow[] = [
  toMemberRow({ id: "1", full_name: "Alex Chen", email: "alex@northwind.com", company_name: "Northwind", member_status: "Active", induction_status: "Complete" }),
  toMemberRow({ id: "2", full_name: "Sam Taylor", email: "sam@taylor.dev", mobile_number: "0412 345 678", member_status: "Inactive", induction_status: "Submitted" }),
  toMemberRow({ id: "3", full_name: " ", member_status: "Suspended", induction_status: null }),
  toMemberRow({ id: "4", full_name: "Priya Nair", company_name: "Studio Nine", member_status: null, induction_status: "Pending" }),
];

describe("member list", () => {
  it("reads rows with sensible defaults", () => {
    expect(rows[2]).toEqual({ id: "3", name: "New member", email: null, company: null, mobile: null, status: "Suspended", induction: "not_started", today: [], next: null, last: null });
    expect(rows[3].status).toBe("Inactive");
  });

  it("filters and counts", () => {
    expect(memberCounts(rows, NOW)).toEqual({ all: 4, active: 1, inactive: 2, suspended: 1, review: 1, quiet: 1 });
    expect(rows.filter((r) => matchesFilter(r, "review", NOW)).map((r) => r.id)).toEqual(["2"]);
  });

  it("searches name, email, company and mobile", () => {
    expect(searchMembers(rows, "northwind").map((r) => r.id)).toEqual(["1"]);
    expect(searchMembers(rows, "TAYLOR.DEV").map((r) => r.id)).toEqual(["2"]);
    expect(searchMembers(rows, "0412").map((r) => r.id)).toEqual(["2"]);
    expect(searchMembers(rows, "  ")).toHaveLength(4);
  });

  it("finds a phone number however it's spaced, and names by their parts", () => {
    for (const q of ["0412345678", "0412 345", "(0412) 345-678", "345678"]) expect(searchMembers(rows, q).map((r) => r.id), q).toEqual(["2"]);
    expect(searchMembers(rows, "nair studio").map((r) => r.id)).toEqual(["4"]);
    expect(searchMembers(rows, "alex studio")).toHaveLength(0);
  });
});

describe("visits", () => {
  // Melbourne is UTC+11 here, so 9 am on the 9th is 22:00 on the 8th.
  const visit = (start: string, end: string, name: string | null = "Dream Room") => ({ start_date_time: `2027-02-${start}:00Z`, end_date_time: `2027-02-${end}:00Z`, workspaces: { name } });
  const member = (name: string, over: Partial<RawMember> = {}) => toMemberRow({ id: name, full_name: name, member_status: "Active", induction_status: "Complete", ...over });

  it("names the day the way someone would say it", () => {
    const day = (iso: string) => visitDay(iso, NOW);
    expect(["2027-02-09T09:00:00Z", "2027-02-09T22:00:00Z", "2027-02-08T01:00:00Z"].map(day)).toEqual(["today", "tomorrow", "yesterday"]);
    expect([day("2027-02-12T01:00:00Z"), day("2027-02-16T01:00:00Z"), day("2027-02-05T01:00:00Z"), day("2026-11-12T01:00:00Z")]).toEqual(["Friday", "16 February", "5 February", "12 November 2026"]);
  });

  it("says when someone's next in, or was last", () => {
    expect(visitSummary(member("a", { next: [visit("08T23:00", "09T02:00")] }), NOW)).toEqual({ label: "Booked in now,", when: "until 1:00 pm" });
    expect(visitSummary(member("a", { next: [visit("09T22:00", "09T23:00")], last: [visit("01T00:00", "01T01:00")] }), NOW)).toEqual({ label: "Next in", when: "tomorrow, 9:00 am" });
    expect(visitSummary(member("a", { last: [visit("01T00:00", "01T01:00")] }), NOW)).toEqual({ label: "Last visit", when: "1 February" });
    expect(visitSummary(member("a"), NOW)).toBeNull();
  });

  it("lists who's booked in today once each, finished ones last", () => {
    const rows = [
      member("Finished", { today: [visit("08T21:00", "08T22:00")] }),
      member("Later", { today: [visit("09T03:00", "09T04:00", null)] }),
      member("Twice", { today: [visit("08T21:00", "08T22:00"), visit("08T23:00", "09T02:00", "Pool Room")] }),
      member("Elsewhere"),
    ];
    expect(bookedToday(rows, NOW).map((p) => [p.row.name, p.state, p.visit.room])).toEqual([["Twice", "now", "Pool Room"], ["Later", "later", "Room"], ["Finished", "finished", "Dream Room"]]);
    expect(todayNote(rows, NOW)).toBe("1 right now, 1 still to come.");
    expect(todayNote([rows[0]], NOW)).toBe("All finished for the day.");
  });

  it("points to whoever's next when nobody's in today", () => {
    const rows = [member("Priya", { next: [visit("12T01:00", "12T02:00")] }), member("Tom", { next: [visit("09T22:00", "09T23:00")] })];
    expect(todayNote(rows, NOW)).toBe("Next is Tom, tomorrow at 9:00 am.");
    expect(todayNote([member("Priya")], NOW)).toContain("Nobody has anything booked");
  });

  it("calls someone quiet after two months with nothing booked, but only if they could come", () => {
    const longAgo = { start_date_time: "2026-12-01T00:00:00Z", end_date_time: "2026-12-01T01:00:00Z" };
    const justInside = { start_date_time: "2026-12-12T00:00:00Z", end_date_time: "2026-12-12T01:00:00Z" };
    expect(isQuiet(member("a", { last: [longAgo] }), NOW)).toBe(true);
    expect(isQuiet(member("a"), NOW)).toBe(true);
    expect(isQuiet(member("a", { last: [justInside] }), NOW)).toBe(false);
    expect(isQuiet(member("a", { last: [longAgo], next: [visit("12T01:00", "12T02:00")] }), NOW)).toBe(false);
    expect(isQuiet(member("a", { member_status: "Inactive", induction_status: "Pending" }), NOW)).toBe(false);
  });
});

describe("member details", () => {
  const details = toMemberDetails({
    induction: { completion_date: "2026-09-11", acknowledged_terms: true, health_emergency_info: " Alex, 0400 000 000 " },
    bookings: [{ id: "b1", start_date_time: "s", end_date_time: "e", booking_status: "confirmed", workspaces: [{ name: "Dream Room" }] }],
    payments: [{ id: "p1", amount: "24.50", refunded_amount: null, payment_date: "2026-09-10", payment_status: "paid", payment_method: "card" }],
    passes: [{ id: "x1", pass_type: "day_pass", issued_date: "2026-09-01", expiry_date: "2026-09-02", pass_status: "active" }],
  });

  it("reads everything the panel shows", () => {
    expect(details.induction).toEqual({ submittedOn: "2026-09-11", acknowledged: true, emergency: "Alex, 0400 000 000" });
    expect(details.bookings[0]).toMatchObject({ room: "Dream Room", status: "confirmed" });
    expect(details.payments[0]).toMatchObject({ amount: 24.5, refunded: null, method: "card" });
    expect(details.passes[0].type).toBe("day pass");
    expect(details.bookingCount).toBe(1);
  });

  it("adds up what they've spent, less what went back", () => {
    const pay = (id: string, amount: number, payment_status: string, refunded_amount: number | null = null) => ({ id, amount, payment_status, refunded_amount });
    const { spent, bookingCount } = toMemberDetails({ induction: null, bookings: [], bookingCount: 35, passes: [], payments: [pay("1", 50, "paid"), pay("2", 40, "refunded", 20), pay("3", 30, "refunded")] });
    expect([spent, bookingCount]).toEqual([70, 35]);
  });

  it("copes with a member who never submitted an induction", () => {
    expect(toMemberDetails({ induction: null, bookings: [], payments: [], passes: [] }).induction).toBeNull();
  });

  it("shows passes past their expiry as expired", () => {
    expect(passStatus(details.passes[0], "2026-09-15")).toBe("expired");
    expect(passStatus(details.passes[0], "2026-09-02")).toBe("active");
    expect(passStatus({ ...details.passes[0], status: "revoked" }, "2026-09-15")).toBe("revoked");
  });
});

describe("a member's plan in their profile panel", () => {
  const base = { induction: null, bookings: [], payments: [], passes: [] };
  const sub = (status: string, created_at: string, plan: string) => ({
    plan_id: "p", status, created_at, plans: { name: plan }, cancel_at_period_end: false, current_period_end: "2026-10-04T00:00:00Z",
    ended_at: null, unit_amount_cents: 45000, quantity: 1, currency: "aud", billing_interval: "month", interval_count: 1,
  });

  it("shows the plan they're paying for now, not an older cancelled one", () => {
    const details = toMemberDetails({ ...base, subscriptions: [sub("canceled", "2026-09-10T00:00:00Z", "Flexi"), sub("active", "2025-01-01T00:00:00Z", "Resident desk")] });
    expect(details.membership).toMatchObject({ planName: "Resident desk", status: "active", unitAmountCents: 45000 });
  });

  it("has no plan to show before billing is set up, or for someone who never joined", () => {
    expect(toMemberDetails(base).membership).toBeNull();
    expect(toMemberDetails({ ...base, subscriptions: [] }).membership).toBeNull();
  });
});
