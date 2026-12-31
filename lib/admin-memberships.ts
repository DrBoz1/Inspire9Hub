import { currentSubscription, GRACE_DAYS, hasHubAccess, membershipState, mrrCents } from "@/lib/billing/state";
import { formatLongDay } from "@/lib/admin-dashboard";
import { toMemberIdentity, type MemberIdentity, type RawMemberIdentity } from "@/lib/admin-members";
import { planRows, toPlanSubscription, type Plan, type PlanSubscription, type RawSubscription } from "@/lib/admin-plans";

/** Who's on a membership, what it brings in, and who needs a call. Pure; `now` passed in. */

export const SUBSCRIBER_MEMBER = "members(id, full_name, email, company_name, mobile_number, member_status, induction_status)";

/** One membership and whose it is. */
export type Subscriber = { id: string; createdAt: string; member: MemberIdentity; sub: PlanSubscription };
export type RawSubscriber = RawSubscription & { id: string; created_at: string; members: RawMemberIdentity | RawMemberIdentity[] | null };

/** Null without a member, which the database doesn't allow, so there'd be nobody to show. */
export function toSubscriber(raw: RawSubscriber): Subscriber | null {
  const member = Array.isArray(raw.members) ? raw.members[0] : raw.members;
  return member ? { id: raw.id, createdAt: raw.created_at, member: toMemberIdentity(member), sub: toPlanSubscription(raw) } : null;
}

const byName = (a: Subscriber, b: Subscriber) => a.member.name.localeCompare(b.member.name);

/** Everyone on a plan right now, by name. A null plan is the people on a price that isn't one of the plans. */
export const peopleOn = (subscribers: Subscriber[], planId: string | null, now: Date) =>
  subscribers.filter((s) => s.sub.planId === planId && hasHubAccess(membershipState(s.sub, now))).sort(byName);

export type PlanIncome = { id: string; name: string; members: number; cents: number; /** Of the total, 0 to 100. Null when nothing's coming in, like a hub of free trials. */ share: number | null };

/** What each plan with anyone on it brings in a month, most first. */
export function incomeByPlan(plans: Plan[], subscribers: Subscriber[], now: Date): PlanIncome[] {
  const rows = planRows(plans, subscribers.map((s) => s.sub), now).map((r) => ({ id: r.plan.id, name: r.plan.name, members: r.members, cents: r.mrrCents }));
  rows.push({ id: "by-hand", name: "Set up by hand", members: peopleOn(subscribers, null, now).length, cents: byHandCents(subscribers) });
  const paying = rows.filter((r) => r.members > 0).sort((a, b) => b.cents - a.cents);
  const total = paying.reduce((sum, r) => sum + r.cents, 0);
  return paying.map((r) => ({ ...r, share: total ? Math.round((r.cents / total) * 100) : null }));
}

export const byHandCents = (subscribers: Subscriber[]) => mrrCents(subscribers.filter((s) => s.sub.planId === null).map((s) => s.sub), "aud");

export type CallReason = "failed" | "lapsed" | "unfinished" | "leaving";
export type Call = { subscriber: Subscriber; reason: CallReason; text: string; at: number };

const ORDER: CallReason[] = ["failed", "lapsed", "unfinished", "leaving"];
const DAY = 86_400_000;
/** "12 February", on the hub's calendar. */
const dayOf = (time: number) => formatLongDay(new Date(time)).replace(/^\w+ /, "");

function callFor(subscriber: Subscriber, now: Date): Call | null {
  const { sub } = subscriber;
  const state = membershipState(sub, now);
  const end = sub.currentPeriodEnd ? Date.parse(sub.currentPeriodEnd) : null;
  const call = (reason: CallReason, text: string): Call => ({ subscriber, reason, text, at: end ?? now.getTime() });

  if (state === "grace") return call("failed", end === null ? "Payment failed" : `Payment failed. Still a member until ${dayOf(end + GRACE_DAYS * DAY)}`);
  if (state === "lapsed") return call("lapsed", "Payment never went through, so their membership has lapsed");
  if (state === "pending") return call("unfinished", "Started joining, but the first payment didn’t finish");
  if (sub.cancelAtPeriodEnd && hasHubAccess(state)) return call("leaving", end === null ? "Leaving at the end of their period" : `Leaving on ${dayOf(end)}`);
  return null;
}

/**
 * Payments that failed, then people who are leaving, soonest first. Goes by each
 * member's current membership only: someone who lapsed and has since rejoined is fine.
 */
export function worthACall(subscribers: Subscriber[], now: Date): Call[] {
  const byMember = new Map<string, Subscriber[]>();
  for (const s of subscribers) byMember.set(s.member.id, [...(byMember.get(s.member.id) ?? []), s]);
  return [...byMember.values()]
    .flatMap((mine) => {
      const current = currentSubscription(mine.map((s) => ({ status: s.sub.status, createdAt: s.createdAt, s })));
      const call = current && callFor(current.s, now);
      return call ? [call] : [];
    })
    .sort((a, b) => ORDER.indexOf(a.reason) - ORDER.indexOf(b.reason) || a.at - b.at || byName(a.subscriber, b.subscriber));
}
