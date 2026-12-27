import { calcRefundCents, refundOwed } from "@/lib/refund-policy";
import { bookingPhase, dateTile, formatBooked, formatClock, formatLongDay, hubDateKey, roomTimelines, type DashRoom, type TimelineRoom } from "@/lib/admin-dashboard";
import { HUB_TIMEZONE } from "@/lib/datetime";
import { isDeskRow } from "@/lib/spaces";
import { addDaysToKey, isDateKey, wallClockToUtc, weekdayOfKey } from "@/features/booking-map/zoned-time";
import { isClosed } from "@/features/booking-map/booking/time";

export type ScheduleFilter = "upcoming" | "past" | "cancelled" | "all";

export const SCHEDULE_FILTERS: { value: ScheduleFilter; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All" },
];

export const SCHEDULE_PAGE_SIZE = 25;

/** A search looks everywhere unless told otherwise: someone's last booking is as likely the one wanted as their next. */
const usualFilter = (q: string): ScheduleFilter => (q ? "all" : "upcoming");

export function scheduleFilter(param: string | undefined, q = ""): ScheduleFilter {
  return SCHEDULE_FILTERS.some((f) => f.value === param) ? (param as ScheduleFilter) : usualFilter(q);
}

export type FilterCondition = { op: "gte" | "gt" | "lt" | "eq" | "neq"; column: string; value: string };

/** The query conditions behind each filter, as data so they can be tested and reused for the counts. */
export function filterConditions(filter: ScheduleFilter, now: string): FilterCondition[] {
  switch (filter) {
    case "upcoming":
      return [{ op: "gte", column: "start_date_time", value: now }, { op: "neq", column: "booking_status", value: "cancelled" }];
    case "past":
      return [{ op: "lt", column: "start_date_time", value: now }];
    case "cancelled":
      return [{ op: "eq", column: "booking_status", value: "cancelled" }];
    default:
      return [];
  }
}

/** Search text safe to drop into a PostgREST `or` filter: its separators and wildcards are stripped. */
export function sanitizeSearch(raw: string | undefined) {
  return (raw ?? "").replace(/[,()%*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** The schedule opens on a day. A search, a filter or a page number only make sense in the full list. */
export function isListView(params: { view?: string; filter?: string; q?: string }) {
  return params.view === "list" || Boolean(sanitizeSearch(params.q)) || SCHEDULE_FILTERS.some((f) => f.value === params.filter);
}

/** The day to show: the one asked for if it's a real date, otherwise today. */
export const scheduleDay = (param: string | undefined, today: string) => (param && isDateKey(param) ? param : today);

export const dayHref = (day: string, today: string) => `/admin/bookings${day === today ? "" : `?day=${day}`}`;

export function scheduleHref({ q = "", filter = usualFilter(q), page = 1 }: { filter?: ScheduleFilter; q?: string; page?: number }) {
  const params = new URLSearchParams();
  if (filter !== usualFilter(q)) params.set("filter", filter);
  if (q) params.set("q", q);
  if (!params.size) params.set("view", "list");
  if (page > 1) params.set("page", String(page));
  return `/admin/bookings?${params}`;
}

// ─── Rows ────────────────────────────────────────────────────────────────────

type Maybe<T> = T | T[] | null | undefined;
const list = <T,>(value: Maybe<T>): T[] => (Array.isArray(value) ? value : value ? [value] : []);
const money = (value: number | string | null | undefined) => {
  const n = value === null || value === undefined || value === "" ? NaN : Number(value);
  return Number.isFinite(n) ? n : null;
};

type RawPayment = { amount?: number | string | null; payment_status?: string | null; refunded_amount?: number | string | null; stripe_payment_intent_id?: string | null };
export type RawScheduleBooking = {
  id: string;
  start_date_time: string;
  end_date_time: string;
  booking_status: string;
  /** Added by add_booking_audit_columns.sql. */
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  workspace_id?: string | null;
  workspaces?: Maybe<{ name?: string | null; kind?: string | null; space_group?: string | null }>;
  members?: Maybe<{ full_name?: string | null; email?: string | null; mobile_number?: string | null }>;
  payments?: Maybe<RawPayment>;
};

export type PaymentSummary = {
  /** refund_failed: a member's automatic refund didn't go through, so the money is still owed. */
  state: "paid" | "refund_failed" | "refunded" | "unpaid";
  amount: number | null;
  refunded: number | null;
  /** Paid through Stripe, so a refund can go back automatically. The payment id itself never leaves the server. */
  canRefundOnline: boolean;
};

export type ScheduleRow = {
  id: string;
  start: string;
  end: string;
  status: string;
  roomId: string | null;
  room: string;
  /** A hot desk booked as a day pass, not a room booked by the hour. */
  desk: boolean;
  member: string;
  email: string | null;
  mobile: string | null;
  payment: PaymentSummary;
  cancelledAt: string | null;
  cancelReason: string | null;
};

export function summarisePayments(payments: Maybe<RawPayment>): PaymentSummary {
  const all = list(payments);
  const paid = all.find((p) => p.payment_status === "paid");
  if (paid) return { state: "paid", amount: money(paid.amount), refunded: null, canRefundOnline: Boolean(paid.stripe_payment_intent_id) };
  const failed = all.find((p) => p.payment_status === "refund_failed");
  if (failed) return { state: "refund_failed", amount: money(failed.amount), refunded: null, canRefundOnline: Boolean(failed.stripe_payment_intent_id) };
  const refunded = all.find((p) => p.payment_status === "refunded");
  if (refunded) return { state: "refunded", amount: money(refunded.amount), refunded: money(refunded.refunded_amount), canRefundOnline: false };
  return { state: "unpaid", amount: null, refunded: null, canRefundOnline: false };
}

export function toScheduleRow(row: RawScheduleBooking): ScheduleRow {
  const room = list(row.workspaces)[0];
  const member = list(row.members)[0];
  return {
    id: row.id,
    start: row.start_date_time,
    end: row.end_date_time,
    status: row.booking_status,
    roomId: row.workspace_id ?? null,
    room: room?.name?.trim() || "Room",
    desk: room ? isDeskRow(room) : false,
    member: member?.full_name?.trim() || "Member",
    email: member?.email?.trim() || null,
    mobile: member?.mobile_number?.trim() || null,
    payment: summarisePayments(row.payments),
    cancelledAt: row.cancelled_at ?? null,
    cancelReason: row.cancel_reason ?? null,
  };
}

/** Only what's out of the ordinary is labelled. A paid, confirmed booking says nothing. */
export function bookingFlag(row: ScheduleRow, now: Date): { tone: "red" | "amber" | "plain"; text: string } | null {
  if (row.payment.state === "refund_failed") return { tone: "red", text: "Refund failed" };
  if (row.status === "cancelled") return { tone: "plain", text: row.payment.state === "refunded" ? `Refunded ${dollars(row.payment.refunded ?? row.payment.amount)}` : "Cancelled" };
  if (row.status === "pending") return { tone: "amber", text: "Awaiting payment" };
  return bookingPhase(row, now) === "in_use" ? { tone: "red", text: "In use now" } : null;
}

/** What an admin can do to a booking right now. Mirrors the checks the server actions make. */
export function scheduleActions(row: ScheduleRow, now: Date) {
  const cancellable = row.status !== "cancelled" && new Date(row.start) > now;
  const owed = row.payment.state === "paid" || row.payment.state === "refund_failed";
  const paidAndCancelled = row.status === "cancelled" && owed;
  return {
    cancel: cancellable,
    cancelAndRefund: cancellable && row.payment.state === "paid",
    refund: paidAndCancelled && row.payment.canRefundOnline,
    refundOffline: paidAndCancelled && !row.payment.canRefundOnline,
  };
}

/** The refund a cancelled booking is due, settled when it was cancelled. */
export function refundQuote(row: ScheduleRow) {
  const policy = refundOwed(row);
  const cents = row.payment.amount === null ? 0 : calcRefundCents(row.payment.amount, policy.percent);
  return { percent: policy.percent, label: policy.label, description: policy.description, cents };
}

// ─── Formatting ──────────────────────────────────────────────────────────────

export const formatMoney = (amount: number | null) => (amount === null ? "—" : `$${amount.toFixed(2)}`);

/** "$120", or "$37.50" when there are cents: easier to scan down a list than two noughts on every row. */
export const dollars = (amount: number | null) => (amount === null ? "—" : `$${Number.isInteger(amount) ? amount : amount.toFixed(2)}`);

export function durationLabel(start: string, end: string) {
  const minutes = Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export const STATUS_LABELS: Record<string, string> = {
  confirmed: "Confirmed",
  pending: "Awaiting payment",
  cancelled: "Cancelled",
  completed: "Completed",
};

/** Rows keep their order; each Melbourne day becomes a group with a friendly name. */
export function groupByDay(rows: ScheduleRow[], now: Date) {
  const today = hubDateKey(now);
  const names: Record<string, string> = { [today]: "Today", [addDaysToKey(today, 1)]: "Tomorrow", [addDaysToKey(today, -1)]: "Yesterday" };
  const groups: { key: string; label: string; date: string; rows: ScheduleRow[] }[] = [];
  for (const row of rows) {
    const start = new Date(row.start);
    const key = hubDateKey(start);
    let group = groups.find((g) => g.key === key);
    if (!group) {
      const year = key.slice(0, 4) === today.slice(0, 4) ? "" : ` ${key.slice(0, 4)}`;
      const date = `${formatLongDay(start)}${year}`;
      group = { key, label: names[key] ?? date, date: names[key] ? date : "", rows: [] };
      groups.push(group);
    }
    group.rows.push(row);
  }
  return groups;
}

// ─── By day ──────────────────────────────────────────────────────────────────

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Midday in Melbourne: safely inside the day whatever daylight saving does to its edges. */
const middayOf = (day: string) => new Date(wallClockToUtc(day, 720, HUB_TIMEZONE));
const withYear = (day: string, today: string) => (day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${day.slice(0, 4)}`);

/** "Tuesday 9 February", with the year when it isn't this one. */
export const longDay = (day: string, today: string) => `${formatLongDay(middayOf(day))}${withYear(day, today)}`;

export function dayName(day: string, today: string) {
  return day === today ? "Today" : day === addDaysToKey(today, 1) ? "Tomorrow" : day === addDaysToKey(today, -1) ? "Yesterday" : null;
}

/** The Monday to Sunday a day falls in. */
export function weekOf(day: string) {
  const monday = addDaysToKey(day, -((weekdayOfKey(day) + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDaysToKey(monday, i));
}

/** "8 to 14 February", or "29 March to 4 April" across two months. */
export function weekTitle(day: string, today: string) {
  const days = weekOf(day);
  const [from, to] = [days[0], days[6]].map((key) => formatLongDay(middayOf(key)).split(" ").slice(1));
  return `${from[1] === to[1] ? from[0] : from.join(" ")} to ${to.join(" ")}${withYear(days[6], today)}`;
}

/** Just enough of a booking to count it and say when it is. */
export type BriefBooking = { start: string; end: string; status: string; room: string; desk: boolean };
export type WeekDay = { key: string; weekday: string; date: number; count: number; closed: boolean; when: "past" | "today" | "later" };

/** Each day of the week with how many room bookings it has. A closed day that somehow has one still opens. */
export function weekDays(day: string, bookings: BriefBooking[], today: string): WeekDay[] {
  const counts = new Map<string, number>();
  for (const b of bookings) {
    if (b.desk || b.status === "cancelled") continue;
    const key = hubDateKey(new Date(b.start));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return weekOf(day).map((key) => {
    const count = counts.get(key) ?? 0;
    return { key, weekday: dateTile(middayOf(key).toISOString()).weekday, date: Number(key.slice(8)), count, closed: isClosed(key) && count === 0, when: key === today ? "today" : key < today ? "past" : "later" };
  });
}

/** The line under the page title: what today looks like, whichever day is open. */
export function todayLine(today: BriefBooking[], now: Date) {
  const rooms = today.filter((b) => !b.desk && b.status !== "cancelled").sort((a, b) => a.start.localeCompare(b.start));
  if (!rooms.length) return isClosed(hubDateKey(now)) ? "The hub is closed today." : "No rooms are booked today.";
  const inUse = rooms.filter((b) => b.status === "confirmed" && bookingPhase(b, now) === "in_use").length;
  const next = rooms.find((b) => new Date(b.start) > now);
  return `${plural(rooms.length, "room booking")} today, ${inUse || "none"} in use right now.${next ? ` Next is ${next.room} at ${formatClock(new Date(next.start))}.` : ""}`;
}

export function daySummary(rows: ScheduleRow[], day: string) {
  const live = rows.filter((r) => r.status !== "cancelled");
  if (!live.length) return isClosed(day) ? "No bookings." : "Nothing booked. Every room is free.";
  const passes = live.filter((r) => r.desk).length;
  const paid = live.reduce((sum, r) => sum + (r.payment.state === "paid" ? r.payment.amount ?? 0 : 0), 0);
  return [live.length > passes && plural(live.length - passes, "room booking"), passes && plural(passes, "day pass", "day passes"), paid && `${dollars(Math.round(paid * 100) / 100)} paid`].filter(Boolean).join(", ");
}

/**
 * Every room against the hours of one day, booked or not and always in the same
 * order, so the gaps answer "is it free?". It's the dashboard's timeline, read
 * from the end of a past day or the start of a coming one.
 */
export function dayTimeline(rooms: DashRoom[], rows: ScheduleRow[], day: string, now: Date) {
  const today = hubDateKey(now);
  const clock = day === today ? now : new Date(wallClockToUtc(day, day < today ? 1439 : 0, HUB_TIMEZONE));
  const line = roomTimelines(rooms, rows.map((r) => ({ id: r.id, workspaceId: r.roomId, room: r.room, start: r.start, end: r.end, member: r.member, status: r.status })), clock);
  return {
    ticks: line.ticks,
    now: day === today ? line.now : null,
    rooms: rooms.map((room): TimelineRoom => {
      const booked = line.booked.find((b) => b.id === room.id);
      if (!booked) return { ...room, status: "Free all day", inUse: false, bookings: [] };
      return day === today ? booked : { ...booked, status: `${formatBooked(booked.bookings.reduce((sum, b) => sum + b.to - b.from, 0))} booked` };
    }),
  };
}

// ─── What the page is given ──────────────────────────────────────────────────

export type ScheduleDay = { day: string; week: WeekDay[]; rooms: DashRoom[]; deskTotal: number; rows: ScheduleRow[] };

export type ScheduleList = {
  filter: ScheduleFilter;
  q: string;
  page: number;
  total: number;
  totalPages: number;
  /** How many bookings each filter holds, within the search if there is one. */
  counts: Record<ScheduleFilter, number>;
  rows: ScheduleRow[];
};

/** One day or the full list, never both. */
export type ScheduleData = { now: string; today: BriefBooking[]; /** Cancelled bookings whose refund Stripe couldn’t send. */ owed: ScheduleRow[]; day: ScheduleDay | null; list: ScheduleList | null };
