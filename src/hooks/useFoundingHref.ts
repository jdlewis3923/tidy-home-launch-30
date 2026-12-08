import { useLocation } from "react-router-dom";
import { foundingCtaHref } from "@/lib/landing";

/** The /founding link for the current page, tagged with that page's src. */
export function useFoundingHref(): string {
  const { pathname, search } = useLocation();
  return foundingCtaHref(pathname, search);
}
