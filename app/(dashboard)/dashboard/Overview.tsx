"use client";

import { ArrowRight, CreditCard, ShieldCheck } from "lucide-react";
import Link from "@/components/hub-link";
import { NoticeItem } from "@/components/notice-item";
import { useHubClock } from "@/components/use-hub-clock";
import { formatLongDay, greetingFor } from "@/lib/admin-dashboard";
import { renewalNotice } from "@/lib/billing/state";
import { comingUp, hoursLine, roomsMoment, roomStates, type HomeData } from "@/lib/member-home";
import { ComingUp, PlanCard } from "./ComingUp";
import { GettingStarted, NextVisit, NothingBooked } from "./OverviewHero";
import { RoomCards } from "./RoomCards";

/** The page follows the clock, so "In 40 minutes" counts down and a finished booking gives way to the next. */
export function Overview({ data }: { data: HomeData }) {
  return <OverviewView data={data} now={useHubClock() ?? new Date(data.now)} />;
}

export function OverviewView({ data, now }: { data: HomeData; now: Date }) {
  const ahead = comingUp(data.bookings, now), next = ahead[0];
  const ready = data.induction === "complete";
  const moment = roomsMoment(now), rooms = roomStates(data.rooms, data.taken, moment);
  const renewal = data.plan ? renewalNotice(data.plan.sub, now) : null;
  // Urgent ones go to the top of the page, so the noticeboard doesn't say them twice.
  const urgent = data.notices.filter((n) => n.type === "alert"), notices = data.notices.filter((n) => n.type !== "alert");

  return (
    <div className="hub-page hub-home">
      <header className="hub-home-heading">
        <div><h1>{greetingFor(now)}, {data.firstName}<span className="hub-red">.</span></h1><p>{formatLongDay(now)}. {hoursLine(now)}</p></div>
        <div>
          {data.isAdmin && <Link href="/admin" className="hub-button hub-button-outline"><ShieldCheck size={16} aria-hidden />Admin portal</Link>}
          {ready && next && <Link href="/spaces" className="hub-button hub-button-primary">Book a space<ArrowRight size={16} aria-hidden /></Link>}
        </div>
      </header>

      {urgent.map((n) => <NoticeItem key={n.id} {...n} />)}
      {renewal?.tone === "danger" && (
        <div className="hub-alert">
          <CreditCard size={19} aria-hidden />
          <div><h3>{renewal.label}</h3><p>{renewal.description}</p></div>
          <Link href="/membership">Update your card<ArrowRight size={15} aria-hidden /></Link>
        </div>
      )}

      {/* A booking matters most, even to someone whose induction has to be done again. */}
      {next ? <NextVisit booking={next} all={ahead} photo={data.rooms.find((r) => r.planId !== null && r.planId === next.planId)?.image ?? null} now={now} />
        : ready ? <NothingBooked rooms={rooms} word={moment.word} />
        : <GettingStarted sent={data.induction === "under_review"} />}

      <RoomCards rooms={rooms} word={moment.word} discount={data.plan?.discount ?? 0} />

      <div className="hub-home-columns">
        <section className="hub-surface hub-home-card" aria-labelledby="home-notices">
          <header><h2 id="home-notices">Noticeboard</h2></header>
          {notices.length ? <div className="hub-home-notices">{notices.map((n) => <NoticeItem key={n.id} {...n} />)}</div> : <p className="hub-home-quiet">Nothing new. Events, closures and news from the team show up here.</p>}
        </section>
        <div>
          <ComingUp bookings={ahead.slice(1, 4)} />
          <PlanCard plan={data.plan} cheapest={data.cheapest} renewal={renewal} />
        </div>
      </div>
    </div>
  );
}
