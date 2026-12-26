"use client";

import { useRef, useState } from "react";
import { ChevronRight, DoorOpen } from "lucide-react";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { RoomPhoto } from "@/components/admin/RoomPhoto";
import { amenityWords, formatPrice, hasStockPhoto, sharedAmenities, sortRooms, type AdminRoom } from "@/lib/admin-rooms";
import { getPriceDropInfo } from "@/lib/pricing";
import { isOpen } from "@/lib/spaces";
import { RoomPanel } from "./RoomPanel";

/** Every room as one price list, smallest first. */
export function RoomsBoard({ rooms }: { rooms: AdminRoom[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const opener = useRef<Element | null>(null);
  // Said once above the list, so each room only has to say what sets it apart.
  const shared = sharedAmenities(rooms);

  return (
    <>
      <section className="hub-surface admin-panel admin-rooms" aria-labelledby="admin-rooms-title">
        <header>
          <h2 id="admin-rooms-title">Rooms</h2>
          {shared.length > 0 && <p>Every room has {amenityWords(shared)}.</p>}
        </header>
        {rooms.length === 0
          ? <AdminEmpty icon={<DoorOpen size={18} />} title="No rooms yet">Rooms added to the floor plan appear here, ready for a photo and a price.</AdminEmpty>
          : <ul>{sortRooms(rooms).map((room) => <li key={room.id}><RoomRow room={room} shared={shared} onOpen={() => { opener.current = document.activeElement; setOpenId(room.id); }} /></li>)}</ul>}
      </section>
      <RoomPanel
        room={rooms.find((r) => r.id === openId) ?? null}
        onClose={() => setOpenId(null)}
        returnTo={() => { if (opener.current instanceof HTMLElement) opener.current.focus(); }}
      />
    </>
  );
}

function RoomRow({ room, shared, onOpen }: { room: AdminRoom; shared: readonly string[]; onOpen: () => void }) {
  const drop = getPriceDropInfo(room.price_per_hour, room.regular_price_per_hour);
  const extras = room.amenities.filter((a) => !shared.includes(a));
  const open = isOpen(room);
  return (
    <button type="button" className="admin-room" data-closed={!open || undefined} onClick={onOpen}>
      <span className="admin-room-photo"><RoomPhoto src={room.image_url} sizes="128px" /></span>
      <span className="admin-room-name">
        <strong>{room.name}</strong>
        <small>{room.location ?? "Inspire9"}, seats {room.capacity}</small>
      </span>
      <span className="admin-room-extras">
        {extras.length > 0 && <span>{shared.length ? "Also has" : "Has"} {amenityWords(extras)}</span>}
        {!open && <i className="admin-flag">Not taking bookings</i>}
        {drop && <i className="admin-flag" data-tone="red">{drop.percentOff}% off</i>}
        {hasStockPhoto(room) && <i className="admin-flag" data-tone="amber">Stock photo</i>}
      </span>
      <span className="admin-room-price">
        {drop && <><span className="sr-only">Normally </span><del>{formatPrice(drop.regularPrice)}</del> </>}
        <strong>{formatPrice(room.price_per_hour)}</strong>
        <small>an hour</small>
      </span>
      <ChevronRight size={17} aria-hidden />
    </button>
  );
}
