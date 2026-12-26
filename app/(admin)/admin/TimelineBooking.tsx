"use client";

import Link from "@/components/hub-link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatTime } from "@/features/booking-map/booking/time";
import { TIMELINE_KINDS, formatBooked, type TimelineBooking as Booking } from "@/lib/admin-dashboard";
import { initialsOf } from "@/lib/member-forms";

/** One booking on the room timeline. It names as much as its width allows; the full details show on hover or focus. */
export function TimelineBooking({ booking, room }: { booking: Booking; room: string }) {
  const { member, from, to, kind } = booking;
  const range = `${formatTime(from)} to ${formatTime(to)}`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Link
          href="/admin/bookings"
          className="admin-line-booking"
          data-kind={kind}
          style={{ left: `${booking.left}%`, width: `${booking.width}%` }}
          aria-label={`${member}, ${range}, ${TIMELINE_KINDS[kind].toLowerCase()}`}
        >
          <span className="admin-line-face">{initialsOf(member)}</span>
          <span className="admin-line-text">
            <span data-size="full">{member}</span>
            <small data-size="full">{formatTime(from).replace(/[ap]m$/, "")} – {formatTime(to)}</small>
            <span data-size="short">{member.split(" ")[0]}</span>
            <small data-size="short">{formatBooked(to - from)}</small>
          </span>
        </Link>
      </TooltipTrigger>
      <TooltipContent sideOffset={8} className="admin-line-tip">
        <strong>{member}</strong>
        <span>{room}, {range}</span>
        <span>{TIMELINE_KINDS[kind]}</span>
      </TooltipContent>
    </Tooltip>
  );
}
