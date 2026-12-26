import { AlertCircle, ArrowRight } from "lucide-react";
import { formatLongDay } from "@/lib/admin-dashboard";
import { dollars, refundQuote, type ScheduleRow } from "@/lib/admin-bookings";
import { OpenBooking } from "./BookingPanel";

/** Money the hub still owes someone. It sits above everything until it's dealt with. */
export function RefundsOwed({ rows }: { rows: ScheduleRow[] }) {
  if (!rows.length) return null;
  return (
    <section className="admin-owed" aria-label="Refunds that didn’t go through">
      {rows.map((row) => {
        const owed = refundQuote(row).cents / 100;
        return (
          <OpenBooking key={row.id} id={row.id}>
            <AlertCircle size={20} aria-hidden />
            <span>
              <strong>{row.member}’s refund didn’t go through</strong>
              <small>{row.room}, {formatLongDay(new Date(row.start))}. {owed > 0 ? `They’re still owed ${dollars(owed)}.` : "Check what they’re owed."}</small>
            </span>
            <b>Sort it out<ArrowRight size={15} aria-hidden /></b>
          </OpenBooking>
        );
      })}
    </section>
  );
}
