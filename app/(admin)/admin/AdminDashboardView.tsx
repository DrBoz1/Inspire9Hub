import Link from "@/components/hub-link";
import { ArrowRight, ArrowUpRight, CalendarCheck2, CheckCircle2, DoorOpen } from "lucide-react";
import { formatCentsAmount } from "@/lib/admin-plans";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { formatTime } from "@/features/booking-map/booking/time";
import { initialsOf } from "@/lib/member-forms";
import {
  TIMELINE_KINDS,
  bookingPhase,
  dateTile,
  formatClock,
  formatLongDay,
  formatRange,
  greetingFor,
  hourlyLoad,
  hubDateKey,
  nextBooking,
  oldestWaitingHint,
  roomTimelines,
  startsIn,
  todayOverview,
  waitingDays,
  waitingLabel,
  type DashboardData,
  type TimelineKind,
} from "@/lib/admin-dashboard";
import { TimelineBooking } from "./TimelineBooking";

type Props = DashboardData & { adminName: string | null };

export function AdminDashboardView({ adminName, ...data }: Props) {
  const now = new Date(data.now);
  const todayKey = hubDateKey(now);
  const firstName = adminName?.trim().split(" ")[0];

  return (
    <div className="hub-page admin-dashboard">
      <AdminPageHeader
        title={firstName ? `${greetingFor(now)}, ${firstName}` : greetingFor(now)}
        description={formatLongDay(now)}
        actions={
          data.pendingCount > 0 ? (
            <>
              <Link href="/admin/bookings" className="hub-button hub-button-outline">Booking schedule</Link>
              <Link href="/admin/approvals" className="hub-button hub-button-primary">Review inductions<ArrowRight size={15} aria-hidden /></Link>
            </>
          ) : (
            <>
              <Link href="/admin/announcements?new=1" className="hub-button hub-button-outline">Post an announcement</Link>
              <Link href="/admin/bookings" className="hub-button hub-button-primary">Booking schedule<ArrowRight size={15} aria-hidden /></Link>
            </>
          )
        }
      />

      <section className="admin-glance" aria-label="Today at a glance">
        <TodayCard data={data} now={now} />
        <div className="admin-glance-side">
          <InductionsCard data={data} todayKey={todayKey} />
          <div className="hub-surface admin-figures">
            <Figure label="Next 7 days" value={data.nextWeekCount} hint={data.nextWeekCount === 1 ? "Booking" : "Bookings"} href="/admin/bookings" />
            <Figure label="Members" value={data.activeMembers} hint={`Active, of ${data.totalMembers}`} href="/admin/members" />
            {data.membership && <Figure label="Revenue a month" value={formatCentsAmount(data.membership.mrrCents)} hint={`${data.membership.members} on a plan`} href="/admin/memberships" muted={data.membership.mrrCents === 0} />}
          </div>
        </div>
      </section>

      <div className="admin-dash-grid">
        <div className="admin-dash-col">
          <TodayPanel data={data} now={now} />
          <SpacesPanel data={data} now={now} />
        </div>
        <div className="admin-dash-col">
          <ReviewPanel data={data} todayKey={todayKey} />
          <ComingUpPanel data={data} />
        </div>
      </div>
    </div>
  );
}

function freeRooms(count: number) {
  if (count === 0) return "No bookable rooms yet";
  return count === 1 ? "The room is free" : `All ${count} rooms are free`;
}

/** Today's bookings, what's next, and how full each hour is. */
function TodayCard({ data, now }: { data: DashboardData; now: Date }) {
  const overview = todayOverview(data.today, now);
  const next = nextBooking(data.today, data.upcoming, now);
  const tile = next && dateTile(next.booking.start);
  const total = data.rooms.length;
  return (
    <div className="admin-today">
      <div className="admin-today-head">
        <Link href="/admin/bookings" className="admin-today-count">
          <strong>{overview.total}</strong>
          <span><b>booking{overview.total === 1 ? "" : "s"} today</b>{overview.total ? `${overview.inUse} in use now, ${overview.toCome} to come` : freeRooms(total)}</span>
        </Link>
        {next && tile && (
          <p className="admin-today-next">
            <span>Next up{next.isToday && `, ${startsIn(next.booking.start, now).toLowerCase()}`}</span>
            <b>{next.booking.room}, {next.isToday ? formatClock(new Date(next.booking.start)) : `${tile.weekday} ${tile.day} ${tile.month}`}</b>
            <span>{next.booking.member}</span>
          </p>
        )}
      </div>
      {total > 0 && (
        <div className="admin-hours">
          <p id="hours-title">Rooms booked each hour, out of {total}</p>
          <ol aria-labelledby="hours-title">
            {hourlyLoad(data.rooms, data.today, now).map((h) => (
              <li key={h.from} data-when={h.when}>
                <span className="admin-hours-tip">{formatTime(h.from)} to {formatTime(h.from + 60)}: {h.rooms ? `${h.rooms} of ${total} booked` : "none booked"}</span>
                <i aria-hidden><i style={{ height: `${(h.rooms / total) * 100}%` }} /></i>
                <small aria-hidden>{h.when === "now" ? "Now" : formatTime(h.from)}</small>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function InductionsCard({ data, todayKey }: { data: DashboardData; todayKey: string }) {
  const count = data.pendingCount;
  return (
    <Link href="/admin/approvals" className="hub-surface admin-inductions" data-waiting={count > 0 || undefined}>
      <strong>{count}</strong>
      <span className="admin-inductions-copy"><b>{count ? `Induction${count === 1 ? "" : "s"} to review` : "No inductions waiting"}</b>{oldestWaitingHint(data.pending, todayKey)}</span>
      {data.pending.length > 0 && <span className="admin-faces" aria-hidden>{data.pending.slice(0, 4).map((m) => <i key={m.id}>{initialsOf(m.name)}</i>)}</span>}
    </Link>
  );
}

function Figure({ label, value, hint, href, muted = value === 0 }: { label: string; value: number | string; hint: string; href: string; muted?: boolean }) {
  return (
    <Link href={href} className="admin-figure" data-muted={muted || undefined}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </Link>
  );
}

function PanelHead({ id, eyebrow, title, action }: { id: string; eyebrow: string; title: string; action?: React.ReactNode }) {
  return (
    <header className="admin-panel-head">
      <div><p className="hub-eyebrow">{eyebrow}</p><h2 id={id}>{title}</h2></div>
      {action}
    </header>
  );
}

function TodayPanel({ data, now }: { data: DashboardData; now: Date }) {
  return (
    <section className="hub-surface admin-panel admin-dash-today" aria-labelledby="today-title">
      <PanelHead id="today-title" eyebrow="Today" title="At the hub" action={<Link href="/admin/bookings" className="hub-text-link">Booking schedule<ArrowUpRight size={15} aria-hidden /></Link>} />
      {data.today.length === 0 ? (
        <AdminEmpty icon={<CalendarCheck2 size={18} />} title="No bookings today">Every room is free. New bookings appear here.</AdminEmpty>
      ) : (
        <ol className="admin-schedule">
          {data.today.map((b) => {
            const phase = bookingPhase(b, now);
            return (
              <li key={b.id} data-phase={phase}>
                <div className="admin-schedule-when">
                  <time dateTime={b.start}>{formatRange(b.start, b.end)}</time>
                  <small>{phase === "in_use" ? <><i className="admin-live-dot" aria-hidden />In use</> : phase === "finished" ? "Finished" : startsIn(b.start, now)}</small>
                </div>
                <div className="admin-schedule-what"><strong>{b.room}</strong><span>{b.member}</span></div>
                <span className="hub-status-badge" data-status={b.status}>{b.status === "pending" ? "Awaiting payment" : "Confirmed"}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** Free rooms shown by name before the rest are counted. */
const FREE_SHOWN = 9;

function SpacesPanel({ data, now }: { data: DashboardData; now: Date }) {
  const { ticks, now: marker, booked, free, inUse, freeNow } = roomTimelines(data.rooms, data.today, now);
  const kinds = (Object.keys(TIMELINE_KINDS) as TimelineKind[]).filter((kind) => booked.some((room) => room.bookings.some((b) => b.kind === kind)));
  const moreFree = free.length - FREE_SHOWN;
  return (
    <section className="hub-surface admin-panel admin-dash-spaces" aria-labelledby="spaces-title">
      <PanelHead
        id="spaces-title"
        eyebrow="Spaces today"
        title="Room timeline"
        action={
          <div className="admin-line-head">
            {inUse > 0 && <span className="admin-line-count" data-kind="in_use">{inUse} in use</span>}
            {freeNow > 0 && <span className="admin-line-count" data-kind="free">{freeNow} free now</span>}
            <Link href="/admin/rooms" className="hub-text-link">Manage spaces<ArrowUpRight size={15} aria-hidden /></Link>
          </div>
        }
      />
      {data.rooms.length === 0 && <AdminEmpty icon={<DoorOpen size={18} />} title="No bookable spaces yet">Add rooms in Space management and they’ll appear here.</AdminEmpty>}
      {booked.length > 0 && (
        <div className="admin-line" style={{ "--hours": ticks.length - 1, "--now": `${marker?.left ?? 0}%` } as React.CSSProperties}>
          <div className="admin-line-axis" aria-hidden>
            <div>
              {ticks.map((t, i) => {
                const gap = marker ? Math.abs(t.minutes - marker.minutes) : Infinity;
                // Every other hour is named, unless the current time's label would sit on top of it.
                return i % 2 === 0 && gap >= 60 && <span key={t.minutes} data-near={gap < 95 || undefined} style={{ left: `${t.left}%` }}>{formatTime(t.minutes)}</span>;
              })}
              {marker && <b>{formatTime(marker.minutes)}</b>}
            </div>
          </div>
          <ul>
            {booked.map((room) => (
              <li key={room.id} className="admin-line-row">
                <div className="admin-line-room" data-in-use={room.inUse || undefined}>
                  <span className="admin-line-icon" aria-hidden><DoorOpen size={17} strokeWidth={1.7} /></span>
                  <span><strong>{room.name}</strong><small>{room.status}</small></span>
                </div>
                <div className="admin-line-track">
                  {marker && <i className="admin-line-now" aria-hidden />}
                  {room.bookings.map((b) => <TimelineBooking key={b.id} booking={b} room={room.name} />)}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {free.length > 0 && (
        <ul className="admin-line-free" data-only={booked.length === 0 || undefined} aria-label="Free all day">
          {free.slice(0, FREE_SHOWN).map((room) => (
            <li key={room.id}>
              <span className="admin-line-icon" aria-hidden><DoorOpen size={17} strokeWidth={1.7} /></span>
              <span><strong>{room.name}</strong><small>Free all day</small></span>
            </li>
          ))}
        </ul>
      )}
      {moreFree > 0 && <p className="admin-line-more">{moreFree} more space{moreFree === 1 ? " is" : "s are"} free all day. <Link href="/admin/bookings">See the full schedule</Link></p>}
      {kinds.length > 0 && <ul className="admin-line-key" aria-label="Timeline key">{kinds.map((kind) => <li key={kind}><i data-kind={kind} aria-hidden />{TIMELINE_KINDS[kind]}</li>)}</ul>}
    </section>
  );
}

function ReviewPanel({ data, todayKey }: { data: DashboardData; todayKey: string }) {
  const shown = data.pending.slice(0, 5);
  return (
    <section className="hub-surface admin-panel admin-dash-review" aria-labelledby="review-title">
      <PanelHead id="review-title" eyebrow="Compliance" title="Needs review" action={data.pendingCount > 0 ? <span className="admin-nav-count">{data.pendingCount}</span> : undefined} />
      {shown.length === 0 ? (
        <AdminEmpty icon={<CheckCircle2 size={18} />} title="All caught up">No inductions waiting. New submissions land here first.</AdminEmpty>
      ) : (
        <>
          <ul className="admin-queue">
            {shown.map((m) => {
              const days = waitingDays(m.submittedOn, todayKey);
              return (
                <li key={m.id}>
                  <Link href="/admin/approvals">
                    <span className="admin-initials" aria-hidden>{initialsOf(m.name)}</span>
                    <span className="admin-queue-who"><strong>{m.name}</strong><span>{m.company ?? "No company given"}</span></span>
                    <span className="admin-wait" data-urgent={days !== null && days >= 3 ? true : undefined}>
                      <span className="sr-only">Waiting </span>{waitingLabel(days)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="admin-panel-foot">
            <Link href="/admin/approvals" className="hub-button hub-button-primary">
              {data.pendingCount === 1 ? "Review induction" : `Review all ${data.pendingCount}`}<ArrowRight size={15} aria-hidden />
            </Link>
          </div>
        </>
      )}
    </section>
  );
}

function ComingUpPanel({ data }: { data: DashboardData }) {
  return (
    <section className="hub-surface admin-panel admin-dash-upcoming" aria-labelledby="upcoming-title">
      <PanelHead id="upcoming-title" eyebrow="After today" title="Coming up" />
      {data.upcoming.length === 0 ? (
        <AdminEmpty title="Nothing booked after today" />
      ) : (
        <ul className="admin-upcoming">
          {data.upcoming.map((b) => {
            const tile = dateTile(b.start);
            return (
              <li key={b.id}>
                <span className="hub-date-tile" aria-hidden><span>{tile.month}</span><strong>{tile.day}</strong></span>
                <span className="admin-upcoming-what">
                  <strong>{b.room}</strong>
                  <span>{tile.weekday} {tile.day} {tile.month} · {formatRange(b.start, b.end)} · {b.member}</span>
                </span>
                {b.status === "pending" && <span className="hub-status-badge" data-status="pending">Unpaid</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
