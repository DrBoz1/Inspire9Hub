import { useState } from "react";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { WEBHOOK_PATH, type MissingNews } from "@/lib/billing/events";

const EFFECT: Record<MissingNews["effect"], string> = {
  joining: "Someone could join and pay, and they wouldn’t show up here.",
  changes: "Someone could leave or miss a payment, and this page wouldn’t know.",
  emails: "Members could miss a receipt, or the email saying their payment failed.",
};

/** The hub learns about memberships only from Stripe's messages, so without them this page would quietly go stale. */
export function NotListening({ missing: { events, webhook, effect } }: { missing: MissingNews }) {
  const [shown, setShown] = useState(false);
  const count = events.length === 1 ? "1 event" : `${events.length} events`;
  return (
    <section className="admin-memberships-deaf" aria-labelledby="memberships-deaf">
      <AlertTriangle size={20} aria-hidden />
      <div>
        <h2 id="memberships-deaf">Stripe isn’t telling the hub {effect === "joining" ? "about memberships" : "everything about memberships"}</h2>
        <p>
          {EFFECT[effect]}{" "}
          {webhook ? `In Stripe, open the hub’s webhook and turn on ${count.replace(" ", " more ")}.` : <>In Stripe, the hub’s webhook is missing or switched off. It should point at <code>{WEBHOOK_PATH}</code> and send these {count}, along with the ones for bookings.</>}
        </p>
        <button type="button" className="admin-people-more" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? "Hide" : "Show"} the {events.length === 1 ? "event" : count}<ChevronDown size={15} aria-hidden /></button>
        {shown && <ul>{events.map((e) => <li key={e}><code>{e}</code></li>)}</ul>}
      </div>
    </section>
  );
}
