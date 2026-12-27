import { Skeleton } from "@/components/ui/skeleton";

export default function RoomsLoading() {
  return (
    <div className="hub-page admin-rooms-page hub-loading" role="status" aria-busy="true" aria-label="Loading spaces">
      <div className="admin-page-heading">
        <div className="w-full"><h1>Space management<span className="hub-red">.</span></h1><Skeleton className="mt-3 h-3.5 w-80 max-w-full" /></div>
      </div>
      <section className="admin-desks" aria-hidden>
        <div>
          <h2>Hot desks</h2>
          <span className="admin-week-loading" data-wide />
        </div>
      </section>
      <section className="hub-surface admin-panel admin-rooms" aria-hidden>
        <header><h2>Rooms</h2><Skeleton className="mt-2 h-3.5 w-72 max-w-full" /></header>
        <ul>
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i}>
              <div className="admin-room">
                <Skeleton className="admin-room-photo" />
                <span className="admin-room-name"><Skeleton className="h-4 w-28" /><Skeleton className="mt-2 h-3 w-24" /></span>
                <span className="admin-room-extras"><Skeleton className="h-3 w-40" /></span>
                <span className="admin-room-price"><Skeleton className="ml-auto h-5 w-12" /></span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
