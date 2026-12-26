import { Fragment } from "react";
import { splitPhones } from "@/lib/admin-compliance";

/** What a member wrote, with any phone number in it turned into a link, so calling is one tap. */
export function CallableText({ text }: { text: string }) {
  return splitPhones(text).map((part, i) => (part.tel ? <a key={i} href={`tel:${part.tel}`}>{part.text}</a> : <Fragment key={i}>{part.text}</Fragment>));
}
