"use client";

import { useState, type ReactNode } from "react";
import { AdminSegmented } from "@/components/admin/AdminToolbar";

/** A day as rooms against the hours, or as a list. The choice stays put while you step from day to day. */
export function DayLook({ title, summary, choose, rooms, list, children }: { title: ReactNode; summary: string; choose: boolean; rooms: ReactNode; list: ReactNode; children?: ReactNode }) {
  const [look, setLook] = useState<"rooms" | "list">("rooms");
  return (
    <section className="hub-surface admin-panel admin-day" aria-labelledby="day-title" data-look={look}>
      <header>
        <div><h2 id="day-title">{title}</h2><p>{summary}</p></div>
        {choose && <AdminSegmented label="Show the day as" value={look} onChange={setLook} options={[{ value: "rooms", label: "Rooms" }, { value: "list", label: "List" }]} />}
      </header>
      {/* Both are here and the styles choose: a phone is too narrow for the hours, so it always gets the list. */}
      <div className="admin-day-rooms">{rooms}</div>
      <div className="admin-day-list">{list}</div>
      {children}
    </section>
  );
}
