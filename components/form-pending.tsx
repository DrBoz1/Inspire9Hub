"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";

/** Goes inside a search form: marks it while its results load, the way HubLink marks a link. */
export function FormPending() {
  const { pending } = useFormStatus();
  return <span hidden data-pending={pending || undefined} />;
}

/** A submit button that shows its form is on the way. */
export function SubmitButton(props: ComponentProps<"button">) {
  const { pending } = useFormStatus();
  return <button {...props} type="submit" data-pending={pending || undefined} />;
}
