import { AlertTriangle, Bell, CalendarDays, Clock, Megaphone, Wrench, type LucideIcon } from "lucide-react";
import { getAnnouncementType } from "@/lib/announcement-types";
import { dateTile } from "@/lib/admin-dashboard";

const ICONS: Record<string, LucideIcon> = { general: Megaphone, event: CalendarDays, maintenance: Wrench, alert: AlertTriangle, hours: Clock, reminder: Bell };

export function TypeIcon({ type, size = 14, strokeWidth }: { type: string; size?: number; strokeWidth?: number }) {
  const Icon = ICONS[type] ?? Megaphone;
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden />;
}

/**
 * One notice, as members see it. Shared with the admin's preview, so the two can't
 * drift. An urgent one is the red strip that goes across the top of the overview.
 */
export function NoticeItem({ type, title, message, createdAt, placeholder = {} }: {
  type: string;
  title: string;
  message: string;
  createdAt: string;
  placeholder?: { title?: boolean; message?: boolean };
}) {
  const urgent = type === "alert", { day, month } = dateTile(createdAt);
  return (
    <article className={urgent ? "hub-alert" : "hub-notice"}>
      {urgent ? <TypeIcon type={type} size={19} /> : <i aria-hidden><TypeIcon type={type} size={17} strokeWidth={1.7} /></i>}
      <div>
        <h3 data-placeholder={placeholder.title || undefined}><span className="sr-only">{getAnnouncementType(type).label}: </span>{title}</h3>
        <p data-placeholder={placeholder.message || undefined}>{message}</p>
        {!urgent && <time dateTime={createdAt}>{day} {month}</time>}
      </div>
    </article>
  );
}
