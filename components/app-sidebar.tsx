"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowUpRight, BookOpen, CalendarDays, CreditCard, History, LayoutDashboard, LifeBuoy, LogOut, Map, User, type LucideIcon } from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { FloorplanPreview } from "@/components/floorplan-preview";
import { SubmitButton } from "@/components/form-pending";
import Link from "@/components/hub-link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { useCloseMenu } from "@/components/use-close-menu";
import { MEMBER_STATUS } from "@/lib/constants";
import { inductionStage, initialsOf, type InductionStage } from "@/lib/member-forms";

type MemberProfile = { full_name?: string | null; avatar_url?: string | null; induction_status?: string | null; member_status?: string | null };
type Item = { title: string; url: string; icon: LucideIcon; todo?: boolean };

const groupsFor = (stage: InductionStage): { label: string; items: Item[] }[] => [
  { label: "Your workspace", items: [
    { title: "Overview", url: "/dashboard", icon: LayoutDashboard },
    { title: "Spaces", url: "/spaces", icon: Map },
    { title: "Bookings", url: "/bookings", icon: CalendarDays },
    { title: "Activity", url: "/history", icon: History },
  ] },
  { label: "Membership", items: [
    ...(stage === "not_started" ? [{ title: "Induction", url: "/induction", icon: BookOpen, todo: true }] : []),
    { title: "My profile", url: "/profile", icon: User },
    { title: "Plan & billing", url: "/membership", icon: CreditCard },
    { title: "Help & support", url: "/support", icon: LifeBuoy },
  ] },
];

/** What's under their name: where they stand, in words that fit someone who's only just joined. */
function standing(status: string | null | undefined, stage: InductionStage) {
  if (status === MEMBER_STATUS.ACTIVE) return "Active member";
  if (status === MEMBER_STATUS.SUSPENDED) return "Suspended";
  return stage === "not_started" ? "New member" : stage === "under_review" ? "In review" : `${status || "Inactive"} member`;
}

/** Collapsing only hides the words: every icon keeps its place. */
export function AppSidebar({ userProfile }: { userProfile: MemberProfile | null }) {
  const pathname = usePathname();
  const { state, isMobile } = useSidebar();
  const collapsed = !isMobile && state === "collapsed";
  const closeMenu = useCloseMenu();
  const stage = inductionStage(userProfile?.induction_status);
  const name = userProfile?.full_name?.trim() || "New member";
  const line = standing(userProfile?.member_status, stage);
  const card = stage === "complete" ? { href: "/spaces", title: "Find your space", note: "See what’s free now" }
    : stage === "under_review" ? { href: "/spaces", title: "Nearly there", note: "Have a look around" }
    : { href: "/induction", title: "Start your induction", note: "Then you can book" };

  return (
    <Sidebar variant="floating" collapsible="icon" className="hub-sidebar">
      <SidebarHeader className="hub-side-head">
        <Link href="/dashboard" onClick={closeMenu} aria-label="Inspire9 Hub home" className="hub-brand hub-side-brand">
          <span className="hub-side-logo"><Image src="/images/inspire9Logo.png" alt="" width={261} height={138} priority /></span>
          <span className="hub-brand-caption hub-side-caption">The member hub</span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="hub-sidebar-content hub-side-nav">
        {groupsFor(stage).map((group) => (
          <div key={group.label} role="group" aria-label={group.label} className="hub-side-group">
            <p className="hub-side-label" aria-hidden><span className="hub-side-words">{group.label}</span></p>
            <SidebarMenu className="hub-side-list">
              {group.items.map((item) => {
                const active = pathname === item.url || pathname.startsWith(`${item.url}/`);
                const label = item.todo ? `${item.title}, to do` : item.title;
                return (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton asChild tooltip={label} isActive={active} className="hub-nav-link hub-side-link">
                      <Link href={item.url} onClick={closeMenu} aria-current={active ? "page" : undefined} aria-label={label}>
                        <item.icon size={18} strokeWidth={1.7} aria-hidden />
                        <span className="hub-side-words hub-side-name">{item.title}</span>
                        {item.todo && <span className="hub-side-todo">To do</span>}
                        {!collapsed && active && !item.todo && <span className="hub-nav-dot" aria-hidden />}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </div>
        ))}

        {!collapsed && (
          <Link href={card.href} onClick={closeMenu} className="hub-location-card hub-side-card">
            {stage !== "not_started" && <FloorplanPreview />}
            <div><span><b>{card.title}</b><small>{card.note}</small></span><ArrowUpRight size={17} aria-hidden /></div>
          </Link>
        )}
      </SidebarContent>

      <SidebarFooter className="hub-side-foot">
        <Link href="/profile" onClick={closeMenu} className="hub-side-me" aria-label={`${name}, ${line}. View your profile`} title={collapsed ? `${name}, ${line}` : undefined}>
          <Avatar className="h-9 w-9 rounded-full">
            <AvatarImage src={userProfile?.avatar_url ?? undefined} alt="" />
            <AvatarFallback className="hub-avatar hub-side-face">{initialsOf(name)}</AvatarFallback>
          </Avatar>
          <span className="hub-side-words hub-side-who">
            <strong>{name}</strong>
            <span><i className="hub-status-dot" data-active={userProfile?.member_status === MEMBER_STATUS.ACTIVE} />{line}</span>
          </span>
        </Link>
        <form action={logout}>
          <SubmitButton className="hub-logout hub-side-out" aria-label="Sign out" title="Sign out"><LogOut size={18} strokeWidth={1.7} /></SubmitButton>
        </form>
      </SidebarFooter>
    </Sidebar>
  );
}
