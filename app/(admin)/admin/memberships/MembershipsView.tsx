"use client";

import { useRef, useState } from "react";
import { CreditCard } from "lucide-react";
import { AdminEmpty } from "@/components/admin/AdminEmpty";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { getMemberDetails } from "../members/actions";
import { MemberPanel } from "../members/MemberPanel";
import type { MembershipsData } from "./memberships-data";
import { MoneyCard } from "./MoneyCard";
import { NotListening } from "./NotListening";
import { PlanList } from "./PlanList";
import { SyncPlansButton } from "./SyncPlansButton";
import { WorthACall } from "./WorthACall";

export function MembershipsView({ data, loadDetails = getMemberDetails }: { data: MembershipsData; loadDetails?: typeof getMemberDetails }) {
  const { plans, subscribers } = data;
  const now = new Date(data.now);
  const onSale = plans.filter((p) => p.active).length;
  const [openId, setOpenId] = useState<string | null>(null);
  const opener = useRef<Element | null>(null);

  function open(memberId: string) {
    opener.current = document.activeElement;
    setOpenId(memberId);
  }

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
          {data.missingNews && <NotListening missing={data.missingNews} />}
          {(plans.length > 0 || subscribers.length > 0) && <MoneyCard plans={plans} subscribers={subscribers} now={now} />}
          <WorthACall plans={plans} subscribers={subscribers} now={now} onOpen={open} />
          <PlanList plans={plans} subscribers={subscribers} now={now} onOpen={open} />
          <MemberPanel
            member={subscribers.find((s) => s.member.id === openId)?.member ?? null}
            now={now}
            loadDetails={loadDetails}
            onClose={() => setOpenId(null)}
            returnTo={() => { if (opener.current instanceof HTMLElement) opener.current.focus(); }}
          />
        </>
      )}
    </div>
  );
}
