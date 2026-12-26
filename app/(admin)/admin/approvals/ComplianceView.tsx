import Link from "next/link";
import { ArrowRight, Check, History } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSegmented } from "@/components/admin/AdminToolbar";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { oldestWaitingHint } from "@/lib/admin-dashboard";
import { HISTORY_PAGE_SIZE, complianceHref, type ComplianceData, type HistoryRow } from "@/lib/admin-compliance";
import { initialsOf } from "@/lib/member-forms";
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
        {data.view === "history" && (
          <AdminSegmented
            label="Filter by outcome"
            value={data.outcome?.toLowerCase() ?? "all"}
            options={[
              { value: "all", label: "All", href: complianceHref("history") },
              { value: "approved", label: "Approved", href: complianceHref("history", { outcome: "Approved" }) },
              { value: "rejected", label: "Rejected", href: complianceHref("history", { outcome: "Rejected" }) },
            ]}
          />
        )}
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
    <section className="hub-surface admin-panel" aria-label="Induction decisions">
      <AdminDataTable
        caption="Induction decisions, newest first"
        rows={data.history}
        rowKey={(row) => row.id}
        empty={
          <AdminEmpty
            icon={<History size={18} />}
            title={pastTheEnd ? "Nothing on this page" : "No decisions yet"}
            action={pastTheEnd ? <Link href={complianceHref("history", { outcome: data.outcome })} className="hub-button hub-button-outline">Back to the first page</Link> : undefined}
          >
            {pastTheEnd ? "There aren’t that many decisions yet." : data.outcome ? `No ${data.outcome.toLowerCase()} inductions yet.` : "Approvals and rejections will be listed here."}
          </AdminEmpty>
        }
        columns={[
          { key: "member", header: "Member", primary: true, cell: (row) => <>{row.name}{row.email && <span className="admin-cell-sub">{row.email}</span>}</> },
          { key: "outcome", header: "Outcome", cell: (row) => <span className="hub-status-badge" data-status={row.outcome.toLowerCase()}>{row.outcome}</span> },
          { key: "company", header: "Company", cell: (row) => row.company ?? "—" },
          { key: "note", header: "Emergency details", hideOnMobile: true, cell: (row) => row.note ? <span className="admin-clamp">{row.note}</span> : <span className="admin-cell-sub">None given</span> },
          { key: "date", header: "Decided", align: "end", cell: (row) => row.date ?? "—" },
        ]}
      />
      {data.historyCount > HISTORY_PAGE_SIZE && (
        <AdminPagination
          page={data.page}
          totalPages={data.totalPages}
          label={`${data.historyCount} decisions`}
          hrefFor={(page) => complianceHref("history", { page, outcome: data.outcome })}
        />
      )}
    </section>
  );
}
