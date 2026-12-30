'use client';

import { useState } from 'react';
import { SpacePhoto } from '@/components/space-photo';
import type { Availability, Booking, Space } from '../booking/types';
import {
  bookingsOnDay, DAY_END, DAY_START, formatRange, formatTime, nowMinutes, openingFor, SLOT, todayKey,
} from '../booking/time';

const SPAN = DAY_END - DAY_START;
const pct = (m: number) => ((m - DAY_START) / SPAN) * 100;
const place = (from: number, to: number) => ({ left: `${pct(from)}%`, width: `${pct(to) - pct(from)}%` });
/** Every second hour, and which of those stay when there's little room. */
const HOURS = Array.from({ length: SPAN / 120 + 1 }, (_, i) => DAY_START + i * 120);

interface Props {
  spaces: Space[];
  bookings: Booking[];
  status: Map<string, Availability>;
  subline: Map<string, string>;
  /** Each room's own photo, by space. */
  photos: Map<string, string>;
  date: string;
  from: number;
  to: number;
  selectedId: string | null;
  hoveredId: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onPickSlot: (spaceId: string, start: number) => void;
}

/**
 * The same day as the map, read as time: one soft track per
 * space, with its bookings sitting on it. For when the question is "when", not "where".
 */
export function ScheduleView({
  spaces, bookings, status, subline, photos, date, from, to, selectedId, hoveredId, onSelect, onHover, onPickSlot,
}: Props) {
  const { open, close } = openingFor(date);
  const rows = spaces.filter((s) => s.bookable);
  const now = date === todayKey() ? nowMinutes() : null;

  return (
    <div className="fp-sched i9-scroll">
      <div className="fp-sched-hours" aria-hidden>
        <div>
          {HOURS.map((m, i) => (
            <span key={m} data-edge={i === 0 ? 'start' : i === HOURS.length - 1 ? 'end' : undefined} data-spare={i % 2 === 1 || undefined} data-near={Math.abs(m - (from + to) / 2) < 240 || undefined} style={{ left: `${pct(m)}%` }}>
              {formatTime(m)}
            </span>
          ))}
          {open !== null && <b style={{ left: `${pct((from + to) / 2)}%` }}>{formatRange(from, to)}</b>}
        </div>
      </div>

      <ul>
        {rows.map((s) => (
          <li key={s.id} data-picked={s.id === selectedId || undefined} data-hovered={s.id === hoveredId || undefined} onPointerEnter={() => onHover(s.id)} onPointerLeave={() => onHover(null)}>
            <button type="button" className="fp-sched-room" onClick={() => onSelect(s.id)}>
              <span className="fp-sched-photo"><SpacePhoto src={photos.get(s.id) ?? null} sizes="56px" /></span>
              <span>
                <strong>{s.name}</strong>
                <small data-status={status.get(s.id) ?? 'unknown'}>{subline.get(s.id)}</small>
              </span>
            </button>
            {open === null || close === null
              ? <p className="fp-sched-shut">Closed</p>
              : <Track space={s} day={bookingsOnDay(bookings, s.id, date)} known={(status.get(s.id) ?? 'unknown') !== 'unknown'} open={open} close={close} now={now} from={from} to={to} picked={s.id === selectedId} onPick={(start) => onPickSlot(s.id, start)} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Track({ space, day, known, open, close, now, from, to, picked, onPick }: {
  space: Space;
  day: ReturnType<typeof bookingsOnDay>;
  /** False until the day's bookings are in: nothing is shown as free before then. */
  known: boolean;
  open: number;
  close: number;
  now: number | null;
  from: number;
  to: number;
  picked: boolean;
  onPick: (start: number) => void;
}) {
  // The slot under the pointer: what a click would ask for.
  const [aim, setAim] = useState<number | null>(null);
  const length = to - from;
  const free = (start: number) => known && start >= (now ?? 0) - SLOT && !day.some((b) => b.from < start + length && start < b.to);

  function startAt(e: React.MouseEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const minute = open + ((e.clientX - box.left) / box.width) * (close - open);
    return Math.max(open, Math.min(Math.round(minute / SLOT) * SLOT, close - length));
  }

  return (
    <div className="fp-sched-line">
      <div className="fp-sched-track" data-known={known || undefined} style={place(open, close)} />
      {now !== null && now > open && <div className="fp-sched-past" style={place(open, Math.min(now, close))} />}
      {/* From the keyboard there's no pointer to read, so it takes the time already chosen. */}
      <button
        type="button"
        aria-label={`Pick a time in ${space.name}`}
        className="fp-sched-pick"
        style={place(open, close)}
        onPointerMove={(e) => setAim(startAt(e))}
        onPointerLeave={() => setAim(null)}
        onClick={(e) => onPick(e.detail === 0 ? from : startAt(e))}
      />
      {day.map((b) => (
        <div key={b.id} className="fp-sched-block" data-mine={b.mine || undefined} style={place(b.from, b.to)} title={`${b.mine ? 'Your booking' : 'Booked'}, ${formatRange(b.from, b.to)}`}>
          <span><b>{b.mine ? 'Yours' : 'Booked'}</b><small>{formatRange(b.from, b.to)}</small></span>
        </div>
      ))}
      {known && (picked || !day.some((b) => b.from < to && from < b.to)) && <div className="fp-sched-slot" data-picked={picked || undefined} style={place(from, to)} />}
      {aim !== null && free(aim) && !(picked && aim === from) && <div className="fp-sched-aim" style={place(aim, aim + length)}><span>{formatTime(aim)}</span></div>}
    </div>
  );
}
