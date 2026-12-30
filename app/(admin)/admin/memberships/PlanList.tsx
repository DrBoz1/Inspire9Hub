import { useState } from "react";
import { ArrowUpRight, ChevronDown, CreditCard, Info } from "lucide-react";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { byHandCents, peopleOn, type Subscriber } from "@/lib/admin-memberships";
import { formatCentsAmount, perMonth, planRows, priceLabel, type Plan } from "@/lib/admin-plans";
import { renewalNotice } from "@/lib/billing/state";

type Open = (memberId: string) => void;

/** Every plan, and who's on it when you open one. */
export function PlanList({ plans, subscribers, now, onOpen }: { plans: Plan[]; subscribers: Subscriber[]; now: Date; onOpen: Open }) {
  const byHand = peopleOn(subscribers, null, now);
  return (
    <section className="hub-surface admin-panel admin-memberships-plans" aria-labelledby="memberships-plans">
      <header className="admin-memberships-head">
        <h2 id="memberships-plans">Plans</h2>
        {plans.length > 0 && <a href="/membership" target="_blank" rel="noreferrer">See them as a member<ArrowUpRight size={15} aria-hidden /></a>}
      </header>
      {plans.length === 0 && byHand.length === 0 ? (
        <AdminEmpty icon={<CreditCard size={18} />} title="No plans yet">
          In Stripe, give a product a recurring monthly or yearly price, and add the metadata key hub_plan_slug to the product (for example resident). Then press Sync from Stripe.
        </AdminEmpty>
      ) : (
        <ul>
          {planRows(plans, subscribers.map((s) => s.sub), now).map((r) => (
            <li key={r.plan.id}><PlanItem plan={r.plan} leaving={r.leaving} cents={r.mrrCents} people={peopleOn(subscribers, r.plan.id, now)} now={now} onOpen={onOpen} /></li>
          ))}
          {byHand.length > 0 && <li><PlanItem plan={null} leaving={byHand.filter((s) => s.sub.cancelAtPeriodEnd).length} cents={byHandCents(subscribers)} people={byHand} now={now} onOpen={onOpen} /></li>}
        </ul>
      )}
    </section>
  );
}

/** Without a plan, it's the people on a price that was set up by hand in Stripe. */
function PlanItem({ plan, leaving, cents, people, now, onOpen }: { plan: Plan | null; leaving: number; cents: number; people: Subscriber[]; now: Date; onOpen: Open }) {
  const [open, setOpen] = useState(false);
  const spread = plan && (plan.billingInterval === "year" || plan.intervalCount > 1);
  return (
    <>
      <button type="button" className="admin-memberships-plan" aria-expanded={open} disabled={people.length === 0} onClick={() => setOpen(!open)}>
        <span className="admin-memberships-name">
          <strong>{plan?.name ?? "Set up by hand in Stripe"}{plan && !plan.active && <i className="admin-flag">Retired</i>}</strong>
          <small>{!plan ? "Not one of your plans" : plan.description ?? (plan.active ? "No description, so members only see the name and price" : "Not on sale any more. Its members keep it")}</small>
        </span>
        <span className="admin-memberships-price">
          {plan ? priceLabel(plan) : "Various"}
          {spread && <small>{formatCentsAmount(Math.round(perMonth(plan)))} a month</small>}
          {plan && plan.bookingDiscountPercent > 0 && <small>{plan.bookingDiscountPercent}% off rooms and day passes</small>}
        </span>
        <span className="admin-memberships-count"><b>{people.length}</b> {people.length === 1 ? "member" : "members"}{leaving > 0 && <small>{leaving} leaving</small>}</span>
        <span className="admin-memberships-cents"><b>{formatCentsAmount(cents)}</b><small>a month</small></span>
        <ChevronDown size={17} aria-hidden />
      </button>
      {open && people.length > 0 && (
        <div className="admin-memberships-people">
          {!plan && <p><Info size={15} aria-hidden />They pay through a price that isn’t one of these plans. Tag its product with hub_plan_slug in Stripe, then sync, to bring them in.</p>}
          <ul>
            {people.map((s) => {
              const renewal = renewalNotice(s.sub, now);
              return <li key={s.id}><button type="button" onClick={() => onOpen(s.member.id)}><span>{s.member.name}</span><small data-tone={renewal.tone}>{renewal.label}</small></button></li>;
            })}
          </ul>
        </div>
      )}
    </>
  );
}
