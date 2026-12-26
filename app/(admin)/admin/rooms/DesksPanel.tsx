"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { deskPriceNote, parseDayPrice, type DeskSummary } from "@/lib/admin-desks";
import { formatPrice } from "@/lib/admin-rooms";
import { setDeskDayPrice } from "./actions";

/**
 * Desks are sold as day passes at one price, so this is a card with one number
 * rather than 36 rows. Clearing the price takes them off sale without touching
 * the floor plan or any pass already bought.
 */
export function DesksPanel({ desks }: { desks: DeskSummary }) {
  const [step, setStep] = useState<"price" | "stop" | null>(null);
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const field = useRef<HTMLInputElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const onSale = desks.onSale > 0;
  const pricing = !onSale || step === "price";
  useEffect(() => {
    if (step === "price") field.current?.select();
    if (step === "stop") keep.current?.focus();
  }, [step]);

  function back() {
    setStep(null);
    setError(null);
    // The buttons just used are gone, so the keyboard goes back to the first one.
    requestAnimationFrame(() => main.current?.focus());
  }

  function save(next: number | null) {
    const data = new FormData();
    if (next === null) data.set("offSale", "true");
    else data.set("price_per_day", String(next));
    startTransition(async () => {
      setError(null);
      try {
        const result = await setDeskDayPrice(data);
        if (!result.saved) return setError(result.error ?? "Couldn’t save the day price. Please try again.");
        setStep(null);
        setPrice("");
        if (result.saved.price === null) toast.success("Hot desks are off sale", { description: "Passes already bought still stand." });
        else toast.success(`Hot desks are ${formatPrice(result.saved.price)} a day`, { description: "Members can book them now." });
      } catch {
        setError("Couldn’t reach the server. Check your connection and try again.");
      }
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = parseDayPrice(price);
    if ("value" in parsed) return save(parsed.value);
    setError(parsed.error);
    field.current?.focus();
  }

  const saving = <><Loader2 size={15} className="hub-spin" aria-hidden />Saving…</>;
  return (
    <section className="admin-desks" aria-labelledby="admin-desks-title">
      <div>
        <h2 id="admin-desks-title">Hot desks</h2>
        <p className="admin-desks-now">{onSale ? <><strong>{desks.mixed && "From "}{formatPrice(desks.price!)}</strong> a day</> : <strong>Not on sale</strong>}</p>
        <p role="status">{step === "stop" ? "Members won’t be able to book a desk until you set a price again. Passes already bought still stand." : deskPriceNote(desks)}</p>
        <form onSubmit={submit} noValidate>
          {pricing && (
            <label className="admin-desks-price">
              <span className="sr-only">Price a day, in dollars</span>
              <i aria-hidden>$</i>
              <input ref={field} inputMode="decimal" autoComplete="off" placeholder="35" value={price} onChange={(e) => { setPrice(e.target.value); setError(null); }} disabled={busy} aria-invalid={error ? true : undefined} aria-describedby={error ? "admin-desks-error" : undefined} />
              <small aria-hidden>a day</small>
            </label>
          )}
          {pricing ? (
            <button type="submit" data-main disabled={busy || !price.trim()}>{busy ? saving : onSale ? "Save price" : "Put desks on sale"}</button>
          ) : step === "stop" ? (
            <button type="button" data-main onClick={() => save(null)} disabled={busy}>{busy ? saving : "Take them off sale"}</button>
          ) : (
            <button key="change" ref={main} type="button" data-main onClick={() => { setPrice(desks.mixed ? "" : String(desks.price)); setStep("price"); }}>Change price</button>
          )}
          {onSale && (step
            ? <button ref={keep} type="button" onClick={back} disabled={busy}>{step === "stop" ? "Keep them on sale" : "Cancel"}</button>
            : <button key="stop" type="button" onClick={() => setStep("stop")}>Take off sale</button>)}
        </form>
        {error && <p id="admin-desks-error" className="admin-desks-error" role="alert">{error}</p>}
      </div>
      <DeskMap total={desks.total} onSale={step === "stop" ? 0 : desks.onSale} />
    </section>
  );
}

const BANK = 6;

/** The desks as they stand, six to a bank from A. Lit when they're on sale. */
function DeskMap({ total, onSale }: { total: number; onSale: number }) {
  return (
    <ol className="admin-desks-map" aria-hidden>
      {Array.from({ length: Math.ceil(total / BANK) }, (_, bank) => (
        <li key={bank}>
          <div>{Array.from({ length: Math.min(BANK, total - bank * BANK) }, (_, desk) => <i key={desk} data-on={bank * BANK + desk < onSale || undefined} />)}</div>
          <span>{String.fromCharCode(65 + bank)}</span>
        </li>
      ))}
    </ol>
  );
}
