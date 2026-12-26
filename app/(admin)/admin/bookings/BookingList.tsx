import { CalendarSearch } from "lucide-react";
import Link from "@/components/hub-link";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminSegmented } from "@/components/admin/AdminToolbar";
import { SCHEDULE_FILTERS, SCHEDULE_PAGE_SIZE, groupByDay, scheduleHref, type ScheduleData, type ScheduleFilter } from "@/lib/admin-bookings";
import { BookingRow } from "./BookingRow";

const EMPTY: Record<ScheduleFilter, [string, string]> = {
  upcoming: ["No upcoming bookings", "New bookings appear here as members make them."],
  past: ["No past bookings yet", "Bookings move here once they’ve started."],
  cancelled: ["No cancelled bookings", "Cancellations by members or the team are listed here."],
  all: ["No bookings yet", "Once members start booking, you’ll see everything here."],
};

/** Every booking, grouped by day. */
export function BookingList({ data }: { data: ScheduleData }) {
  const { filter, q, page } = data;
  const now = new Date(data.now);
  const pastTheEnd = page > 1 && data.rows.length === 0;
  const [title, text] = pastTheEnd
    ? ["Nothing on this page", "There aren’t that many bookings."]
    : q ? [`Nothing matches “${q}”`, "Try part of a name, an email address or a room."] : EMPTY[filter];

  return (
    <section className="hub-surface admin-panel" aria-label="All bookings">
      <div className="admin-decision-tools">
        <AdminSegmented
          label="Show bookings"
          value={filter}
          options={SCHEDULE_FILTERS.map((f) => ({ value: f.value, label: f.label, count: data.counts[f.value], href: scheduleHref({ filter: f.value, q }) }))}
        />
        {q && data.total > 0 && <p className="admin-booking-found" role="status">{data.total} booking{data.total === 1 ? "" : "s"} for “{q}”</p>}
      </div>

      {data.rows.length === 0 ? (
        <AdminEmpty icon={<CalendarSearch size={18} />} title={title} action={pastTheEnd ? <Link href={scheduleHref({ filter, q })} className="hub-button hub-button-outline">Back to the first page</Link> : undefined}>{text}</AdminEmpty>
      ) : (
        groupByDay(data.rows, now).map((group) => (
          <section key={group.key} className="admin-booking-group" aria-label={group.date || group.label}>
            <h2>{group.label}{group.date && <span>{group.date}</span>}</h2>
            <ul>{group.rows.map((row) => <BookingRow key={row.id} row={row} now={now} />)}</ul>
          </section>
        ))
      )}

      {data.total > SCHEDULE_PAGE_SIZE && (
        <AdminPagination page={page} totalPages={data.totalPages} label={`${data.total} bookings`} hrefFor={(n) => scheduleHref({ filter, q, page: n })} />
      )}
    </section>
  );
}
