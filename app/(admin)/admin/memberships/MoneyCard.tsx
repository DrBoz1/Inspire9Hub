import { incomeByPlan, type Subscriber } from "@/lib/admin-memberships";
import { formatCentsAmount, membershipTotals, type Plan } from "@/lib/admin-plans";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** What memberships bring in, and which plans it comes from. One measure, so one colour. */
export function MoneyCard({ plans, subscribers, now }: { plans: Plan[]; subscribers: Subscriber[]; now: Date }) {
  const totals = membershipTotals(subscribers.map((s) => s.sub), now);
  const rows = incomeByPlan(plans, subscribers, now);
  const most = Math.max(1, ...rows.map((r) => r.cents));
  const notes = [totals.overdue && `${plural(totals.overdue, "payment")} overdue`, totals.leaving && `${totals.leaving} leaving`].filter(Boolean);

  return (
    <section className="admin-memberships-money" aria-labelledby="memberships-money">
      <header>
        <h2 id="memberships-money">{totals.members ? <><strong>{formatCentsAmount(totals.mrrCents)}</strong> a month</> : "Nobody’s on a plan yet"}</h2>
        <p>
          {totals.members
            ? `From ${plural(totals.members, "member")}. ${notes.length ? `${notes.join(", ")}.` : "Nobody’s leaving, and every payment is up to date."}`
            : "Members join from Plan & billing in their own hub. They’ll show up here as soon as they do."}
        </p>
      </header>
      {rows.length > 0 && (
        <ul aria-label="Income a month, by plan">
          {rows.map((r) => (
            <li key={r.id} data-share={r.share === null ? undefined : `${r.share}% of the total`} tabIndex={0}>
              <span>{r.name}</span>
              <small>{plural(r.members, "member")}</small>
              <i aria-hidden><i style={{ width: `${Math.max(1.5, (r.cents / most) * 100)}%` }} /></i>
              <b>{formatCentsAmount(r.cents)}</b>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
