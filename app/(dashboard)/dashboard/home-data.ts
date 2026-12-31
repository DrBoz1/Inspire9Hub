import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { boardOrder, NOTICEBOARD_LIMIT, notExpiredFilter } from "@/lib/admin-announcements";
import { hubDateKey } from "@/lib/admin-dashboard";
import { PLAN_COLUMNS, SUBSCRIPTION_COLUMNS, perMonth, toPlan, toPlanSubscription, type RawPlan, type RawSubscription } from "@/lib/admin-plans";
import { parseDiscount } from "@/lib/billing/discount";
import { currentSubscription, hasHubAccess, membershipState } from "@/lib/billing/state";
import { staleHoldCutoff } from "@/lib/booking-rules";
import { BOOKING_STATUS } from "@/lib/constants";
import { HUB_TIMEZONE } from "@/lib/datetime";
import { inductionStage } from "@/lib/member-forms";
import type { HomeBooking, HomeData, HomeRoom, Notice, Taken } from "@/lib/member-home";
import { isDeskRow, isOpen, roomsOnly } from "@/lib/spaces";
import { addDaysToKey, dayBoundsUtc } from "@/features/booking-map/zoned-time";

type SpaceRow = { id: string; name: string | null; capacity: number | null; floorplan_id?: string | null; kind?: string | null; space_group?: string | null; price_per_hour?: number | string | null; image_url?: string | null; active?: boolean | null; bookable?: boolean | null };
type BookingRow = { id: string; start_date_time: string; end_date_time: string; workspaces: SpaceRow | SpaceRow[] | null };
type SubRow = RawSubscription & { created_at: string; plans: { name?: string | null; booking_discount_percent?: number | null } | { name?: string | null; booking_discount_percent?: number | null }[] | null };

const one = <T,>(value: T | T[] | null) => (Array.isArray(value) ? value[0] ?? null : value);

/** Everything the member overview shows, for the signed-in member the page passes in. */
export async function loadHome(memberId: string, now = new Date()): Promise<HomeData> {
  const [supabase, today] = [await createClient(), hubDateKey(now)];
  const [profile, admin, bookings, availability, notices, billing] = await Promise.all([
    supabase.from("members").select("full_name, induction_status").eq("id", memberId).maybeSingle(),
    supabase.from("admins").select("role").eq("id", memberId).maybeSingle(),
    supabase
      .from("bookings")
      // `*` on purpose: floorplan_id and kind only exist once the floor plan migration has run.
      .select("id, start_date_time, end_date_time, workspaces(*)")
      .eq("member_id", memberId)
      .eq("booking_status", BOOKING_STATUS.CONFIRMED)
      // By when it ends, so a booking they're in right now still counts.
      .gt("end_date_time", now.toISOString())
      .order("start_date_time", { ascending: true })
      .limit(10),
    loadRooms(memberId, today, now),
    supabase
      .from("announcements")
      .select("id, title, message, type, created_at")
      .eq("status", "active")
      .or(notExpiredFilter(now))
      .order("created_at", { ascending: false })
      // More than are shown, so an urgent alert is still found under newer posts.
      .limit(100),
    loadBilling(memberId, now),
  ]);
  // Thrown so the page shows its error screen: "nothing booked" would be worse than no answer.
  if (profile.error) throw new Error(`[overview] profile: ${profile.error.message}`);
  if (bookings.error) throw new Error(`[overview] bookings: ${bookings.error.message}`);
  if (notices.error) console.error("[overview] notices:", notices.error.message);

  return {
    now: now.toISOString(),
    firstName: profile.data?.full_name?.trim().split(/\s+/)[0] || "there",
    induction: inductionStage(profile.data?.induction_status),
    isAdmin: Boolean(admin.data),
    bookings: ((bookings.data ?? []) as unknown as BookingRow[]).map(toBooking),
    ...availability,
    notices: boardOrder(notices.data ?? []).slice(0, NOTICEBOARD_LIMIT).map((n): Notice => ({ id: n.id, type: n.type, title: n.title, message: n.message, createdAt: n.created_at })),
    ...billing,
  };
}

function toBooking(row: BookingRow): HomeBooking {
  const space = one(row.workspaces);
  return {
    id: row.id,
    name: space?.name?.trim() || "Your space",
    planId: space?.floorplan_id ?? null,
    capacity: space?.capacity ?? null,
    dayPass: space ? isDeskRow(space) : false,
    start: row.start_date_time,
    end: row.end_date_time,
  };
}

/**
 * The rooms taking bookings, and when each is taken. It needs everyone's bookings,
 * which members can't read themselves, so what's returned is only a room and its
 * times: never who. The same rules as the floor plan (features/booking-map/actions.ts).
 */
async function loadRooms(memberId: string, today: string, now: Date): Promise<Pick<HomeData, "rooms" | "taken">> {
  const db = createAdminClient();
  // Today, and far enough ahead to reach the next open day over a weekend.
  const from = dayBoundsUtc(today, HUB_TIMEZONE).start, to = dayBoundsUtc(addDaysToKey(today, 2), HUB_TIMEZONE).end;
  const [spaces, bookings] = await Promise.all([
    db.from("workspaces").select("*").order("name"),
    db
      .from("bookings")
      .select("workspace_id, member_id, booking_status, start_date_time, end_date_time")
      .in("booking_status", [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.PENDING])
      .or(`booking_status.eq.${BOOKING_STATUS.CONFIRMED},created_at.gte.${staleHoldCutoff(now)}`)
      .lt("start_date_time", new Date(to).toISOString())
      .gt("end_date_time", new Date(from).toISOString())
      .limit(2000),
  ]);
  const failed = spaces.error ?? bookings.error;
  if (failed) {
    // The page still works without them, and never calls a room free that might not be.
    console.error("[overview] rooms:", failed.message);
    return { rooms: [], taken: [] };
  }
  const rooms = roomsOnly((spaces.data ?? []) as SpaceRow[]).filter(isOpen).flatMap((r): HomeRoom[] => {
    const price = r.price_per_hour === null || r.price_per_hour === undefined || r.price_per_hour === "" ? NaN : Number(r.price_per_hour);
    // No price means it can't be booked, so it isn't offered.
    return Number.isFinite(price) ? [{ id: r.id, name: r.name?.trim() || "Meeting room", planId: r.floorplan_id ?? null, capacity: r.capacity, price, image: r.image_url || null }] : [];
  });
  const ids = new Set(rooms.map((r) => r.id));
  const taken = (bookings.data ?? [])
    // Their own unfinished checkout doesn't stop them booking it.
    .filter((b) => ids.has(b.workspace_id) && !(b.member_id === memberId && b.booking_status === BOOKING_STATUS.PENDING))
    .map((b): Taken => ({ roomId: b.workspace_id, start: b.start_date_time, end: b.end_date_time }));
  return { rooms, taken };
}

/** Their plan, or the cheapest one they could join. Left out if billing isn't set up or can't be read. */
async function loadBilling(memberId: string, now: Date): Promise<Pick<HomeData, "plan" | "cheapest">> {
  const db = createAdminClient();
  const [subs, plans] = await Promise.all([
    db.from("subscriptions").select(`${SUBSCRIPTION_COLUMNS}, created_at, plans(name, booking_discount_percent)`).eq("member_id", memberId).order("created_at", { ascending: false }).limit(20),
    db.from("plans").select(PLAN_COLUMNS).eq("active", true),
  ]);
  const failed = subs.error ?? plans.error;
  if (failed) {
    if (failed.code !== "PGRST205" && failed.code !== "42P01") console.error("[overview] billing:", failed.message);
    return { plan: null, cheapest: null };
  }
  const cheapest = (plans.data ?? []).map((p) => toPlan(p as RawPlan)).sort((a, b) => perMonth(a) - perMonth(b))[0] ?? null;
  const current = currentSubscription(((subs.data ?? []) as unknown as SubRow[]).map((s) => ({ status: s.status, createdAt: s.created_at, row: s })));
  const sub = current ? toPlanSubscription(current.row) : null;
  const state = membershipState(sub, now);
  if (!current || !sub || state === "none" || state === "ended") return { plan: null, cheapest };
  const plan = one(current.row.plans);
  // The same rule checkout uses (lib/billing/member-discount.ts): no access, no discount.
  return { plan: { name: plan?.name?.trim() || "Your membership", discount: hasHubAccess(state) ? parseDiscount(plan?.booking_discount_percent) : 0, sub }, cheapest };
}
