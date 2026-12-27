import Link from "@/components/hub-link";
import { ArrowRight, Check, History, SearchX } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSegmented } from "@/components/admin/AdminToolbar";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { oldestWaitingHint } from "@/lib/admin-dashboard";
import { HISTORY_PAGE_SIZE, complianceHref, type ComplianceData, type HistoryRow } from "@/lib/admin-compliance";
import { initialsOf } from "@/lib/member-forms";
import { DecisionList } from "./DecisionList";
import { DecisionSearch } from "./DecisionSearch";
import { OutcomeBadge } from "./OutcomeBadge";
import { ReviewQueue } from "./ReviewQueue";

export function ComplianceView({ data }: { data: ComplianceData }) {
  return (
    <div className="hub-page admin-compliance">
      <AdminPageHeader
        title="Compliance"
        description={
          data.view === "history"
            ? "Every approval and rejection, newest first."
            : data.pending.length > 0
              ? `${data.pending.length} induction${data.pending.length === 1 ? "" : "s"} to review. ${oldestWaitingHint(data.pending, data.todayKey)}.`
              : "Every new member is checked here before they get access."
        }
      />

      <div className="admin-compliance-bar">
        <AdminSegmented
          label="Compliance views"
          value={data.view}
          options={[
            { value: "pending", label: "To review", count: data.pending.length, href: complianceHref("pending") },
            { value: "history", label: "Past decisions", href: complianceHref("history") },
          ]}
        />
      </div>

      {data.view === "pending" ? (
        data.pending.length > 0 ? (
          <ReviewQueue items={data.pending} todayKey={data.todayKey} />
        ) : (
          <CaughtUp recent={data.history.slice(0, 5)} />
        )
      ) : (
        <HistoryPanel data={data} />
      )}
    </div>
  );
}

/** Nobody waiting. The latest decisions fill the space, so the page still answers "did that one go through?" */
function CaughtUp({ recent }: { recent: HistoryRow[] }) {
  return (
    <div className="admin-caught-up" data-alone={recent.length === 0 || undefined}>
      <section aria-labelledby="caught-up-title">
        <span aria-hidden><Check size={30} strokeWidth={2.2} /></span>
        <h2 id="caught-up-title">All caught up</h2>
        <p>No inductions are waiting. New ones appear here as soon as members send them.</p>
      </section>
      {recent.length > 0 && (
        <section className="hub-surface admin-latest" aria-labelledby="latest-title">
          <header>
            <h2 id="latest-title">Latest decisions</h2>
            <Link href={complianceHref("history")} className="hub-text-link">See them all<ArrowRight size={15} aria-hidden /></Link>
          </header>
          <ul>
            {recent.map((row) => (
              <li key={row.id}>
                <span className="admin-face" aria-hidden>{initialsOf(row.name)}</span>
                <strong>{row.name}</strong>
                <OutcomeBadge outcome={row.outcome} />
                <span className="admin-decided" title={row.date ?? undefined}>{row.shortDate ?? "—"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function HistoryPanel({ data }: { data: ComplianceData }) {
  const pastTheEnd = data.page > 1 && data.history.length === 0;
  return (
    <section className="hub-surface admin-panel" aria-label="Past decisions">
      <div className="admin-decision-tools">
        <DecisionSearch q={data.q} outcome={data.outcome} />
        <AdminSegmented
          label="Filter by outcome"
          value={data.outcome?.toLowerCase() ?? "all"}
          options={[
            { value: "all", label: "All", count: data.counts?.all, href: complianceHref("history", { q: data.q }) },
            { value: "approved", label: "Approved", count: data.counts?.approved, href: complianceHref("history", { outcome: "Approved", q: data.q }) },
            { value: "rejected", label: "Rejected", count: data.counts?.rejected, href: complianceHref("history", { outcome: "Rejected", q: data.q }) },
          ]}
        />
      </div>
      {data.q && data.historyCount > 0 && (
        <p className="admin-found" role="status">
          {data.historyCount} decision{data.historyCount === 1 ? "" : "s"} for “{data.q}”
        </p>
      )}
      {data.history.length > 0 ? (
        // A new page or filter is a new list: nobody's details stay open across it.
        <DecisionList key={`${data.outcome}:${data.q}:${data.page}`} rows={data.history} />
      ) : (
        <AdminEmpty
          icon={data.q ? <SearchX size={18} /> : <History size={18} />}
          title={pastTheEnd ? "Nothing on this page" : data.q ? `No one matches “${data.q}”` : "No decisions yet"}
          action={pastTheEnd ? <Link href={complianceHref("history", { outcome: data.outcome, q: data.q })} className="hub-button hub-button-outline">Back to the first page</Link> : undefined}
        >
          {pastTheEnd
            ? "There aren’t that many decisions."
            : data.q
              ? `Try part of a name, a company or an email address${data.outcome ? ", or look under All" : ""}.`
              : data.outcome ? `No ${data.outcome.toLowerCase()} inductions yet.` : "Approvals and rejections will be listed here."}
        </AdminEmpty>
      )}
      {data.historyCount > HISTORY_PAGE_SIZE && (
        <AdminPagination
          page={data.page}
          totalPages={data.totalPages}
          label={`${data.historyCount} decisions`}
          hrefFor={(page) => complianceHref("history", { page, outcome: data.outcome, q: data.q })}
        />
      )}
    </section>
  );
}
