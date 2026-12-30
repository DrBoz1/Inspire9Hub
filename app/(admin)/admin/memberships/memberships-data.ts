import { createAdminClient } from "@/lib/supabase/admin";
import { SUBSCRIBER_MEMBER, toSubscriber, type RawSubscriber, type Subscriber } from "@/lib/admin-memberships";
import { PLAN_COLUMNS, SUBSCRIPTION_COLUMNS, toPlan, type Plan, type RawPlan } from "@/lib/admin-plans";

/** Read-only. The admin proxy guards the page. */

export type MembershipsData = {
  now: string;
  plans: Plan[];
  /** Every membership there's been, and whose it is. */
  subscribers: Subscriber[];
  /** add_membership_billing.sql hasn't been run: the page explains instead of erroring. */
  tableMissing: boolean;
};

const missingTable = (code?: string) => code === "PGRST205" || code === "42P01";

export async function loadMemberships(now = new Date()): Promise<MembershipsData> {
  const db = createAdminClient();
  const [plans, subs] = await Promise.all([
    db.from("plans").select(PLAN_COLUMNS).order("sort_order", { ascending: true }),
    // Everyone who has ever subscribed is a few hundred rows at most for one hub.
    db.from("subscriptions").select(`id, created_at, ${SUBSCRIPTION_COLUMNS}, ${SUBSCRIBER_MEMBER}`).limit(5000),
  ]);
  if (missingTable(plans.error?.code) || missingTable(subs.error?.code)) return { now: now.toISOString(), plans: [], subscribers: [], tableMissing: true };
  // Thrown so the page shows its error screen, not empty numbers that look real.
  if (plans.error) throw new Error(`[memberships] plans: ${plans.error.message}`);
  if (subs.error) throw new Error(`[memberships] subscriptions: ${subs.error.message}`);
  return {
    now: now.toISOString(),
    plans: (plans.data ?? []).map((p) => toPlan(p as RawPlan)),
    subscribers: ((subs.data ?? []) as unknown as RawSubscriber[]).map(toSubscriber).filter((s) => s !== null),
    tableMissing: false,
  };
}
