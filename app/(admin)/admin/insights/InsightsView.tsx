import type { ReactNode } from "react";
import Link from "@/components/hub-link";
import { ArrowUpRight, CalendarCheck2, CalendarX2, Clock, CloudSun, DoorOpen, Download, Gauge, Inbox, Info, TriangleAlert, Trophy, Users, type LucideIcon } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSegmented } from "@/components/admin/AdminToolbar";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { RevenueBars } from "@/components/admin/charts/RevenueBars";
import { Ring } from "@/components/admin/charts/Ring";
import { Heatmap, type HeatmapRow } from "@/components/admin/charts/Heatmap";
import { TableView } from "@/components/admin/charts/TableView";
import { Delta } from "@/components/admin/charts/Delta";
import { formatTime } from "@/features/booking-map/booking/time";
import { weekdayOfKey } from "@/features/booking-map/zoned-time";
import {
  RANGE_KEYS,
  barPercent,
  cancellations,
  formatCents,
  formatDollars,
  formatHours,
  formatPercent,
  heatExtremes,
  heatLevel,
  hourHeat,
  insightsHref,
  leadTimes,
  niceTicks,
  openWindows,
  percentChange,
  pointsChange,
  resolveRange,
  revenueSeries,
  roomStats,
  shortDay,
  spendByConverted,
  standouts,
  summarise,
  topSpenders,
  windowLabel,
  type HeatGrid,
  type RoomStat,
  type Spender,
  type Standout,
} from "@/lib/admin-insights";
import { initialsOf } from "@/lib/member-forms";
import { channelBreakdown, daysToWin, funnel, type FunnelStep, type Lead } from "@/lib/admin-leads";
import type { InsightsData } from "./insights-data";
import { SpacePicker } from "./SpacePicker";

const PATH = "/admin/insights";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_PLURALS: Record<string, string> = { Mon: "Mondays", Tue: "Tuesdays", Wed: "Wednesdays", Thu: "Thursdays", Fri: "Fridays", Sat: "Saturdays", Sun: "Sundays" };

export function InsightsView({ data }: { data: InsightsData }) {
  const now = new Date(data.now);
  const { range, bookings, sellableRooms, room } = data;
  const roomId = room?.id ?? null;

  const current = summarise(bookings, range, sellableRooms);
  const previous = summarise(bookings, range.previous, sellableRooms);
  const cancel = cancellations(bookings, range);
  const previousCancel = cancellations(bookings, range.previous);
  const against = windowLabel(range.previous);
  const spenders = topSpenders(bookings, range);
  const rooms = roomStats(data.scope, bookings, range);
  const grid = hourHeat(bookings, range, sellableRooms);
  const found = standouts(rooms, grid, current.netRevenue);

  return (
    <div className="hub-page admin-insights-page">
      <AdminPageHeader
        title="Insights"
        description={`${windowLabel(range)}, compared with the ${range.days} days before`}
        actions={
          // A plain link: the browser handles the download, and the route checks the caller itself.
          <a className="hub-button hub-button-outline" href={insightsHref(`${PATH}/export`, { range: range.key, room: roomId })} download>
            Export CSV
            <Download size={16} aria-hidden />
          </a>
        }
      />

      <div className="admin-insights-filters">
        <AdminSegmented
          label="Period"
          value={range.key}
          options={RANGE_KEYS.map((key) => ({ value: key, label: resolveRange(key, now).label, href: insightsHref(PATH, { range: key, room: roomId }) }))}
        />
        {data.rooms.length > 1 && (
          <SpacePicker
            options={[
              { key: "all", name: "All spaces", href: insightsHref(PATH, { range: range.key }), current: roomId === null },
              ...data.rooms.map((r) => ({ key: r.id, name: r.name, href: insightsHref(PATH, { range: range.key, room: r.id }), current: r.id === roomId })),
            ]}
          />
        )}
      </div>

      {data.truncated && (
        <p className="admin-insights-note" data-tone="warning" role="status">
          <TriangleAlert size={15} aria-hidden />
          This period has more bookings than the report reads at once, so the figures below are incomplete. Choose a shorter period.
        </p>
      )}
      {!data.auditColumns && (
        <p className="admin-insights-note" role="status">
          <Info size={15} aria-hidden />
          Booking lead time and cancellation timing start recording once add_booking_audit_columns.sql has been run in Supabase.
        </p>
      )}

      <div className="admin-insights-grid">
        <RevenueCard data={data} gross={current.grossRevenue} net={current.netRevenue} refunded={current.refunded} change={<Delta change={percentChange(current.netRevenue, previous.netRevenue)} better="up" against={against} />} />
        <div className="admin-insights-tiles">
          <Tile icon={CalendarCheck2} label="Bookings" value={String(current.bookings)} change={<Delta change={percentChange(current.bookings, previous.bookings)} better="up" against={against} />}>
            {current.members > 0 && (
              <div className="admin-tile-people">
                <span className="admin-faces" aria-hidden>{spenders.slice(0, 3).map((p) => <i key={p.memberId}>{initialsOf(p.name)}</i>)}</span>
                {current.members} member{current.members === 1 ? "" : "s"}
              </div>
            )}
          </Tile>
          <Tile icon={Gauge} label="Utilisation" value={formatPercent(current.utilisation)} change={<Delta change={pointsChange(current.utilisation, previous.utilisation)} better="up" against={against} />}>
            <Ring fraction={current.utilisation} />
          </Tile>
          <Tile icon={CalendarX2} label="Cancelled" value={formatPercent(cancel.rate)} change={<Delta change={pointsChange(cancel.rate, previousCancel.rate)} better="down" against={against} />}>
            <Ring fraction={cancel.rate} quiet />
          </Tile>
        </div>
        {found.length > 0 && <Standouts found={found} />}
        <HeatPanel grid={grid} sellableRooms={sellableRooms} />
        <SpendersPanel spenders={spenders} />
        <RoomsPanel rooms={rooms} scoped={Boolean(room)} />
        <BehaviourPanel data={data} cancel={cancel} scoped={Boolean(room)} />
        {/* Leads aren't per room, so the funnel only shows for the whole hub. */}
        {!room && <LeadsPanel data={data} />}
      </div>
    </div>
  );
}

function Panel({ id, title, lede, action, className = "", children }: { id: string; title: string; lede?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`hub-surface admin-panel admin-insights-panel ${className}`} aria-labelledby={id}>
      <header>
        <div><h2 id={id}>{title}</h2>{lede && <p>{lede}</p>}</div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** A soft bar behind a printed number. Decorative: the number beside it carries the value. */
function Track({ percent, quiet }: { percent: number; quiet?: boolean }) {
  return <span className="admin-track" data-quiet={quiet || undefined} aria-hidden><i style={{ width: `${percent}%` }} /></span>;
}

// ─── Headline ────────────────────────────────────────────────────────────────

function RevenueCard({ data, gross, net, refunded, change }: { data: InsightsData; gross: number; net: number; refunded: number; change: ReactNode }) {
  const { range, room } = data;
  const { points, bucketDays } = revenueSeries(data.bookings, range);
  const daily = bucketDays === 1;
  const { top, ticks } = niceTicks(Math.max(0, ...points.map((p) => p.value)));
  const openDays = new Set(openWindows(range.startKey, range.endKey).map((w) => w.day));
  const label = (key: string) => (daily ? `${WEEKDAYS[weekdayOfKey(key)]} ${shortDay(key)}` : `week of ${shortDay(key)}`);

  return (
    <section className="admin-revenue" aria-labelledby="revenue-title">
      <div className="admin-revenue-top">
        <div>
          <h2 id="revenue-title">Net revenue</h2>
          <strong>{formatDollars(net)}</strong>
          {change}
        </div>
        <dl>
          <div><dt>Taken</dt><dd>{formatDollars(gross)}</dd></div>
          <div><dt>Refunded</dt><dd>{formatDollars(refunded)}</dd></div>
        </dl>
      </div>
      {gross === 0 ? (
        <div className="admin-revenue-empty">
          <div aria-hidden>{points.map((p) => <i key={p.key} />)}</div>
          <p><strong>No paid bookings in this period</strong>Revenue shows here as members pay for bookings.</p>
        </div>
      ) : (
        <>
          <RevenueBars
            // A new period is a new chart: don't carry the highlighted bar over.
            key={`${range.key}:${room?.id ?? "all"}`}
            label={`Net revenue ${daily ? "per day" : "per week"}, ${windowLabel(range)}`}
            best={points.reduce((best, p, i) => (p.value > points[best].value ? i : best), 0)}
            bars={points.map((p) => ({
              key: p.key,
              label: label(p.key),
              short: shortDay(p.key),
              display: formatDollars(p.value),
              height: barPercent(p.value, top),
              closed: daily && p.value === 0 && !openDays.has(p.key),
            }))}
            ticks={ticks.map((value) => ({ label: formatDollars(value), bottom: barPercent(value, top) }))}
          />
          <TableView label="Net revenue as a table">
            <table className="admin-mini-table">
              <thead><tr><th scope="col">{daily ? "Day" : "Week"}</th><th scope="col">Net revenue</th></tr></thead>
              <tbody>{points.map((p) => <tr key={p.key}><th scope="row">{label(p.key)}</th><td>{formatCents(p.value)}</td></tr>)}</tbody>
            </table>
            <p className="admin-insights-caption">Counted on the day each booking takes place, after refunds.</p>
          </TableView>
        </>
      )}
    </section>
  );
}

function Tile({ icon: Icon, label, value, change, children }: { icon: LucideIcon; label: string; value: string; change: ReactNode; children?: ReactNode }) {
  return (
    <section className="hub-surface admin-tile">
      <div>
        <h2><Icon size={15} strokeWidth={1.8} aria-hidden />{label}</h2>
        <strong>{value}</strong>
        {change}
      </div>
      {children}
    </section>
  );
}

// ─── What stands out ─────────────────────────────────────────────────────────

/** Icon, tone and wording for each kind of standout. */
function describeStandout(s: Standout): { icon: LucideIcon; tone: "red" | "green" | "amber"; title: string; detail: string } {
  switch (s.kind) {
    case "busiest":
      return { icon: Clock, tone: "red", title: `Busiest on ${WEEKDAY_PLURALS[s.day]}, ${formatTime(s.hour * 60)} to ${formatTime(s.hour * 60 + 60)}`, detail: `${formatPercent(s.share)} of that hour is booked` };
    case "earner":
      return { icon: Trophy, tone: "green", title: `${s.room} earned the most`, detail: `${formatDollars(s.revenue)}, ${formatPercent(s.share)} of revenue` };
    case "free-room":
      return { icon: DoorOpen, tone: "amber", title: `${s.room} has the most free time`, detail: `Booked for ${formatPercent(s.share)} of its open hours` };
    case "quiet-day":
      return { icon: CloudSun, tone: "amber", title: `${WEEKDAY_PLURALS[s.day]} are the quietest`, detail: `${formatPercent(s.share)} of open hours booked` };
  }
}

function Standouts({ found }: { found: Standout[] }) {
  return (
    <ul className="admin-standouts" aria-label="What stands out">
      {found.map((s) => {
        const { icon: Icon, tone, title, detail } = describeStandout(s);
        return (
          <li key={s.kind} className="hub-surface">
            <span className="admin-tint-icon" data-tone={tone} aria-hidden><Icon size={18} strokeWidth={1.7} /></span>
            <span><strong>{title}</strong><small>{detail}</small></span>
          </li>
        );
      })}
    </ul>
  );
}

// ─── People ──────────────────────────────────────────────────────────────────

function SpendersPanel({ spenders }: { spenders: Spender[] }) {
  const most = spenders[0]?.net ?? 0;
  return (
    <Panel id="spenders-title" title="Top spenders" action={<Link href="/admin/members" className="hub-text-link">All members<ArrowUpRight size={15} aria-hidden /></Link>}>
      {spenders.length === 0 ? (
        <AdminEmpty icon={<Users size={18} />} title="No spending yet">Members who pay for bookings in this period appear here.</AdminEmpty>
      ) : (
        <ol className="admin-rank" aria-label="Members who spent the most in this period, after refunds">
          {spenders.map((s) => (
            <li key={s.memberId}>
              <span className="admin-rank-face" aria-hidden>{initialsOf(s.name)}</span>
              <span className="admin-rank-who">
                <strong>{s.name}</strong>
                <span>{[s.company, `${s.bookings} booking${s.bookings === 1 ? "" : "s"}`].filter(Boolean).join(", ")}</span>
              </span>
              <span className="admin-rank-value admin-num">{formatDollars(s.net)}</span>
              <Track percent={barPercent(s.net, most)} />
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

// ─── Rooms ───────────────────────────────────────────────────────────────────

function RoomsPanel({ rooms, scoped }: { rooms: RoomStat[]; scoped: boolean }) {
  return (
    <Panel
      id="rooms-title"
      className={`admin-insights-rooms ${scoped ? "admin-insights-wide" : ""}`}
      title={scoped ? "How this space is used" : "How each space is used"}
      action={<Link href="/admin/rooms" className="hub-text-link">Manage spaces<ArrowUpRight size={15} aria-hidden /></Link>}
    >
      <AdminDataTable<RoomStat>
        caption="Use of each space in this period, busiest first"
        rows={rooms}
        rowKey={(r) => r.id}
        empty={<AdminEmpty icon={<DoorOpen size={18} />} title="No spaces to report on">Add rooms in Space management and they’ll appear here.</AdminEmpty>}
        columns={[
          { key: "space", header: "Space", primary: true, cell: (r) => <span className="admin-space-cell"><span className="admin-tint-icon" aria-hidden><DoorOpen size={17} strokeWidth={1.7} /></span><span>{r.name}{!r.sellable && <span className="admin-cell-sub">Not bookable now</span>}</span></span> },
          {
            key: "use",
            header: "Time booked",
            cell: (r) => (
              <span className="admin-meter-cell">
                <Track percent={(r.utilisation ?? 0) * 100} />
                <span className="admin-num">{formatPercent(r.utilisation)}</span>
              </span>
            ),
          },
          { key: "hours", header: "Hours", cell: (r) => <span className="admin-num" data-unit=" booked">{formatHours(r.bookedMinutes)}</span> },
          { key: "count", header: "Bookings", cell: (r) => <span className="admin-num" data-unit={r.bookings === 1 ? " booking" : " bookings"}>{r.bookings}</span> },
          { key: "cancelled", header: "Cancelled", hideOnMobile: true, cell: (r) => <span className="admin-num">{r.cancelled}</span> },
          { key: "revenue", header: "Revenue", align: "end", cell: (r) => <span className="admin-num">{formatDollars(r.revenue)}</span> },
        ]}
      />
    </Panel>
  );
}

// ─── Busy hours ──────────────────────────────────────────────────────────────

function hourSpan(hour: number) {
  return `${formatTime(hour * 60)}–${formatTime(hour * 60 + 60)}`;
}

function heatRows(grid: HeatGrid): HeatmapRow[] {
  return grid.rows.map((row) => ({
    label: row.label,
    cells: row.cells.map((cell, i) => {
      const when = `${row.label} ${hourSpan(grid.hours[i])}`;
      if (cell.state === "closed") return { state: "closed", level: 0, text: `${when}: closed` };
      if (cell.state === "none") return { state: "none", level: 0, text: `${when}: no ${WEEKDAY_PLURALS[row.label] ?? "days like this"} in this period` };
      return { state: "open", level: heatLevel(cell.occupancy), text: `${when}: ${formatPercent(cell.occupancy)} booked${cell.minutes ? `, ${formatHours(cell.minutes)} in total` : ""}` };
    }),
  }));
}

function HeatPanel({ grid, sellableRooms }: { grid: HeatGrid; sellableRooms: number }) {
  const { busiest, idleHours, openHours } = heatExtremes(grid);
  const lede = sellableRooms === 0 ? undefined : busiest ? `${idleHours} of ${openHours} open hours in the week sold nothing` : "Nothing was booked in this period";
  return (
    <Panel id="heat-title" title="Busy hours" lede={lede}>
      {sellableRooms === 0 ? (
        <AdminEmpty icon={<Gauge size={18} />} title="Nothing to sell here">This space isn’t bookable, so it has no hours to fill.</AdminEmpty>
      ) : (
        <div className="admin-insights-body">
          <Heatmap label="Share of each open hour that was booked, by weekday" hours={grid.hours.map((h) => formatTime(h * 60))} rows={heatRows(grid)} />
          <TableView label="Busy hours as a table">
            <table className="admin-mini-table">
                <thead>
                  <tr><th scope="col">Day</th>{grid.hours.map((h) => <th key={h} scope="col">{formatTime(h * 60)}</th>)}</tr>
                </thead>
                <tbody>
                  {grid.rows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      {row.cells.map((cell, i) => <td key={i}>{cell.state === "open" ? formatPercent(cell.occupancy) : cell.state === "closed" ? "Closed" : "—"}</td>)}
                    </tr>
                  ))}
                </tbody>
            </table>
          </TableView>
        </div>
      )}
    </Panel>
  );
}

// ─── Behaviour ───────────────────────────────────────────────────────────────

function BehaviourPanel({ data, cancel, scoped }: { data: InsightsData; cancel: ReturnType<typeof cancellations>; scoped: boolean }) {
  const lead = leadTimes(data.bookings, data.range);
  const mostAhead = Math.max(0, ...lead.buckets.map((b) => b.count));
  const mostNotice = Math.max(0, ...cancel.notice.map((b) => b.count));
  const empty = lead.known + lead.unknown + cancel.paid + cancel.abandoned === 0;
  return (
    <Panel id="behaviour-title" className={scoped ? "admin-insights-wide" : ""} title="How people book">
      {empty ? (
        <AdminEmpty icon={<Clock size={18} />} title="No bookings to learn from yet">How far ahead people book, and how often they cancel, shows here.</AdminEmpty>
      ) : (
        <div className="admin-insights-body admin-habits">
          <div>
            <h3>How far ahead</h3>
            {!data.auditColumns ? (
              <p className="admin-insights-caption">Starts recording once add_booking_audit_columns.sql has been run.</p>
            ) : lead.known === 0 ? (
              <p className="admin-insights-caption">
                {lead.unknown > 0 ? `None of the ${lead.unknown} bookings here were made after booking dates started being recorded.` : "No bookings in this period."}
              </p>
            ) : (
              <>
                <ul className="admin-ahead" aria-label="How many days ahead bookings were made">
                  {lead.buckets.map((b) => (
                    <li key={b.key}>
                      <span aria-hidden><i style={{ height: `${barPercent(b.count, mostAhead)}%` }} /></span>
                      <strong>{formatPercent(b.count / lead.known)}</strong>
                      <small>{b.label}</small>
                    </li>
                  ))}
                </ul>
                {lead.unknown > 0 && <p className="admin-insights-caption">From {lead.known} bookings. {lead.unknown} earlier ones were made before booking dates were recorded.</p>}
              </>
            )}
          </div>
          <div>
            <h3>Cancellations</h3>
            <p className="admin-insights-caption">
              {cancel.paid === 0
                ? "No paid bookings in this period."
                : `${cancel.cancelled} of ${cancel.paid} paid booking${cancel.paid === 1 ? " was" : "s were"} cancelled.${cancel.cancelled > 0 ? " Notice given:" : ""}`}
            </p>
            {cancel.cancelled > 0 && (
              <ul className="admin-notice" aria-label="How much notice cancellations gave">
                {cancel.notice.map((b) => <li key={b.key}><span>{b.label}</span><Track percent={barPercent(b.count, mostNotice)} quiet /><b className="admin-num">{b.count}</b></li>)}
              </ul>
            )}
            {cancel.noticeUnknown > 0 && <p className="admin-insights-caption">{cancel.noticeUnknown} cancelled before cancellation times were recorded.</p>}
            <p className="admin-insights-caption">
              {cancel.abandoned === 0
                ? "No checkouts were left unpaid."
                : `${cancel.abandoned} more checkout${cancel.abandoned === 1 ? " was" : "s were"} started but never paid${cancel.abandonRate === null ? "" : ` (${formatPercent(cancel.abandonRate)} of checkouts)`}.`}
            </p>
          </div>
        </div>
      )}
    </Panel>
  );
}

// ─── Leads ───────────────────────────────────────────────────────────────────

function LeadsPanel({ data }: { data: InsightsData }) {
  const { leads } = data;
  const counts = leads?.length ? funnel(leads) : null;
  return (
    <Panel
      id="leads-title"
      className="admin-insights-wide"
      title="From enquiry to member"
      lede={leads && counts ? `${leads.length} enquir${leads.length === 1 ? "y" : "ies"}, ${counts.open} still open, ${counts.lost} lost` : undefined}
      action={<Link href="/admin/leads" className="hub-text-link">Leads board<ArrowUpRight size={15} aria-hidden /></Link>}
    >
      {leads === null ? (
        <AdminEmpty icon={<Inbox size={18} />} title="Leads aren’t set up yet">Run add_leads.sql in Supabase, and enquiries from the website will be counted here.</AdminEmpty>
      ) : counts === null ? (
        <AdminEmpty icon={<Inbox size={18} />} title="No enquiries in this period">Leads from the enquiry form, or added by staff, are counted here.</AdminEmpty>
      ) : (
        <LeadsBody data={data} leads={leads} steps={counts.steps} winRate={counts.winRate} />
      )}
    </Panel>
  );
}

function LeadsBody({ data, leads, steps, winRate }: { data: InsightsData; leads: Lead[]; steps: FunnelStep[]; winRate: number | null }) {
  const days = daysToWin(leads);
  const spend = spendByConverted(data.bookings, data.range, new Set(data.convertedMemberIds));
  const channels = channelBreakdown(leads, "heardVia").slice(0, 6);
  const most = Math.max(0, ...channels.map((c) => c.leads));
  return (
    <div className="admin-insights-body admin-leads-report">
      <div>
        <Funnel steps={steps} />
        <p className="admin-insights-caption">A lead counts at every stage it reached, so one lost after a tour still counts as a tour.</p>
        <dl className="admin-leads-facts">
          {/* Of closed leads, not of every enquiry: the funnel shows the share of all enquiries, so both say which they mean. */}
          <div><dt>Win rate, closed leads</dt><dd>{formatPercent(winRate)}</dd></div>
          <div><dt>Days to win</dt><dd>{days === null ? "—" : days}</dd></div>
          <div><dt>Spent by {spend.members} converted member{spend.members === 1 ? "" : "s"}</dt><dd>{formatDollars(spend.net)}</dd></div>
        </dl>
      </div>
      <div>
        <h3>How they found us</h3>
        <table className="admin-channels">
          <caption className="sr-only">Enquiries and wins by how they heard about Inspire9</caption>
          <thead><tr><th scope="col">Channel</th><th scope="col">Enquiries</th><th scope="col">Won</th><th scope="col">Win rate</th></tr></thead>
          <tbody>
            {channels.map((c) => (
              <tr key={c.key}>
                <th scope="row">{c.label}<Track percent={barPercent(c.leads, most)} /></th>
                <td>{c.leads}</td>
                <td>{c.won}</td>
                <td>{formatPercent(c.winRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="admin-insights-caption">Win rate counts only leads that have closed, won or lost.</p>
      </div>
    </div>
  );
}

/** Half the band's height at a stage, in a box 100 tall. Never quite zero, so an empty stage still shows as a thin line. */
const bandHalf = (count: number, most: number) => Math.max(1.4, (barPercent(count, most) / 100) * 48);

/** A band that narrows from stage to stage in step with how many enquiries got there. Every count is printed below it. */
function Funnel({ steps }: { steps: FunnelStep[] }) {
  const most = steps[0].count;
  return (
    <ol className="admin-funnel" aria-label="How many enquiries reached each stage">
      {steps.map((step, i) => {
        const from = bandHalf(step.count, most);
        const to = bandHalf((steps[i + 1] ?? step).count, most);
        return (
          <li key={step.stage} data-empty={step.count === 0 || undefined} style={{ "--step": i } as React.CSSProperties}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              <path d={`M0 ${50 - from}C50 ${50 - from} 50 ${50 - to} 100 ${50 - to}V${50 + to}C50 ${50 + to} 50 ${50 + from} 0 ${50 + from}Z`} />
            </svg>
            <strong>{step.count}</strong>
            <span>{step.label}</span>
            <small>{i === 0 || step.fromStart === null ? <span>Every enquiry</span> : <>{formatPercent(step.fromStart)}<span> got here</span></>}</small>
          </li>
        );
      })}
    </ol>
  );
}
