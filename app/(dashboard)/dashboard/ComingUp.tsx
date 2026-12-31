import { ArrowUpRight } from "lucide-react";
import Link from "@/components/hub-link";
import { dateTile, formatLongDay, formatRange } from "@/lib/admin-dashboard";
import { priceLabel } from "@/lib/admin-plans";
import type { RenewalNotice } from "@/lib/billing/state";
import type { HomeBooking, HomeData } from "@/lib/member-home";

/** What's booked after the one that leads the page. */
export function ComingUp({ bookings }: { bookings: HomeBooking[] }) {
  if (!bookings.length) return null;
  return (
    <section className="hub-surface hub-home-card" aria-labelledby="home-ahead">
      <header><h2 id="home-ahead">Coming up</h2><Link href="/bookings">All bookings<ArrowUpRight size={15} aria-hidden /></Link></header>
      <ul className="hub-home-ahead">
        {bookings.map((b) => {
          const { day, month } = dateTile(b.start), weekday = formatLongDay(new Date(b.start)).split(" ")[0];
          return (
            <li key={b.id}>
              <Link href="/bookings">
                <span className="hub-home-tile"><small>{month}</small>{day}</span>
                <span><strong>{b.name}</strong><small>{weekday}, {b.dayPass ? "day pass" : formatRange(b.start, b.end)}</small></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function PlanCard({ plan, cheapest, renewal }: Pick<HomeData, "plan" | "cheapest"> & { renewal: RenewalNotice | null }) {
  if (!plan && !cheapest) return null;
  return (
    <Link href="/membership" className="hub-surface hub-home-card hub-home-membership">
      <div>
        <h2>{plan?.name ?? "You’re not on a plan"}</h2>
        <p data-tone={renewal?.tone}>{renewal?.label ?? (cheapest && `Plans start at ${priceLabel(cheapest)}.`)}</p>
        {plan && plan.discount > 0 && <p>{plan.discount}% off rooms and day passes</p>}
      </div>
      <ArrowUpRight size={18} aria-hidden />
    </Link>
  );
}
