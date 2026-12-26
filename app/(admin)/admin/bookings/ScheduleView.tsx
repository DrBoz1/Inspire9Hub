import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import type { ScheduleData } from "@/lib/admin-bookings";
import { BookingList } from "./BookingList";
import { BookingPanel } from "./BookingPanel";
import { BookingSearch } from "./BookingSearch";

export function ScheduleView({ data }: { data: ScheduleData }) {
  return (
    <BookingPanel rows={data.rows} now={data.now}>
      <div className="hub-page admin-schedule-page">
        <AdminPageHeader title="Booking schedule" description="Every room booking and day pass, in Melbourne time. Open one to see the details, cancel or refund it." />
        <div className="admin-schedule-bar"><BookingSearch q={data.q} /></div>
        <BookingList data={data} />
      </div>
    </BookingPanel>
  );
}
