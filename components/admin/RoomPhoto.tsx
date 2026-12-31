"use client";

import { useState } from "react";
import Image from "next/image";
import { DEFAULT_ROOM_IMAGE } from "@/lib/constants";

/** The hosts next.config.ts lets next/image shrink. It refuses anything else outright, taking the page with it. */
export const canShrink = (src: string) => /^https:\/\/(images\.unsplash\.com\/|[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/room-images\/)/.test(src);

/**
 * A room's photo, filling whatever holds it. Uploads run to 5MB, so the page is
 * sent one the size it's shown at; if shrinking it fails, the photo as uploaded.
 */
export function RoomPhoto({ src, sizes, alt = "" }: { src: string | null; sizes: string; alt?: string }) {
  const url = src || DEFAULT_ROOM_IMAGE;
  const [failed, setFailed] = useState<string | null>(null);
  return <Image src={url} alt={alt} fill sizes={sizes} unoptimized={!canShrink(url) || failed === url} onError={() => setFailed(url)} className="object-cover" />;
}
