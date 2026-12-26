import { currentSubscription, type SubscriptionSnapshot } from "@/lib/billing/state";
import { toPlanSubscription, type RawSubscription } from "@/lib/admin-plans";
import { formatClock, formatLongDay, hubDateKey } from "@/lib/admin-dashboard";
import { inductionStage, type InductionStage } from "@/lib/member-forms";
import { summarizePayments } from "@/lib/member-stats";
import { addDaysToKey } from "@/features/booking-map/zoned-time";

type Maybe<T> = T | T[] | null | undefined;
const one = <T,>(value: Maybe<T>): T | null => (Array.isArray(value) ? value[0] : value) ?? null;
const clean = (value: string | null | undefined) => value?.trim() || null;
const num = (value: number | string | null | undefined) => {
  const n = value === null || value === undefined || value === "" ? NaN : Number(value);
  return Number.isFinite(n) ? n : null;
};

// ─── List ────────────────────────────────────────────────────────────────────

/** A booking that went ahead, or will. */
export type Visit = { start: string; end: string; room: string };

export type MemberRow = {
  id: string;
  name: string;
  email: string | null;
  company: string | null;
  mobile: string | null;
  status: string;
  induction: InductionStage;
  /** Everything booked today, finished or not, in time order. */
  today: Visit[];
  /** The booking they're in, or their next one. */
  next: Visit | null;
  /** The last one that has finished. */
  last: Visit | null;
};

type RawVisit = { start_date_time: string; end_date_time: string; workspaces?: Maybe<{ name?: string | null }> };
export type RawMember = {
  id: string;
  full_name?: string | null;
  email?: string | null;
  company_name?: string | null;
  mobile_number?: string | null;
  member_status?: string | null;
  induction_status?: string | null;
  today?: RawVisit[] | null;
  next?: Maybe<RawVisit>;
  last?: Maybe<RawVisit>;
};

const toVisit = (v: RawVisit): Visit => ({ start: v.start_date_time, end: v.end_date_time, room: clean(one(v.workspaces)?.name) ?? "Room" });
const oneVisit = (v: Maybe<RawVisit>) => { const visit = one(v); return visit ? toVisit(visit) : null; };

export function toMemberRow(row: RawMember): MemberRow {
  return {
    id: row.id,
    name: clean(row.full_name) ?? "New member",
    email: clean(row.email),
    company: clean(row.company_name),
    mobile: clean(row.mobile_number),
    status: clean(row.member_status) ?? "Inactive",
    induction: inductionStage(row.induction_status),
    today: (row.today ?? []).map(toVisit),
    next: oneVisit(row.next),
    last: oneVisit(row.last),
  };
}

/** What checkout asks for: an approved induction. */
export const canBook = (row: Pick<MemberRow, "induction">) => row.induction === "complete";

export const QUIET_DAYS = 60;
/** Could come in, but hasn't for two months, and has nothing booked. */
export const isQuiet = (row: MemberRow, now: Date) =>
  row.status === "Active" && canBook(row) && !row.next && (!row.last || now.getTime() - Date.parse(row.last.end) > QUIET_DAYS * 86_400_000);

export type MemberFilter = "all" | "active" | "inactive" | "suspended" | "review" | "quiet";

export const MEMBER_FILTERS: { value: MemberFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "suspended", label: "Suspended" },
  { value: "review", label: "Awaiting review" },
  { value: "quiet", label: "Gone quiet" },
];

export function matchesFilter(row: MemberRow, filter: MemberFilter, now: Date) {
  switch (filter) {
    case "active": return row.status === "Active";
    case "inactive": return row.status === "Inactive";
    case "suspended": return row.status === "Suspended";
    case "review": return row.induction === "under_review";
    case "quiet": return isQuiet(row, now);
    default: return true;
  }
}

export function memberCounts(rows: MemberRow[], now: Date) {
  return Object.fromEntries(MEMBER_FILTERS.map((f) => [f.value, rows.filter((r) => matchesFilter(r, f.value, now)).length])) as Record<MemberFilter, number>;
}

export function searchMembers(rows: MemberRow[], query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  // A phone number matches however it's spaced, so digits are also compared with nothing between them.
  const digits = words.join("").replace(/\D/g, "");
  const isNumber = digits.length > 2 && /^[\d\s()+-]+$/.test(query.trim());
  return rows.filter((r) =>
    words.every((w) => [r.name, r.email, r.company, r.mobile].some((v) => v?.toLowerCase().includes(w)))
    || (isNumber && Boolean(r.mobile?.replace(/\D/g, "").includes(digits))));
}

// ─── Visits ──────────────────────────────────────────────────────────────────

/** "today", "tomorrow" or "Friday", then "3 March", with the year when it isn't this one. */
export function visitDay(iso: string, now: Date): string {
  const key = hubDateKey(new Date(iso));
  const today = hubDateKey(now);
  if (key === today) return "today";
  if (key === addDaysToKey(today, 1)) return "tomorrow";
  if (key === addDaysToKey(today, -1)) return "yesterday";
  const [weekday, day, month] = formatLongDay(new Date(iso)).split(" ");
  if (key > today && key < addDaysToKey(today, 7)) return weekday;
  return key.slice(0, 4) === today.slice(0, 4) ? `${day} ${month}` : `${day} ${month} ${key.slice(0, 4)}`;
}

/** When someone's next in, or was last: "Next in" and "tomorrow, 9:00 am". Null when they've never booked. */
export function visitSummary(row: Pick<MemberRow, "next" | "last">, now: Date): { label: string; when: string } | null {
  if (row.next) {
    const start = new Date(row.next.start);
    return start <= now
      ? { label: "Booked in now,", when: `until ${formatClock(new Date(row.next.end))}` }
      : { label: "Next in", when: `${visitDay(row.next.start, now)}, ${formatClock(start)}` };
  }
  return row.last ? { label: "Last visit", when: visitDay(row.last.start, now) } : null;
}

export type TodayPerson = { row: MemberRow; visit: Visit; state: "now" | "later" | "finished" };

/**
 * Who the front desk can expect today, in the order they're due. Someone with two
 * bookings appears once, with the one that matters now. It goes by bookings: the
 * hub doesn't know who has actually walked in.
 */
export function bookedToday(rows: MemberRow[], now: Date): TodayPerson[] {
  return rows
    .filter((row) => row.today.length > 0)
    .map((row): TodayPerson => {
      const visit = row.today.find((v) => new Date(v.end) > now) ?? row.today[row.today.length - 1];
      return { row, visit, state: new Date(visit.end) <= now ? "finished" : new Date(visit.start) <= now ? "now" : "later" };
    })
    .sort((a, b) => Number(a.state === "finished") - Number(b.state === "finished") || a.visit.start.localeCompare(b.visit.start) || a.row.name.localeCompare(b.row.name));
}

/** The line under the count: "6 right now, 3 still to come." With nobody in, who's next. */
export function todayNote(rows: MemberRow[], now: Date): string {
  const people = bookedToday(rows, now);
  if (people.length) {
    const right = people.filter((p) => p.state === "now").length;
    const later = people.filter((p) => p.state === "later").length;
    return `${[right && `${right} right now`, later && `${later} still to come`].filter(Boolean).join(", ") || "All finished for the day"}.`;
  }
  const next = rows.filter((r) => r.next).sort((a, b) => a.next!.start.localeCompare(b.next!.start))[0];
  return next ? `Next is ${next.name}, ${visitDay(next.next!.start, now)} at ${formatClock(new Date(next.next!.start))}.` : "Nobody has anything booked for the days ahead either.";
}

/** Maps onto the shared status badge colours. */
export function statusTone(status: string) {
  if (status === "Active") return "active";
  if (status === "Suspended") return "cancelled";
  return "inactive";
}

export const INDUCTION_LABELS: Record<InductionStage, string> = {
  complete: "Inducted",
  under_review: "Awaiting review",
  not_started: "Not inducted",
};
export const INDUCTION_TONES: Record<InductionStage, string> = {
  complete: "approved",
  under_review: "pending",
  not_started: "none",
};

// ─── Details ─────────────────────────────────────────────────────────────────

export type MemberDetails = {
  induction: { submittedOn: string | null; acknowledged: boolean; emergency: string | null } | null;
  /** The latest few, newest first; `bookingCount` is all of them. */
  bookings: { id: string; start: string; end: string; status: string; room: string }[];
  bookingCount: number;
  payments: { id: string; amount: number | null; refunded: number | null; date: string | null; status: string; method: string | null }[];
  /** Paid minus refunded, over every payment they've made. */
  spent: number;
  passes: { id: string; type: string; issued: string | null; expires: string | null; status: string }[];
  /** Their current (or most recent) membership, so nobody suspends someone who is still paying. */
  membership: MemberPlan | null;
};

export type MemberPlan = SubscriptionSnapshot & { planName: string | null };

export type RawMemberDetails = {
  induction: { completion_date?: string | null; acknowledged_terms?: boolean | null; health_emergency_info?: string | null } | null;
  bookings: { id: string; start_date_time: string; end_date_time: string; booking_status: string; workspaces?: Maybe<{ name?: string | null }> }[];
  bookingCount?: number | null;
  payments: { id: string; amount?: number | string | null; refunded_amount?: number | string | null; payment_date?: string | null; payment_status?: string | null; payment_method?: string | null }[];
  passes: { id: string; pass_type?: string | null; issued_date?: string | null; expiry_date?: string | null; pass_status?: string | null }[];
  /** Absent until billing is set up. */
  subscriptions?: (RawSubscription & { created_at: string; plans?: Maybe<{ name?: string | null }> })[];
};

function memberPlan(subs: NonNullable<RawMemberDetails["subscriptions"]>): MemberPlan | null {
  const current = currentSubscription(subs.map((s) => ({ ...toPlanSubscription(s), planName: clean(one(s.plans)?.name), createdAt: s.created_at })));
  if (!current) return null;
  return {
    status: current.status,
    cancelAtPeriodEnd: current.cancelAtPeriodEnd,
    currentPeriodEnd: current.currentPeriodEnd,
    endedAt: current.endedAt,
    unitAmountCents: current.unitAmountCents,
    quantity: current.quantity,
    currency: current.currency,
    billingInterval: current.billingInterval,
    intervalCount: current.intervalCount,
    planName: current.planName,
  };
}

export function toMemberDetails(raw: RawMemberDetails): MemberDetails {
  return {
    induction: raw.induction
      ? { submittedOn: raw.induction.completion_date ?? null, acknowledged: raw.induction.acknowledged_terms === true, emergency: clean(raw.induction.health_emergency_info) }
      : null,
    bookings: raw.bookings.map((b) => ({ id: b.id, start: b.start_date_time, end: b.end_date_time, status: b.booking_status, room: clean(one(b.workspaces)?.name) ?? "Room" })),
    bookingCount: raw.bookingCount ?? raw.bookings.length,
    payments: raw.payments.map((p) => ({ id: p.id, amount: num(p.amount), refunded: num(p.refunded_amount), date: p.payment_date ?? null, status: clean(p.payment_status) ?? "unknown", method: clean(p.payment_method) })),
    spent: summarizePayments(raw.payments.map((p) => ({ amount: num(p.amount), refunded_amount: num(p.refunded_amount), payment_status: p.payment_status ?? null }))).netSpend,
    passes: raw.passes.map((p) => ({ id: p.id, type: clean(p.pass_type)?.replace(/_/g, " ") ?? "Access pass", issued: p.issued_date ?? null, expires: p.expiry_date ?? null, status: clean(p.pass_status) ?? "unknown" })),
    membership: memberPlan(raw.subscriptions ?? []),
  };
}

/** Passes are stored "active" when issued and never flipped, so past their expiry they read as expired. */
export function passStatus(pass: MemberDetails["passes"][number], todayKey: string) {
  if (pass.status === "active" && pass.expires && pass.expires.slice(0, 10) < todayKey) return "expired";
  return pass.status;
}
