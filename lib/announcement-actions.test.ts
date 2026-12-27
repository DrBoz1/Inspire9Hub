import { beforeEach, describe, expect, it, vi } from "vitest";
import { noticeboard, toAnnouncement, type RawAnnouncement } from "./admin-announcements";

/** Taking a notice down and putting it back, run whole against a stand-in database. */
type Row = RawAnnouncement & Record<string, unknown>;
const h = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], audit: [] as { action: string; summary: string }[] }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      let id: unknown;
      let fields: Record<string, unknown> | null = null;
      const query = {
        select: () => query,
        update: (f: Record<string, unknown>) => ((fields = f), query),
        eq: (_: string, v: unknown) => ((id = v), query),
        maybeSingle: async () => {
          const row = h.rows.find((r) => r.id === id);
          if (row && fields) Object.assign(row, fields);
          return { data: row ? { ...row } : null, error: null };
        },
      };
      return query;
    },
  }),
}));
vi.mock("@/lib/admin-guard", () => ({ requireAdmin: async () => ({ user: { id: "admin-1", email: "anna@example.com" } }) }));
vi.mock("@/lib/audit", () => ({ recordAudit: async (entry: (typeof h.audit)[number]) => void h.audit.push(entry) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { archiveAnnouncement, postAnnouncementAgain } from "@/app/(admin)/admin/announcements/actions";

const id = (n: number) => `${n}`.repeat(8) + "-1111-4111-8111-111111111111";
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const board = () => noticeboard((h.rows as Row[]).map(toAnnouncement), new Date()).showing.map((a) => a.title);

beforeEach(() => {
  h.audit = [];
  // One archived long ago, and five newer ones filling the board.
  h.rows = [{ id: id(1), title: "Summer hours", message: "m", type: "general", status: "archived", created_at: ago(90), expires_at: ago(30) }, ...[2, 3, 4, 5, 6].map((n) => ({ id: id(n), title: `Post ${n}`, message: "m", type: "general", status: "active", created_at: ago(n), expires_at: null }))];
});

describe("posting a notice again", () => {
  it("puts an old one where members will see it, even with the board full", async () => {
    expect(board()).not.toContain("Summer hours");
    const { saved } = await postAnnouncementAgain(id(1));
    expect(saved).toMatchObject({ status: "active", expiresAt: null });
    expect(board()[0]).toBe("Summer hours");
    expect(h.audit[0]).toMatchObject({ action: "announcement.restore", summary: "Posted the notice “Summer hours” again" });
  });

  it("moves a live one to the top and keeps an end date that hasn't passed", async () => {
    const later = new Date(Date.now() + 5 * 86_400_000).toISOString();
    Object.assign(h.rows[5], { expires_at: later });
    expect((await postAnnouncementAgain(id(6))).saved?.expiresAt).toBe(later);
    expect(board()[0]).toBe("Post 6");
    expect(h.audit[0].action).toBe("announcement.repost");
  });
});

it("takes one down without touching its dates", async () => {
  const { created_at } = { ...h.rows[1] };
  await archiveAnnouncement(id(2));
  expect(h.rows[1]).toMatchObject({ status: "archived", created_at });
  expect(board()).not.toContain("Post 2");
});

it("says so when it isn't there", async () => {
  expect((await postAnnouncementAgain(id(9))).error).toContain("couldn’t be found");
  expect((await archiveAnnouncement("nope")).error).toContain("couldn’t be found");
});
