"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { formatClock } from "@/lib/admin-dashboard";
import { bookedToday, todayNote, type MemberRow, type TodayPerson } from "@/lib/admin-members";
import { initialsOf } from "@/lib/member-forms";

/** On a phone the list would push the search off the screen, so admin.css cuts it to three there. */
const SHOWN = 8;
const SHOWN_NARROW = 3;

const time = ({ state, visit }: TodayPerson) =>
  state === "now" ? `Until ${formatClock(new Date(visit.end))}` : state === "later" ? `From ${formatClock(new Date(visit.start))}` : `Finished ${formatClock(new Date(visit.end))}`;

/** Who the front desk can expect today. */
export function TodayCard({ members, now, onOpen }: { members: MemberRow[]; now: Date; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const people = bookedToday(members, now);
  return (
    <section className="admin-people-today" aria-labelledby="people-today">
      <header>
        <h2 id="people-today">{people.length ? <><strong>{people.length}</strong> booked in today</> : "Nobody’s booked in today"}</h2>
        <p>{todayNote(members, now)}</p>
      </header>
      {people.length > 0 && (
        <ul data-all={all || undefined}>
          {(all ? people : people.slice(0, SHOWN)).map((person) => (
            <li key={person.row.id}>
              <button type="button" data-state={person.state} onClick={() => onOpen(person.row.id)}>
                <span aria-hidden>{initialsOf(person.row.name)}</span>
                <span><strong>{person.row.name}</strong><small>{time(person)}, {person.visit.room}</small></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {people.length > SHOWN_NARROW && (
        <button type="button" className="admin-people-more" data-narrow={people.length <= SHOWN || undefined} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${people.length}`}<ChevronDown size={15} aria-hidden />
        </button>
      )}
    </section>
  );
}
