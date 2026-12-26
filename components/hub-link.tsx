"use client";

import NextLink, { useLinkStatus } from "next/link";
import { useEffect, useImperativeHandle, useRef, type ComponentProps, type RefObject } from "react";

/**
 * next/link, marked `data-pending` from the click until the next page is ready.
 * The look lives in app/(dashboard)/click-feedback.css. It's an attribute rather
 * than an extra element so a link's own layout never moves.
 */
export default function HubLink({ ref, children, ...props }: ComponentProps<typeof NextLink>) {
  const anchor = useRef<HTMLAnchorElement>(null);
  useImperativeHandle(ref, () => anchor.current!, []);
  return (
    <NextLink {...props} ref={anchor}>
      {children}
      <MarkPending anchor={anchor} />
    </NextLink>
  );
}

/** useLinkStatus only answers from inside the link it's about. */
function MarkPending({ anchor }: { anchor: RefObject<HTMLAnchorElement | null> }) {
  const { pending } = useLinkStatus();
  useEffect(() => {
    anchor.current?.toggleAttribute("data-pending", pending);
  }, [anchor, pending]);
  return null;
}
