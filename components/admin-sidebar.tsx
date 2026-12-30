"use client";

import Image from "next/image";
import Link from "@/components/hub-link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  CalendarDays,
  ChartLine,
  ClipboardCheck,
  CreditCard,
  DoorOpen,
  Inbox,
  LayoutDashboard,
  LogOut,
  Megaphone,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/app/(auth)/actions";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "./ui/sidebar";
import { SubmitButton } from "./form-pending";
import { useCloseMenu } from "./use-close-menu";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { adminNav, adminRoleLabel, isActiveAdminPath, type AdminIcon } from "@/lib/admin-nav";
import { initialsOf } from "@/lib/member-forms";

const ICONS: Record<AdminIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  insights: ChartLine,
  compliance: ClipboardCheck,
  bookings: CalendarDays,
  spaces: DoorOpen,
  members: Users,
  leads: Inbox,
  memberships: CreditCard,
  announcements: Megaphone,
  staff: ShieldCheck,
};

type Props = { role: string | null; name: string | null; email: string | null; pendingApprovals: number; newLeads: number };

/** Collapsing only hides the words: every icon keeps its place. */
export function AdminSidebar({ role, name, email, pendingApprovals, newLeads }: Props) {
  const pathname = usePathname();
  const { state, isMobile } = useSidebar();
  const collapsed = !isMobile && state === "collapsed";
  const closeMenu = useCloseMenu();
  const displayName = name?.trim() || email || "Admin";
  const roleName = adminRoleLabel(role);
  const waiting = { approvals: { count: pendingApprovals, word: "waiting" }, leads: { count: newLeads, word: "new" } };

  return (
    <Sidebar variant="floating" collapsible="icon" className="hub-sidebar admin-sidebar">
      <SidebarHeader className="admin-side-head">
        <Link href="/admin" onClick={closeMenu} aria-label="Inspire9 admin home" className="hub-brand admin-side-brand">
          <span className="admin-side-logo"><Image src="/images/inspire9Logo.png" alt="" width={261} height={138} priority /></span>
          <span className="hub-brand-caption admin-side-caption">Admin portal</span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="hub-sidebar-content admin-side-nav">
        {adminNav(role === "super_admin").map((group) => (
          <div key={group.label} role="group" aria-label={group.label} className="admin-side-group">
            <p className="admin-side-label" aria-hidden><span className="admin-side-words">{group.label}</span></p>
            <SidebarMenu className="admin-side-list">
              {group.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active = isActiveAdminPath(pathname, item.href);
                const { count, word } = item.badge ? waiting[item.badge] : { count: 0, word: "" };
                const label = count > 0 ? `${item.label}, ${count} ${word}` : item.label;
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild tooltip={label} isActive={active} className="hub-nav-link admin-side-link">
                      <Link href={item.href} onClick={closeMenu} aria-current={active ? "page" : undefined} aria-label={label}>
                        <Icon size={18} strokeWidth={1.7} aria-hidden />
                        <span className="admin-side-words admin-side-name">{item.label}</span>
                        {count > 0 && (
                          <span className="admin-nav-count admin-side-count">
                            {collapsed && count > 9 ? "9+" : count > 99 ? "99+" : count}
                          </span>
                        )}
                        {!collapsed && active && count === 0 && <span className="hub-nav-dot" aria-hidden />}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </div>
        ))}

        {!collapsed && pendingApprovals > 0 && (
          <Link href="/admin/approvals" onClick={closeMenu} className="hub-location-card admin-side-card">
            <strong>{pendingApprovals > 99 ? "99+" : pendingApprovals}</strong>
            <span><b>Needs review</b>{pendingApprovals === 1 ? "Induction waiting" : "Inductions waiting"}</span>
            <ArrowUpRight size={17} aria-hidden />
          </Link>
        )}
      </SidebarContent>

      <SidebarFooter className="admin-side-foot">
        <div className="admin-side-me" title={collapsed ? `${displayName}, ${roleName}` : undefined}>
          <Avatar className="h-9 w-9 rounded-full">
            <AvatarFallback className="hub-avatar admin-side-face">{initialsOf(name?.trim() || email?.split("@")[0] || "Admin")}</AvatarFallback>
          </Avatar>
          <span className="admin-side-words admin-side-who">
            <strong>{displayName}</strong>
            <span><i className="hub-status-dot" data-active="true" />{roleName}</span>
          </span>
        </div>
        <form action={logout}>
          <SubmitButton className="hub-logout admin-side-out" aria-label="Sign out" title="Sign out"><LogOut size={18} strokeWidth={1.7} /></SubmitButton>
        </form>
      </SidebarFooter>
    </Sidebar>
  );
}
