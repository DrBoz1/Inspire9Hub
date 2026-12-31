/**
 * Which handler a Stripe event goes to. Pure, so the one rule that protects
 * bookings is pinned by a test: a subscription checkout must never reach the
 * booking code. Before this, it would have, and failed with a 400 that Stripe
 * retries for three days; a webhook that keeps failing gets switched off, and
 * bookings share it.
 */

export type WebhookRoute = "booking-expired" | "booking-paid" | "subscription-checkout" | "subscription" | "invoice" | "refund-failed" | "ignore";

export const SUBSCRIPTION_EVENTS = ["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"] as const;
export const INVOICE_EVENTS = ["invoice.paid", "invoice.payment_failed"] as const;

/** Everything the hub hears about a membership after someone joins. */
export const MEMBERSHIP_EVENTS = [...SUBSCRIPTION_EVENTS, ...INVOICE_EVENTS] as const;
export const WEBHOOK_PATH = "/api/webhooks/stripe";

type WebhookEndpoint = { url: string; status: string; enabled_events: string[] };
export type MissingNews = {
  /** Membership events Stripe isn't sending. */
  events: string[];
  /** False when Stripe has no working webhook for the hub at all. */
  webhook: boolean;
  /** The worst of what goes wrong: new members don't show up, changes don't, or only the emails are missed. */
  effect: "joining" | "changes" | "emails";
};

/**
 * Which membership events Stripe isn't sending the hub, judged from the webhooks
 * set up in Stripe. Null when it's all arriving, or when running locally with no
 * webhook, where `stripe listen` delivers events Stripe doesn't list.
 */
export function missingMembershipNews(endpoints: WebhookEndpoint[], siteUrl: string | undefined): MissingNews | null {
  const parse = (url: string | undefined) => (url && URL.canParse(url) ? new URL(url) : null);
  const site = parse(siteUrl);
  const hub = endpoints.filter((e) => e.status === "enabled" && parse(e.url)?.pathname.replace(/\/$/, "") === WEBHOOK_PATH);
  // This site's own webhook if there is one; otherwise any of the hub's, for a site with two addresses.
  const own = hub.filter((e) => parse(e.url)?.host === site?.host);
  const ours = own.length ? own : hub;
  if (!ours.length && (!site || ["localhost", "127.0.0.1"].includes(site.hostname))) return null;

  const heard = new Set(ours.flatMap((e) => e.enabled_events));
  const hears = (event: string) => heard.has("*") || heard.has(event);
  const events = MEMBERSHIP_EVENTS.filter((e) => !hears(e));
  // A finished checkout also records the new member, so either event is enough for joining.
  const joining = hears("customer.subscription.created") || hears("checkout.session.completed");
  if (!events.length || (joining && events.every((e) => e === "customer.subscription.created"))) return null;
  const changes = hears("customer.subscription.updated") && hears("customer.subscription.deleted");
  return { events, webhook: ours.length > 0, effect: !joining ? "joining" : !changes ? "changes" : "emails" };
}

type CheckoutFacts = { mode?: string | null; metadata?: Record<string, string> | null } | null;

/**
 * Whether a paid checkout is one of ours: the booking flow always sets these four.
 * Anything else paid through the same Stripe account (a Payment Link, Stripe's own
 * example product) isn't a booking, and no retry will ever make it one. Rejecting
 * it had Stripe retrying for three days; now it's acknowledged and left alone.
 */
export function isBookingCheckout(metadata?: Record<string, string> | null): boolean {
  return Boolean(metadata?.userId && metadata.workspaceId && metadata.startTime && metadata.endTime);
}

export function webhookRoute(eventType: string, session?: CheckoutFacts): WebhookRoute {
  const mode = session?.mode;
  if (eventType === "checkout.session.expired") return mode === "payment" || !mode ? "booking-expired" : "ignore";
  if (eventType === "checkout.session.completed") {
    if (mode === "subscription") return "subscription-checkout";
    return mode === "payment" && isBookingCheckout(session?.metadata) ? "booking-paid" : "ignore";
  }
  if ((SUBSCRIPTION_EVENTS as readonly string[]).includes(eventType)) return "subscription";
  if ((INVOICE_EVENTS as readonly string[]).includes(eventType)) return "invoice";
  // Stripe took the refund, then the bank turned it down, often days later.
  if (eventType === "refund.failed") return "refund-failed";
  // Anything else Stripe sends is acknowledged and left alone. An event type we
  // don't handle must never fail, or the endpoint gets switched off.
  return "ignore";
}
