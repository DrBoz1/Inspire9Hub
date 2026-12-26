import { Skeleton } from "@/components/ui/skeleton";

export default function ScheduleLoading() {
  return (
    <div className="hub-page admin-schedule-page hub-loading" role="status" aria-busy="true" aria-label="Loading the booking schedule">
      <div className="admin-page-heading">
        <div><Skeleton className="h-10 w-72 max-w-full" /><Skeleton className="mt-3 h-4 w-96 max-w-full" /></div>
      </div>
      <section className="hub-surface admin-panel">
        <div className="admin-toolbar"><Skeleton className="h-10 w-80 max-w-full" /><Skeleton className="h-10 w-96 max-w-full" /></div>
        <div className="space-y-6 p-6">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
      </section>
    </div>
  );
}
