import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { DashboardHeader } from "@/components/dashboard-header";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HubToaster } from "@/components/hub-toaster";
import "./member-hub.css";
import "./member-pages.css";
import "./member-account.css";
import "./member-home.css";
import "./click-feedback.css";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("members")
    .select("*")
    .eq("id", user.id)
    .single();

  // The sidebar saves whether it's collapsed; read here so a reload opens it the way it was left.
  const sidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false";

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={sidebarOpen} style={{ "--sidebar-width": "15rem", "--sidebar-width-icon": "3.5rem" } as React.CSSProperties}>
        <div className="hub-shell">
          <AppSidebar userProfile={profile} />
          <SidebarInset className="hub-inset">
            <DashboardHeader />
            <main id="main-content" className="hub-main">{children}</main>
          </SidebarInset>
        </div>
      </SidebarProvider>

      <HubToaster />
    </TooltipProvider>
  );
}
