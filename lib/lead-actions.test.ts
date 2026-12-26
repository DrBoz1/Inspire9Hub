import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDaysToKey, todayIn } from "@/features/booking-map/zoned-time";
import { HUB_TIMEZONE } from "./datetime";

/** Logging a call or an email, run whole against a stand-in database. */
type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({ db: {} as Record<string, Row[]>, fail: null as null | string, between: null as null | (() => void), audit: [] as { action: string; summary: string }[] }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const tests: ((r: Row) => boolean)[] = [];
      let fields: Row | null = null;
      let added: Row | null = null;
      const one = async () => {
        if (fields && table === "leads") h.between?.();
        if (h.fail === `${added ? "insert" : fields ? "update" : "select"} ${table}`) return { data: null, error: { message: "timeout" } };
        if (added) return { data: added, error: null };
        const row = (h.db[table] ??= []).find((r) => tests.every((t) => t(r)));
        if (row && fields) Object.assign(row, fields);
        return { data: row ? { ...row } : null, error: null };
      };
      const query = {
        select: () => query,
        insert: (row: Row) => {
          added = { id: `n${(h.db[table] ??= []).length + 1}`, created_at: new Date().toISOString(), ...row };
          if (h.fail !== `insert ${table}`) h.db[table].push(added);
          return query;
        },
        update: (f: Row) => ((fields = f), query),
        eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), query),
        single: one,
        maybeSingle: one,
      };
      return query;
    },
  }),
}));
vi.mock("@/lib/admin-guard", () => ({ requireAdmin: async () => ({ user: { id: "admin-1", email: "anna@example.com" } }) }));
vi.mock("@/lib/audit", () => ({ recordAudit: async (entry: (typeof h.audit)[number]) => void h.audit.push(entry) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { logLeadUpdate } from "@/app/(admin)/admin/leads/actions";

const ID = "11111111-1111-4111-8111-111111111111";
const today = todayIn(HUB_TIMEZONE);
const lead = () => h.db.leads[0];
const history = () => h.db.lead_notes.map((n) => `${n.kind}: ${n.body}`);

beforeEach(() => {
  Object.assign(h, { fail: null, between: null, audit: [] });
  h.db = { admins: [{ id: "admin-1", full_name: "Anna Reid" }], lead_notes: [], leads: [{ id: ID, name: "Rosa Delgado", email: "rosa@example.com", stage: "new", furthest_stage: "new", next_follow_up: null, last_activity_at: "2026-01-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z" }] };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("logging an update on a lead", () => {
  it("saves it, books the follow-up and moves a new lead on, all at once", async () => {
    const next = addDaysToKey(today, 3);
    const result = await logLeadUpdate(ID, "email", " Sent prices ", next);
    expect(result).toMatchObject({ saved: { stage: "contacted", furthestStage: "contacted", nextFollowUp: next }, notes: [{ kind: "stage" }, { kind: "email", body: "Sent prices", author: "Anna Reid" }] });
    expect(history()).toEqual(["email: Sent prices", "stage: Moved from New to Contacted"]);
    expect(Date.parse(lead().last_activity_at as string)).toBeGreaterThan(Date.now() - 60_000);
    expect(h.audit.map((a) => a.action)).toEqual(["lead.stage", "lead.update"]);
  });

  it("leaves a new lead waiting when it's only a note", async () => {
    await logLeadUpdate(ID, "note", "Knows Priya", null);
    expect(lead().stage).toBe("new");
    expect(history()).toEqual(["note: Knows Priya"]);
    expect(h.audit).toHaveLength(0);
  });

  it("clears a follow-up that was due, and keeps one still to come", async () => {
    Object.assign(lead(), { stage: "contacted", next_follow_up: addDaysToKey(today, -2) });
    await logLeadUpdate(ID, "call", "Rang back", null);
    expect(lead().next_follow_up).toBeNull();
    const later = addDaysToKey(today, 9);
    lead().next_follow_up = later;
    await logLeadUpdate(ID, "call", "Quick question", null);
    expect(lead().next_follow_up).toBe(later);
  });

  it("changes nothing when what's sent isn't right", async () => {
    for (const [kind, body, date] of [["call", "  ", null], ["stage", "Sneaky", null], ["call", "Fine", addDaysToKey(today, -1)], ["call", "Fine", "nonsense"]] as const) {
      expect(await logLeadUpdate(ID, kind, body, date)).toHaveProperty("error");
    }
    expect(await logLeadUpdate("not-an-id", "call", "Fine", null)).toHaveProperty("error");
    expect(history()).toEqual([]);
    expect(lead().stage).toBe("new");
  });

  it("doesn't undo a move someone else made at the same moment, and says the note is safe", async () => {
    h.between = () => { lead().stage = "tour_booked"; };
    expect(await logLeadUpdate(ID, "call", "Rang", null)).toEqual({ error: expect.stringContaining("Your call is saved, but someone else changed this lead") });
    expect(lead().stage).toBe("tour_booked");
    expect(history()).toEqual(["call: Rang"]);
  });

  it("doesn't move the lead when the update itself couldn't be saved", async () => {
    h.fail = "insert lead_notes";
    expect(await logLeadUpdate(ID, "call", "Rang", null)).toEqual({ error: "Couldn’t save that. Please try again." });
    expect(lead().stage).toBe("new");
  });
});
