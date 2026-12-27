import type { CSSProperties, ReactNode } from "react";
import { DoorOpen } from "lucide-react";
import { formatTime } from "@/features/booking-map/booking/time";
import { TIMELINE_KINDS, type RoomTimeline, type TimelineBooking, type TimelineKind, type TimelineRoom } from "@/lib/admin-dashboard";

/** Rooms against the hours of a day. The page decides what a booking is: a link, or something that opens. */
export function RoomLines({ line, rooms, booking }: { line: Pick<RoomTimeline, "ticks" | "now">; rooms: TimelineRoom[]; booking: (booking: TimelineBooking, room: TimelineRoom) => ReactNode }) {
  const { ticks, now } = line;
  return (
    <div className="admin-line" style={{ "--hours": ticks.length - 1, "--now": `${now?.left ?? 0}%` } as CSSProperties}>
      <div className="admin-line-axis" aria-hidden>
        <div>
          {ticks.map((t, i) => {
            const gap = now ? Math.abs(t.minutes - now.minutes) : Infinity;
            // Every other hour is named, unless the current time's label would sit on top of it.
            return i % 2 === 0 && gap >= 60 && <span key={t.minutes} data-near={gap < 95 || undefined} style={{ left: `${t.left}%` }}>{formatTime(t.minutes)}</span>;
          })}
          {now && <b>{formatTime(now.minutes)}</b>}
        </div>
      </div>
      <ul>
        {rooms.map((room) => (
          <li key={room.id} className="admin-line-row" data-free={room.bookings.length === 0 || undefined}>
            <div className="admin-line-room" data-in-use={room.inUse || undefined}>
              <span className="admin-line-icon" aria-hidden><DoorOpen size={17} strokeWidth={1.7} /></span>
              <span><strong>{room.name}</strong><small>{room.status}</small></span>
            </div>
            <div className="admin-line-track">
              {now && <i className="admin-line-now" aria-hidden />}
              {room.bookings.map((b) => booking(b, room))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What each colour means, for the kinds actually on show. */
export function RoomLinesKey({ rooms }: { rooms: TimelineRoom[] }) {
  const kinds = (Object.keys(TIMELINE_KINDS) as TimelineKind[]).filter((kind) => rooms.some((room) => room.bookings.some((b) => b.kind === kind)));
  if (!kinds.length) return null;
  return <ul className="admin-line-key" aria-label="Timeline key">{kinds.map((kind) => <li key={kind}><i data-kind={kind} aria-hidden />{TIMELINE_KINDS[kind]}</li>)}</ul>;
}
