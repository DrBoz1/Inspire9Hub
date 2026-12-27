import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { MembersBoard } from "./MembersBoard";
import { ReviewReminders } from "./ReviewReminders";
import { loadMembers } from "./members-data";

export const metadata: Metadata = { title: "Members | Inspire9 Hub" };

export default async function AllMembersPage() {
  const { members, now } = await loadMembers();
  const active = members.filter((m) => m.status === "Active").length;

  return (
    <div className="hub-page admin-members-page">
      <AdminPageHeader
        title="Members"
        description={members.length ? `${members.length} member account${members.length === 1 ? "" : "s"}, ${active} active.` : "Nobody has signed up yet."}
        actions={<ReviewReminders />}
      />
      <MembersBoard members={members} now={now} />
    </div>
  );
}
