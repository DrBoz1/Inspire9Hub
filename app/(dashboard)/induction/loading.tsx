import { Skeleton } from "@/components/ui/skeleton";

export default function InductionLoading() {
  return (
    <div className="hub-page hub-induction hub-loading" role="status" aria-busy="true" aria-label="Loading your induction">
      <div className="hub-page-heading">
        <div><Skeleton className="h-2.5 w-32" /><Skeleton className="mt-3 h-9 w-72 max-w-full" /><Skeleton className="mt-3 h-3 w-96 max-w-full" /></div>
      </div>
      <div className="hub-induction-grid">
        <div className="hub-surface p-6">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="mt-4 h-1 w-full" />
          {[0, 1, 2, 3].map((i) => <div key={i} className="mt-5 flex items-center gap-3"><Skeleton className="size-7 shrink-0 rounded-full" /><Skeleton className="h-3 w-28" /></div>)}
        </div>
        <div className="hub-induction-form">
          {[0, 1].map((i) => (
            <div key={i} className="hub-surface hub-step-card">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="mt-3 h-3 w-80 max-w-full" />
              <Skeleton className="mt-7 h-11 w-full" />
              <Skeleton className="mt-4 h-11 w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
