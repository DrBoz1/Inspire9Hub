"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, ChevronDown, DoorOpen } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type SpaceOption = { key: string; name: string; href: string; current: boolean };

/** Which space the report covers. A menu rather than pills, so it stays one line however many rooms there are. */
export function SpacePicker({ options }: { options: SpaceOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  // The menu closes on a pick and takes its links with it, so the button does the waiting.
  const [pending, startTransition] = useTransition();
  const shown = options.find((o) => (pending ? o.key === picked : o.current));

  function pick(option: SpaceOption) {
    setOpen(false);
    setPicked(option.key);
    startTransition(() => router.push(option.href, { scroll: false }));
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="admin-picker" data-pending={pending || undefined}>
          <DoorOpen size={16} strokeWidth={1.7} aria-hidden />
          <span className="sr-only">Space: </span>
          {shown?.name}
          <ChevronDown size={15} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} className="admin-picker-menu">
        {options.map((o) => (
          <Link key={o.key} href={o.href} scroll={false} aria-current={o.current ? "page" : undefined} onNavigate={(e) => { e.preventDefault(); pick(o); }}>
            {o.name}
            {o.current && <Check size={15} aria-hidden />}
          </Link>
        ))}
      </PopoverContent>
    </Popover>
  );
}
