import { describe, expect, it } from "vitest";
import {
  announcementCounts,
  announcementState,
  dateKeyLabel,
  endDateKey,
  endLabel,
  endOfHubDay,
  endPresets,
  boardNote,
  boardOrder,
  isForgotten,
  needsEndDate,
  noticeboard,
  notExpiredFilter,
  postedLabel,
  sortAnnouncements,
  toAnnouncement,
  validateAnnouncement,
  type Announcement,
} from "./admin-announcements";

// Tuesday 15 September, midday in Melbourne.
const NOW = new Date("2026-09-15T02:00:00.000Z");
const item = (o: Partial<Announcement> = {}): Announcement => ({
  id: "a1", title: "Lift maintenance", message: "Friday morning", type: "maintenance", status: "active",
  createdAt: "2026-09-10T01:00:00.000Z", expiresAt: null, ...o,
});

describe("reading announcements", () => {
  it("fills in sensible defaults", () => {
    expect(toAnnouncement({ id: "a1", title: "  ", message: null, type: "party", status: "weird", created_at: "2026-09-10T01:00:00+00:00" }))
      .toEqual({ id: "a1", title: "Untitled announcement", message: "", type: "general", status: "active", createdAt: "2026-09-10T01:00:00+00:00", expiresAt: null });
  });

  it("puts the newest first, whatever the timestamp format", () => {
    const list = [item({ id: "old", createdAt: "2026-09-01T00:00:00+00:00" }), item({ id: "new", createdAt: "2026-09-12T00:00:00.000Z" })];
    expect(sortAnnouncements(list).map((a) => a.id)).toEqual(["new", "old"]);
  });
});

describe("states", () => {
  it("works out ended from the end date", () => {
    expect(announcementState(item(), NOW)).toBe("live");
    expect(announcementState(item({ expiresAt: "2026-09-15T13:59:59.999Z" }), NOW)).toBe("live");
    expect(announcementState(item({ expiresAt: "2026-06-23T00:00:00+00:00" }), NOW)).toBe("ended");
    expect(announcementState(item({ status: "archived" }), NOW)).toBe("archived");
  });

  it("counts each filter", () => {
    const list = [item(), item({ expiresAt: "2026-06-23T00:00:00+00:00" }), item({ status: "archived" }), item()];
    expect(announcementCounts(list, NOW)).toEqual({ live: 2, ended: 1, archived: 1, all: 4 });
  });

  it("shows members five live ones, and says which have no room", () => {
    const list = Array.from({ length: 7 }, (_, i) => item({ id: `a${i}`, createdAt: `2026-09-0${i + 1}T01:00:00.000Z` }));
    list.push(item({ id: "archived", status: "archived", createdAt: "2026-09-14T00:00:00.000Z" }));
    const { showing, noRoom } = noticeboard(list, NOW);
    expect(showing.map((a) => a.id)).toEqual(["a6", "a5", "a4", "a3", "a2"]);
    expect(noRoom.every((a) => announcementState(a, NOW) === "live" && !showing.includes(a))).toBe(true);
  });

  it("never lets newer posts push an urgent alert off", () => {
    const post = (id: string, type: string, day: number, over: Partial<Announcement> = {}): Announcement => ({ id, type, title: id, message: "m", status: "active", createdAt: `2026-01-${String(day).padStart(2, "0")}T00:00:00Z`, expiresAt: null, ...over });
    const list = [post("old alert", "alert", 1), ...[10, 11, 12, 13, 14, 15].map((d) => post(`post ${d}`, "general", d)), post("new alert", "alert", 9), post("archived alert", "alert", 16, { status: "archived" })];
    const { showing, noRoom } = noticeboard(list, NOW);
    expect(showing.map((a) => a.id)).toEqual(["new alert", "old alert", "post 15", "post 14", "post 13"]);
    expect(noRoom.map((a) => a.id)).toEqual(["post 12", "post 11", "post 10"]);
    // The member dashboard orders its own rows with the same rule.
    expect(boardOrder([{ type: "general" }, { type: null }, { type: "alert" }]).map((a) => a.type)).toEqual(["alert", "general", null]);
  });

  it("points out what's been forgotten", () => {
    const at = (days: number, over: Partial<Announcement> = {}): Announcement => ({ id: `${days}`, type: "general", title: "t", message: "m", status: "active", createdAt: new Date(NOW.getTime() - days * 86_400_000).toISOString(), expiresAt: null, ...over });
    const later = new Date(NOW.getTime() + 86_400_000).toISOString();
    expect([at(29), at(27), at(90, { expiresAt: later }), at(90, { status: "archived" })].map((a) => isForgotten(a, NOW))).toEqual([true, false, false, false]);
    expect(boardNote([], NOW)).toContain("Post one");
    expect(boardNote([at(1)], NOW)).toBe("In the order members see them.");
    expect(boardNote([at(29)], NOW)).toBe("One has been up for a month or more with no end date.");
    expect(boardNote([1, 2, 3, 4, 5, 6].map((d) => at(d)), NOW)).toBe("1 more is live, but members only see 5.");
    expect(["event", "maintenance", "hours", "alert", "general", "reminder"].filter(needsEndDate)).toEqual(["event", "maintenance", "hours"]);
  });

  it("filters out ended ones on the member dashboard", () => {
    expect(notExpiredFilter(NOW)).toBe('expires_at.is.null,expires_at.gt."2026-09-15T02:00:00.000Z"');
  });
});

describe("end dates", () => {
  it("run to 11:59 pm in Melbourne, either side of daylight saving", () => {
    expect(endOfHubDay("2026-06-23")).toBe("2026-06-23T13:59:59.999Z");
    expect(endOfHubDay("2026-12-24")).toBe("2026-12-24T12:59:59.999Z");
    expect(endOfHubDay("2026-10-04")).toBe("2026-10-04T12:59:59.999Z"); // clocks go forward that morning
    expect(endOfHubDay("2026-04-05")).toBe("2026-04-05T13:59:59.999Z"); // and back
  });

  it("rejects dates that don't exist", () => {
    expect(endOfHubDay("2026-02-31")).toBeNull();
    expect(endOfHubDay("soon")).toBeNull();
  });

  it("read back as Melbourne days, old midnight-UTC ones included", () => {
    expect(endDateKey("2026-06-23T13:59:59.999Z")).toBe("2026-06-23");
    expect(endDateKey("2026-06-23T00:00:00+00:00")).toBe("2026-06-23");
  });

  it("offers quick picks across month ends", () => {
    expect(endPresets("2026-09-28").map((p) => p.value)).toEqual(["", "2026-09-28", "2026-09-29", "2026-10-05"]);
  });

  it("are labelled in plain words", () => {
    expect(dateKeyLabel("2026-09-18")).toBe("Friday 18 September");
    expect(endLabel(item({ expiresAt: "2026-06-23T00:00:00+00:00" }), NOW)).toBe("Ended Tue 23 Jun");
    expect(endLabel(item({ expiresAt: "2027-01-02T12:59:59.999Z" }), NOW)).toBe("Ends Sat 2 Jan 2027");
    expect(endLabel(item(), NOW)).toBe("No end date");
    expect(postedLabel(item(), NOW)).toBe("Posted Thu 10 Sep");
  });
});

describe("checking the form", () => {
  const today = "2026-09-15";

  it("tidies and accepts a good announcement", () => {
    expect(validateAnnouncement({ title: "  Lift   maintenance ", message: "Line one\r\nLine two  ", type: "maintenance", endsOn: "2026-09-18" }, today))
      .toEqual({ values: { title: "Lift maintenance", message: "Line one\nLine two", type: "maintenance", expires_at: "2026-09-18T13:59:59.999Z" } });
    expect(validateAnnouncement({ title: "Hi", message: "There", type: "general", endsOn: today }, today))
      .toEqual({ values: { title: "Hi", message: "There", type: "general", expires_at: "2026-09-15T13:59:59.999Z" } });
    expect(validateAnnouncement({ title: "Hi", message: "There", type: "general", endsOn: "" }, today))
      .toEqual({ values: { title: "Hi", message: "There", type: "general", expires_at: null } });
  });

  it("says what's wrong with each field", () => {
    expect(validateAnnouncement({ title: "", message: null, type: "party", endsOn: "2026-09-14" }, today)).toEqual({
      errors: { type: "Pick a category.", title: "Give it a title.", message: "Write the message members will see.", endsOn: "That date has passed. Pick today or later, or clear it." },
    });
    expect(validateAnnouncement({ title: "x".repeat(81), message: "y".repeat(401), type: "general", endsOn: "2026-02-31" }, today)).toEqual({
      errors: { title: "Keep the title to 80 characters.", message: "Keep the message to 400 characters.", endsOn: "That isn’t a real date." },
    });
  });
});
