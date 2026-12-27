"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { ImageUp, Loader2 } from "lucide-react";
import { AdminSwitch } from "@/components/admin/AdminSwitch";
import { RoomPhoto } from "@/components/admin/RoomPhoto";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { checkImage, formatPrice, hasStockPhoto, normalPrice, parsePrice, type AdminRoom } from "@/lib/admin-rooms";
import { ALL_AMENITIES } from "@/lib/constants";
import { getPriceDropInfo } from "@/lib/pricing";
import { isOpen } from "@/lib/spaces";
import { updateRoomDetails } from "./actions";

/** One room, opened from the list to be changed. */
export function RoomPanel({ room, onClose, returnTo }: { room: AdminRoom | null; onClose: () => void; returnTo: () => void }) {
  const [asking, setAsking] = useState(false);
  const unsaved = useRef(false);
  // Kept while the panel slides away, so it doesn't empty out on the way. Each opening starts afresh.
  const [last, setLast] = useState<{ room: AdminRoom; visit: number } | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (wasOpen !== (room !== null)) {
    setWasOpen(room !== null);
    if (room) {
      setAsking(false);
      setLast({ room, visit: (last?.visit ?? 0) + 1 });
    }
  }

  return (
    <Sheet open={room !== null} onOpenChange={(next) => { if (!next) { if (unsaved.current) setAsking(true); else onClose(); } }}>
      <SheetContent
        className="hub-dialog admin-member-sheet admin-booking-sheet admin-room-sheet"
        onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}
        onCloseAutoFocus={(e) => { e.preventDefault(); returnTo(); }}
      >
        {last && <RoomForm key={last.visit} room={last.room} asking={asking} onKeep={() => setAsking(false)} onUnsaved={(is) => { unsaved.current = is; }} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function RoomForm({ room, asking, onKeep, onUnsaved, onClose }: { room: AdminRoom; asking: boolean; onKeep: () => void; onUnsaved: (is: boolean) => void; onClose: () => void }) {
  const id = useId();
  const normal = normalPrice(room);
  const onOffer = normal > room.price_per_hour;
  const [price, setPrice] = useState(String(room.price_per_hour));
  const [asOffer, setAsOffer] = useState(true);
  const [has, setHas] = useState<string[]>(room.amenities);
  const [open, setOpen] = useState(isOpen(room));
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const picker = useRef<HTMLInputElement>(null);
  const priceField = useRef<HTMLInputElement>(null);
  const leaving = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  useEffect(() => { if (asking) leaving.current?.focus(); }, [asking]);

  const parsed = parsePrice(price);
  const value = "value" in parsed ? parsed.value : null;
  // Only a drop big enough to show as one is worth asking about.
  const drop = value === null ? null : getPriceDropInfo(value, normal);
  const priceChanged = value !== room.price_per_hour || (drop !== null && onOffer && !asOffer);
  const amenitiesChanged = has.length !== room.amenities.length || has.some((a) => !room.amenities.includes(a));
  const changed = priceChanged || amenitiesChanged || photo !== null || open !== isOpen(room);
  useEffect(() => { onUnsaved(changed); return () => onUnsaved(false); }, [changed, onUnsaved]);

  function choose(file: File | undefined) {
    if (picker.current) picker.current.value = "";
    if (!file) return;
    const problem = checkImage(file);
    setError(problem);
    if (!problem) setPhoto({ file, url: URL.createObjectURL(file) });
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (value === null) return priceField.current?.focus();
    const data = new FormData();
    data.set("roomId", room.id);
    data.set("price_per_hour", String(value));
    data.set("updateRegularPrice", String(!(drop && asOffer)));
    data.set("bookable", String(open));
    has.forEach((a) => data.append("amenities", a));
    if (photo) data.set("imageFile", photo.file);
    startTransition(async () => {
      setError(null);
      try {
        const result = await updateRoomDetails(data);
        if (!result.saved) return setError(result.error ?? "Couldn’t save this room. Please try again.");
        toast.success(`${room.name} saved`, { description: open ? "Members see the changes straight away." : "Members can’t book it now. Bookings already made still stand." });
        onClose();
      } catch {
        setError(photo ? "Couldn’t reach the server. If the photo is large, try a smaller one." : "Couldn’t reach the server. Check your connection and try again.");
      }
    });
  }

  return (
    <form className="admin-room-panel" onSubmit={save} noValidate>
      <div className="admin-room-panel-body">
        <div
          className="admin-room-hero"
          data-dragging={dragging || undefined}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files?.[0]); }}
        >
          <RoomPhoto src={photo?.url ?? room.image_url} sizes="(max-width: 560px) 100vw, 560px" alt={photo ? "The new photo" : `Photo of ${room.name}`} />
          <button type="button" onClick={() => picker.current?.click()} disabled={busy}><ImageUp size={16} aria-hidden />{photo ? "Choose another" : "Change photo"}</button>
          {photo && <button type="button" onClick={() => setPhoto(null)} disabled={busy}>Keep the old one</button>}
          <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-label="Room photo" onChange={(e) => choose(e.target.files?.[0])} />
        </div>

        <header>
          <SheetTitle>{room.name}</SheetTitle>
          <SheetDescription>
            {room.location ?? "Inspire9"}, seats {room.capacity}
            {!photo && hasStockPhoto(room) && ". This is a stock photo, so members can’t see the real room yet."}
          </SheetDescription>
        </header>

        <section>
          <label htmlFor={`${id}-price`}>Price an hour</label>
          <div className="admin-room-rate" data-invalid={value === null || undefined}>
            <span aria-hidden>$</span>
            <input ref={priceField} id={`${id}-price`} inputMode="decimal" autoComplete="off" value={price} onChange={(e) => setPrice(e.target.value)} disabled={busy} aria-invalid={value === null || undefined} aria-describedby={`${id}-price-note`} />
          </div>
          {drop && (
            <div className="admin-choices" role="radiogroup" aria-label="How members see the lower price">
              <Choice name={`${id}-kind`} checked={asOffer} onPick={() => setAsOffer(true)} disabled={busy} title="A special offer">Members see <del>{formatPrice(normal)}</del> {formatPrice(value!)}, {drop.percentOff}% off.</Choice>
              <Choice name={`${id}-kind`} checked={!asOffer} onPick={() => setAsOffer(false)} disabled={busy} title="The new normal price">Members just see {formatPrice(value!)}.</Choice>
            </div>
          )}
          <p id={`${id}-price-note`} data-problem={value === null || undefined} aria-live="polite">
            {"error" in parsed ? parsed.error
              : drop ? ""
              : parsed.value > normal ? `Up from ${formatPrice(normal)}. Bookings already paid for keep their price.`
              : onOffer ? "The offer ends when you save." : ""}
          </p>
        </section>

        <fieldset disabled={busy}>
          <legend>What’s in the room</legend>
          <div className="admin-room-has">
            {ALL_AMENITIES.map(({ key, label }) => (
              <label key={key}>
                <input type="checkbox" checked={has.includes(key)} onChange={() => setHas((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key]))} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <section className="admin-room-taking">
          <AdminSwitch id={`${id}-open`} label="Taking bookings" description={open ? "Members can find and book this room." : "Members can’t book it. Bookings already made still stand."} checked={open} onChange={setOpen} />
        </section>
      </div>

      <footer className="admin-booking-foot">
        {asking && (
          <>
            <h3 ref={leaving} tabIndex={-1}>Leave without saving?</h3>
            <p>Your changes to {room.name} will be lost.</p>
          </>
        )}
        {error && <p className="hub-inline-error" role="alert">{error}</p>}
        <div className="admin-booking-buttons">
          {asking ? (
            <>
              <button type="button" className="hub-button hub-button-outline" onClick={onClose}>Leave</button>
              <button type="button" className="hub-button hub-button-primary" onClick={onKeep}>Keep editing</button>
            </>
          ) : (
            <button type="submit" className="hub-button hub-button-primary" disabled={busy || !changed}>
              {busy ? <><Loader2 size={16} className="hub-spin" aria-hidden />Saving…</> : changed ? "Save changes" : "Nothing to save"}
            </button>
          )}
        </div>
      </footer>
    </form>
  );
}

function Choice({ name, checked, onPick, disabled, title, children }: { name: string; checked: boolean; onPick: () => void; disabled: boolean; title: string; children: ReactNode }) {
  return (
    <label data-on={checked || undefined}>
      <input type="radio" name={name} checked={checked} onChange={onPick} disabled={disabled} />
      <span><strong>{title}</strong><small>{children}</small></span>
    </label>
  );
}
