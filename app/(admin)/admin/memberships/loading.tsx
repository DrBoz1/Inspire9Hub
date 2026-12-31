import { Skeleton } from "@/components/ui/skeleton";

export default function MembershipsLoading() {
  return (
    <div className="hub-page admin-members-page admin-memberships-page hub-loading" role="status" aria-busy="true" aria-label="Loading memberships">
      <div className="admin-page-heading">
        <div><h1>Memberships<span className="hub-red">.</span></h1><Skeleton className="mt-3 h-3.5 w-80 max-w-full" /></div>
        <div className="admin-page-actions"><Skeleton className="h-11 w-44 rounded-[10px]" /></div>
      </div>
      <section className="admin-memberships-money" aria-hidden><header><span className="admin-week-loading" data-wide /></header></section>
      <section className="hub-surface admin-panel admin-memberships-plans" aria-hidden>
        <header className="admin-memberships-head"><h2>Plans</h2></header>
        <ul>
          {Array.from({ length: 3 }, (_, i) => (
            <li key={i}>
              <div className="admin-memberships-plan">
                <span className="admin-memberships-name"><Skeleton className="h-4 w-36" /><Skeleton className="mt-2.5 h-3 w-52 max-w-full" /></span>
                <span className="admin-memberships-price"><Skeleton className="h-3.5 w-24" /></span>
                <span className="admin-memberships-count"><Skeleton className="h-3.5 w-20" /></span>
                <span className="admin-memberships-cents"><Skeleton className="ml-auto h-4 w-14" /></span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
