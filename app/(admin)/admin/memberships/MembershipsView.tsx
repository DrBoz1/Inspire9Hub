"use client";

import { CreditCard } from "lucide-react";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { formatCentsAmount, perMonth, planRows, priceLabel, type PlanRow } from "@/lib/admin-plans";
import type { MembershipsData } from "./memberships-data";
import { MoneyCard } from "./MoneyCard";
import { SyncPlansButton } from "./SyncPlansButton";

export function MembershipsView({ data }: { data: MembershipsData }) {
  const { plans, subscribers } = data;
  const now = new Date(data.now);
  const onSale = plans.filter((p) => p.active).length;
  const rows = planRows(plans, subscribers.map((s) => s.sub), now);

  return (
    <div className="hub-page admin-members-page admin-memberships-page">
      <AdminPageHeader
        title="Memberships"
        description={plans.length ? `${onSale} plan${onSale === 1 ? "" : "s"} on sale. Prices are set in Stripe; sync to bring changes here.` : "Monthly and yearly plans, billed by Stripe."}
        actions={!data.tableMissing && <SyncPlansButton />}
      />

      {data.tableMissing ? (
        <section className="hub-surface admin-panel">
          <AdminEmpty icon={<CreditCard size={18} />} title="Memberships aren’t set up yet">
            Run supabase/migrations/add_membership_billing.sql in the Supabase SQL Editor, then refresh this page.
          </AdminEmpty>
        </section>
      ) : (
        <>
          {(plans.length > 0 || subscribers.length > 0) && <MoneyCard plans={plans} subscribers={subscribers} now={now} />}
          <section className="hub-surface admin-panel" aria-label="Plans">
            <AdminDataTable<PlanRow>
              caption="Plans, on sale first"
              rows={rows}
              rowKey={(r) => r.plan.id}
              empty={
                <AdminEmpty icon={<CreditCard size={18} />} title="No plans yet">
                  In Stripe, give a product a recurring monthly or yearly price, and add the metadata key hub_plan_slug to the product (for example resident). Then press Sync from Stripe.
                </AdminEmpty>
              }
              columns={[
                { key: "plan", header: "Plan", primary: true, cell: (r) => <>{r.plan.name}<span className="admin-cell-sub">{r.plan.description ?? r.plan.slug}</span></> },
                {
                  key: "price",
                  header: "Price",
                  cell: (r) => (
                    <>
                      {priceLabel(r.plan)}
                      {r.plan.billingInterval === "year" || r.plan.intervalCount > 1 ? <span className="admin-cell-sub">{formatCentsAmount(Math.round(perMonth(r.plan)))} a month</span> : null}
                      {r.plan.bookingDiscountPercent > 0 && <span className="admin-cell-sub">{r.plan.bookingDiscountPercent}% off rooms and day passes</span>}
                    </>
                  ),
                },
                { key: "members", header: "Members", cell: (r) => <>{r.members}{r.leaving ? <span className="admin-cell-sub">{r.leaving} leaving</span> : null}</> },
                {
                  key: "status",
                  header: "Status",
                  cell: (r) => <span className="hub-status-badge" data-status={r.plan.active ? "active" : "inactive"}>{r.plan.active ? "On sale" : "Retired"}</span>,
                },
                { key: "mrr", header: "Per month", align: "end", cell: (r) => <span className="admin-num">{formatCentsAmount(r.mrrCents)}</span> },
              ]}
            />
          </section>
        </>
      )}
    </div>
  );
}
