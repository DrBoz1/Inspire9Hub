import { ChevronRight } from "lucide-react";
import { bookingPhase, formatRange } from "@/lib/admin-dashboard";
import { bookingFlag, dollars, durationLabel, type ScheduleRow } from "@/lib/admin-bookings";
import { initialsOf } from "@/lib/member-forms";
import { OpenBooking } from "./BookingPanel";

/** One booking in a list. The whole row opens it; nothing on the row itself can cancel anything. */
export function BookingRow({ row, now }: { row: ScheduleRow; now: Date }) {
  const flag = bookingFlag(row, now);
  const quiet = row.status === "cancelled" ? "cancelled" : bookingPhase(row, now) === "finished" ? "finished" : undefined;
  return (
    <li>
      <OpenBooking id={row.id} className="admin-booking-row" data-quiet={quiet}>
        <span className="admin-booking-when"><strong>{row.desk ? "All day" : formatRange(row.start, row.end)}</strong><small>{row.desk ? "Day pass" : durationLabel(row.start, row.end)}</small></span>
        <span className="admin-booking-face" aria-hidden>{initialsOf(row.member)}</span>
        <span className="admin-booking-who">{row.member}</span>
        <span className="admin-booking-room">{row.room}</span>
        {flag ? <span className="admin-flag" data-tone={flag.tone}>{flag.text}</span> : <span aria-hidden />}
        <span className="admin-booking-price">{row.payment.amount !== null && dollars(row.payment.amount)}</span>
        <ChevronRight size={16} aria-hidden />
      </OpenBooking>
    </li>
  );
}
