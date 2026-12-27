import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@/components/hub-link";
import { addDaysToKey } from "@/features/booking-map/zoned-time";
import { dayHref, weekTitle, type WeekDay } from "@/lib/admin-bookings";

/** The page's lead card: a week to read at a glance and step through. Each bar is that day's room bookings. */
export function WeekStrip({ week, day, today }: { week: WeekDay[]; day: string; today: string }) {
  // Against the week's busiest day, but never so that two bookings look like a full house.
  const most = Math.max(8, ...week.map((d) => d.count));
  return (
    <section className="admin-week" aria-label="Choose a day">
      <header>
        <h2>{weekTitle(day, today)}</h2>
        <nav aria-label="Weeks">
          {day !== today && <Link href={dayHref(today, today)} scroll={false}>Back to today</Link>}
          <Link href={dayHref(addDaysToKey(day, -7), today)} scroll={false} aria-label="Previous week" data-icon><ChevronLeft size={18} aria-hidden /></Link>
          <Link href={dayHref(addDaysToKey(day, 7), today)} scroll={false} aria-label="Next week" data-icon><ChevronRight size={18} aria-hidden /></Link>
        </nav>
      </header>
      <ol>
        {week.map((d) => {
          const face = (
            <>
              <span className="admin-week-name">{d.weekday}<b>{d.date}</b></span>
              <i aria-hidden><i style={{ height: `${(d.count / most) * 100}%` }} /></i>
              <small>{d.closed ? "Closed" : <>{d.count || "None"}<span className="sr-only"> room booking{d.count === 1 ? "" : "s"}</span></>}</small>
            </>
          );
          return (
            <li key={d.key} data-when={d.when} data-closed={d.closed || undefined}>
              <Link href={dayHref(d.key, today)} scroll={false} aria-current={d.key === day ? "date" : undefined}>{face}</Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
