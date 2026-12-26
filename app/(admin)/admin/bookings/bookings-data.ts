import { createAdminClient } from "@/lib/supabase/admin";
import { pageWindow, totalPages } from "@/lib/admin-compliance";
import {
  SCHEDULE_FILTERS,
  SCHEDULE_PAGE_SIZE,
  filterConditions,
  sanitizeSearch,
  scheduleFilter,
  toScheduleRow,
  type FilterCondition,
  type RawScheduleBooking,
  type ScheduleData,
  type ScheduleFilter,
} from "@/lib/admin-bookings";

type Chain = Record<FilterCondition["op"], (column: string, value: string) => Chain>;

/** `*` because cancelled_at and cancel_reason only exist once add_booking_audit_columns.sql has run. */
const COLUMNS = "*, workspaces(name, kind, space_group), members(full_name, email, mobile_number), payments(amount, payment_status, refunded_amount, stripe_payment_intent_id)";
/** A search reads the member and the room a second time under these names, so a booking counts if either one matches. */
const MATCHES = "by_member:members(id), by_room:workspaces(id)";

/** Read-only. The admin proxy guards the route; cancel and refund re-check the caller themselves. */
export async function loadSchedule(params: { filter?: string; page?: string; q?: string }, now = new Date()): Promise<ScheduleData> {
  const supabase = createAdminClient();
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
    now: now.toISOString(),
    filter,
    q,
    page,
    total,
    totalPages: totalPages(total, SCHEDULE_PAGE_SIZE),
    counts: Object.fromEntries(SCHEDULE_FILTERS.map((f, i) => [f.value, counts[i]?.count ?? 0])) as Record<ScheduleFilter, number>,
    rows: ((result.data ?? []) as unknown as RawScheduleBooking[]).map(toScheduleRow),
  };
}
