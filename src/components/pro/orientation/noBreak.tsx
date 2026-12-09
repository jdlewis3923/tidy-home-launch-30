import type { ReactNode } from "react";

const PHONE = /(\(\d{3}\)\s?\d{3}[-.\s]\d{4}|\b\d{3}[-.]\d{3}[-.]\d{4}\b)/;
/** Wraps every phone number in a no-wrap span so it never splits across lines, on screen or in the PDF. */
export const nb = (text: unknown): ReactNode => typeof text !== "string" || !PHONE.test(text)
  ? (text as ReactNode)
  : text.split(PHONE).map((part, i) => i % 2 ? <span className="orientation-nowrap" key={i}>{part}</span> : part);
