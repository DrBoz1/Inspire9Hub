import { describe, expect, it } from "vitest";
import { byMonth, complianceHref, inductionChecks, isUuid, outcomeFilter, pageWindow, sortReviews, splitPhones, toHistoryRow, toReviewItem, totalPages } from "./admin-compliance";

describe("review items", () => {
  it("reads a submitted induction, whichever shape the join comes back in", () => {
    const base = { id: "m1", full_name: " Sam Taylor ", email: "sam@taylor.dev", mobile_number: "0412 345 678", company_name: "" };
    const record = { health_emergency_info: "Alex, 0400 000 000", completion_date: "2026-09-11", acknowledged_terms: true };
    expect(toReviewItem({ ...base, induction_records: record })).toEqual({
      id: "m1", name: "Sam Taylor", email: "sam@taylor.dev", mobile: "0412 345 678", company: null,
      emergency: "Alex, 0400 000 000", submittedOn: "2026-09-11", acknowledged: true,
    });
    expect(toReviewItem({ ...base, induction_records: [record] }).emergency).toBe("Alex, 0400 000 000");
  });

  it("never claims an acknowledgement that isn't there", () => {
    expect(toReviewItem({ id: "m2", induction_records: null })).toMatchObject({ name: "New member", acknowledged: false, emergency: null });
    expect(toReviewItem({ id: "m3", induction_records: { acknowledged_terms: null } }).acknowledged).toBe(false);
  });

  it("puts the longest wait first", () => {
    const items = [
      toReviewItem({ id: "a", full_name: "B", induction_records: { completion_date: "2026-09-14" } }),
      toReviewItem({ id: "b", full_name: "A", induction_records: null }),
      toReviewItem({ id: "c", full_name: "C", induction_records: { completion_date: "2026-09-10" } }),
    ];
    expect(sortReviews(items).map((i) => i.id)).toEqual(["c", "a", "b"]);
  });
});

describe("checks before someone gets access", () => {
  const full = { acknowledged: true, emergency: "Alex, 0400 000 000", email: "sam@taylor.dev", mobile: "0412 345 678" };
  const missing = (item: Partial<typeof full> | Record<string, unknown>) => inductionChecks({ ...full, ...item } as typeof full).filter((c) => !c.ok).map((c) => c.label);

  it("passes someone who sent everything", () => {
    expect(missing({})).toEqual([]);
  });

  it("names exactly what's missing", () => {
    expect(missing({ acknowledged: false, emergency: null })).toEqual(["House guide not accepted", "No emergency details"]);
    expect(missing({ mobile: null })).toEqual(["No mobile number"]);
    expect(missing({ email: null })).toEqual(["No email address"]);
    expect(missing({ email: null, mobile: null })).toEqual(["No email or mobile"]);
  });
});

describe("phone numbers in what members write", () => {
  it("finds them, however they're spaced, and keeps the rest word for word", () => {
    const text = "Sam (partner), 0412 345 678\nAsthma. GP: (03) 9123 4567 or +61 400 000 111";
    const parts = splitPhones(text);
    expect(parts.map((p) => p.text).join("")).toBe(text);
    expect(parts.flatMap((p) => p.tel ?? [])).toEqual(["0412345678", "0391234567", "+61400000111"]);
  });

  it("leaves doses, dates and short numbers alone", () => {
    for (const text of ["Takes 20 mg twice a day", "Born 12 03 1990", "Call 000", "No details"]) expect(splitPhones(text)).toEqual([{ text }]);
  });
});

describe("history rows", () => {
  it("reads a decision", () => {
    expect(toHistoryRow({ id: "e1", tags: "Rejected", entry_date: "2026-09-02", entry_description: "None provided", members: { full_name: "Jordan", email: "j@x.com", company_name: "Lee & Co" } }))
      .toEqual({ id: "e1", name: "Jordan", email: "j@x.com", company: "Lee & Co", outcome: "Rejected", note: null, date: "2 September 2026", shortDate: "2 Sep", month: "September 2026" });
  });

  it("copes with a member who has since been deleted", () => {
    expect(toHistoryRow({ id: "e2", tags: "Approved", members: null })).toMatchObject({ name: "Deleted member", outcome: "Approved", date: null, shortDate: null, month: null });
    expect(toHistoryRow({ id: "e3", tags: "Something else" }).outcome).toBe("Other");
  });
});

describe("grouping by month", () => {
  it("keeps the order, and tells the same month in different years apart", () => {
    const row = (id: string, entry_date?: string) => toHistoryRow({ id, tags: "Approved", entry_date });
    const groups = byMonth([row("a", "2027-02-08"), row("b", "2027-02-01"), row("c", "2027-01-31"), row("d", "2026-01-02"), row("e")]);
    expect(groups.map((g) => [g.month, g.rows.map((r) => r.id)])).toEqual([["February 2027", ["a", "b"]], ["January 2027", ["c"]], ["January 2026", ["d"]], ["Date unknown", ["e"]]]);
    expect(byMonth([])).toEqual([]);
  });
});

describe("filters and pages", () => {
  it("reads the outcome filter", () => {
    expect([outcomeFilter("approved"), outcomeFilter("rejected"), outcomeFilter("nope"), outcomeFilter(undefined)]).toEqual(["Approved", "Rejected", null, null]);
  });

  it("works out the page window, and shrugs off nonsense", () => {
    expect(pageWindow("3")).toEqual({ page: 3, from: 20, to: 29 });
    for (const bad of [undefined, "", "0", "-2", "abc"]) expect(pageWindow(bad)).toEqual({ page: 1, from: 0, to: 9 });
    expect([totalPages(0), totalPages(10), totalPages(11)]).toEqual([1, 1, 2]);
  });

  it("builds links that keep the filter", () => {
    expect(complianceHref("pending")).toBe("/admin/approvals");
    expect(complianceHref("history")).toBe("/admin/approvals?view=history");
    expect(complianceHref("history", { page: 1, outcome: "Rejected" })).toBe("/admin/approvals?view=history&outcome=rejected");
    expect(complianceHref("history", { page: 3, outcome: null })).toBe("/admin/approvals?view=history&page=3");
    expect(complianceHref("history", { outcome: "Approved", q: "lee & co", page: 2 })).toBe("/admin/approvals?view=history&outcome=approved&q=lee+%26+co&page=2");
    expect(complianceHref("pending", { q: "lee" })).toBe("/admin/approvals");
  });

  it("only accepts real member ids", () => {
    expect(isUuid("8f3c2a91-4b7e-4d2a-9c1e-2b5f7a3d9e10")).toBe(true);
    expect([isUuid("p1"), isUuid(""), isUuid(null), isUuid("8f3c2a91-4b7e-4d2a-9c1e-2b5f7a3d9e10' or 1=1")]).toEqual([false, false, false, false]);
  });
});
