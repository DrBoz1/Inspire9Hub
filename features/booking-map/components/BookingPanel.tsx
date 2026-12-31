import React, { useMemo } from 'react';
import {
  AlertCircle, Building2, Check, Clock, DoorClosed, GraduationCap, LayoutGrid, Minus, Phone,
  Plus, Presentation, Sofa, Users, X,
} from 'lucide-react';
import type { Availability, Booking, Space, SpaceKind } from '../booking/types';
import { AMENITY_LABELS } from '../data/spaces';
import {
  bookingsOnDay, formatDateLong, formatDuration, formatRange, formatTime, nextAvailableStart,
  openingFor, splitISO, todayKey, validateBooking, SLOT,
} from '../booking/time';
import { SpacePhoto } from '@/components/space-photo';
import { Button, StatusPill } from './ui';

const KIND_ICON: Record<SpaceKind, React.ComponentType<{ size?: number }>> = {
  desk: LayoutGrid,
  workpoint: LayoutGrid,
  collab_table: Users,
  lounge_pod: Sofa,
  team_bay: Users,
  phone_booth: Phone,
  meeting_room: Presentation,
  boardroom: Presentation,
  training_room: GraduationCap,
  private_office: DoorClosed,
  amenity: Building2,
};

interface Props {
  space: Space;
  status: Availability;
  date: string;
  from: number;
  to: number;
  bookings: Booking[];
  memberName: string;
  /** False when no room backs the space; the panel then points to Bookings. */
  bookingEnabled: boolean;
  /** 'working' while checkout starts, so the button can't be pressed twice. */
  bookingState: 'idle' | 'working';
  /** Why the last attempt failed, as the server said it. */
  bookError: string | null;
  /** Whether the day's bookings actually loaded. */
  dayStatus: 'loading' | 'error' | 'ready';
  onClose: () => void;
  onChangeWindow: (from: number, to: number) => void;
  onBook: (space: Space) => void;
  /** Left out until cancelling (with refunds) is wired here; the panel links to Bookings. */
  onCancel?: (bookingId: string) => void;
  /** Set after a successful booking so the panel can confirm in place. */
  justBooked: Booking | null;
  onDismissConfirmation: () => void;
  /** 'rail' docks beside the map; 'sheet' is the mobile bottom sheet. */
  variant?: 'rail' | 'sheet';
  /** The room's own photo, when it has one. */
  photo?: string | null;
  /** What the member's plan takes off, already in the price shown. */
  discount?: number;
  /** False when the only description is the drawing's, about a room that has since been renamed. */
  describe?: boolean;
}

export function BookingPanel({
  space, status, date, from, to, bookings, memberName, bookingEnabled, dayStatus, bookingState, bookError,
  onClose, onChangeWindow, onBook, onCancel, justBooked, onDismissConfirmation,
  variant = 'rail', photo = null, discount = 0, describe = true,
}: Props) {
  const Icon = KIND_ICON[space.kind];
  // A desk is sold as a day pass: opening to closing, one price, nothing to choose.
  const dayPass = space.ratePerDay !== undefined;
  const hours = openingFor(date);

  const dayBookings = useMemo(
    () => bookingsOnDay(bookings, space.id, date),
    [bookings, date, space.id],
  );

  /** Whoever has the desk that day. One pass fills the day, so one is enough. */
  const takenBy = useMemo(
    () => (dayPass ? dayBookings.find((b) => !b.mine) ?? null : null),
    [dayBookings, dayPass],
  );

  const error = useMemo(() => {
    if (!space.bookable) return null;
    // A day pass has no window to check: either the desk is free that day or it isn't.
    if (dayPass) {
      return takenBy
        ? ({ code: 'conflict', message: 'Someone has this desk for the day. Pick another.', conflict: takenBy } as const)
        : null;
    }
    return validateBooking(space, bookings, { date, from, to });
  }, [bookings, date, dayPass, from, space, takenBy, to]);

  const nextStart = useMemo(() => {
    if (!space.bookable || !error || dayPass) return null;
    return nextAvailableStart(space, bookings, date, to - from, from);
  }, [bookings, date, dayPass, error, from, space, to]);

  const myBooking = dayBookings.find((b) => b.mine && b.from < to && from < b.to);

  const duration = to - from;
  const cost = dayPass
    ? space.ratePerDay!
    : space.ratePerHour === undefined
      ? null
      : Math.round(space.ratePerHour * (duration / 60) * 100) / 100;
  const costLabel = cost === null ? '' : `, $${Number.isInteger(cost) ? cost : cost.toFixed(2)}`;
  const step = space.minMinutes && space.minMinutes >= 60 ? 30 : SLOT;

  if (justBooked) {
    return (
      <PanelShell onClose={onClose} space={space} status="mine" Icon={Icon} variant={variant} photo={photo}>
        <div className="p-4">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-full"
            style={{ background: 'var(--color-status-mine-wash)', color: 'var(--color-status-mine-ink)' }}
          >
            <Check size={20} aria-hidden />
          </div>
          <h3 className="mt-3 text-[20px] font-semibold" style={{ color: 'var(--color-ink-900)' }}>
            Booked
          </h3>
          <p className="mt-1 text-[14px]" style={{ color: 'var(--color-ink-700)' }}>
            {space.name} · {formatDateLong(date)} ·{' '}
            <span className="tnum">
              {formatRange(splitISO(justBooked.start).mins, splitISO(justBooked.end).mins)}
            </span>
          </p>
          <p className="mt-3 text-[13px]" style={{ color: 'var(--color-ink-500)' }}>
            It is on the map now, ticked and in your colour.
          </p>
          <div className="mt-4 flex gap-2">
            <Button variant="primary" onClick={onDismissConfirmation}>
              Done
            </Button>
            {onCancel && (
              <Button variant="ghost" onClick={() => onCancel(justBooked.id)}>
                Cancel booking
              </Button>
            )}
          </div>
        </div>
      </PanelShell>
    );
  }

  return (
    <PanelShell onClose={onClose} space={space} status={status} Icon={Icon} variant={variant} photo={photo}>
      <div className="i9-scroll min-h-0 flex-1 overflow-y-auto">
        {error && error.code === 'conflict' && (
          <div
            className="mx-5 mb-4 rounded-xl p-4"
            style={{ background: 'var(--color-danger-wash)' }}
          >
            <p
              className="flex items-center gap-1.5 text-[14px] font-semibold"
              style={{ color: 'var(--color-danger-ink)' }}
            >
              <AlertCircle size={16} aria-hidden />
              Already taken
            </p>
            <p className="mt-1 text-[13px]" style={{ color: 'var(--color-ink-700)' }}>
              {error.message}
            </p>
            {nextStart !== null && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => onChangeWindow(nextStart, nextStart + duration)}
              >
                Jump to {formatTime(nextStart)}
              </Button>
            )}
          </div>
        )}
        {error && error.code !== 'conflict' && (
          <div
            className="mx-5 mb-4 rounded-xl p-4"
            style={{ background: 'var(--color-warn-wash)' }}
          >
            <p className="text-[13px] font-medium" style={{ color: 'var(--color-warn-ink)' }}>
              {error.message}
            </p>
            {error.code === 'too_long' && space.maxMinutes && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => onChangeWindow(from, from + space.maxMinutes!)}
              >
                Set to {formatDuration(space.maxMinutes)}
              </Button>
            )}
            {error.code === 'too_short' && space.minMinutes && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => onChangeWindow(from, from + space.minMinutes!)}
              >
                Set to {formatDuration(space.minMinutes)}
              </Button>
            )}
          </div>
        )}

        <div className="px-5 pb-4">
          {space.bookable && (
            <p className="fp-price">
              {space.ratePerDay !== undefined || space.ratePerHour ? <><b>${dayPass ? space.ratePerDay : space.ratePerHour}</b>{dayPass ? 'a day' : 'an hour'}{discount > 0 && `, with ${discount}% off`}</> : 'Included with your membership'}
            </p>
          )}
        </div>

        {space.bookable && dayPass && (
          <div className="border-t px-5 py-4" style={{ borderColor: 'var(--color-border-subtle)' }}>
            <p className="eyebrow">When</p>
            <div className="mt-1.5 flex items-center gap-2">
              <Clock size={15} aria-hidden style={{ color: 'var(--color-ink-500)' }} />
              <span className="tnum text-[16px] font-medium" style={{ color: 'var(--color-ink-900)' }}>
                {hours.open === null || hours.close === null ? 'Closed that day' : `All day · ${formatRange(hours.open, hours.close)}`}
              </span>
            </div>
            <p className="mt-1.5 text-[14px]" style={{ color: 'var(--color-ink-500)' }}>
              A day pass runs from opening to closing. Bought on the day itself, it starts from now.
            </p>
          </div>
        )}

        {space.bookable && !dayPass && (
          <div className="border-t px-5 py-4" style={{ borderColor: 'var(--color-border-subtle)' }}>
            <p className="eyebrow">When</p>
            <div className="mt-1.5 flex items-center gap-2">
              <Clock size={15} aria-hidden style={{ color: 'var(--color-ink-500)' }} />
              <span className="tnum text-[16px] font-medium" style={{ color: 'var(--color-ink-900)' }}>
                {formatRange(from, to)}
              </span>
              <div
                className="ml-auto flex items-center overflow-hidden rounded-[10px] border"
                style={{ borderColor: 'var(--color-border)' }}
              >
                <button
                  aria-label="Shorten booking"
                  onClick={() => onChangeWindow(from, Math.max(from + SLOT, to - step))}
                  className="grid size-10 cursor-pointer place-items-center hover:bg-[var(--color-surface-2)]"
                  style={{ color: 'var(--color-ink-600)' }}
                >
                  <Minus size={14} />
                </button>
                <span
                  className="tnum w-16 text-center text-[13.5px] font-medium"
                  style={{ color: 'var(--color-ink-700)' }}
                >
                  {formatDuration(duration)}
                </span>
                <button
                  aria-label="Lengthen booking"
                  onClick={() => onChangeWindow(from, to + step)}
                  className="grid size-10 cursor-pointer place-items-center hover:bg-[var(--color-surface-2)]"
                  style={{ color: 'var(--color-ink-600)' }}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

          </div>
        )}

        <div className="border-t px-5 py-4" style={{ borderColor: 'var(--color-border-subtle)' }}>
          {describe && (
            <p className="mb-4 text-[14px] leading-[1.6]" style={{ color: 'var(--color-ink-600)' }}>
              {space.description}
            </p>
          )}
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[14px]">
            <Meta label="Capacity" value={`${space.capacity} ${space.capacity === 1 ? 'person' : 'people'}`} />
            <Meta label="Where" value={space.zone} />
          </dl>
        </div>

        {space.amenities.length > 0 && (
          <div className="border-t px-5 py-4" style={{ borderColor: 'var(--color-border-subtle)' }}>
            <p className="eyebrow">In this space</p>
            <ul className="mt-2.5 flex flex-wrap gap-2">
              {space.amenities.map((a) => (
                <li
                  key={a}
                  className="rounded-full px-3 py-1 text-[13px]"
                  style={{ background: 'var(--color-surface-2)', color: 'var(--color-ink-700)' }}
                >
                  {AMENITY_LABELS[a]}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div
          className={`border-t px-5 py-4 ${space.unlinked ? 'hidden' : ''}`}
          style={{ borderColor: 'var(--color-border-subtle)' }}
        >
          <p className="eyebrow">{formatDateLong(date)}</p>
          {/* Only say "nothing booked" once the day has loaded. */}
          {dayStatus !== 'ready' ? (
            <p className="mt-1.5 text-[14px]" style={{ color: 'var(--color-ink-500)' }}>
              {dayStatus === 'loading' ? 'Loading bookings…' : 'Couldn’t load this day’s bookings.'}
            </p>
          ) : dayBookings.length === 0 ? (
            <p className="mt-1.5 text-[14px]" style={{ color: 'var(--color-ink-500)' }}>
              Nothing booked all day.
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1">
              {dayBookings.map((b) => (
                <li key={b.id} className="flex items-center gap-2 text-[14px]">
                  <span
                    aria-hidden
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{
                      background: b.mine ? 'var(--color-status-mine)' : 'var(--color-status-full)',
                    }}
                  />
                  <span className="tnum shrink-0" style={{ color: 'var(--color-ink-600)' }}>
                    {formatRange(b.from, b.to)}
                  </span>
                  <span className="min-w-0 flex-1 truncate" style={{ color: 'var(--color-ink-700)' }}>
                    {b.title}
                  </span>
                  {b.mine && onCancel && (
                    <button
                      onClick={() => onCancel(b.id)}
                      className="shrink-0 rounded px-1.5 py-0.5 text-[12px] font-semibold hover:bg-[var(--color-danger-wash)]"
                      style={{ color: 'var(--color-danger-ink)' }}
                    >
                      Cancel
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {space.unlinked && (
        <div
          className="shrink-0 border-t p-4"
          style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface-0)' }}
        >
          <p className="text-[13.5px] leading-[1.55]" style={{ color: 'var(--color-ink-600)' }}>
            {space.name} isn’t open for booking yet.{' '}
            <a href="/bookings" className="font-semibold underline underline-offset-2" style={{ color: 'var(--color-brand)' }}>
              See rooms you can book
            </a>
          </p>
        </div>
      )}

      {/* Linked to a real space, but not for sale: a desk with no day price yet,
          or a room an admin has switched off. */}
      {!space.bookable && !space.unlinked && (
        <div
          className="shrink-0 border-t p-4"
          style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface-0)' }}
        >
          <p className="text-[13.5px] leading-[1.55]" style={{ color: 'var(--color-ink-600)' }}>
            {space.kind === 'desk'
              ? 'Day passes aren’t on sale yet.'
              : `${space.name} isn’t open for booking right now.`}{' '}
            <a href="/bookings" className="font-semibold underline underline-offset-2" style={{ color: 'var(--color-brand)' }}>
              See what you can book
            </a>
          </p>
        </div>
      )}

      {space.bookable && (
        <div
          className="shrink-0 border-t p-4"
          style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface-0)' }}
        >
          {!bookingEnabled ? (
            <div
              className="rounded-md px-3 py-2.5 text-[13.5px] leading-[1.55]"
              style={{ background: 'var(--color-surface-2)', color: 'var(--color-ink-600)' }}
              role="status"
            >
              {space.name} can’t be booked from the floor plan.{' '}
              <a href="/bookings" className="font-semibold underline underline-offset-2" style={{ color: 'var(--color-brand)' }}>
                Book from Bookings
              </a>
            </div>
          ) : myBooking ? (
            onCancel ? (
              <Button variant="ghost" className="w-full" onClick={() => onCancel(myBooking.id)}>
                Cancel your {formatRange(myBooking.from, myBooking.to)} booking
              </Button>
            ) : (
              <div
                className="rounded-md px-3 py-2.5 text-[13.5px] leading-[1.55]"
                style={{ background: 'var(--color-status-mine-wash)', color: 'var(--color-status-mine-ink)' }}
                role="status"
              >
                You have this space booked {formatRange(myBooking.from, myBooking.to)}.{' '}
                <a href="/bookings" className="font-semibold underline underline-offset-2">
                  Manage it in Bookings
                </a>
              </div>
            )
          ) : (
            <>
              {/* Reason next to the button: the top of the panel may be scrolled away. */}
              {(bookError || error) && (
                <p
                  className="mb-2 text-center text-[12px] font-medium"
                  style={{ color: 'var(--color-danger-ink)' }}
                  role="alert"
                >
                  {bookError ?? error?.message}
                </p>
              )}
              <Button
                variant="primary"
                className="w-full"
                disabled={!!error || dayStatus !== 'ready' || bookingState === 'working'}
                aria-busy={bookingState === 'working' || undefined}
                onClick={() => onBook(space)}
              >
                {bookingState === 'working'
                  ? 'Starting checkout…'
                  : dayStatus === 'loading'
                    ? 'Checking availability…'
                    : dayStatus === 'error'
                      ? 'Can’t check availability'
                      : error
                        ? 'Unavailable'
                        : dayPass
                          ? `Buy a day pass, $${space.ratePerDay}`
                          : `Book ${formatRange(from, to)}${costLabel}`}
              </Button>
            </>
          )}
          {bookingEnabled && (
            <p className="mt-2.5 text-center text-[13px]" style={{ color: 'var(--color-ink-500)' }}>
              Booking as {memberName}
              {date === todayKey() ? '' : ` for ${formatDateLong(date)}`}
            </p>
          )}
        </div>
      )}
    </PanelShell>
  );
}

function PanelShell({
  space, status, Icon, onClose, children, variant, photo,
}: {
  space: Space;
  status: Availability;
  Icon: React.ComponentType<{ size?: number }>;
  onClose: () => void;
  children: React.ReactNode;
  variant: 'rail' | 'sheet';
  photo: string | null;
}) {
  const sheet = variant === 'sheet';
  return (
    <aside
      className={
        sheet
          ? 'pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-t-[20px]'
          : 'flex h-full w-[380px] shrink-0 flex-col border-l'
      }
      style={{
        borderColor: 'var(--color-border)',
        background: 'var(--color-surface-0)',
        boxShadow: sheet ? 'var(--shadow-e4)' : undefined,
      }}
      aria-label={`${space.name} details`}
    >
      {photo && (
        <div className="fp-photo" data-sheet={sheet || undefined}>
          <SpacePhoto src={photo} sizes="(max-width: 860px) 100vw, 380px" />
          <button type="button" onClick={onClose} aria-label="Close details" className="fp-photo-close"><X size={17} /></button>
        </div>
      )}
      <div className="flex shrink-0 items-start gap-3 px-5 pt-5 pb-3">
        {!photo && (
          <span
            aria-hidden
            className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full"
            style={{ background: 'var(--color-surface-2)', color: 'var(--color-ink-600)' }}
          >
            <Icon size={18} />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h2
            className="min-w-0 truncate text-[22px] font-medium leading-tight tracking-[-.03em]"
            style={{ color: 'var(--color-ink-900)' }}
            tabIndex={-1}
          >
            {space.name}
          </h2>
          <StatusPill status={status} />
        </div>
        {!photo && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="grid size-9 cursor-pointer place-items-center rounded-[10px] hover:bg-[var(--color-surface-2)]"
            style={{ color: 'var(--color-ink-500)' }}
          >
            <X size={17} />
          </button>
        )}
      </div>
      {children}
    </aside>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className="mt-0.5" style={{ color: 'var(--color-ink-900)' }}>{value}</dd>
    </div>
  );
}
