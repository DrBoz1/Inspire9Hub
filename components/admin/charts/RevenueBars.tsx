"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";

/** A bar already measured by the server: `height` is a percentage of the plot. */
export type RevenueBar = { key: string; label: string; short: string; display: string; height: number; closed: boolean };
export type RevenueTick = { label: string; bottom: number };

/**
 * Revenue per day or week. The best bar is labelled until another is hovered,
 * tapped or reached with the arrow keys. A day the hub is shut is marked as
 * closed, so it never reads as a day that earned nothing. Every value is also in
 * the table view beside the chart.
 */
export function RevenueBars({ label, bars, ticks, best }: { label: string; bars: RevenueBar[]; ticks: RevenueTick[]; best: number }) {
  const [active, setActive] = useState<number | null>(null);
  const readoutId = useId();
  const last = bars.length - 1;
  const index = active ?? best;
  const shown = bars[index];
  const centre = ((index + 0.5) / bars.length) * 100;
  const every = Math.max(1, Math.ceil(bars.length / 7));

  function pick(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    setActive(Math.min(last, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * bars.length))));
  }

  function step(event: KeyboardEvent<HTMLDivElement>) {
    const next = event.key === "ArrowLeft" ? index - 1 : event.key === "ArrowRight" ? index + 1 : event.key === "Home" ? 0 : event.key === "End" ? last : null;
    if (next === null) return;
    event.preventDefault();
    setActive(Math.min(last, Math.max(0, next)));
  }

  return (
    <figure className="admin-bars">
      <div className="admin-bars-axis" aria-hidden>
        {ticks.map((t) => <span key={t.label} style={{ bottom: `${t.bottom}%` }}>{t.label}</span>)}
      </div>
      <div
        className="admin-bars-plot"
        tabIndex={0}
        role="group"
        aria-label={`${label}. Use the left and right arrow keys to read each bar.`}
        aria-describedby={readoutId}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setActive(null)}
        onKeyDown={step}
        onBlur={() => setActive(null)}
      >
        {ticks.map((t) => <i key={t.label} className="admin-bars-line" style={{ bottom: `${t.bottom}%` }} aria-hidden />)}
        {bars.map((bar, i) => (
          <span key={bar.key} className="admin-bar" data-active={i === index || undefined} data-closed={bar.closed || undefined} aria-hidden>
            <i style={{ height: `${bar.height}%` }} />
          </span>
        ))}
        {shown && (
          <div className="admin-bars-tip" data-side={centre < 16 ? "start" : centre > 84 ? "end" : undefined} style={{ left: `${centre}%`, bottom: `calc(${shown.height}% + 9px)` }} aria-hidden>
            <strong>{shown.closed ? "Closed" : shown.display}</strong>
            <span>{active === null ? `Best, ${shown.label}` : shown.label}</span>
          </div>
        )}
      </div>
      <div className="admin-bars-x" aria-hidden>
        {bars.map((bar, i) => <span key={bar.key}>{i % every === 0 && bar.short}</span>)}
      </div>
      <p id={readoutId} className="sr-only" aria-live="polite">{active !== null && shown ? `${shown.label}: ${shown.closed ? "closed" : shown.display}` : ""}</p>
    </figure>
  );
}
