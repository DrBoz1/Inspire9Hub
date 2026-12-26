"use client";

import { useState } from "react";
import { ChevronDown, HeartPulse } from "lucide-react";
import { byMonth, type HistoryRow } from "@/lib/admin-compliance";
import { initialsOf } from "@/lib/member-forms";
import { CallableText } from "./CallableText";
import { OutcomeBadge } from "./OutcomeBadge";

/**
 * Past decisions under the month they were made in. What a member wrote about
 * their health stays shut until someone asks for it, one person at a time, so
 * the list can be open on a screen others can see.
 */
export function DecisionList({ rows }: { rows: HistoryRow[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return byMonth(rows).map((group) => (
    <section key={group.month} className="admin-decisions" aria-label={group.month}>
      <h2>{group.month}</h2>
      <ul>
        {group.rows.map((row) => {
          const shown = open === row.id;
          return (
            <li key={row.id} data-open={shown || undefined}>
              <div className="admin-decision">
                <span className="admin-face" aria-hidden>{initialsOf(row.name)}</span>
                <span className="admin-decision-who"><strong>{row.name}</strong><small>{row.company ?? row.email ?? "No company given"}</small></span>
                <OutcomeBadge outcome={row.outcome} />
                <span className="admin-decided" title={row.date ?? undefined}>{row.shortDate ?? "—"}</span>
                {row.note ? (
                  <button type="button" className="admin-reveal" aria-expanded={shown} aria-controls={`note-${row.id}`} onClick={() => setOpen(shown ? null : row.id)}>
                    <HeartPulse size={15} aria-hidden />Emergency details<span className="sr-only"> for {row.name}</span><ChevronDown size={15} aria-hidden />
                  </button>
                ) : (
                  <span className="admin-reveal" data-none>None given</span>
                )}
              </div>
              {row.note && (
                <div className="admin-decision-note" id={`note-${row.id}`} inert={!shown}>
                  <div>
                    <p><CallableText text={row.note} /></p>
                    {row.email && <a href={`mailto:${row.email}`}>{row.email}</a>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  ));
}
