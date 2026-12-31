"use client";

import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, Map as MapIcon, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { addDays, formatDateLong, formatDateShort, fromDateKey, relativeDay, toDateKey, todayKey } from "../booking/time";

export type ViewMode = "map" | "schedule";

interface Props {
  date: string;
  onDateChange: (d: string) => void;
  view: ViewMode;
  onViewChange: (v: ViewMode) => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  /** Hidden in compact mode, where the list is a drawer with its own button. */
  showSidebarToggle: boolean;
}

/**
 * Chrome for the map — deliberately rendered OUTSIDE .fp-root.
 *
 * Inside that wrapper --color-border and --font-sans are the drawing's, so shadcn
 * controls would pick up the map's borders and Inter instead of the hub's Poppins.
 * Keeping this bar outside means it reads as part of the dashboard, which is what
 * it is, while the drawing keeps its own visual language.
 *
 * The standalone app also carried an i9 badge, an "Inspire9" wordmark and a member
 * chip here. All three are dropped: the dashboard sidebar and header already provide
 * that, and duplicating them was what made the embedded map feel like a second app
 * bolted onto the first.
 */
export function TopBar({ date, onDateChange, view, onViewChange, sidebarOpen, onToggleSidebar, showSidebarToggle }: Props) {
  const rel = relativeDay(date);
  const isToday = date === todayKey();

  return (
    // Its own provider: nesting inside the dashboard's is harmless, and it means
    // the map still renders if it is ever mounted outside that layout.
    <TooltipProvider delayDuration={300}>
    <header className="hub-map-topbar flex min-h-[68px] shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b px-3 py-3 @xl:gap-x-4 @xl:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {showSidebarToggle && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="inline-flex h-11 w-auto shrink-0 gap-2.5 rounded-[10px] px-3.5 aria-pressed:bg-(--hub-soft)"
              aria-label={sidebarOpen ? "Hide space list" : "Show space list"}
              aria-pressed={sidebarOpen}
              onClick={onToggleSidebar}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
              <span className="hidden text-[13.5px] font-medium @xl:inline">Browse the list</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{sidebarOpen ? "Hide space list" : "Show space list"}</TooltipContent>
        </Tooltip>
        )}

        {/* Which floor — genuine context, not branding */}
        <span className="hidden truncate text-[13.5px] text-(--hub-muted) @4xl:block">
          Level 1
        </span>
      </div>

      {/* Date navigation */}
      <div className="flex shrink-0 items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-9 rounded-[10px] @xl:w-11"
              aria-label="Previous day"
              onClick={() => onDateChange(addDays(date, -1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Previous day</TooltipContent>
        </Tooltip>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className="h-11 gap-2.5 rounded-[10px] border-(--hub-line) bg-(--hub-paper) px-3 font-medium @xl:px-4 tabular-nums dark:border-transparent dark:bg-(--hub-soft)"
            >
              <CalendarDays className="h-4 w-4 text-(--hub-muted)" />
              <span className="hidden whitespace-nowrap text-[14px] @xl:inline">
                {rel ? `${rel} · ` : ""}
                {formatDateLong(date)}
              </span>
              {/* Narrow maps get the short form -- "Today" or "Fri 11 Sep". */}
              <span className="whitespace-nowrap text-[14px] @xl:hidden">
                {rel ?? formatDateShort(date)}
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="center">
            <Calendar
              mode="single"
              selected={fromDateKey(date)}
              defaultMonth={fromDateKey(date)}
              onSelect={(d) => d && onDateChange(toDateKey(d))}
              autoFocus
            />
          </PopoverContent>
        </Popover>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-9 rounded-[10px] @xl:w-11"
              aria-label="Next day"
              onClick={() => onDateChange(addDays(date, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Next day</TooltipContent>
        </Tooltip>

        {/* Reserves its slot when disabled so the bar doesn't jump on navigation */}
        <Button
          variant="ghost"
          disabled={isToday}
          onClick={() => onDateChange(todayKey())}
          className={`ml-1 hidden h-11 rounded-[10px] px-3 text-[13.5px] font-medium text-(--hub-red) hover:text-(--hub-red) @3xl:block ${
            isToday ? "invisible" : ""
          }`}
        >
          Today
        </Button>
      </div>

      {/* View switch */}
      <div className="flex min-w-fit flex-1 items-center justify-end">
        {/* A two-way switch, not tabs: tabs promise tab panels, and the map and
            schedule are drawn elsewhere, so screen readers were pointed at a
            panel that didn't exist. Same look as before. */}
        <div role="group" aria-label="View" className="inline-flex h-11 w-fit items-center rounded-xl bg-(--hub-soft) p-1">
          {([
            { value: "map", label: "Map", Icon: MapIcon },
            { value: "schedule", label: "Schedule", Icon: LayoutGrid },
          ] as const).map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              aria-label={`${label} view`}
              onClick={() => onViewChange(value as ViewMode)}
              className="inline-flex h-full items-center justify-center cursor-pointer gap-2 rounded-[9px] px-3.5 text-[13.5px] @xl:px-4 whitespace-nowrap text-(--hub-muted) transition-colors hover:text-(--hub-ink) aria-pressed:bg-(--hub-lift) aria-pressed:font-medium aria-pressed:text-(--hub-ink) aria-pressed:shadow-sm dark:aria-pressed:shadow-none"
            >
              <Icon className="h-4 w-4" aria-hidden />
              <span className="hidden @xl:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </header>
    </TooltipProvider>
  );
}
