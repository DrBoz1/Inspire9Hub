"use client";

import { useState } from "react";
import Image from "next/image";
import { canShrink } from "@/components/admin/RoomPhoto";
import { DEFAULT_ROOM_IMAGE } from "@/lib/constants";

const HUB = "/images/login-side.jpg";

/**
 * A space's own photo, filling whatever holds it, for the big places members see it.
 * Without one it's a photo of the hub rather than a stock office. If the small copy
 * won't load it tries the upload itself, then the hub, so there's never a broken picture.
 */
export function SpacePhoto({ src, sizes, preload }: { src: string | null; sizes: string; preload?: boolean }) {
  const [failed, setFailed] = useState<{ src: string | null; times: number }>({ src, times: 0 });
  const times = failed.src === src ? failed.times : 0;
  const own = src && src !== DEFAULT_ROOM_IMAGE ? src : null;
  // A photo that can't be shrunk starts at the upload itself.
  const step = own ? times + (canShrink(own) ? 0 : 1) : 2;
  return <Image src={own && step < 2 ? own : HUB} alt="" fill sizes={sizes} preload={preload} unoptimized={step === 1} onError={() => step < 2 && setFailed({ src, times: times + 1 })} className="object-cover" />;
}
