"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, ChevronDown, DoorOpen } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type SpaceOption = { key: string; name: string; href: string; current: boolean };

/** Which space the report covers. A menu rather than pills, so it stays one line however many rooms there are. */
export function SpacePicker({ options }: { options: SpaceOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="admin-picker">
          <DoorOpen size={16} strokeWidth={1.7} aria-hidden />
          <span className="sr-only">Space: </span>
          {options.find((o) => o.current)?.name}
          <ChevronDown size={15} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} className="admin-picker-menu">
        {options.map((o) => (
          <Link key={o.key} href={o.href} scroll={false} aria-current={o.current ? "page" : undefined} onClick={() => setOpen(false)}>
            {o.name}
            {o.current && <Check size={15} aria-hidden />}
          </Link>
        ))}
      </PopoverContent>
    </Popover>
  );
}
