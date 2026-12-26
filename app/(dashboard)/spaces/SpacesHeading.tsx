import Link from "@/components/hub-link";
import { ArrowUpRight } from "lucide-react";

/** Shared with the loading screen, so the heading is there from the first moment. */
export default function SpacesHeading() {
  return (
    <div className="hub-page-heading">
      <div><p className="hub-eyebrow">The workspace · Level 1</p>
        <h1>Find your space<span className="hub-red">.</span></h1>
        <p>A place for every kind of work. Pick a space to make it yours.</p>
      </div>
      <Link href="/bookings" className="hub-text-link">My bookings <ArrowUpRight size={16} /></Link>
    </div>
  );
}
