import Link from "@/components/hub-link";
import { ArrowUpRight } from "lucide-react";

/** Shared with the loading screen, so the heading is there from the first moment. */
export default function SpacesHeading() {
  return (
    <header className="hub-spaces-head">
      <div><h1>Find your space<span className="hub-red">.</span></h1><p>Pick a time, then a room that’s free.</p></div>
      <Link href="/bookings" className="hub-button hub-button-outline">My bookings<ArrowUpRight size={16} aria-hidden /></Link>
    </header>
  );
}
