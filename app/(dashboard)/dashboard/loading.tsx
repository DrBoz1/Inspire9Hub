import { Skeleton } from "@/components/ui/skeleton";

/** The page's own shape: the photo, the card beside it, then the rooms. */
export default function OverviewLoading() {
  return (
    <div className="hub-page hub-home hub-loading" role="status" aria-busy="true" aria-label="Loading your overview">
      <div className="hub-home-heading"><div className="w-full"><Skeleton className="h-10 w-80 max-w-full" /><Skeleton className="mt-3 h-3.5 w-72 max-w-full" /></div><div /></div>
      <div className="hub-home-top" aria-hidden>
        <div className="hub-home-hero"><div className="w-full"><i className="h-8 w-28" /><i className="mt-5 h-14 w-72" /><i className="mt-5 h-4 w-56" /></div></div>
        <div className="hub-surface hub-home-aside"><Skeleton className="h-5 w-36" /><Skeleton className="min-h-[220px] flex-1 rounded-[14px]" /><Skeleton className="h-3 w-full" /></div>
      </div>
      <div className="hub-home-rooms" aria-hidden>
        <header><Skeleton className="h-6 w-44" /></header>
        <ul>{Array.from({ length: 5 }, (_, i) => <li key={i}><Skeleton className="hub-home-photo" /><Skeleton className="h-4 w-28" /><Skeleton className="mt-2 h-3 w-40 max-w-full" /></li>)}</ul>
      </div>
    </div>
  );
}
