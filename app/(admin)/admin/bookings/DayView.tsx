import { CalendarSearch, DoorOpen, MoonStar } from "lucide-react";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { RoomLines, RoomLinesKey } from "@/components/admin/RoomLines";
import { dayName, daySummary, dayTimeline, longDay, type ScheduleDay } from "@/lib/admin-bookings";
import { initialsOf } from "@/lib/member-forms";
import { isClosed } from "@/features/booking-map/booking/time";
import { BookingRow } from "./BookingRow";
import { DayBooking } from "./DayBooking";
import { DayLook } from "./DayLook";
import { OpenBooking } from "./BookingPanel";
import { WeekStrip } from "./WeekStrip";

export function DayView({ data, today, now }: { data: ScheduleDay; today: string; now: Date }) {
  const { day, rows } = data;
  const live = rows.filter((r) => r.status !== "cancelled");
  const rooms = live.filter((r) => !r.desk);
  const passes = live.filter((r) => r.desk);
  const cancelled = rows.filter((r) => r.status === "cancelled");
  const line = dayTimeline(data.rooms, rooms, day, now);
  const name = dayName(day, today);
  const long = longDay(day, today);
  // Empty rooms on a day nobody can book would read as rooms going spare.
  const closed = live.length === 0 && isClosed(day) && <AdminEmpty icon={<MoonStar size={18} />} title="The hub is closed">Rooms and desks can’t be booked for this day.</AdminEmpty>;

  return (
    <>
      <WeekStrip week={data.week} day={day} today={today} />
      <DayLook
        title={name ? <>{name}<span>{long}</span></> : long}
        summary={daySummary(rows, day)}
        choose={rows.length > 0}
        rooms={
          closed || (line.rooms.length ? (
            <>
              <RoomLines line={line} rooms={line.rooms} booking={(b, room) => <DayBooking key={b.id} booking={b} room={room.name} />} />
              <RoomLinesKey rooms={line.rooms} />
            </>
          ) : (
            <AdminEmpty icon={<DoorOpen size={18} />} title="No bookable spaces yet">Add rooms in Space management and they’ll appear here.</AdminEmpty>
          ))
        }
        list={
          closed || (rooms.length ? (
            <ul>{rooms.map((r) => <BookingRow key={r.id} row={r} now={now} />)}</ul>
          ) : (
            <AdminEmpty icon={<CalendarSearch size={18} />} title="No rooms booked">{day < today ? "Nobody booked a room that day." : "Bookings appear here as members make them."}</AdminEmpty>
          ))
        }
      >
        {passes.length > 0 && (
          <div className="admin-day-passes">
            <h3>Day passes<span>{data.deskTotal ? `${passes.length} of ${data.deskTotal} desks` : passes.length}</span></h3>
            <ul>
              {passes.map((r) => (
                <li key={r.id}>
                  <OpenBooking id={r.id}>
                    <span className="admin-booking-face" aria-hidden>{initialsOf(r.member)}</span>
                    <span>{r.member}<small>{r.status === "pending" ? `${r.room}, awaiting payment` : r.room}</small></span>
                  </OpenBooking>
                </li>
              ))}
            </ul>
          </div>
        )}
        {cancelled.length > 0 && (
          <div className="admin-day-cancelled">
            <h3>Cancelled</h3>
            <ul>{cancelled.map((r) => <BookingRow key={r.id} row={r} now={now} />)}</ul>
          </div>
        )}
      </DayLook>
    </>
  );
}
