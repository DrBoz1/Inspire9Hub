"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronRight, Inbox, Plus, Search, X } from "lucide-react";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { INTERESTS, SOURCES, STAGE_LABELS, boardLine, matchesFilter, nextStep, searchLeads, sortForBoard, whenLabel, type Lead, type LeadFilter } from "@/lib/admin-leads";
import { initialsOf } from "@/lib/member-forms";
import { addLead, convertLead, getLeadTimeline, logLeadUpdate, moveLeadStage, updateLeadDetails, type AddLeadResult } from "./actions";
import { AddLeadDialog } from "./AddLeadDialog";
import { LeadPanel, type LeadActions } from "./LeadPanel";
import { LeadStages } from "./LeadStages";
import { LeadTodo } from "./LeadTodo";
import type { StaffOption } from "./leads-data";

const SERVER_ACTIONS: LeadActions & { add: (data: FormData) => Promise<AddLeadResult> } = {
  add: addLead,
  timeline: getLeadTimeline,
  move: moveLeadStage,
  log: logLeadUpdate,
  details: updateLeadDetails,
  convert: convertLead,
};

export function LeadsBoard({
  initialLeads,
  staff,
  today,
  nowIso,
  openLeadId,
  tableMissing,
  actions = SERVER_ACTIONS,
}: {
  initialLeads: Lead[];
  staff: StaffOption[];
  today: string;
  nowIso: string;
  openLeadId: string | null;
  tableMissing: boolean;
  actions?: typeof SERVER_ACTIONS;
}) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const [leads, setLeads] = useState(initialLeads);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LeadFilter>("open");
  // Arriving from a "new enquiry" email opens that lead straight away.
  const [openId, setOpenId] = useState<string | null>(() => (openLeadId && initialLeads.some((l) => l.id === openLeadId) ? openLeadId : null));
  const [adding, setAdding] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const opener = useRef<Element | null>(null);

  const q = query.trim();
  // A search looks through every lead, whichever stage is picked.
  const rows = sortForBoard(q ? searchLeads(leads, q) : leads.filter((l) => matchesFilter(l, filter)), now);

  const save = (saved: Lead) => setLeads((list) => (list.some((l) => l.id === saved.id) ? list.map((l) => (l.id === saved.id ? saved : l)) : [saved, ...list]));
  const open = (id: string) => {
    opener.current = document.activeElement;
    setOpenId(id);
  };
  const close = () => {
    setOpenId(null);
    // Tidy the link it was opened from, so a refresh doesn't reopen it.
    if (window.location.search.includes("lead=")) window.history.replaceState(null, "", window.location.pathname);
  };

  return (
    <div className="hub-page admin-leads-page">
      <AdminPageHeader
        title="Leads"
        description={boardLine(leads, now)}
        actions={!tableMissing && <button type="button" className="hub-button hub-button-primary" onClick={() => setAdding(true)}><Plus size={16} aria-hidden />Add a lead</button>}
      />

      {tableMissing ? (
        <section className="hub-surface admin-panel">
          <AdminEmpty icon={<Inbox size={18} />} title="Leads aren’t set up yet">
            Run supabase/migrations/add_leads.sql in the Supabase SQL Editor, then refresh this page. Until then, website enquiries still reach the team by email.
          </AdminEmpty>
        </section>
      ) : leads.length === 0 ? (
        <section className="hub-surface admin-panel">
          <AdminEmpty icon={<Inbox size={18} />} title="No leads yet" action={<a className="hub-button hub-button-outline" href="/enquire" target="_blank" rel="noreferrer">See the enquiry form</a>}>
            When someone fills in the enquiry form, they appear here and the team gets an email. Add walk-ins and calls yourself.
          </AdminEmpty>
        </section>
      ) : (
        <>
          <LeadTodo leads={leads} now={now} onOpen={open} />
          <section className="hub-surface admin-panel admin-people" aria-label="All leads">
            <div className="admin-leads-tools">
              <LeadStages leads={leads} value={q ? null : filter} onPick={(next) => { setQuery(""); setFilter(next); }} />
              <div className="admin-find" role="search">
                <Search size={16} aria-hidden />
                <label htmlFor="lead-search" className="sr-only">Find a lead</label>
                <input ref={field} id="lead-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, company, email or phone" autoComplete="off" />
                {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); field.current?.focus(); }}><X size={15} aria-hidden /></button>}
              </div>
            </div>
            <p className="admin-people-note" role="status">{q && rows.length > 0 ? `${rows.length} of ${leads.length} match “${q}”.` : ""}</p>
            {rows.length === 0 ? (
              <AdminEmpty icon={<Inbox size={18} />} title={q ? `Nobody matches “${q}”` : "Nobody at this stage"}>
                {q ? "Try part of a name, a company, an email or a phone number." : "Pick another stage to see who’s there."}
              </AdminEmpty>
            ) : (
              <ul>{rows.map((lead) => <li key={lead.id}><LeadRow lead={lead} owner={staff.find((s) => s.id === lead.ownerId)?.name ?? null} now={now} onOpen={() => open(lead.id)} /></li>)}</ul>
            )}
          </section>
        </>
      )}

      <LeadPanel
        lead={leads.find((l) => l.id === openId) ?? null}
        staff={staff}
        today={today}
        now={now}
        actions={actions}
        onSaved={save}
        onClose={close}
        returnTo={() => { if (opener.current instanceof HTMLElement) opener.current.focus(); }}
      />
      {adding && <AddLeadDialog today={today} save={actions.add} onClose={() => setAdding(false)} onSaved={(lead) => { save(lead); setOpenId(lead.id); }} />}
    </div>
  );
}

function LeadRow({ lead, owner, now, onOpen }: { lead: Lead; owner: string | null; now: Date; onOpen: () => void }) {
  const next = nextStep(lead, now);
  return (
    <button type="button" className="admin-person admin-lead-row" onClick={onOpen}>
      <span className="admin-booking-face" aria-hidden>{initialsOf(lead.name)}</span>
      <span className="admin-person-name"><strong>{lead.name}</strong><small>{lead.company ?? lead.email}</small></span>
      <span className="admin-lead-cell" data-column="interest">{INTERESTS[lead.interest]}{lead.teamSize && <small>Team of {lead.teamSize}</small>}</span>
      <span className="admin-lead-cell" data-state={next.state}>{STAGE_LABELS[lead.stage]}<small>{next.text}</small></span>
      <span className="admin-lead-cell" data-column="from"><span className="sr-only">With </span>{owner ?? "Nobody yet"}<small>{SOURCES[lead.source]}, {whenLabel(lead.createdAt, now).replace(/^(Today|Yesterday)/, (d) => d.toLowerCase())}</small></span>
      <ChevronRight size={17} aria-hidden />
    </button>
  );
}
