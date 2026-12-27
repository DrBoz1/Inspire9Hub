"use client";

import type { TimelineBooking } from "@/lib/admin-dashboard";
import { TimelineFace, TimelineTip, timelineProps } from "../TimelineBooking";
import { OpenBooking } from "./BookingPanel";

/** On the schedule, a booking on the timeline opens its panel. */
export function DayBooking(props: { booking: TimelineBooking; room: string }) {
  return (
    <TimelineTip {...props}>
      <OpenBooking id={props.booking.id} {...timelineProps(props)}><TimelineFace booking={props.booking} /></OpenBooking>
    </TimelineTip>
  );
}
