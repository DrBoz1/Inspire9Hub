import { beforeEach, describe, expect, it, vi } from "vitest";

/** Saving a room, run whole against a stand-in database. */
type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({ room: null as Row | null, audit: [] as { summary: string }[] }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      let fields: Row = {};
      const query = {
        select: () => query,
        update: (f: Row) => ((fields = f), query),
        eq: () => query,
        maybeSingle: async () => ({ data: h.room && { ...Object.assign(h.room, fields) }, error: null }),
      };
      return query;
    },
  }),
}));
vi.mock("@/lib/admin-guard", () => ({ requireAdmin: async () => ({ user: { id: "admin-1", email: "staff@example.com" } }) }));
vi.mock("@/lib/audit", () => ({ recordAudit: async (entry: { summary: string }) => void h.audit.push(entry) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { updateRoomDetails } from "@/app/(admin)/admin/rooms/actions";

const ID = "11111111-1111-4111-8111-111111111111";
const save = (fields: Record<string, string>) => {
  const data = new FormData();
  Object.entries({ roomId: ID, price_per_hour: "25", updateRegularPrice: "true", ...fields }).forEach(([k, v]) => data.set(k, v));
  return updateRoomDetails(data);
};

beforeEach(() => {
  h.audit = [];
  h.room = { id: ID, name: "Dream Room", price_per_hour: 25, regular_price_per_hour: 25, amenities: [], active: true, bookable: true, show_rating: true, image_url: null };
});

describe("the price members see as normal", () => {
  it("stays put for an offer, and moves with a new normal price", async () => {
    await save({ price_per_hour: "20", updateRegularPrice: "false" });
    expect(h.room).toMatchObject({ price_per_hour: 20, regular_price_per_hour: 25 });
    await save({ price_per_hour: "18", updateRegularPrice: "false" });
    expect(h.room).toMatchObject({ price_per_hour: 18, regular_price_per_hour: 25 });
    await save({ price_per_hour: "18" });
    expect(h.room).toMatchObject({ price_per_hour: 18, regular_price_per_hour: 18 });
  });

  it("isn't taken from an old price left below today's, or from none at all", async () => {
    for (const leftover of [12, null]) {
      Object.assign(h.room!, { price_per_hour: 25, regular_price_per_hour: leftover });
      await save({ price_per_hour: "20", updateRegularPrice: "false" });
      expect(h.room).toMatchObject({ price_per_hour: 20, regular_price_per_hour: 25 });
    }
  });

  it("goes up with a price that isn't a drop, even when sent as an offer", async () => {
    await save({ price_per_hour: "30", updateRegularPrice: "false" });
    expect(h.room).toMatchObject({ price_per_hour: 30, regular_price_per_hour: 30 });
  });
});

describe("taking bookings", () => {
  it("closes and opens a room, and says so in the audit log", async () => {
    expect((await save({ bookable: "false" })).saved?.bookable).toBe(false);
    expect(h.room).toMatchObject({ bookable: false, active: true });
    expect((await save({ bookable: "true", price_per_hour: "30" })).saved?.bookable).toBe(true);
    expect(h.audit.map((a) => a.summary)).toEqual(["Updated Dream Room, closed to new bookings", "Updated Dream Room, price $25.00 → $30.00 per hour, opened for bookings"]);
  });

  it("brings back a room that had been removed", async () => {
    h.room!.active = false;
    await save({ bookable: "true" });
    expect(h.room).toMatchObject({ bookable: true, active: true });
  });

  it("is left alone by a save that doesn't mention it", async () => {
    h.room!.bookable = false;
    await save({});
    expect(h.room!.bookable).toBe(false);
  });
});

it("says so when the room isn't there", async () => {
  h.room = null;
  expect((await save({})).error).toContain("couldn’t be found");
});
