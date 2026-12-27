import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSegmented } from "@/components/admin/AdminToolbar";
import { hubDateKey } from "@/lib/admin-dashboard";
import { dayHref, scheduleHref, todayLine, type ScheduleData } from "@/lib/admin-bookings";
import { BookingList } from "./BookingList";
import { BookingPanel } from "./BookingPanel";
import { BookingSearch } from "./BookingSearch";
import { DayView } from "./DayView";
import { RefundsOwed } from "./RefundsOwed";

export function ScheduleView({ data }: { data: ScheduleData }) {
  const now = new Date(data.now);
  const today = hubDateKey(now);
  return (
    <BookingPanel rows={[...((data.day ?? data.list)?.rows ?? []), ...data.owed]} now={data.now}>
      <div className="hub-page admin-schedule-page">
        <AdminPageHeader title="Booking schedule" description={todayLine(data.today, now)} />
        <RefundsOwed rows={data.owed} />
        <div className="admin-schedule-bar">
          <AdminSegmented
            label="Schedule views"
            value={data.day ? "day" : "list"}
            options={[
              { value: "day", label: "By day", href: dayHref(today, today) },
              { value: "list", label: "All bookings", href: scheduleHref({}) },
            ]}
          />
          <BookingSearch q={data.list?.q ?? ""} />
        </div>
        {data.day && <DayView data={data.day} today={today} now={now} />}
        {data.list && <BookingList data={data.list} now={now} />}
      </div>
    </BookingPanel>
  );
}
