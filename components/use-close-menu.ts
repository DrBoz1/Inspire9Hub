"use client";

import { useEffect, type MouseEvent } from "react";
import { usePathname } from "next/navigation";
import { useSidebar } from "./ui/sidebar";

/**
 * On a phone the menu stays open until the page you picked is ready, so the tap
 * has somewhere to show. Give the returned handler to each menu link: picking
 * the page you're already on closes the menu straight away.
 */
export function useCloseMenu() {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.currentTarget.pathname === pathname) setOpenMobile(false);
  };
}
