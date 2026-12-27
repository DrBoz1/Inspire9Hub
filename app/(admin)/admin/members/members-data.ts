import { createAdminClient } from "@/lib/supabase/admin";
import { hubDateKey } from "@/lib/admin-dashboard";
import { toMemberRow, type MemberRow, type RawMember } from "@/lib/admin-members";
import { BOOKING_STATUS } from "@/lib/constants";
import { HUB_TIMEZONE } from "@/lib/datetime";
import { dayBoundsUtc } from "@/features/booking-map/zoned-time";

const VISIT = "start_date_time, end_date_time, workspaces(name)";
/** Bookings that went ahead or will. An unpaid hold isn't a visit yet, and a cancelled one never was. */
const GOING_AHEAD = [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.COMPLETED];

export type MembersData = { now: string; members: MemberRow[] };

/**
 * Read-only. The admin proxy guards the route. Medical details stay out of the list:
 * they load one member at a time, through the guarded details action.
 *
 * Each member's bookings are read three times under different names, so the
 * database picks out today's, the next one and the last one, and a member with
 * hundreds of bookings still sends only a handful of rows.
 */
export async function loadMembers(now = new Date()): Promise<MembersData> {
  const at = now.toISOString();
  const today = dayBoundsUtc(hubDateKey(now), HUB_TIMEZONE);
  const { data, error } = await createAdminClient()
    .from("members")
    .select(`id, full_name, email, company_name, mobile_number, member_status, induction_status, today:bookings(${VISIT}), next:bookings(${VISIT}), last:bookings(${VISIT})`)
    .order("full_name", { ascending: true })
    .in("today.booking_status", GOING_AHEAD)
    .gte("today.start_date_time", new Date(today.start).toISOString())
    .lt("today.start_date_time", new Date(today.end).toISOString())
    .order("start_date_time", { referencedTable: "today", ascending: true })
    .in("next.booking_status", GOING_AHEAD)
    .gt("next.end_date_time", at)
    .order("start_date_time", { referencedTable: "next", ascending: true })
    .limit(1, { referencedTable: "next" })
    .in("last.booking_status", GOING_AHEAD)
    .lte("last.end_date_time", at)
    .order("start_date_time", { referencedTable: "last", ascending: false })
    .limit(1, { referencedTable: "last" });
  // Thrown so the page shows its error screen, not an empty list that looks real.
  if (error) throw new Error(`[members] load: ${error.message}`);
  return { now: at, members: ((data ?? []) as unknown as RawMember[]).map(toMemberRow) };
}
