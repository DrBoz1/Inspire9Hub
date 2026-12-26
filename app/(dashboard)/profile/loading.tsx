import { Skeleton } from "@/components/ui/skeleton";

export default function ProfileLoading() {
  return (
    <div className="hub-page hub-account hub-loading" role="status" aria-busy="true" aria-label="Loading your profile">
      <div className="hub-page-heading">
        <div><Skeleton className="h-2.5 w-28" /><Skeleton className="mt-3 h-9 w-52" /><Skeleton className="mt-3 h-3 w-80 max-w-full" /></div>
      </div>
      <div className="hub-account-grid">
        <div className="hub-account-aside">
          <Skeleton className="h-64 rounded-[17px]" />
          <div className="hub-surface hub-account-list">
            {[0, 1, 2].map((i) => <div key={i} className="hub-account-row"><span className="hub-row-icon" /><div><Skeleton className="h-3 w-28" /><Skeleton className="mt-2 h-2.5 w-36" /></div></div>)}
          </div>
        </div>
        <div className="hub-account-main">
          <div className="hub-surface p-7">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="mt-3 h-5 w-32" />
            <div className="hub-form-grid mt-7">
              {["full", "half", "half", "full"].map((span, i) => <div key={i} className="hub-field" data-span={span}><Skeleton className="h-3 w-24" /><Skeleton className="h-11 w-full" /></div>)}
            </div>
          </div>
          <Skeleton className="h-52 rounded-[17px]" />
        </div>
      </div>
    </div>
  );
}
