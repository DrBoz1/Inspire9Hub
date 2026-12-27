import { Skeleton } from "@/components/ui/skeleton";

export default function LeadsLoading() {
  return (
    <div className="hub-page admin-leads-page hub-loading" role="status" aria-busy="true" aria-label="Loading leads">
      <div className="admin-page-heading">
        <div><h1>Leads<span className="hub-red">.</span></h1><Skeleton className="mt-3 h-3.5 w-72 max-w-full" /></div>
        <div className="admin-page-actions"><Skeleton className="h-11 w-32 rounded-[10px]" /></div>
      </div>
      <section className="admin-people-today" aria-hidden><header><span className="admin-week-loading" data-wide /></header></section>
      <section className="hub-surface admin-panel admin-people" aria-hidden>
        <div className="admin-leads-tools"><Skeleton className="h-[70px] w-full rounded-[14px]" /><Skeleton className="h-11 w-[420px] max-w-full rounded-xl" /></div>
        <ul>
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i}>
              <div className="admin-person admin-lead-row">
                <Skeleton className="size-[38px] rounded-full" />
                <span className="admin-person-name"><Skeleton className="h-3.5 w-32" /><Skeleton className="mt-2 h-3 w-40 max-w-full" /></span>
                <span className="admin-lead-cell" data-column="interest"><Skeleton className="h-3.5 w-24" /></span>
                <span className="admin-lead-cell"><Skeleton className="h-3.5 w-20" /><Skeleton className="mt-2 h-3 w-40 max-w-full" /></span>
                <span className="admin-lead-cell" data-column="from"><Skeleton className="h-3.5 w-16" /><Skeleton className="mt-2 h-3 w-28" /></span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
