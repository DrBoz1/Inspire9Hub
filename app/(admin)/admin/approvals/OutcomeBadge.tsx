import { Check, X } from "lucide-react";
import type { HistoryRow } from "@/lib/admin-compliance";

/** Approved or rejected: the icon and the word both say it, so colour never has to. */
export function OutcomeBadge({ outcome }: { outcome: HistoryRow["outcome"] }) {
  return (
    <span className="admin-outcome" data-outcome={outcome}>
      {outcome === "Approved" && <Check size={13} strokeWidth={2.6} aria-hidden />}
      {outcome === "Rejected" && <X size={13} strokeWidth={2.6} aria-hidden />}
      {outcome}
    </span>
  );
}
