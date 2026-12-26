import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="hub-page admin-insights-page hub-loading" role="status" aria-busy="true" aria-label="Loading insights">
      <div className="admin-page-heading">
        <div>
          <Skeleton className="h-10 w-44" />
          <Skeleton className="mt-3 h-3.5 w-80 max-w-full" />
        </div>
        <Skeleton className="h-11 w-34 rounded-[10px]" />
      </div>
      <div className="admin-insights-filters">
        <Skeleton className="h-11 w-130 max-w-full rounded-xl" />
        <Skeleton className="h-11 w-36 rounded-xl" />
      </div>
      <div className="admin-insights-grid">
        <Skeleton className="h-112 rounded-[17px]" />
        <div className="admin-insights-tiles">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="hub-surface admin-tile">
              <div>
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="my-3 h-8 w-20" />
                <Skeleton className="h-3 w-36" />
              </div>
            </div>
          ))}
        </div>
        {["Busy hours", "Top spenders", "Spaces", "Behaviour"].map((panel) => (
          <div key={panel} className="hub-surface admin-panel admin-insights-panel">
            <header><Skeleton className="h-5 w-40" /></header>
            <div className="admin-insights-body">
              <Skeleton className="h-60 w-full rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
