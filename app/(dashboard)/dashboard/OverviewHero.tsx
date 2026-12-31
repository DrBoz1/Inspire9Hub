import type { ReactNode } from "react";
import { ArrowRight, Check } from "lucide-react";
import Link from "@/components/hub-link";
import { SpacePhoto } from "@/components/space-photo";
import { formatLongDay, formatRange, hubDateKey, minutesInHub } from "@/lib/admin-dashboard";
import { clock, startsWhen, type HomeBooking, type RoomState } from "@/lib/member-home";
import { openingFor } from "@/features/booking-map/booking/time";
import { SPACES } from "@/features/booking-map/data/spaces";
import { WALLS } from "@/features/booking-map/floorplan/plan";
import { bbox, pathFor } from "@/features/booking-map/floorplan/shapes";

/** The photo that leads the page, with what matters written on it, and a card beside it. */
function Hero({ photo = null, when, live, title, children, href, action, aside }: { photo?: string | null; when?: string; live?: boolean; title: ReactNode; children: ReactNode; href: string; action: string; aside: ReactNode }) {
  return (
    <div className="hub-home-top">
      <section className="hub-home-hero" aria-labelledby="home-next">
        <SpacePhoto src={photo} sizes="(max-width: 1100px) 100vw, 860px" preload />
        <div>
          {when && <p className="hub-home-when" data-live={live || undefined}>{when}</p>}
          <h2 id="home-next">{title}</h2>
          <p>{children}</p>
          <Link href={href} className="hub-button hub-button-light">{action}<ArrowRight size={16} aria-hidden /></Link>
        </div>
      </section>
      <section className="hub-surface hub-home-aside" aria-labelledby="home-aside">{aside}</section>
    </div>
  );
}

/** Where you need to be: your room itself, then where it is on the floor and in your day. */
export function NextVisit({ booking, all, photo, now }: { booking: HomeBooking; all: HomeBooking[]; photo: string | null; now: Date }) {
  const when = startsWhen(booking, now), day = hubDateKey(new Date(booking.start)), today = day === hubDateKey(now);
  return (
    <Hero
      photo={photo} when={when.text} live={when.live} title={booking.name} href="/bookings" action="See your booking"
      aside={<>
        <h3 id="home-aside">{booking.planId ? "Where to find it" : "Your day"}</h3>
        <FloorPlan mine={booking.planId} label={booking.planId ? `${booking.name} on the Level 1 floor plan` : "Level 1"} />
        <DayBar day={day} bookings={all.filter((b) => hubDateKey(new Date(b.start)) === day)} now={today ? minutesInHub(now) : null} />
      </>}
    >
      {today ? "Today" : formatLongDay(new Date(booking.start))}, {booking.dayPass ? "all day with your day pass" : formatRange(booking.start, booking.end)}{booking.capacity && booking.capacity > 1 ? `. Room for ${booking.capacity}.` : "."}
    </Hero>
  );
}

/** Your bookings across the hours the hub is open that day. */
function DayBar({ day, bookings, now }: { day: string; bookings: HomeBooking[]; now: number | null }) {
  const { open, close } = openingFor(day);
  if (open === null || close === null) return null;
  const pct = (m: number) => Math.min(100, Math.max(0, ((m - open) / (close - open)) * 100));
  return (
    <div className="hub-home-day" aria-hidden>
      <div>
        {bookings.map((b) => {
          const from = pct(minutesInHub(new Date(b.start))), to = pct(minutesInHub(new Date(b.end)) || 1440);
          return <i key={b.id} style={{ left: `${from}%`, width: `${Math.max(1.5, to - from)}%` }} />;
        })}
        {now !== null && now >= open && now <= close && <b style={{ left: `${pct(now)}%` }} />}
      </div>
      <p>{[open, (open + close) / 2, close].map((t) => <span key={t}>{clock(t)}</span>)}</p>
    </div>
  );
}

export function NothingBooked({ rooms, word }: { rooms: RoomState[]; word: string }) {
  const free = rooms.filter((r) => r.free);
  const when = word === "now" ? "right now" : word === "today" ? "when the hub opens" : `first thing ${word}`;
  return (
    <Hero
      title={<>A little space.<br /><em>A lot of possibility.</em></>} href="/spaces" action="Find your space"
      aside={<>
        {/* No rooms means they couldn't be read, so nothing is said about them. */}
        <h3 id="home-aside">{!rooms.length ? "The floor plan" : free.length ? `${free.length} of ${rooms.length} rooms free ${when}` : `Every room’s taken ${when}`}</h3>
        <FloorPlan free={free.map((r) => r.room.planId)} label="The Level 1 floor plan" />
        {rooms.length > 0 && <p className="hub-home-key">{free.length ? <><i />Free {when}</> : "There may be time later in the day."}</p>}
      </>}
    >
      You’ve nothing booked. Find a quiet corner, or bring the team together.
    </Hero>
  );
}

/** Before the induction is approved, the only thing worth leading with is how to get there. */
export function GettingStarted({ sent }: { sent: boolean }) {
  const steps: { title: string; note: string; state: "done" | "now" | "next" }[] = [
    { title: "Create your account", note: "Done", state: "done" },
    { title: "Safety induction", note: sent ? "Done" : "Your details and the house guide", state: sent ? "done" : "now" },
    { title: "The team approves it", note: sent ? "They’re looking at it now" : "We’ll email you", state: sent ? "now" : "next" },
    { title: "Book your first space", note: "Rooms by the hour", state: "next" },
  ];
  return (
    <Hero
      title={sent ? <>Nearly there.<br /><em>We’ll be in touch.</em></> : <>Welcome in.<br /><em>Make yourself at home.</em></>}
      href={sent ? "/spaces" : "/induction"} action={sent ? "Look around the floor plan" : "Start your induction"}
      aside={<>
        <h3 id="home-aside">Getting started</h3>
        <ol className="hub-home-steps">
          {steps.map(({ title, note, state }, i) => (
            <li key={title} data-state={state} aria-current={state === "now" ? "step" : undefined}>
              <i aria-hidden>{state === "done" ? <Check size={15} strokeWidth={2.5} /> : i + 1}</i>
              <span><strong>{title}</strong><small>{note}</small></span>
            </li>
          ))}
        </ol>
      </>}
    >
      {sent ? "Your induction is with the team. You can book as soon as it’s approved, and we’ll email you." : "A short safety induction comes first. Once the team approves it, every room is open to you."}
    </Hero>
  );
}

/** The real floor plan, with your place on it, or the free rooms picked out. */
function FloorPlan({ mine = null, free = [], label }: { mine?: string | null; free?: (string | null)[]; label: string }) {
  const here = SPACES.find((s) => s.id === mine), box = here && bbox(here.shape);
  return (
    <Link href={here ? `/spaces?space=${here.id}` : "/spaces"} className="hub-home-plan" aria-label={`${label}. Open the floor plan`}>
      <svg viewBox="80 80 2062 1313" fill="none" aria-hidden>
        {SPACES.filter((s) => s.bookable).map((s) => <path key={s.id} d={pathFor(s.shape)} data-state={s.id === mine ? "mine" : free.includes(s.id) ? "free" : undefined} data-group={s.group} />)}
        {WALLS.map((w, i) => <line key={i} x1={w.l[0]} y1={w.l[1]} x2={w.l[2]} y2={w.l[3]} strokeWidth={w.c === "perimeter" ? 13 : 6} />)}
        {box && <circle className="hub-home-here" cx={box.x + box.w / 2} cy={box.y + box.h / 2} r={24} />}
      </svg>
    </Link>
  );
}
