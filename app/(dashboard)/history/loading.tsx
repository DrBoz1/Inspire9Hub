import { CalendarDays, Clock, CreditCard, KeyRound } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import HistoryHero from "./HistoryHero";

const TABS = [["Bookings", CalendarDays], ["Payments", CreditCard], ["Passes", KeyRound], ["Activity", Clock]] as const;

export default function HistoryLoading() {
  return (
    <div className="hub-page hub-history hub-loading" role="status" aria-busy="true" aria-label="Loading your records">
      <div aria-hidden="true" inert>
        <HistoryHero />
        <div className="hub-journal-stats hub-surface">
          {[0, 1, 2, 3].map((i) => (
            <div key={i}><Skeleton className="size-[34px] shrink-0 rounded-[10px]" /><div><Skeleton className="h-2.5 w-20" /><Skeleton className="mt-3 h-6 w-12" /></div></div>
          ))}
        </div>
        <div className="hub-tabs">{TABS.map(([label, Icon]) => <span key={label} className="hub-loading-tab"><Icon size={16} />{label}</span>)}</div>
        <section className="hub-record-panel hub-surface">
          <div className="hub-record-heading"><div><Skeleton className="h-2.5 w-20" /><Skeleton className="mt-3 h-5 w-40" /></div></div>
          <div className="hub-filters">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-7 w-20" />)}</div>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="hub-record-row">
              <Skeleton className="size-[34px] shrink-0 rounded-[10px]" />
              <div className="hub-record-copy"><Skeleton className="h-3 w-32" /><Skeleton className="mt-3 h-2.5 w-52 max-w-full" /></div>
              <Skeleton className="h-5 w-16" />
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
