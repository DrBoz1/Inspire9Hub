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
        {["admin-insights-heat", "admin-insights-spenders", "admin-insights-rooms", "admin-insights-behaviour"].map((area) => (
          <div key={area} className={`hub-surface admin-panel ${area}`}>
            <div className="admin-panel-head">
              <div>
                <Skeleton className="h-2.5 w-16" />
                <Skeleton className="mt-2 h-5 w-40" />
              </div>
            </div>
            <div className="admin-insights-body">
              <Skeleton className="h-40 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
