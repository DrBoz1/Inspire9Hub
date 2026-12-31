"use client";

import { useRef, useState } from "react";
import { ArrowUpRight, ChevronRight, Megaphone, Plus } from "lucide-react";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { TypeIcon } from "@/components/notice-item";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminSegmented } from "@/components/admin/AdminToolbar";
import {
  STATE_LABELS,
  announcementState,
  boardNote,
  endLabel,
  isForgotten,
  matchesAnnouncementFilter,
  noticeboard,
  postedLabel,
  sortAnnouncements,
  weeksUp,
  type Announcement,
  type AnnouncementFilter,
} from "@/lib/admin-announcements";
import { getAnnouncementType } from "@/lib/announcement-types";
import { archiveAnnouncement, deleteAnnouncement, postAnnouncementAgain, saveAnnouncement } from "./actions";
import { NoticePanel, type AnnouncementActions, type Place } from "./NoticePanel";

const SERVER_ACTIONS: AnnouncementActions = { save: saveAnnouncement, archive: archiveAnnouncement, again: postAnnouncementAgain, remove: deleteAnnouncement };

const EMPTY: Record<AnnouncementFilter, [title: string, text: string]> = {
  all: ["Nothing here", "Announcements land here when they end or you take them down."],
  live: ["Everything live has room", "When more are live than members can see, the rest show up here."],
  ended: ["Nothing has ended", "Announcements land here once their end date passes."],
  archived: ["Nothing archived", "Take one down and it’s kept here, so you can put it back."],
};

export function AnnouncementsBoard({
  initial,
  now: loadedAt,
  today,
  compose = false,
  actions = SERVER_ACTIONS,
}: {
  initial: Announcement[];
  now: string;
  today: string;
  compose?: boolean;
  actions?: AnnouncementActions;
}) {
  const now = new Date(loadedAt);
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<AnnouncementFilter>("all");
  const [opened, setOpened] = useState<Announcement | "new" | null>(compose ? "new" : null);
  const opener = useRef<Element | null>(null);
  const page = useRef<HTMLDivElement>(null);

  const { showing, noRoom } = noticeboard(items, now);
  const off = items.filter((a) => !showing.includes(a));
  const count = (f: AnnouncementFilter) => off.filter((a) => matchesAnnouncementFilter(a, f, now)).length;
  // The "no room" pill goes once everything fits, so don't leave the list stuck on it.
  const shownFilter = filter === "live" && noRoom.length === 0 ? "all" : filter;
  const rows = off.filter((a) => matchesAnnouncementFilter(a, shownFilter, now));
  const filters: { value: AnnouncementFilter; label: string; count: number }[] = [
    { value: "all", label: "All", count: off.length },
    ...(noRoom.length > 0 ? [{ value: "live" as const, label: "No room", count: noRoom.length }] : []),
    { value: "ended", label: "Ended", count: count("ended") },
    { value: "archived", label: "Archived", count: count("archived") },
  ];

  /** Top means first among its own kind: other notices can't go above an urgent alert. */
  const placeOf = (a: Announcement): Place => {
    const i = showing.findIndex((b) => b.id === a.id);
    if (i < 0) return "off";
    return i === 0 || (a.type !== "alert" && showing[i - 1].type === "alert") ? "top" : "board";
  };

  function open(what: Announcement | "new") {
    opener.current = document.activeElement;
    setOpened(what);
  }
  function close() {
    setOpened(null);
    // Opened from a "post an announcement" link: drop the ?new=1 so a refresh doesn't reopen it.
    if (window.location.search.includes("new=1")) window.history.replaceState(null, "", window.location.pathname);
  }
  function returnTo() {
    // Taking one down or moving it takes its row away, so the keyboard goes to the button that's always there.
    const from = opener.current;
    if (from instanceof HTMLElement && from.isConnected && from !== document.body) from.focus();
    else page.current?.querySelector<HTMLElement>(".admin-page-actions button")?.focus();
  }

  return (
    <div ref={page} className="hub-page admin-announcements-page">
      <AdminPageHeader
        title="Announcements"
        description="They go on the noticeboard on every member’s dashboard."
        actions={<button type="button" className="hub-button hub-button-primary" onClick={() => open("new")}><Plus size={16} aria-hidden />New announcement</button>}
      />

      <section className="admin-notices-board" aria-labelledby="notices-board">
        <header>
          <h2 id="notices-board">{showing.length ? <><strong>{showing.length}</strong> on the noticeboard</> : "The noticeboard is empty"}</h2>
          <p>{boardNote(items, now)}</p>
          <a href="/dashboard" target="_blank" rel="noreferrer">See it as a member<ArrowUpRight size={15} aria-hidden /></a>
        </header>
        {showing.length > 0 && (
          <ol>
            {showing.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => open(a)}>
                  <i data-alert={a.type === "alert" || undefined} aria-hidden><TypeIcon type={a.type} size={17} /></i>
                  <span><strong><span className="sr-only">{getAnnouncementType(a.type).label}: </span>{a.title}</strong><span>{a.message}</span></span>
                  {isForgotten(a, now) ? <small data-old>Up for {weeksUp(a, now)} weeks</small> : <small>{endLabel(a, now)}</small>}
                  <ChevronRight size={17} aria-hidden />
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      {off.length > 0 && (
        <section className="hub-surface admin-panel admin-people" aria-labelledby="notices-off">
          <header className="admin-notices-head">
            <div>
              <h2 id="notices-off">Not on the noticeboard</h2>
              <p>Members can’t see these. Open one to put it back up.</p>
            </div>
            <AdminSegmented label="Filter announcements" value={shownFilter} onChange={setFilter} options={filters} />
          </header>
          {rows.length === 0
            ? <AdminEmpty icon={<Megaphone size={18} />} title={EMPTY[shownFilter][0]}>{EMPTY[shownFilter][1]}</AdminEmpty>
            : <ul>{rows.map((a) => <li key={a.id}><OffRow notice={a} now={now} onOpen={() => open(a)} /></li>)}</ul>}
        </section>
      )}

      <NoticePanel
        opened={opened}
        place={opened && opened !== "new" ? placeOf(opened) : "off"}
        now={now}
        today={today}
        actions={actions}
        onClose={close}
        onSaved={(saved) => setItems((list) => sortAnnouncements([saved, ...list.filter((a) => a.id !== saved.id)]))}
        onRemoved={(id) => setItems((list) => list.filter((a) => a.id !== id))}
        returnTo={returnTo}
      />
    </div>
  );
}

function OffRow({ notice, now, onOpen }: { notice: Announcement; now: Date; onOpen: () => void }) {
  const state = announcementState(notice, now);
  return (
    <button type="button" className="admin-person admin-notice-row" onClick={onOpen}>
      <i className="admin-typed" data-type={notice.type} aria-hidden><TypeIcon type={notice.type} size={16} /></i>
      <span className="admin-person-name"><strong>{notice.title}</strong><small>{notice.message}</small></span>
      <span className="admin-notice-when">{postedLabel(notice, now)}<small>{endLabel(notice, now)}</small></span>
      <span className="admin-flag" data-tone={state === "live" ? "amber" : undefined}>{state === "live" ? "No room" : STATE_LABELS[state]}</span>
      <ChevronRight size={17} aria-hidden />
    </button>
  );
}
