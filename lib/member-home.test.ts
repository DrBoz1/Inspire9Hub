import { describe, expect, it } from "vitest";
import { comingUp, hoursLine, roomsMoment, roomStates, startsWhen, type HomeBooking, type HomeRoom, type Taken } from "./member-home";

// Melbourne, February: UTC+11. Tuesday 9 February 2027.
const at = (day: number, time: string) => new Date(`2027-02-${String(day).padStart(2, "0")}T${time}:00+11:00`);
const iso = (day: number, time: string) => at(day, time).toISOString();
const booking = (id: string, start: string, end: string): HomeBooking => ({ id, name: id, planId: null, capacity: 4, dayPass: false, start, end });
const room = (id: string): HomeRoom => ({ id, name: id, planId: null, capacity: 4, price: 25, image: null });
const taken = (roomId: string, from: string, to: string, day = 9): Taken => ({ roomId, start: iso(day, from), end: iso(day, to) });
const states = (rooms: string[], busy: Taken[], now: Date) => roomStates(rooms.map(room), busy, roomsMoment(now)).map((s) => [s.room.id, s.free, s.text]);

describe("what's next", () => {
  it("keeps a booking that's under way, and drops ones that are over", () => {
    const list = [booking("later", iso(11, "10:00"), iso(11, "11:00")), booking("over", iso(9, "08:00"), iso(9, "09:00")), booking("on", iso(9, "11:00"), iso(9, "13:00"))];
    expect(comingUp(list, at(9, "11:20")).map((b) => b.id)).toEqual(["on", "later"]);
    // Ends exactly now: over.
    expect(comingUp(list, at(9, "13:00")).map((b) => b.id)).toEqual(["later"]);
  });

  it("counts down in the way people say it", () => {
    const when = (day: number, time: string, now = at(9, "11:20")) => startsWhen(booking("b", iso(day, time), iso(day, "20:00")), now);
    expect(when(9, "11:00")).toEqual({ live: true, text: "On now" });
    expect(when(9, "11:21").text).toBe("In 1 minute");
    expect(when(9, "12:00").text).toBe("In 40 minutes");
    expect(when(9, "13:00").text).toBe("In 1 hr 40 min");
    expect(when(9, "13:20").text).toBe("In 2 hr");
    expect(when(10, "09:00").text).toBe("Tomorrow");
    // Calendar days: 34 hours away, but it's the day after tomorrow.
    expect(when(11, "09:00", at(9, "23:00")).text).toBe("In 2 days");
  });

  it("counts days straight across the end of daylight saving", () => {
    // Clocks go back on Sunday 4 April 2027.
    const b = booking("b", "2027-04-05T00:00:00Z", "2027-04-05T01:00:00Z");
    expect(startsWhen(b, new Date("2027-04-02T00:00:00Z")).text).toBe("In 3 days");
  });
});

describe("opening hours", () => {
  it("says when the hub shuts, or when it next opens", () => {
    expect(hoursLine(at(9, "11:20"))).toBe("The hub’s open until 9 pm.");
    expect(hoursLine(at(9, "06:10"))).toBe("The hub opens at 7 am.");
    expect(hoursLine(at(9, "21:00"))).toBe("The hub’s closed. It opens tomorrow at 7 am.");
    expect(hoursLine(at(13, "12:00"))).toBe("The hub’s open until 5 pm.");
  });

  it("skips Sunday", () => {
    // Saturday night, and Sunday itself.
    expect(hoursLine(at(13, "18:00"))).toBe("The hub’s closed. It opens Monday at 7 am.");
    expect(hoursLine(at(14, "10:00"))).toBe("The hub’s closed. It opens tomorrow at 7 am.");
  });

  it("looks at rooms from now, then from the next open day once there's no hour left", () => {
    expect(roomsMoment(at(9, "11:20"))).toEqual({ day: "2027-02-09", from: 690, word: "now" });
    expect(roomsMoment(at(9, "06:00"))).toEqual({ day: "2027-02-09", from: 420, word: "today" });
    expect(roomsMoment(at(9, "20:00")).word).toBe("now");
    expect(roomsMoment(at(9, "20:01"))).toEqual({ day: "2027-02-10", from: 420, word: "tomorrow" });
    expect(roomsMoment(at(13, "18:00"))).toEqual({ day: "2027-02-15", from: 420, word: "Monday" });
  });
});

describe("which rooms are free", () => {
  const now = at(9, "11:20");

  it("says until when, or from when, with the freest first", () => {
    const busy = [taken("green", "14:00", "16:00"), taken("elbow", "09:00", "12:30"), taken("pool", "11:00", "14:00")];
    expect(states(["elbow", "pool", "green", "dream"], busy, now)).toEqual([
      ["dream", true, "Free all day"],
      ["green", true, "Free until 2 pm"],
      ["elbow", false, "Free from 12:30 pm"],
      ["pool", false, "Free from 2 pm"],
    ]);
  });

  it("doesn't call a gap free when it's too short to book", () => {
    // Free 11:30 to 12:15, then from 1 pm.
    expect(states(["a"], [taken("a", "12:15", "13:00")], now)).toEqual([["a", false, "Free from 1 pm"]]);
    // Exactly an hour is enough.
    expect(states(["a"], [taken("a", "12:30", "13:00")], now)).toEqual([["a", true, "Free until 12:30 pm"]]);
  });

  it("knows when there's nothing left today", () => {
    expect(states(["a"], [taken("a", "10:00", "20:30")], now)).toEqual([["a", false, "Fully booked"]]);
  });

  it("copes with bookings back to back, overlapping, and running past midnight", () => {
    expect(states(["a"], [taken("a", "12:00", "13:00"), taken("a", "11:00", "12:00"), taken("a", "11:30", "12:30")], now)).toEqual([["a", false, "Free from 1 pm"]]);
    expect(states(["a"], [{ roomId: "a", start: iso(8, "20:00"), end: iso(9, "13:00") }], now)).toEqual([["a", false, "Free from 1 pm"]]);
    expect(states(["a"], [{ roomId: "a", start: iso(9, "15:00"), end: iso(10, "09:00") }], now)).toEqual([["a", true, "Free until 3 pm"]]);
  });

  it("goes by tomorrow's bookings once today is done", () => {
    const busy = [taken("a", "07:00", "11:00", 10), taken("b", "12:00", "20:00", 9)];
    expect(states(["a", "b"], busy, at(9, "21:40"))).toEqual([["b", true, "Free all day"], ["a", false, "Free from 11 am"]]);
  });
});
