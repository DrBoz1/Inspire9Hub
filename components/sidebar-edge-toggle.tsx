"use client";

import { ChevronLeft } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * The round button on the sidebar's edge, pointing the way it will move. It sits
 * on the header's left edge, which is the sidebar's right edge at any width.
 * Phones have no sidebar to collapse, so there the header's menu button shows instead.
 */
export function SidebarEdgeToggle() {
  const { state, toggleSidebar } = useSidebar();
  const label = state === "collapsed" ? "Expand sidebar" : "Collapse sidebar";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="hub-edge-toggle" data-state-now={state} aria-label={label} aria-keyshortcuts="Control+B Meta+B" onClick={toggleSidebar}>
          <ChevronLeft size={16} strokeWidth={2} aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>{label}<Shortcut /></TooltipContent>
    </Tooltip>
  );
}

/** Only drawn once the tooltip opens, so it can ask the browser which keyboard this is. */
function Shortcut() {
  return <kbd className="hub-edge-keys">{/Mac|iP(hone|ad)/.test(navigator.platform) ? "⌘B" : "Ctrl B"}</kbd>;
}
