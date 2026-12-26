"use client";

import Form from "next/form";
import { useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { FormPending } from "@/components/form-pending";

const PAUSE_MS = 300;

/** Finds bookings by member or room, past and upcoming. It searches as you type, and still works as a plain form without JavaScript. */
export function BookingSearch({ q }: { q: string }) {
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Follow the address when a link changes it, but never rewrite the box while someone is typing in it.
  useEffect(() => {
    if (input.current && input.current !== document.activeElement) input.current.value = q;
  }, [q]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function submitIn(ms: number) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => form.current?.requestSubmit(), ms);
  }

  return (
    <Form ref={form} action="/admin/bookings" replace scroll={false} className="admin-find" role="search">
      <Search size={16} aria-hidden />
      <input type="hidden" name="view" value="list" />
      <label htmlFor="booking-search" className="sr-only">Find bookings by member or room</label>
      <input ref={input} id="booking-search" type="search" name="q" defaultValue={q} placeholder="Find a member or room" autoComplete="off" onChange={() => submitIn(PAUSE_MS)} />
      <button
        type="button"
        aria-label="Clear search"
        onClick={() => {
          if (!input.current) return;
          input.current.value = "";
          input.current.focus();
          submitIn(0);
        }}
      >
        <X size={15} aria-hidden />
      </button>
      <FormPending />
    </Form>
  );
}
