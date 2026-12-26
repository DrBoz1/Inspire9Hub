import { ALL_AMENITIES, DEFAULT_ROOM_IMAGE, type AmenityKey } from "@/lib/constants";
import { getPriceDropInfo } from "@/lib/pricing";
import { isOpen } from "@/lib/spaces";

export type AdminRoom = {
  id: string;
  name: string;
  location: string | null;
  capacity: number;
  price_per_hour: number;
  regular_price_per_hour: number | null;
  image_url: string | null;
  amenities: string[];
  show_rating: boolean;
  active: boolean;
  bookable: boolean;
};

export type RawRoom = {
  id: string;
  name?: string | null;
  location?: string | null;
  capacity?: number | string | null;
  price_per_hour?: number | string | null;
  regular_price_per_hour?: number | string | null;
  image_url?: string | null;
  amenities?: string[] | null;
  show_rating?: boolean | null;
  active?: boolean | null;
  bookable?: boolean | null;
};

const num = (value: number | string | null | undefined) => {
  const n = value === null || value === undefined || value === "" ? NaN : Number(value);
  return Number.isFinite(n) ? n : null;
};

export function toAdminRoom(row: RawRoom): AdminRoom {
  return {
    id: row.id,
    name: row.name?.trim() || "Untitled space",
    location: row.location?.trim() || null,
    capacity: num(row.capacity) ?? 0,
    price_per_hour: num(row.price_per_hour) ?? 0,
    regular_price_per_hour: num(row.regular_price_per_hour),
    image_url: row.image_url?.trim() || null,
    amenities: row.amenities ?? [],
    show_rating: row.show_rating !== false,
    active: row.active !== false,
    bookable: row.bookable !== false,
  };
}

/** Smallest first. Removed spaces always sink to the bottom. */
export const sortRooms = (rooms: readonly AdminRoom[]) =>
  [...rooms].sort((a, b) => Number(!a.active) - Number(!b.active) || a.capacity - b.capacity || a.name.localeCompare(b.name));

/** No photo of its own, so members see the stand-in. */
export const hasStockPhoto = (room: Pick<AdminRoom, "image_url">) => !room.image_url || room.image_url === DEFAULT_ROOM_IMAGE;

/** How each amenity reads in the middle of a sentence. */
const IN_WORDS: Record<AmenityKey, string> = {
  whiteboard: "a whiteboard",
  tv: "a TV",
  projector: "a projector",
  ac: "air conditioning",
  wifi: "WiFi",
  video_conf: "video conferencing",
  conf_phone: "a conference phone",
  catering: "catering",
  power: "power and data",
  monitor: "a monitor",
  daylight: "natural light",
  quiet: "acoustic treatment",
  standing: "standing height",
  accessible: "step-free access",
};
const and = new Intl.ListFormat("en-AU", { type: "conjunction" });

/** "a TV, video conferencing and a conference phone", in the catalogue's order. */
export const amenityWords = (keys: readonly string[]) => and.format(cleanAmenities([...keys]).map((key) => IN_WORDS[key]));

/** What every room has, so the list can say it once. Means nothing for a single room. */
export const sharedAmenities = (rooms: readonly Pick<AdminRoom, "amenities">[]): AmenityKey[] =>
  rooms.length > 1 ? ALL_AMENITIES.map((a) => a.key).filter((key) => rooms.every((r) => r.amenities.includes(key))) : [];

/** "5 rooms taking bookings, from $25 to $80 an hour." */
export function roomsLine(rooms: readonly AdminRoom[]): string {
  const open = rooms.filter(isOpen);
  if (!open.length) return "No rooms are taking bookings.";
  const prices = open.map((r) => r.price_per_hour);
  const [low, high] = [Math.min(...prices), Math.max(...prices)].map(formatPrice);
  return `${open.length} room${open.length === 1 ? "" : "s"} taking bookings, ${low === high ? `${low} an hour` : `from ${low} to ${high} an hour`}.`;
}

/** Only known amenity keys, once each, in the catalogue's order. */
export function cleanAmenities(keys: unknown[]): AmenityKey[] {
  const wanted = new Set(keys.map(String));
  return ALL_AMENITIES.filter((a) => wanted.has(a.key)).map((a) => a.key);
}

export const PRICE_MIN = 1;
export const PRICE_MAX = 1000;

export function parsePrice(raw: unknown): { value: number } | { error: string } {
  const text = String(raw ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { error: "Enter a price like 12 or 12.50." };
  const value = Number(text);
  if (value < PRICE_MIN || value > PRICE_MAX) return { error: `The price must be between $${PRICE_MIN} and $${PRICE_MAX} an hour.` };
  return { value };
}

/**
 * What a room normally costs: the regular price while it's on offer, otherwise
 * what it costs now. A regular price at or below today's is left over from an
 * older price, and a drop measured from it would never show.
 */
export const normalPrice = (room: Pick<AdminRoom, "price_per_hour" | "regular_price_per_hour">) =>
  getPriceDropInfo(room.price_per_hour, room.regular_price_per_hour)?.regularPrice ?? room.price_per_hour;

/** What members will see once this price is saved. */
export function pricePreview(price: number, room: Pick<AdminRoom, "price_per_hour" | "regular_price_per_hour">, setAsRegular: boolean) {
  const regular = setAsRegular ? price : room.regular_price_per_hour ?? room.price_per_hour;
  return { regular, drop: getPriceDropInfo(price, regular) };
}

export const formatPrice = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

export const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function checkImage(file: { type: string; size: number }) {
  if (!IMAGE_TYPES[file.type]) return "The photo must be a PNG, JPEG, WEBP or GIF.";
  if (file.size > MAX_IMAGE_BYTES) return "The photo must be smaller than 5MB.";
  return null;
}

/**
 * Whether the file really is the image it says it is. The type comes from the
 * browser and can say anything; the first few bytes of a PNG, JPEG, GIF or WEBP
 * can't. The photo is stored in a public bucket, so it should be an image.
 */
export function looksLikeImage(bytes: Uint8Array, type: string): boolean {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  const text = (at: number, s: string) => [...s].every((c, i) => bytes[at + i] === c.charCodeAt(0));
  if (type === "image/png") return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (type === "image/jpeg") return starts(0xff, 0xd8, 0xff);
  if (type === "image/gif") return text(0, "GIF87a") || text(0, "GIF89a");
  if (type === "image/webp") return text(0, "RIFF") && text(8, "WEBP");
  return false;
}
