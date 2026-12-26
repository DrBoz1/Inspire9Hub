import { Skeleton } from "@/components/ui/skeleton";

export default function MembersLoading() {
  return (
    <div className="hub-page admin-members-page hub-loading" role="status" aria-busy="true" aria-label="Loading members">
      <div className="admin-page-heading">
        <div><h1>Members<span className="hub-red">.</span></h1><Skeleton className="mt-3 h-3.5 w-56 max-w-full" /></div>
        <div className="admin-page-actions"><Skeleton className="h-11 w-52 rounded-[10px]" /></div>
      </div>
      <section className="admin-people-today" aria-hidden><header><span className="admin-week-loading" data-wide /></header></section>
      <section className="hub-surface admin-panel admin-people" aria-hidden>
        <div className="admin-people-tools"><Skeleton className="h-11 w-[420px] max-w-full rounded-xl" /><Skeleton className="h-10 w-80 max-w-full rounded-xl" /></div>
        <ul>
          {Array.from({ length: 7 }, (_, i) => (
            <li key={i}>
              <div className="admin-person">
                <Skeleton className="size-[38px] rounded-full" />
                <span className="admin-person-name"><Skeleton className="h-3.5 w-36" /><Skeleton className="mt-2 h-3 w-48 max-w-full" /></span>
                <span className="admin-person-company"><Skeleton className="h-3 w-24" /></span>
                <span className="admin-person-when"><Skeleton className="h-3 w-32" /></span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
