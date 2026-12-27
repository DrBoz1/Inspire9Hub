"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { nextStep, toGetBackTo, todoNote, type Lead } from "@/lib/admin-leads";
import { initialsOf } from "@/lib/member-forms";

/** On a phone the list would push the pipeline off the screen, so admin.css cuts it to three there. */
const SHOWN = 6;
const SHOWN_NARROW = 3;

/** Who's waiting on the team, most urgent first. */
export function LeadTodo({ leads, now, onOpen }: { leads: Lead[]; now: Date; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const waiting = toGetBackTo(leads, now);
  return (
    <section className="admin-people-today" aria-labelledby="leads-todo">
      <header>
        <h2 id="leads-todo">{waiting.length ? <><strong>{waiting.length}</strong> to get back to</> : "Nobody’s waiting on you"}</h2>
        <p>{todoNote(leads, now)}</p>
      </header>
      {waiting.length > 0 && (
        <ul data-all={all || undefined}>
          {(all ? waiting : waiting.slice(0, SHOWN)).map((lead) => {
            const next = nextStep(lead, now);
            return (
              <li key={lead.id}>
                <button type="button" data-state={next.state === "overdue" || next.state === "today" ? "now" : undefined} onClick={() => onOpen(lead.id)}>
                  <span aria-hidden>{initialsOf(lead.name)}</span>
                  <span><strong>{lead.name}</strong><small>{next.text}</small></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {waiting.length > SHOWN_NARROW && (
        <button type="button" className="admin-people-more" data-narrow={waiting.length <= SHOWN || undefined} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${waiting.length}`}<ChevronDown size={15} aria-hidden />
        </button>
      )}
    </section>
  );
}
