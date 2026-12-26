import { createAdminClient } from "@/lib/supabase/admin";
import { INDUCTION_STATUS } from "@/lib/constants";
import { sanitizeSearch } from "@/lib/admin-bookings";
import { hubDateKey } from "@/lib/admin-dashboard";
import {
  outcomeFilter,
  pageWindow,
  sortReviews,
  toHistoryRow,
  toReviewItem,
  totalPages,
  type ComplianceData,
  type Outcome,
  type RawHistory,
  type RawReview,
} from "@/lib/admin-compliance";

/** Read-only. The admin proxy guards the route; approvals and rejections re-check the caller themselves. */
export async function loadCompliance(params: { view?: string; page?: string; outcome?: string; q?: string }): Promise<ComplianceData> {
  const supabase = createAdminClient();
  const view = params.view === "history" ? "history" : "pending";
  const outcome = outcomeFilter(params.outcome);
  const { page, from, to } = pageWindow(params.page);

  const q = view === "history" ? sanitizeSearch(params.q) : "";

  const inductions = (columns: string, options: { count: "exact"; head?: boolean }) =>
    supabase.from("community_entries").select(columns, options).eq("entry_type", "Induction");
  const countOf = (tag: Outcome | null) => {
    const query = inductions("id", { count: "exact", head: true });
    return tag ? query.eq("tags", tag) : query;
  };

  // Searching needs the member to match, so it joins them inner; otherwise a deleted member's decisions still show.
  let history = inductions(`id, tags, entry_date, entry_description, ${q ? "members!inner" : "members"}(full_name, email, company_name)`, { count: "exact" });
  if (outcome) history = history.eq("tags", outcome);
  if (q) history = history.or(`full_name.ilike.%${q}%,company_name.ilike.%${q}%,email.ilike.%${q}%`, { referencedTable: "members" });

  const [pending, decisions, ...totals] = await Promise.all([
    supabase
      .from("members")
      .select("id, full_name, email, company_name, mobile_number, induction_records!inner(health_emergency_info, completion_date, acknowledged_terms)")
      .eq("induction_status", INDUCTION_STATUS.SUBMITTED),
    // Several decisions share a day, so the id settles the order and no row repeats or goes missing between pages.
    history.order("entry_date", { ascending: false }).order("id").range(from, to),
    ...(view === "history" && !q ? [countOf(null), countOf("Approved"), countOf("Rejected")] : []),
  ]);

  // Thrown so the page shows its error screen, not an empty queue that looks real.
  if (pending.error) throw new Error(`[compliance] pending: ${pending.error.message}`);
  // Asking for a page past the end is an error in PostgREST; treat it as an empty page.
  if (decisions.error && decisions.error.code !== "PGRST103") throw new Error(`[compliance] history: ${decisions.error.message}`);

  const historyCount = decisions.count ?? 0;
  return {
    view,
    todayKey: hubDateKey(new Date()),
    pending: sortReviews(((pending.data ?? []) as unknown as RawReview[]).map(toReviewItem)),
    history: ((decisions.data ?? []) as unknown as RawHistory[]).map(toHistoryRow),
    historyCount,
    page,
    totalPages: totalPages(historyCount),
    outcome,
    q,
    counts: totals.length ? { all: totals[0].count ?? 0, approved: totals[1].count ?? 0, rejected: totals[2].count ?? 0 } : null,
  };
}
