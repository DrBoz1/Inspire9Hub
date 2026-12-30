import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { mergeSpaces, type WorkspaceRow } from '../adapter';
import type { Availability } from '../booking/types';
import { SPACES } from '../data/spaces';
import { PLAN_VIEWBOX } from './plan';
import { PlanLabels } from './PlanLabels';

/**
 * The hub's five rooms, where staff have placed them. Two sit side by side and one
 * is a sliver, so their tags are wider than they are: Green and Dream used to
 * lose theirs, and the rest went by the drawing's codes.
 */
const ROOMS = ([['Dream Room', 'meeting-c'], ['Elbow Room', 'meeting-a'], ['Green Room', 'meeting-b'], ['Boiler Room', 'boardroom'], ['Pool Room', 'training-room']] as const)
  .map(([name, floorplan_id]): WorkspaceRow => ({ id: floorplan_id, name, floorplan_id, capacity: 5, price_per_hour: 45, amenities: [] }));
const { spaces } = mergeSpaces(SPACES, ROOMS);

function draw(w: number, h: number, selectedId: string | null = null) {
  const html = renderToStaticMarkup(createElement(PlanLabels, {
    spaces, visible: new Set(spaces.map((s) => s.id)), selectedId, hoveredId: null,
    status: new Map(spaces.map((s): [string, Availability] => [s.id, 'available'])),
    subline: new Map(spaces.map((s) => [s.id, 'Free until 2pm'])),
    transform: { k: 1, x: 0, y: 0 }, renderScale: Math.min(w / PLAN_VIEWBOX.w, h / PLAN_VIEWBOX.h), viewBox: PLAN_VIEWBOX, size: { w, h },
  }));
  const tags = [...html.matchAll(/data-label="([^"]+)" class="fp-label" style="left:([\d.]+)px;top:([\d.]+)px;width:([\d.]+)px;height:([\d.]+)px">(.*?)<\/div>/g)]
    .map(([, id, x, y, tw, th, inner]) => ({ id, x: +x, y: +y, w: +tw, h: +th, text: inner.replace(/<[^>]+>/g, '|') }));
  return tags.filter((t) => ROOMS.some((r) => r.floorplan_id === t.id));
}

describe('room tags on the plan', () => {
  it.each([['desktop', 1082, 452], ['beside the booking panel', 702, 452], ['tablet', 524, 450], ['phone', 346, 398]])('names every room you can book: %s', (_, w, h) => {
    const tags = draw(w, h);
    for (const room of ROOMS) expect(tags.find((t) => t.id === room.floorplan_id)?.text, room.name).toContain(room.name.replace(' Room', ''));
    for (const a of tags) {
      expect(a.x - a.w / 2).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w / 2).toBeLessThanOrEqual(w);
      for (const b of tags) if (a !== b) expect(Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2, `${a.id} over ${b.id}`).toBe(false);
    }
  });

  it('never covers the room that is picked, when the room is smaller than its tag', () => {
    const plain = draw(702, 452).find((t) => t.id === 'meeting-a')!, picked = draw(702, 452, 'meeting-a').find((t) => t.id === 'meeting-a')!;
    expect(Math.abs(picked.y - plain.y)).toBeGreaterThan(30);
  });
});
