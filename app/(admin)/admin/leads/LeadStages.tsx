import { LEAD_FILTERS, filterCounts, type Lead, type LeadFilter } from "@/lib/admin-leads";

const LABELS = Object.fromEntries(LEAD_FILTERS.map((f) => [f.value, f.label])) as Record<LeadFilter, string>;
/** Open and closed sit either side of the path a lead takes. */
const GROUPS: LeadFilter[][] = [["open"], ["new", "contacted", "tour_booked", "trial"], ["won", "lost", "all"]];

/** The pipeline, which is also the filter: how many are at each step, and a click to see who. */
export function LeadStages({ leads, value, onPick }: { leads: Lead[]; value: LeadFilter | null; onPick: (filter: LeadFilter) => void }) {
  const counts = filterCounts(leads);
  return (
    <div className="admin-leads-stages" role="group" aria-label="Show leads by stage">
      {GROUPS.map((group, i) => (
        <div key={i} data-path={group.length > 3 || undefined}>
          {group.map((f) => (
            <button key={f} type="button" aria-pressed={value === f} data-none={counts[f] === 0 || undefined} onClick={() => onPick(f)}><b>{counts[f]}</b> {LABELS[f]}</button>
          ))}
        </div>
      ))}
    </div>
  );
}
