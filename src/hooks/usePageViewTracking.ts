import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { applyInternalParam, isInternalDevice, showInternalNotice } from "@/lib/internalDevice";

declare global {
  interface Window {
    dataLayer: Record<string, unknown>[];
  }
}

/**
 * Fires a single GTM `page_view` event on initial load and on every
 * React Router route change. Mounted once at the top of the app so GA4
 * and Google Ads see every SPA navigation, not just the homepage.
 */
export function usePageViewTracking() {
  const location = useLocation();

  useEffect(() => {
    if (typeof window === "undefined") return;
    // ?tidy_internal=1 marks this device as the owner's; =0 clears it.
    const marked = applyInternalParam(location.search);
    if (marked) showInternalNotice(marked === "on" ? undefined : "This device is no longer marked internal");
    if (isInternalDevice()) return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: "page_view",
      page_path: location.pathname + location.search,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [location.pathname, location.search]);
}
