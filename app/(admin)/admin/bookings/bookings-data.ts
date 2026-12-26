import { createAdminClient } from "@/lib/supabase/admin";
import { pageWindow, totalPages } from "@/lib/admin-compliance";
import { hubDateKey } from "@/lib/admin-dashboard";
import { HUB_TIMEZONE } from "@/lib/datetime";
import { desksOnly, isDeskRow, roomsOnly } from "@/lib/spaces";
import { dayBoundsUtc } from "@/features/booking-map/zoned-time";
import {
  SCHEDULE_FILTERS,
  SCHEDULE_PAGE_SIZE,
  filterConditions,
  isListView,
  sanitizeSearch,
  scheduleDay,
  scheduleFilter,
  toScheduleRow,
  weekDays,
  weekOf,
  type BriefBooking,
  type FilterCondition,
  type RawScheduleBooking,
  type ScheduleData,
  type ScheduleDay,
  type ScheduleFilter,
  type ScheduleList,
  type ScheduleRow,
} from "@/lib/admin-bookings";

type Chain = Record<FilterCondition["op"], (column: string, value: string) => Chain>;

/** `*` because cancelled_at and cancel_reason only exist once add_booking_audit_columns.sql has run. */
const COLUMNS = "*, workspaces(name, kind, space_group), members(full_name, email, mobile_number), payments(amount, payment_status, refunded_amount, stripe_payment_intent_id)";
/** A search reads the member and the room a second time under these names, so a booking counts if either one matches. */
const MATCHES = "by_member:members(id), by_room:workspaces(id)";

type Params = { view?: string; day?: string; filter?: string; page?: string; q?: string };
type Db = ReturnType<typeof createAdminClient>;

/** Read-only. The admin proxy guards the route; cancel and refund re-check the caller themselves. */
export async function loadSchedule(params: Params, now = new Date()): Promise<ScheduleData> {
  const supabase = createAdminClient();
  const today = hubDateKey(now);
  const listed = isListView(params);
  const [todays, owed, day, list] = await Promise.all([
    loadBrief(supabase, today, today),
    loadOwed(supabase),
    listed ? null : loadDay(supabase, scheduleDay(params.day, today), today),
    listed ? loadList(supabase, params, now) : null,
  ]);
  return { now: now.toISOString(), today: todays, owed, day, list };
}

/** Refunds that failed, longest owed first. More than a handful means Stripe itself is the problem, so the page stops at five. */
async function loadOwed(supabase: Db): Promise<ScheduleRow[]> {
  const { data, error } = await supabase
    .from("bookings")
    .select(`${COLUMNS}, owed:payments!inner(id)`)
    .eq("booking_status", "cancelled")
    .eq("owed.payment_status", "refund_failed")
    .order("start_date_time")
    .limit(5);
  if (error) throw new Error(`[schedule] refunds owed: ${error.message}`);
  return ((data ?? []) as unknown as RawScheduleBooking[]).map(toScheduleRow);
}

/** When a run of days starts and ends, as the database stores it. */
function between(from: string, to: string) {
  return { start: new Date(dayBoundsUtc(from, HUB_TIMEZONE).start).toISOString(), end: new Date(dayBoundsUtc(to, HUB_TIMEZONE).end).toISOString() };
}

/** The bookings that start on these days, with only what's needed to count them. */
async function loadBrief(supabase: Db, from: string, to: string): Promise<BriefBooking[]> {
  const { start, end } = between(from, to);
  const { data, error } = await supabase
    .from("bookings")
    .select("start_date_time, end_date_time, booking_status, workspaces(name, kind, space_group)")
    .neq("booking_status", "cancelled")
    .gte("start_date_time", start)
    .lt("start_date_time", end);
  if (error) throw new Error(`[schedule] days: ${error.message}`);
  return (data ?? []).map((b) => {
    const room = Array.isArray(b.workspaces) ? b.workspaces[0] : b.workspaces;
    return { start: b.start_date_time as string, end: b.end_date_time as string, status: b.booking_status as string, room: (room?.name as string | null)?.trim() || "Room", desk: room ? isDeskRow(room) : false };
  });
}

async function loadDay(supabase: Db, day: string, today: string): Promise<ScheduleDay> {
  const { start, end } = between(day, day);
  const week = weekOf(day);
  const [spaces, bookings, brief] = await Promise.all([
    supabase.from("workspaces").select("id, name, kind, space_group, active, bookable").order("name"),
    supabase.from("bookings").select(COLUMNS).gte("start_date_time", start).lt("start_date_time", end).order("start_date_time").order("id"),
    loadBrief(supabase, week[0], week[6]),
  ]);
  // Thrown so the page shows its error screen, not an empty day that looks real.
  const failed = spaces.error ?? bookings.error;
  if (failed) throw new Error(`[schedule] day: ${failed.message}`);

  const rows = ((bookings.data ?? []) as unknown as RawScheduleBooking[]).map(toScheduleRow);
  const booked = new Set(rows.filter((r) => r.status !== "cancelled").map((r) => r.roomId));
  const all = spaces.data ?? [];
  const onSale = (s: (typeof all)[number]) => s.active !== false && s.bookable !== false;
  return {
    day,
    week: weekDays(day, brief, today),
    // A room taken off sale still shows on a day someone has it booked.
    rooms: roomsOnly(all).filter((s) => onSale(s) || booked.has(s.id)).map((s) => ({ id: s.id as string, name: (s.name as string | null)?.trim() || "Unnamed space" })),
    deskTotal: desksOnly(all).filter(onSale).length,
    rows,
  };
}

async function loadList(supabase: Db, params: Params, now: Date): Promise<ScheduleList> {
  const q = sanitizeSearch(params.q);
  const filter = scheduleFilter(params.filter, q);
  const { page, from, to } = pageWindow(params.page, SCHEDULE_PAGE_SIZE);

  function bookings(columns: string, f: ScheduleFilter, head = false) {
    let query = supabase.from("bookings").select(q ? `${columns}, ${MATCHES}` : columns, { count: "exact", head });
    if (q) {
      query = query
        .or(`full_name.ilike.%${q}%,email.ilike.%${q}%`, { referencedTable: "by_member" })
        .ilike("by_room.name", `%${q}%`)
        .or("by_member.not.is.null,by_room.not.is.null");
    }
    // Loosely typed on purpose: Supabase's builder types recurse too deeply for a generic helper.
    let chain = query as unknown as Chain;
    for (const c of filterConditions(f, now.toISOString())) chain = chain[c.op](c.column, c.value);
    return chain as unknown as typeof query;
  }

  const [result, ...counts] = await Promise.all([
    // Bookings that start together (a morning of day passes) are settled by id, so none repeat or go missing between pages.
    bookings(COLUMNS, filter).order("start_date_time", { ascending: filter === "upcoming" }).order("id").range(from, to),
    ...SCHEDULE_FILTERS.map((f) => bookings("id", f.value, true)),
  ]);

  // Asking for a page past the end is an error in PostgREST; treat it as an empty page.
  // Anything else is thrown so the page shows its error screen, not an empty schedule that looks real.
  if (result.error && result.error.code !== "PGRST103") throw new Error(`[schedule] bookings: ${result.error.message}`);
  const total = result.count ?? 0;

  return {
    filter,
    q,
    page,
    total,
    totalPages: totalPages(total, SCHEDULE_PAGE_SIZE),
    counts: Object.fromEntries(SCHEDULE_FILTERS.map((f, i) => [f.value, counts[i]?.count ?? 0])) as Record<ScheduleFilter, number>,
    rows: ((result.data ?? []) as unknown as RawScheduleBooking[]).map(toScheduleRow),
  };
}
