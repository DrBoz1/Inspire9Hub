"use client";

import type { ReactElement } from "react";
import Link from "@/components/hub-link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatTime } from "@/features/booking-map/booking/time";
import { TIMELINE_KINDS, formatBooked, type TimelineBooking as Booking } from "@/lib/admin-dashboard";
import { initialsOf } from "@/lib/member-forms";

type Props = { booking: Booking; room: string };

const rangeOf = ({ from, to }: Booking) => `${formatTime(from)} to ${formatTime(to)}`;

/** Where a booking sits on the timeline and how it's announced, whatever element it is. */
export const timelineProps = ({ booking, room }: Props) => ({
  className: "admin-line-booking",
  "data-kind": booking.kind,
  style: { left: `${booking.left}%`, width: `${booking.width}%` },
  "aria-label": `${booking.member}, ${room}, ${rangeOf(booking)}, ${TIMELINE_KINDS[booking.kind].toLowerCase()}`,
});

/** One booking on the room timeline. It names as much as its width allows; the full details show on hover or focus. */
export function TimelineFace({ booking: { member, from, to } }: { booking: Booking }) {
  return (
    <>
      <span className="admin-line-face">{initialsOf(member)}</span>
      <span className="admin-line-text">
        <span data-size="full">{member}</span>
        <small data-size="full">{formatTime(from).replace(/[ap]m$/, "")} – {formatTime(to)}</small>
        <span data-size="short">{member.split(" ")[0]}</span>
        <small data-size="short">{formatBooked(to - from)}</small>
      </span>
    </>
  );
}

export function TimelineTip({ booking, room, children }: Props & { children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent sideOffset={8} className="admin-line-tip">
        <strong>{booking.member}</strong>
        <span>{room}, {rangeOf(booking)}</span>
        <span>{TIMELINE_KINDS[booking.kind]}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/** On the dashboard, a booking leads to the schedule. */
export function TimelineBooking(props: Props) {
  return (
    <TimelineTip {...props}>
      <Link href="/admin/bookings" {...timelineProps(props)}><TimelineFace booking={props.booking} /></Link>
    </TimelineTip>
  );
}
