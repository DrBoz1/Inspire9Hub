/** Shown while the page loads and then while the map itself does, so the two read as one wait. */
export function MapLoading() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-slate-50 dark:bg-slate-900">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-[#E31E24] dark:border-slate-700 dark:border-t-[#E31E24]" />
        <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
          Loading floor plan
        </p>
      </div>
    </div>
  );
}
