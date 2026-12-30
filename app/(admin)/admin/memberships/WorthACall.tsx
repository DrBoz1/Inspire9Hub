import { ChevronRight } from "lucide-react";
import { worthACall, type Subscriber } from "@/lib/admin-memberships";
import { formatCentsAmount, type Plan } from "@/lib/admin-plans";
import { monthlyCents } from "@/lib/billing/state";
import { initialsOf } from "@/lib/member-forms";

/** Memberships that need someone to pick up the phone. Not there at all when none do. */
export function WorthACall({ plans, subscribers, now, onOpen }: { plans: Plan[]; subscribers: Subscriber[]; now: Date; onOpen: (memberId: string) => void }) {
  const calls = worthACall(subscribers, now);
  if (!calls.length) return null;
  const planName = (id: string | null) => plans.find((p) => p.id === id)?.name ?? "Set up by hand in Stripe";

  return (
    <section className="hub-surface admin-panel admin-people" aria-labelledby="memberships-calls">
      <header className="admin-memberships-head"><h2 id="memberships-calls">Worth a call</h2><p>Payments that failed, and people who are leaving.</p></header>
      <ul>
        {calls.map(({ subscriber: { id, member, sub }, reason, text }) => (
          <li key={id}>
            <button type="button" className="admin-person admin-memberships-person" onClick={() => onOpen(member.id)}>
              <span className="admin-booking-face" aria-hidden>{initialsOf(member.name)}</span>
              <span className="admin-person-name"><strong>{member.name}</strong><small>{planName(sub.planId)}, {formatCentsAmount(Math.round(monthlyCents(sub)))} a month</small></span>
              <span className="admin-memberships-why" data-reason={reason}>{text}</span>
              <ChevronRight size={17} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
