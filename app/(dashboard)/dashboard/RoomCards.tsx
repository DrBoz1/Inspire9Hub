import { ArrowUpRight } from "lucide-react";
import Link from "@/components/hub-link";
import { SpacePhoto } from "@/components/space-photo";
import { formatCentsAmount } from "@/lib/admin-plans";
import { memberRate } from "@/lib/billing/discount";
import type { RoomState } from "@/lib/member-home";

/** The rooms, as themselves: whether each is free, and what it costs this member. Each opens on the floor plan. */
export function RoomCards({ rooms, word, discount }: { rooms: RoomState[]; word: string; discount: number }) {
  if (!rooms.length) return null;
  return (
    <section className="hub-home-rooms" aria-labelledby="home-rooms">
      <header>
        <h2 id="home-rooms">{word === "now" ? "Rooms right now" : `Rooms ${word}`}</h2>
        <Link href="/spaces">Open the floor plan<ArrowUpRight size={15} aria-hidden /></Link>
      </header>
      <ul>
        {rooms.map(({ room, free, text }) => (
          <li key={room.id}>
            <Link href={room.planId ? `/spaces?space=${encodeURIComponent(room.planId)}` : "/bookings"}>
              <span className="hub-home-photo"><SpacePhoto src={room.image} sizes="(max-width: 767px) 72vw, 280px" /><span data-free={free || undefined}>{text}</span></span>
              <strong>{room.name}</strong>
              <span className="hub-home-facts">
                <span>{room.capacity ? `Up to ${room.capacity}` : "Meeting room"}</span>
                <span><b>{formatCentsAmount(Math.round(memberRate(room.price, discount) * 100))}</b> an hour</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {discount > 0 && <p>Prices include {discount}% off with your plan.</p>}
    </section>
  );
}
