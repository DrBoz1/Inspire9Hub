import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import BookingSuccessModal from "./BookingSuccessModal";
import { loadHome } from "./home-data";
import { Overview } from "./Overview";

export const metadata: Metadata = { title: "Overview | Inspire9 Hub" };

export default async function MemberDashboard() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <>
      <BookingSuccessModal />
      <Overview data={await loadHome(user.id)} />
    </>
  );
}
