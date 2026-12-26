import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bookingFlag,
  dayHref,
  dayName,
  daySummary,
  dayTimeline,
  dollars,
  durationLabel,
  filterConditions,
  formatMoney,
  groupByDay,
  isListView,
  longDay,
  refundQuote,
  sanitizeSearch,
  scheduleActions,
  scheduleDay,
  scheduleFilter,
  scheduleHref,
  summarisePayments,
  todayLine,
  toScheduleRow,
  weekDays,
  weekOf,
  weekTitle,
  type BriefBooking,
  type ScheduleRow,
} from "./admin-bookings";

// Tuesday 15 September 2026, 2:30pm in Melbourne (UTC+10).
const NOW = new Date("2026-09-15T04:30:00Z");
const row = (o: Partial<ScheduleRow> = {}): ScheduleRow => ({
  id: "b1", start: "2026-09-16T00:00:00Z", end: "2026-09-16T02:00:00Z", status: "confirmed", roomId: "r1", room: "Dream Room", desk: false,
  member: "Alex Chen", email: "alex@northwind.com", mobile: null, payment: { state: "paid", amount: 24, refunded: null, canRefundOnline: true }, cancelledAt: null, cancelReason: null, ...o,
});

describe("filters, search and links", () => {
  it("defaults to upcoming", () => {
    expect([scheduleFilter("past"), scheduleFilter("today"), scheduleFilter("nope"), scheduleFilter(undefined)]).toEqual(["past", "upcoming", "upcoming", "upcoming"]);
  });

  it("searches everything unless a filter is chosen", () => {
    expect([scheduleFilter(undefined, "alex"), scheduleFilter("past", "alex")]).toEqual(["all", "past"]);
  });

  it("turns each filter into query conditions", () => {
    expect(filterConditions("upcoming", "N")).toEqual([{ op: "gte", column: "start_date_time", value: "N" }, { op: "neq", column: "booking_status", value: "cancelled" }]);
    expect(filterConditions("past", "N")).toEqual([{ op: "lt", column: "start_date_time", value: "N" }]);
    expect(filterConditions("cancelled", "N")).toEqual([{ op: "eq", column: "booking_status", value: "cancelled" }]);
    expect(filterConditions("all", "N")).toEqual([]);
  });

  it("strips anything that could break the search filter", () => {
    expect(sanitizeSearch("  alex, chen (north)%*\\ ")).toBe("alex chen north");
    expect(sanitizeSearch("x".repeat(80))).toHaveLength(60);
    expect(sanitizeSearch(undefined)).toBe("");
  });

  it("builds links without the defaults", () => {
    expect(scheduleHref({})).toBe("/admin/bookings?view=list");
    expect(scheduleHref({ page: 3 })).toBe("/admin/bookings?view=list&page=3");
    expect(scheduleHref({ filter: "cancelled", q: "alex", page: 2 })).toBe("/admin/bookings?filter=cancelled&q=alex&page=2");
    expect(scheduleHref({ filter: "upcoming", page: 1 })).toBe("/admin/bookings?view=list");
    expect(scheduleHref({ q: "alex" })).toBe("/admin/bookings?q=alex");
    expect(scheduleHref({ q: "alex", filter: "upcoming" })).toBe("/admin/bookings?filter=upcoming&q=alex");
  });
});

describe("payments", () => {
  it("prefers a paid payment, then a refunded one", () => {
    expect(summarisePayments([{ payment_status: "failed", amount: 24 }, { payment_status: "paid", amount: "24.5", stripe_payment_intent_id: "pi_1" }]))
      .toEqual({ state: "paid", amount: 24.5, refunded: null, canRefundOnline: true });
    expect(summarisePayments({ payment_status: "refunded", amount: 24, refunded_amount: 12 })).toEqual({ state: "refunded", amount: 24, refunded: 12, canRefundOnline: false });
    expect(summarisePayments(null)).toEqual({ state: "unpaid", amount: null, refunded: null, canRefundOnline: false });
  });

  it("knows a payment without a Stripe record can't be refunded automatically", () => {
    expect(summarisePayments([{ payment_status: "paid", amount: 24, stripe_payment_intent_id: null }]).canRefundOnline).toBe(false);
  });

  it("reads a booking row and keeps the payment id out of it", () => {
    const r = toScheduleRow({ id: "b1", start_date_time: "s", end_date_time: "e", booking_status: "confirmed", workspace_id: "r1", workspaces: [{ name: "Dream Room", kind: "meeting" }], members: { full_name: "Alex", email: "a@x.com", mobile_number: " " }, payments: [{ payment_status: "paid", amount: 24, stripe_payment_intent_id: "pi_secret" }] });
    expect(r).toMatchObject({ roomId: "r1", room: "Dream Room", desk: false, member: "Alex", mobile: null, payment: { state: "paid", canRefundOnline: true } });
    expect(JSON.stringify(r)).not.toContain("pi_secret");
    expect(r).toMatchObject({ cancelledAt: null, cancelReason: null });
  });
});

describe("labels", () => {
  it("says nothing about an ordinary booking", () => {
    expect(bookingFlag(row(), NOW)).toBeNull();
    expect(bookingFlag(row({ start: "2026-09-14T00:00:00Z", end: "2026-09-14T02:00:00Z" }), NOW)).toBeNull();
  });

  it("names what's out of the ordinary, money owed first", () => {
    const text = (o: Partial<ScheduleRow>) => bookingFlag(row(o), NOW)?.text;
    const pay = (state: ScheduleRow["payment"]["state"], refunded: number | null = null) => ({ state, amount: 24, refunded, canRefundOnline: true });
    expect(text({ status: "cancelled", payment: pay("refund_failed") })).toBe("Refund failed");
    expect(text({ status: "cancelled", payment: pay("refunded", 12) })).toBe("Refunded $12");
    expect(text({ status: "cancelled" })).toBe("Cancelled");
    expect(text({ status: "pending", payment: pay("unpaid") })).toBe("Awaiting payment");
    expect(text({ start: "2026-09-15T04:00:00Z", end: "2026-09-15T05:00:00Z" })).toBe("In use now");
  });

  it("tells a day pass from a room", () => {
    expect(toScheduleRow({ id: "b", start_date_time: "s", end_date_time: "e", booking_status: "confirmed", workspaces: { name: "Desk A1", kind: "desk" } }).desk).toBe(true);
  });
});

describe("what an admin can do", () => {
  it("cancels future bookings, refunds only when paid", () => {
    expect(scheduleActions(row(), NOW)).toEqual({ cancel: true, cancelAndRefund: true, refund: false, refundOffline: false });
    expect(scheduleActions(row({ payment: { state: "unpaid", amount: null, refunded: null, canRefundOnline: false } }), NOW)).toMatchObject({ cancel: true, cancelAndRefund: false });
  });

  it("doesn't cancel what has started or is already cancelled", () => {
    expect(scheduleActions(row({ start: "2026-09-15T04:00:00Z" }), NOW).cancel).toBe(false);
    expect(scheduleActions(row({ status: "cancelled" }), NOW)).toEqual({ cancel: false, cancelAndRefund: false, refund: true, refundOffline: false });
  });

  it("lets an admin retry a member's refund that failed", () => {
    const failed = summarisePayments([{ payment_status: "refund_failed", amount: 24, stripe_payment_intent_id: "pi_1" }]);
    expect(failed).toEqual({ state: "refund_failed", amount: 24, refunded: null, canRefundOnline: true });
    expect(scheduleActions(row({ status: "cancelled", payment: failed }), NOW)).toMatchObject({ refund: true, refundOffline: false });
  });

  it("points to Stripe when there's no online payment to refund", () => {
    expect(scheduleActions(row({ status: "cancelled", payment: { state: "paid", amount: 24, refunded: null, canRefundOnline: false } }), NOW)).toMatchObject({ refund: false, refundOffline: true });
    expect(scheduleActions(row({ status: "cancelled", payment: { state: "refunded", amount: 24, refunded: 24, canRefundOnline: false } }), NOW)).toMatchObject({ refund: false, refundOffline: false });
  });

  it("quotes the refund from the policy", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(refundQuote(row({ start: "2026-09-18T04:30:00Z", payment: { state: "paid", amount: 24.5, refunded: null, canRefundOnline: true } }))).toMatchObject({ percent: 100, cents: 2450 });
    expect(refundQuote(row({ start: "2026-09-15T16:30:00Z", payment: { state: "paid", amount: 24.5, refunded: null, canRefundOnline: true } }))).toMatchObject({ percent: 50, cents: 1225 });
    expect(refundQuote(row({ start: "2026-09-15T05:30:00Z" }))).toMatchObject({ percent: 0, cents: 0 });
  });

  it("quotes a failed refund from when it was cancelled, even after the booking has passed", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const failed = { state: "refund_failed", amount: 24.5, refunded: null, canRefundOnline: true } as const;
    expect(refundQuote(row({ status: "cancelled", start: "2026-09-14T04:30:00Z", cancelledAt: "2026-09-10T04:30:00Z", payment: failed }))).toMatchObject({ percent: 100, cents: 2450 });
  });
  afterEach(() => vi.useRealTimers());
});

describe("formatting and grouping", () => {
  it("formats money and durations", () => {
    expect([formatMoney(24), formatMoney(12.5), formatMoney(null)]).toEqual(["$24.00", "$12.50", "—"]);
    expect([dollars(24), dollars(12.5), dollars(0), dollars(null)]).toEqual(["$24", "$12.50", "$0", "—"]);
    expect([durationLabel("2026-09-16T00:00:00Z", "2026-09-16T00:45:00Z"), durationLabel("2026-09-16T00:00:00Z", "2026-09-16T02:00:00Z"), durationLabel("2026-09-16T00:00:00Z", "2026-09-16T01:30:00Z")])
      .toEqual(["45 min", "2 h", "1 h 30 min"]);
  });

  it("groups by Melbourne day with friendly names", () => {
    const groups = groupByDay([
      row({ id: "a", start: "2026-09-15T01:00:00Z" }),
      row({ id: "b", start: "2026-09-15T13:30:00Z" }), // 11:30pm Tuesday in Melbourne
      row({ id: "c", start: "2026-09-15T14:30:00Z" }), // 12:30am Wednesday
      row({ id: "d", start: "2026-09-14T02:00:00Z" }),
      row({ id: "e", start: "2026-09-20T02:00:00Z" }),
      row({ id: "f", start: "2027-01-05T02:00:00Z" }),
    ], NOW);
    expect(groups.map((g) => [g.label, g.rows.map((r) => r.id).join("")])).toEqual([
      ["Today", "ab"], ["Tomorrow", "c"], ["Yesterday", "d"], ["Sunday 20 September", "e"], ["Tuesday 5 January 2027", "f"],
    ]);
    expect(groups[0].date).toBe("Tuesday 15 September");
  });
});

describe("by day", () => {
  const TODAY = "2026-09-15";
  const brief = (o: Partial<BriefBooking> = {}): BriefBooking => ({ start: "2026-09-15T06:00:00Z", end: "2026-09-15T07:00:00Z", status: "confirmed", room: "Dream Room", desk: false, ...o });

  it("opens on today unless a real day, the list or a search is asked for", () => {
    expect([scheduleDay("2026-10-01", TODAY), scheduleDay("2026-02-30", TODAY), scheduleDay("nope", TODAY), scheduleDay(undefined, TODAY)]).toEqual(["2026-10-01", TODAY, TODAY, TODAY]);
    expect([isListView({}), isListView({ q: " " }), isListView({ filter: "nope" })]).toEqual([false, false, false]);
    expect([isListView({ view: "list" }), isListView({ q: "alex" }), isListView({ filter: "past" })]).toEqual([true, true, true]);
    expect([dayHref(TODAY, TODAY), dayHref("2026-09-16", TODAY)]).toEqual(["/admin/bookings", "/admin/bookings?day=2026-09-16"]);
  });

  it("names days and weeks, with the year only when it's another one", () => {
    expect([dayName(TODAY, TODAY), dayName("2026-09-16", TODAY), dayName("2026-09-14", TODAY), dayName("2026-09-20", TODAY)]).toEqual(["Today", "Tomorrow", "Yesterday", null]);
    expect([longDay(TODAY, TODAY), longDay("2027-01-05", TODAY)]).toEqual(["Tuesday 15 September", "Tuesday 5 January 2027"]);
    // Sunday belongs to the week that's ending, not the next one.
    expect([weekOf("2026-09-20")[0], weekOf("2026-09-14")[0]]).toEqual(["2026-09-14", "2026-09-14"]);
    expect([weekTitle(TODAY, TODAY), weekTitle("2026-10-01", TODAY), weekTitle("2027-01-05", TODAY)]).toEqual(["14 to 20 September", "28 September to 4 October", "4 to 10 January 2027"]);
  });

  it("counts room bookings by Melbourne day, leaving out desks and cancellations", () => {
    const week = weekDays(TODAY, [brief(), brief({ desk: true }), brief({ status: "cancelled" }), brief({ status: "pending" }), brief({ start: "2026-09-15T14:30:00Z" })], TODAY); // the last is 12:30am on Wednesday
    expect(week.map((d) => `${d.weekday} ${d.date} ${d.count} ${d.when}`)).toEqual(["Mon 14 0 past", "Tue 15 2 today", "Wed 16 1 later", "Thu 17 0 later", "Fri 18 0 later", "Sat 19 0 later", "Sun 20 0 later"]);
    expect(week.map((d) => d.closed)).toEqual([false, false, false, false, false, false, true]);
    expect(weekDays(TODAY, [brief({ start: "2026-09-20T02:00:00Z" })], TODAY)[6]).toMatchObject({ count: 1, closed: false });
  });

  it("sums up today and any other day", () => {
    expect(todayLine([], NOW)).toBe("No rooms are booked today.");
    expect(todayLine([], new Date("2026-09-20T02:00:00Z"))).toBe("The hub is closed today.");
    expect(todayLine([brief(), brief({ start: "2026-09-15T04:00:00Z", end: "2026-09-15T05:00:00Z" }), brief({ desk: true })], NOW)).toBe("2 room bookings today, 1 in use right now. Next is Dream Room at 4:00 pm.");
    expect(daySummary([row(), row({ desk: true, payment: { state: "paid", amount: 12.5, refunded: null, canRefundOnline: true } }), row({ status: "cancelled" })], "2026-09-16")).toBe("1 room booking, 1 day pass, $36.50 paid");
    expect([daySummary([], "2026-09-16"), daySummary([], "2026-09-20")]).toEqual(["Nothing booked. Every room is free.", "No bookings."]);
  });

  it("lays out every room, booked or not, in the order given", () => {
    const rooms = [{ id: "r2", name: "Pool Room" }, { id: "r1", name: "Dream Room" }];
    const tomorrow = dayTimeline(rooms, [row()], "2026-09-16", NOW);
    expect(tomorrow.rooms.map((r) => `${r.name}: ${r.status}`)).toEqual(["Pool Room: Free all day", "Dream Room: 2 h booked"]);
    expect(tomorrow.rooms[1].bookings[0]).toMatchObject({ id: "b1", kind: "upcoming", from: 600, to: 720 });
    expect(tomorrow.now).toBeNull();
    expect(dayTimeline(rooms, [row({ start: "2026-09-14T00:00:00Z", end: "2026-09-14T02:00:00Z" })], "2026-09-14", NOW).rooms[1].bookings[0].kind).toBe("finished");
    expect(dayTimeline(rooms, [], TODAY, NOW).now?.minutes).toBe(870);
  });
});
