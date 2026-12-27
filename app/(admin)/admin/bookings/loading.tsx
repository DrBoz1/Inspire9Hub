import { Skeleton } from "@/components/ui/skeleton";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The day view's shape, since that's what the page opens on. */
export default function ScheduleLoading() {
  return (
    <div className="hub-page admin-schedule-page hub-loading" role="status" aria-busy="true" aria-label="Loading the booking schedule">
      <div className="admin-page-heading">
        <div className="w-full"><h1>Booking schedule<span className="hub-red">.</span></h1><Skeleton className="mt-3 h-3.5 w-96 max-w-full" /></div>
      </div>
      <div className="admin-schedule-bar"><Skeleton className="h-11 w-44 rounded-xl" /><Skeleton className="h-11 w-[380px] max-w-full rounded-xl" /></div>
      <div className="admin-week" aria-hidden>
        <header><span className="admin-week-loading" data-wide /></header>
        <ol>{WEEK.map((name) => <li key={name}><div><span className="admin-week-name">{name}<b><span className="admin-week-loading" /></b></span></div></li>)}</ol>
      </div>
      <section className="hub-surface admin-panel admin-day" aria-hidden>
        <header><div><Skeleton className="h-5 w-56" /><Skeleton className="mt-3 h-3 w-40" /></div></header>
        <div className="admin-line">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="admin-line-row">
              <div className="admin-line-room"><Skeleton className="size-9 shrink-0 rounded-[11px]" /><span><Skeleton className="h-3 w-20" /><Skeleton className="mt-2 h-2.5 w-16" /></span></div>
              <Skeleton className="h-12 rounded-[14px]" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
