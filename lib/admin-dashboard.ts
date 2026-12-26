import { HUB_TIMEZONE } from "@/lib/datetime";
import { DAY_END, DAY_START, formatTime } from "@/features/booking-map/booking/time";

export type DashBooking = {
  id: string;
  workspaceId: string | null;
  start: string;
  end: string;
  status: string;
  room: string;
  member: string;
};
export type DashPending = { id: string; name: string; company: string | null; submittedOn: string | null };
export type DashRoom = { id: string; name: string };
export type DashboardData = {
  now: string;
  pendingCount: number;
  activeMembers: number;
  totalMembers: number;
  nextWeekCount: number;
  today: DashBooking[];
  upcoming: DashBooking[];
  pending: DashPending[];
  rooms: DashRoom[];
  /** Null until add_membership_billing.sql has been run: the tile just doesn't show. */
  membership?: { mrrCents: number; members: number } | null;
};
export type BookingPhase = "finished" | "in_use" | "upcoming";

// ─── Supabase rows → dashboard shapes ────────────────────────────────────────

type Maybe<T> = T | T[] | null | undefined;
export type RawBooking = {
  id: string;
  workspace_id?: string | null;
  start_date_time: string;
  end_date_time: string;
  booking_status: string;
  workspaces?: Maybe<{ name?: string | null }>;
  members?: Maybe<{ full_name?: string | null }>;
};
export type RawPending = {
  id: string;
  full_name?: string | null;
  company_name?: string | null;
  induction_records?: Maybe<{ completion_date?: string | null }>;
};

/** Supabase returns an embedded relation as an object or a one-item array, depending on how it reads the foreign key. */
function one<T>(value: Maybe<T>): T | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

export function toDashBooking(row: RawBooking): DashBooking {
  return {
    id: row.id,
    workspaceId: row.workspace_id ?? null,
    start: row.start_date_time,
    end: row.end_date_time,
    status: row.booking_status,
    room: one(row.workspaces)?.name?.trim() || "Room",
    member: one(row.members)?.full_name?.trim() || "Member",
  };
}

export function toDashPending(row: RawPending): DashPending {
  return {
    id: row.id,
    name: row.full_name?.trim() || "New member",
    company: row.company_name?.trim() || null,
    submittedOn: one(row.induction_records)?.completion_date ?? null,
  };
}

/** Oldest submission first: that's who has waited longest. */
export function sortPending(list: DashPending[]) {
  return [...list].sort((a, b) => (a.submittedOn ?? "9999").localeCompare(b.submittedOn ?? "9999") || a.name.localeCompare(b.name));
}

// ─── Melbourne time ──────────────────────────────────────────────────────────

const clockFormat = new Intl.DateTimeFormat("en-AU", { timeZone: HUB_TIMEZONE, hour: "numeric", minute: "2-digit", hourCycle: "h23" });

function clockParts(date: Date) {
  const parts = clockFormat.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { hour: get("hour") % 24, minute: get("minute") };
}

export function minutesInHub(date: Date) {
  const { hour, minute } = clockParts(date);
  return hour * 60 + minute;
}

export function hubDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: HUB_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function greetingFor(now: Date) {
  const { hour } = clockParts(now);
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export function formatClock(date: Date) {
  const { hour, minute } = clockParts(date);
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
}

export function formatRange(start: string, end: string) {
  return `${formatClock(new Date(start))} – ${formatClock(new Date(end))}`;
}

function hubPart(date: Date, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-AU", { timeZone: HUB_TIMEZONE, ...options }).format(date);
}

/** "Tuesday 15 September" */
export function formatLongDay(date: Date) {
  return `${hubPart(date, { weekday: "long" })} ${hubPart(date, { day: "numeric" })} ${hubPart(date, { month: "long" })}`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Fixed short names: Node and browsers disagree on some ("June" or "Jun"), which breaks hydration. */
export function dateTile(iso: string) {
  const [year, month, day] = hubDateKey(new Date(iso)).split("-").map(Number);
  return { weekday: WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()], day: String(day), month: MONTHS[month - 1] };
}

// ─── Bookings ────────────────────────────────────────────────────────────────

export function bookingPhase(b: Pick<DashBooking, "start" | "end">, now: Date): BookingPhase {
  if (new Date(b.end) <= now) return "finished";
  if (new Date(b.start) <= now) return "in_use";
  return "upcoming";
}

export function startsIn(start: string, now: Date) {
  const minutes = Math.round((new Date(start).getTime() - now.getTime()) / 60000);
  if (minutes < 1) return "Starting now";
  if (minutes < 60) return `In ${minutes} min`;
  return `In ${Math.round(minutes / 30) / 2} h`;
}

/** Confirmed bookings only: an unpaid checkout isn't a booking yet. */
export function todayOverview(today: DashBooking[], now: Date) {
  const confirmed = today.filter((b) => b.status === "confirmed");
  const inUse = confirmed.filter((b) => bookingPhase(b, now) === "in_use");
  return {
    total: confirmed.length,
    inUse: inUse.length,
    toCome: confirmed.filter((b) => bookingPhase(b, now) === "upcoming").length,
    roomsInUse: new Set(inUse.map((b) => b.workspaceId ?? b.room)).size,
  };
}

/** The next confirmed booking to start: later today if there is one, otherwise the first after today. */
export function nextBooking(today: DashBooking[], upcoming: DashBooking[], now: Date): { booking: DashBooking; isToday: boolean } | null {
  const later = today.find((b) => b.status === "confirmed" && bookingPhase(b, now) === "upcoming");
  if (later) return { booking: later, isToday: true };
  const after = upcoming.find((b) => b.status === "confirmed");
  return after ? { booking: after, isToday: false } : null;
}

// ─── Inductions ──────────────────────────────────────────────────────────────

export function waitingDays(submittedOn: string | null, todayKey: string) {
  const parse = (key: string) => {
    const m = key.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  };
  if (!submittedOn) return null;
  const days = Math.round((parse(todayKey) - parse(submittedOn)) / 86_400_000);
  return Number.isFinite(days) ? Math.max(0, days) : null;
}

export function waitingLabel(days: number | null) {
  if (days === null) return "Waiting";
  if (days === 0) return "Today";
  return `${days} day${days === 1 ? "" : "s"}`;
}

export function oldestWaitingHint(pending: Pick<DashPending, "submittedOn">[], todayKey: string) {
  if (pending.length === 0) return "All caught up";
  const days = waitingDays(pending[0].submittedOn, todayKey);
  if (days === null) return `${pending.length} waiting`;
  return days === 0 ? "Oldest came in today" : `Oldest waiting ${days} day${days === 1 ? "" : "s"}`;
}

// ─── Room timeline ───────────────────────────────────────────────────────────

/** The widest day the floor plan ever draws, so no booking falls off the edge. */
export const TIMELINE = { start: DAY_START, end: DAY_END };
/** The hours the room timeline shows on a usual day. It stretches when something is booked outside them. */
const USUAL_DAY = { start: 8 * 60, end: 18 * 60 };

const round2 = (n: number) => Math.round(n * 100) / 100;
function minutesToday(b: DashBooking, todayKey: string) {
  const start = new Date(b.start);
  const end = new Date(b.end);
  const from = hubDateKey(start) < todayKey ? 0 : minutesInHub(start);
  const to = hubDateKey(end) > todayKey ? 1440 : minutesInHub(end);
  return { from, to: Math.max(from, to) };
}

export type HourLoad = { from: number; rooms: number; when: "past" | "now" | "later" };

/** How many of the listed rooms have a confirmed booking in each hour of the day. */
export function hourlyLoad(rooms: DashRoom[], today: DashBooking[], now: Date): HourLoad[] {
  const todayKey = hubDateKey(now);
  const nowMinutes = minutesInHub(now);
  const listed = new Set(rooms.map((r) => r.id));
  const booked = today
    .filter((b) => b.status === "confirmed" && b.workspaceId !== null && listed.has(b.workspaceId))
    .map((b) => ({ room: b.workspaceId, ...minutesToday(b, todayKey) }));
  return Array.from({ length: (TIMELINE.end - TIMELINE.start) / 60 }, (_, i) => {
    const from = TIMELINE.start + i * 60;
    const to = from + 60;
    return {
      from,
      rooms: new Set(booked.filter((b) => b.from < to && b.to > from).map((b) => b.room)).size,
      when: nowMinutes >= to ? "past" : nowMinutes >= from ? "now" : "later",
    };
  });
}

export function formatBooked(minutes: number) {
  if (minutes <= 0) return "Free";
  if (minutes < 60) return `${minutes} min`;
  return `${Number((minutes / 60).toFixed(1))} h`;
}

export const TIMELINE_KINDS = { in_use: "In use", upcoming: "Booked", pending: "Awaiting payment", finished: "Finished" } as const;
export type TimelineKind = keyof typeof TIMELINE_KINDS;
/** `from` and `to` are minutes into the hub's day; `left` and `width` are percentages of the hours shown. */
export type TimelineBooking = { id: string; member: string; from: number; to: number; kind: TimelineKind; left: number; width: number };
export type TimelineRoom = { id: string; name: string; status: string; inUse: boolean; bookings: TimelineBooking[] };

export type RoomTimeline = ReturnType<typeof roomTimelines>;

export function roomTimelines(rooms: DashRoom[], today: DashBooking[], now: Date) {
  const todayKey = hubDateKey(now);
  const nowMinutes = minutesInHub(now);
  const listed = new Set(rooms.map((r) => r.id));
  const bookings = today
    .filter((b) => b.workspaceId !== null && listed.has(b.workspaceId))
    .map((b) => ({ ...b, ...minutesToday(b, todayKey), kind: (b.status === "pending" ? "pending" : bookingPhase(b, now)) as TimelineKind }))
    .filter((b) => b.to > b.from && b.to > TIMELINE.start && b.from < TIMELINE.end)
    .sort((a, b) => a.from - b.from);

  const start = Math.max(TIMELINE.start, Math.min(USUAL_DAY.start, ...bookings.map((b) => Math.floor(b.from / 60) * 60)));
  const end = Math.min(TIMELINE.end, Math.max(USUAL_DAY.end, ...bookings.map((b) => Math.ceil(b.to / 60) * 60)));
  const clamp = (minutes: number) => Math.min(end, Math.max(start, minutes));
  const share = (minutes: number) => round2((minutes / (end - start)) * 100);

  const rows = rooms.map((room) => {
    const mine = bookings.filter((b) => b.workspaceId === room.id);
    const current = mine.find((b) => b.from <= nowMinutes && b.to > nowMinutes);
    const next = mine.find((b) => b.from > nowMinutes);
    // Back-to-back bookings read as one stretch: the room isn't free in between.
    let until = current?.to ?? 0;
    for (const b of mine) if (current && b.status === current.status && b.from <= until && b.to > until) until = b.to;
    return {
      id: room.id,
      name: room.name,
      inUse: current?.kind === "in_use",
      busy: Boolean(current),
      status: current ? `${current.kind === "in_use" ? "In use" : "Held"} until ${formatTime(until)}` : next ? `Free until ${formatTime(next.from)}` : "Free from now on",
      // Busy rooms first, then by whichever changes soonest.
      order: current ? until : next ? 1440 + next.from : 2880,
      bookings: mine.map((b) => ({ id: b.id, member: b.member, from: b.from, to: b.to, kind: b.kind, left: share(clamp(b.from) - start), width: share(clamp(b.to) - clamp(b.from)) })),
    };
  });

  return {
    ticks: Array.from({ length: (end - start) / 60 + 1 }, (_, i) => ({ minutes: start + i * 60, left: share(i * 60) })),
    now: nowMinutes >= start && nowMinutes <= end ? { minutes: nowMinutes, left: share(nowMinutes - start) } : null,
    booked: rows
      .filter((r) => r.bookings.length > 0)
      .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
      .map(({ id, name, status, inUse, bookings: list }): TimelineRoom => ({ id, name, status, inUse, bookings: list })),
    free: rows.filter((r) => r.bookings.length === 0).map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
    inUse: rows.filter((r) => r.inUse).length,
    freeNow: rows.filter((r) => !r.busy).length,
  };
}
