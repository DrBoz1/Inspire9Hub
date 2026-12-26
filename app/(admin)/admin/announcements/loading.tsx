import { Skeleton } from "@/components/ui/skeleton";

export default function AnnouncementsLoading() {
  return (
    <div className="hub-page admin-announcements-page hub-loading" role="status" aria-busy="true" aria-label="Loading announcements">
      <div className="admin-page-heading">
        <div><h1>Announcements<span className="hub-red">.</span></h1><Skeleton className="mt-3 h-3.5 w-80 max-w-full" /></div>
        <div className="admin-page-actions"><Skeleton className="h-11 w-48 rounded-[10px]" /></div>
      </div>
      <section className="admin-notices-board" aria-hidden><header><span className="admin-week-loading" data-wide /></header></section>
    </div>
  );
}
