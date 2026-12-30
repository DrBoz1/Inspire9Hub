/** The member overview: what's next, what's free, and when. Pure; `now` passed in. */

import { hubDateKey, minutesInHub } from "@/lib/admin-dashboard";
import { visitDay } from "@/lib/admin-members";
import type { Plan } from "@/lib/admin-plans";
import type { SubscriptionSnapshot } from "@/lib/billing/state";
import { MIN_MINUTES } from "@/lib/booking-rules";
import { formatTime, openingFor, SLOT } from "@/features/booking-map/booking/time";
import { addDaysToKey } from "@/features/booking-map/zoned-time";
import type { InductionStage } from "@/lib/member-forms";

export type HomeBooking = { id: string; name: string; planId: string | null; capacity: number | null; dayPass: boolean; start: string; end: string };
export type HomeRoom = { id: string; name: string; planId: string | null; capacity: number | null; price: number; image: string | null };
/** When a room is booked, and nothing about who by. */
export type Taken = { roomId: string; start: string; end: string };
export type Notice = { id: string; type: string; title: string; message: string; createdAt: string };
export type HomeData = {
  now: string;
  firstName: string;
  induction: InductionStage;
  isAdmin: boolean;
  /** Theirs, confirmed and not over yet. */
  bookings: HomeBooking[];
  /** Taking bookings now. Empty when availability couldn't be read, so nothing is called free that might not be. */
  rooms: HomeRoom[];
  taken: Taken[];
  notices: Notice[];
  plan: { name: string; discount: number; sub: SubscriptionSnapshot } | null;
  /** The lowest-priced plan on sale, for someone who isn't on one. */
  cheapest: Pick<Plan, "amountCents" | "billingInterval" | "intervalCount"> | null;
};

export const clock = (mins: number) => formatTime(mins).replace(/(am|pm)$/, " $1");

/** Still to finish, soonest first. */
export const comingUp = (bookings: HomeBooking[], now: Date) => bookings.filter((b) => new Date(b.end) > now).sort((a, b) => a.start.localeCompare(b.start));

/** "The hub's open until 9 pm.", or when it next opens. */
export function hoursLine(now: Date): string {
  const today = hubDateKey(now), mins = minutesInHub(now);
  const { open, close } = openingFor(today);
  if (open !== null && close !== null && mins < close) return mins < open ? `The hub opens at ${clock(open)}.` : `The hub’s open until ${clock(close)}.`;
  const next = nextOpenDay(today);
  return `The hub’s closed. It opens ${dayWord(next, now)} at ${clock(openingFor(next).open ?? 0)}.`;
}

function nextOpenDay(after: string) {
  let day = addDaysToKey(after, 1);
  while (openingFor(day).open === null) day = addDaysToKey(day, 1);
  return day;
}

/** 02:00 UTC is around midday in Melbourne, so the date holds all year. */
const dayWord = (key: string, now: Date) => visitDay(`${key}T02:00:00Z`, now);

/** The moment the room list is about: now, or first thing on the next open day once there's no time left for a booking. */
export function roomsMoment(now: Date): { day: string; from: number; word: string } {
  const today = hubDateKey(now);
  const { open, close } = openingFor(today);
  const from = Math.max(open ?? 0, Math.ceil(minutesInHub(now) / SLOT) * SLOT);
  if (open !== null && close !== null && from + MIN_MINUTES <= close) return { day: today, from, word: minutesInHub(now) < open ? "today" : "now" };
  const day = nextOpenDay(today);
  return { day, from: openingFor(day).open ?? 0, word: dayWord(day, now) };
}

export type RoomState = { room: HomeRoom; free: boolean; text: string; /** When it's next free for at least an hour; null when it's full. */ from: number | null };

/** Each room from that moment on: free and for how long, or when it's next free. Free ones first, longest first. */
export function roomStates(rooms: HomeRoom[], taken: Taken[], moment: { day: string; from: number }): RoomState[] {
  const close = openingFor(moment.day).close ?? 0;
  const mins = (iso: string) => {
    const at = new Date(iso), key = hubDateKey(at);
    return key < moment.day ? 0 : key > moment.day ? 1440 : minutesInHub(at);
  };
  const rows = rooms.map((room) => {
    const busy = taken
      .filter((t) => t.roomId === room.id)
      .map((t) => [mins(t.start), mins(t.end)])
      .filter(([start, end]) => end > start && end > moment.from)
      .sort((a, b) => a[0] - b[0]);
    let from = moment.from, until = close;
    // A gap too short to book isn't free, so it's skipped over.
    for (const [start, end] of busy) {
      if (start - from >= MIN_MINUTES) { until = start; break; }
      from = Math.max(from, end);
    }
    const fits = until - from >= MIN_MINUTES, free = fits && from === moment.from;
    return { room, free, from: fits ? from : null, until, text: !fits ? "Fully booked" : !free ? `Free from ${clock(from)}` : until >= close ? "Free all day" : `Free until ${clock(until)}` };
  });
  return rows.sort((a, b) => Number(b.free) - Number(a.free) || (a.free ? b.until - a.until : (a.from ?? 9999) - (b.from ?? 9999)) || a.room.name.localeCompare(b.room.name));
}

/** "On now", "In 40 minutes", "Tomorrow", "In 3 days". */
export function startsWhen(b: HomeBooking, now: Date): { live: boolean; text: string } {
  const mins = Math.round((Date.parse(b.start) - now.getTime()) / 60_000);
  if (mins <= 0) return { live: true, text: "On now" };
  if (mins < 60) return { live: false, text: `In ${mins} minute${mins === 1 ? "" : "s"}` };
  const day = visitDay(b.start, now);
  if (day === "today") return { live: false, text: `In ${Math.floor(mins / 60)} hr${mins % 60 ? ` ${mins % 60} min` : ""}` };
  if (day === "tomorrow") return { live: false, text: "Tomorrow" };
  // Calendar days, not 24-hour ones.
  return { live: false, text: `In ${Math.round((Date.parse(hubDateKey(new Date(b.start))) - Date.parse(hubDateKey(now))) / 86_400_000)} days` };
}
