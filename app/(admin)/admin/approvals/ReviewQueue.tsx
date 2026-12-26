"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { toast } from "sonner";
import { AlertCircle, Check, HeartPulse, Loader2, Mail, Phone, X } from "lucide-react";
import { approveInduction, rejectInduction } from "@/app/(admin)/actions";
import { AdminConfirm } from "@/components/admin/AdminConfirm";
import { formatDateOnly, initialsOf } from "@/lib/member-forms";
import { waitingDays, waitingLabel } from "@/lib/admin-dashboard";
import { inductionChecks, type Outcome, type ReviewItem } from "@/lib/admin-compliance";
import { CallableText } from "./CallableText";

type Decision = { id: string; outcome: Outcome };

/** Everyone waiting, longest first, beside the one being reviewed. A decision moves on to the next person. */
export function ReviewQueue({ items, todayKey }: { items: ReviewItem[]; todayKey: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Kept until the person has left the list, so their tick stays put on the way out.
  if (deciding && !items.some((i) => i.id === deciding.id)) setDeciding(null);

  const index = Math.max(0, items.findIndex((i) => i.id === selected));
  const item = items[index];
  if (!item) return null;

  async function decide(outcome: Outcome): Promise<{ error?: string }> {
    const next = items[index + 1] ?? items[index - 1];
    setDeciding({ id: item.id, outcome });
    let error: string | null | undefined;
    try {
      error = (await (outcome === "Approved" ? approveInduction(item.id) : rejectInduction(item.id))).error;
    } catch {
      error = "Couldn’t reach the server. Check your connection and try again.";
    }
    if (error) {
      setDeciding(null);
      return { error };
    }
    if (outcome === "Approved") toast.success(`${item.name} is approved`, { description: "We’ve let them know by email." });
    else toast(`${item.name}’s induction was rejected`, { description: "They’ve been asked to complete it again." });
    setSelected(next?.id ?? null);
    // The button that was pressed goes with them, so put the reader on the next person.
    requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    return {};
  }

  function move(event: KeyboardEvent) {
    const to =
      event.key === "ArrowDown" || event.key === "ArrowRight" ? index + 1
      : event.key === "ArrowUp" || event.key === "ArrowLeft" ? index - 1
      : event.key === "Home" ? 0
      : event.key === "End" ? items.length - 1
      : -1;
    if (!items[to]) return;
    event.preventDefault();
    setSelected(items[to].id);
    document.getElementById(`queue-${items[to].id}`)?.focus();
  }

  const many = items.length > 1;
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}>
      <div className="admin-review" data-single={!many || undefined}>
        {many && (
          <div className="hub-surface admin-review-queue" role="tablist" aria-label="Waiting for review, longest first" aria-orientation="vertical" onKeyDown={move}>
            <AnimatePresence initial={false}>
              {items.map((person) => (
                <motion.div key={person.id} className="admin-review-item" exit={{ height: 0, width: "var(--exit-width)", opacity: 0 }}>
                  <QueueTab person={person} todayKey={todayKey} selected={person.id === item.id} decided={deciding?.id === person.id ? deciding.outcome : null} onSelect={() => setSelected(person.id)} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
        <div ref={panel} id="review-panel" className="hub-surface admin-review-person" role={many ? "tabpanel" : "region"} aria-labelledby="review-name" tabIndex={-1}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={item.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.14 } }}>
              <Person item={item} todayKey={todayKey} deciding={deciding?.id === item.id ? deciding.outcome : null} onDecide={decide} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}

const urgent = (days: number | null) => (days !== null && days >= 3) || undefined;

function QueueTab({ person, todayKey, selected, decided, onSelect }: { person: ReviewItem; todayKey: string; selected: boolean; decided: Outcome | null; onSelect: () => void }) {
  const missing = inductionChecks(person).filter((c) => !c.ok).length;
  const days = waitingDays(person.submittedOn, todayKey);
  return (
    <button type="button" role="tab" id={`queue-${person.id}`} aria-controls="review-panel" aria-selected={selected} aria-label={`${person.name}, ${missing ? `${missing} thing${missing === 1 ? "" : "s"} missing` : "ready to approve"}, waiting ${waitingLabel(days)}`} tabIndex={selected ? 0 : -1} onClick={onSelect}>
      <span className="admin-face" data-decided={decided ?? undefined} data-missing={missing > 0 || undefined}>
        {decided === "Approved" ? <Check size={18} /> : decided === "Rejected" ? <X size={18} /> : initialsOf(person.name)}
      </span>
      <span className="admin-review-who">
        {/* The first name alone on a phone, where the queue is a row of faces. */}
        <strong><span data-size="full">{person.name}</span><span data-size="short">{person.name.split(" ")[0]}</span></strong>
        <small data-missing={missing > 0 || undefined}>{missing ? `${missing} thing${missing === 1 ? "" : "s"} missing` : "Ready to approve"}</small>
      </span>
      <span className="admin-review-days" data-urgent={urgent(days)}>{waitingLabel(days)}</span>
    </button>
  );
}

function Person({ item, todayKey, deciding, onDecide }: { item: ReviewItem; todayKey: string; deciding: Outcome | null; onDecide: (outcome: Outcome) => Promise<{ error?: string }> }) {
  const [error, setError] = useState<string | null>(null);
  const checks = inductionChecks(item);
  const missing = checks.filter((c) => !c.ok);
  const complete = missing.length === 0;
  const days = waitingDays(item.submittedOn, todayKey);
  const firstName = item.name.split(" ")[0];
  const busy = deciding !== null;

  // Not a transition: React would hold "Approving…" back until the work was already done.
  async function approve() {
    setError(null);
    setError((await onDecide("Approved")).error ?? null);
  }

  return (
    <>
      <header className="admin-review-head">
        <span className="admin-face" data-size="large" aria-hidden>{initialsOf(item.name)}</span>
        <div>
          <h2 id="review-name">{item.name}</h2>
          <p>{item.company ?? "No company given"}</p>
        </div>
        <p className="admin-review-sent">
          <span className="admin-review-days" data-urgent={urgent(days)}>{days === null ? "Waiting" : days === 0 ? "Sent today" : `Waiting ${waitingLabel(days)}`}</span>
          <small>{formatDateOnly(item.submittedOn) ?? "Date unknown"}</small>
        </p>
      </header>

      <ul className="admin-review-checks" aria-label="Checks">
        {checks.map((c) => (
          <li key={c.key} data-ok={c.ok || undefined}>
            {c.ok ? <Check size={14} strokeWidth={2.6} aria-hidden /> : <AlertCircle size={16} strokeWidth={2.2} aria-hidden />}
            {c.label}
          </li>
        ))}
      </ul>

      <section className="admin-review-emergency" data-none={!item.emergency || undefined} aria-labelledby="review-emergency">
        <h3 id="review-emergency"><HeartPulse size={17} aria-hidden />In an emergency</h3>
        <p>{item.emergency ? <CallableText text={item.emergency} /> : `${firstName} didn’t give an emergency contact or any medical details.`}</p>
      </section>

      {(item.email || item.mobile) && (
        <div className="admin-review-contact">
          {item.email && <a href={`mailto:${item.email}`}><Mail size={16} aria-hidden /><span>{item.email}</span></a>}
          {item.mobile && <a href={`tel:${item.mobile.replace(/[^\d+]/g, "")}`}><Phone size={16} aria-hidden /><span>{item.mobile}</span></a>}
        </div>
      )}

      {error && <p className="hub-inline-error" role="alert">{error}</p>}

      <footer className="admin-review-decide">
        <p>{complete ? `${firstName} gets an email and can start booking.` : `Reject it and ${firstName} is asked to fill it in again.`}</p>
        <div>
          <AdminConfirm
            trigger={<button type="button" className={`hub-button ${complete ? "hub-button-outline" : "hub-button-primary"}`} disabled={busy}><X size={16} aria-hidden />Reject</button>}
            title={`Reject ${firstName}’s induction?`}
            description="They’ll be emailed to complete it again and won’t have access until it’s approved. What they sent stays in past decisions."
            confirmLabel="Reject induction"
            pendingLabel="Rejecting…"
            onConfirm={() => onDecide("Rejected")}
          />
          {complete ? (
            <button type="button" className="hub-button hub-button-primary" onClick={approve} disabled={busy}>
              {deciding === "Approved" ? <><Loader2 size={16} className="hub-spin" aria-hidden />Approving…</> : <><Check size={16} aria-hidden />Approve {firstName}</>}
            </button>
          ) : (
            <AdminConfirm
              trigger={<button type="button" className="hub-button hub-button-outline" disabled={busy}><Check size={16} aria-hidden />Approve anyway</button>}
              title={`Approve ${firstName} with something missing?`}
              description={`${missing.map((c) => c.label).join(". ")}. They’ll get access straight away.`}
              confirmLabel="Approve anyway"
              pendingLabel="Approving…"
              onConfirm={() => onDecide("Approved")}
            />
          )}
        </div>
      </footer>
    </>
  );
}
