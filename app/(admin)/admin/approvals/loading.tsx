import { Skeleton } from "@/components/ui/skeleton";

export default function ComplianceLoading() {
  return (
    <div className="hub-page admin-compliance hub-loading" role="status" aria-busy="true" aria-label="Loading compliance">
      <div className="admin-page-heading">
        <div>
          <Skeleton className="h-10 w-56 max-w-full" />
          <Skeleton className="mt-3 h-3.5 w-72 max-w-full" />
        </div>
      </div>
      <div className="admin-compliance-bar"><Skeleton className="h-11 w-60 rounded-xl" /></div>
      <div className="admin-review">
        <div className="hub-surface admin-review-queue">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 p-3"><Skeleton className="size-10.5 shrink-0 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-32" /><Skeleton className="h-3 w-24" /></div></div>
          ))}
        </div>
        <div className="hub-surface admin-review-person">
          <div className="admin-review-head"><Skeleton className="size-15 shrink-0 rounded-full" /><div className="space-y-2.5"><Skeleton className="h-6 w-48" /><Skeleton className="h-3.5 w-28" /></div></div>
          <div className="space-y-3.5 px-7 pb-7 max-md:px-4.5"><Skeleton className="h-12 w-full rounded-xl" /><Skeleton className="h-28 w-full rounded-xl" /><Skeleton className="h-11 w-full rounded-xl" /></div>
        </div>
      </div>
    </div>
  );
}
