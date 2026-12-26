import Link from "@/components/hub-link";
import Form from "next/form";
import { CalendarSearch, Search } from "lucide-react";
import { FormPending } from "@/components/form-pending";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSegmented } from "@/components/admin/AdminToolbar";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { AdminPagination } from "@/components/admin/AdminPagination";
import {
  SCHEDULE_FILTERS,
  SCHEDULE_PAGE_SIZE,
  groupByDay,
  scheduleHref,
  type ScheduleData,
} from "@/lib/admin-bookings";
import { BookingPanel } from "./BookingPanel";
import { BookingRow } from "./BookingRow";

const EMPTY: Record<ScheduleData["filter"], [string, string]> = {
  upcoming: ["No upcoming bookings", "New bookings appear here as members make them."],
  today: ["Nothing booked today", "Every room is free today."],
  past: ["No past bookings yet", "Bookings move here once they’ve started."],
  cancelled: ["No cancelled bookings", "Cancellations from members or admins appear here."],
  all: ["No bookings yet", "Once members start booking, you’ll see everything here."],
};

export function ScheduleView({ data }: { data: ScheduleData }) {
  const now = new Date(data.now);
  const groups = groupByDay(data.rows, now);
  const [emptyTitle, emptyText] = data.q ? [`No bookings match “${data.q}”`, "Try a different name or email, or clear the search."] : EMPTY[data.filter];

  return (
    <BookingPanel rows={data.rows} now={data.now}>
      <div className="hub-page admin-schedule-page">
        <AdminPageHeader
          title="Booking schedule"
          description="Every room booking, in Melbourne time. Cancel or refund when plans change."
        />

        <section className="hub-surface admin-panel" aria-label="Bookings">
          <div className="admin-toolbar">
            <Form action="/admin/bookings" className="hub-search admin-search" role="search">
              <Search size={15} aria-hidden />
              {data.filter !== "upcoming" && <input type="hidden" name="filter" value={data.filter} />}
              <label htmlFor="schedule-search" className="sr-only">Search bookings by member</label>
              <input id="schedule-search" type="search" name="q" defaultValue={data.q} placeholder="Search member name or email" />
              <FormPending />
            </Form>
            <AdminSegmented
              label="Show bookings"
              value={data.filter}
              options={SCHEDULE_FILTERS.map((f) => ({ value: f.value, label: f.label, count: data.counts?.[f.value], href: scheduleHref({ filter: f.value, q: data.q }) }))}
            />
          </div>

          {data.q && (
            <p className="admin-schedule-note" role="status">
              {data.total} booking{data.total === 1 ? "" : "s"} for “{data.q}”. <Link href={scheduleHref({ filter: data.filter })}>Clear search</Link>
            </p>
          )}

          {groups.length === 0 ? (
            <AdminEmpty icon={<CalendarSearch size={18} />} title={data.page > 1 ? "Nothing on this page" : emptyTitle} action={data.page > 1 ? <Link href={scheduleHref({ filter: data.filter, q: data.q })} className="hub-button hub-button-outline">Back to the first page</Link> : undefined}>
              {data.page > 1 ? "There aren’t that many bookings." : emptyText}
            </AdminEmpty>
          ) : (
            groups.map((group) => (
              <section key={group.key} className="admin-booking-group" aria-label={group.date || group.label}>
                <h2>{group.label}{group.date && <span>{group.date}</span>}</h2>
                <ul>{group.rows.map((row) => <BookingRow key={row.id} row={row} now={now} />)}</ul>
              </section>
            ))
          )}

          {data.total > SCHEDULE_PAGE_SIZE && (
            <AdminPagination page={data.page} totalPages={data.totalPages} label={`${data.total} bookings`} hrefFor={(page) => scheduleHref({ filter: data.filter, q: data.q, page })} />
          )}
        </section>
      </div>
    </BookingPanel>
  );
}
