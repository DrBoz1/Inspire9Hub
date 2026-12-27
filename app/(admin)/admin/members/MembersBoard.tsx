"use client";

import { useRef, useState } from "react";
import { ChevronRight, Search, Users, X } from "lucide-react";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { AdminSegmented } from "@/components/admin/AdminToolbar";
import { MEMBER_FILTERS, canBook, matchesFilter, memberCounts, searchMembers, visitSummary, type MemberFilter, type MemberRow } from "@/lib/admin-members";
import { initialsOf } from "@/lib/member-forms";
import { getMemberDetails, type MemberDetailsResult } from "./actions";
import { MemberPanel } from "./MemberPanel";
import { TodayCard } from "./TodayCard";

const FILTER_NOTES: Partial<Record<MemberFilter, string>> = {
  inactive: "Members can book once their induction is approved.",
  review: "These inductions are waiting for you in Compliance.",
  quiet: "Able to book, but not in for two months and nothing coming up.",
};
const FILTER_EMPTY: Record<MemberFilter, [string, string]> = {
  all: ["No members yet", "People appear here when they create an account."],
  active: ["Nobody’s active yet", "Members become active when their induction is approved."],
  inactive: ["Everyone’s active", "People who still need an induction show up here."],
  suspended: ["Nobody’s suspended", "Try another filter."],
  review: ["No inductions to review", "New ones show up here and in Compliance."],
  quiet: ["Nobody’s gone quiet", "Members show up here after two months without a visit."],
};

export function MembersBoard({ members, now: loadedAt, loadDetails = getMemberDetails }: { members: MemberRow[]; now: string; loadDetails?: (id: string) => Promise<MemberDetailsResult> }) {
  const now = new Date(loadedAt);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MemberFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const opener = useRef<Element | null>(null);
  const field = useRef<HTMLInputElement>(null);

  const q = query.trim();
  const counts = memberCounts(members, now);
  // A search looks through everyone, whichever filter is on.
  const rows = q ? searchMembers(members, q) : members.filter((m) => matchesFilter(m, filter, now));
  // Suspended only earns a pill when someone is suspended.
  const filters = MEMBER_FILTERS.filter((f) => f.value !== "suspended" || counts.suspended > 0);
  const [title, text] = q ? [`Nobody matches “${q}”`, "Try part of a name, a company, an email or a phone number."] : FILTER_EMPTY[filter];

  function open(id: string) {
    opener.current = document.activeElement;
    setOpenId(id);
  }

  return (
    <>
      {members.length > 0 && <TodayCard members={members} now={now} onOpen={open} />}
      <section className="hub-surface admin-panel admin-people" aria-label="Everyone">
        {members.length > 0 && (
          <div className="admin-people-tools">
            <div className="admin-find" role="search">
              <Search size={16} aria-hidden />
              <label htmlFor="member-search" className="sr-only">Find a member</label>
              <input ref={field} id="member-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, company, email or phone" autoComplete="off" />
              {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); field.current?.focus(); }}><X size={15} aria-hidden /></button>}
            </div>
            {!q && <AdminSegmented label="Filter members" value={filter} onChange={setFilter} options={filters.map((f) => ({ value: f.value, label: f.label, count: counts[f.value] }))} />}
          </div>
        )}
        <p className="admin-people-note" role="status">{rows.length === 0 ? "" : q ? `${rows.length} of ${members.length} match “${q}”.` : FILTER_NOTES[filter] ?? ""}</p>
        {rows.length === 0
          ? <AdminEmpty icon={<Users size={18} />} title={title}>{text}</AdminEmpty>
          : <ul>{rows.map((m) => <li key={m.id}><MemberListRow member={m} now={now} onOpen={() => open(m.id)} /></li>)}</ul>}
      </section>
      <MemberPanel
        member={members.find((m) => m.id === openId) ?? null}
        now={now}
        loadDetails={loadDetails}
        onClose={() => setOpenId(null)}
        returnTo={() => { if (opener.current instanceof HTMLElement) opener.current.focus(); }}
      />
    </>
  );
}

function MemberListRow({ member, now, onOpen }: { member: MemberRow; now: Date; onOpen: () => void }) {
  const visit = visitSummary(member, now);
  return (
    <button type="button" className="admin-person" onClick={onOpen}>
      <span className="admin-booking-face" aria-hidden>{initialsOf(member.name)}</span>
      <span className="admin-person-name"><strong>{member.name}</strong><small>{member.email ?? "No email on file"}</small></span>
      <span className="admin-person-company">{member.company}</span>
      <span className="admin-person-when">{visit ? <>{visit.label} <b>{visit.when}</b></> : canBook(member) ? "Hasn’t been in yet" : null}</span>
      <Exception member={member} />
      <ChevronRight size={17} aria-hidden />
    </button>
  );
}

/** Active and inducted is the normal state, so only what isn't gets a label. */
function Exception({ member }: { member: MemberRow }) {
  if (member.status === "Suspended") return <span className="admin-flag" data-tone="red">Suspended</span>;
  if (member.induction === "under_review") return <span className="admin-flag" data-tone="red">Induction to review</span>;
  if (member.induction === "not_started") return <span className="admin-flag" data-tone="amber">Not inducted</span>;
  if (member.status !== "Active") return <span className="admin-flag">{member.status}</span>;
  return <span />;
}
