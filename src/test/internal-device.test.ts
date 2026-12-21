import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyInternalParam, isInternalDevice, setInternalDevice } from "@/lib/internalDevice";
import { pushEvent } from "@/lib/tracking";
import { metaReady, metaTrack, resetMetaForTest } from "@/lib/metaPixel";
import { setTrackerContext, track } from "@/lib/foundingTracker";

// Owner rule (Dec 21): the owner's own devices never count as visitors, funnel steps or pixel events.
describe("internal device flag", () => {
  beforeEach(() => { setInternalDevice(false); window.dataLayer = []; resetMetaForTest(); });

  it("?tidy_internal=1 marks the device in storage and a cookie; =0 removes both", () => {
    expect(isInternalDevice()).toBe(false);
    expect(applyInternalParam("?src=x&tidy_internal=1")).toBe("on");
    expect(localStorage.getItem("tidy_internal")).toBe("1");
    expect(document.cookie).toContain("tidy_internal=1");
    expect(isInternalDevice()).toBe(true);
    expect(applyInternalParam("?tidy_internal=0")).toBe("off");
    expect(isInternalDevice()).toBe(false);
    expect(applyInternalParam("?src=x")).toBeNull();
  });

  it("the cookie alone keeps the device marked after storage is cleared", () => {
    setInternalDevice(true);
    localStorage.clear();
    expect(isInternalDevice()).toBe(true);
    expect(localStorage.getItem("tidy_internal")).toBe("1");
  });

  it("a marked device sends nothing to Google, Meta or the founding funnel", () => {
    const fbq = vi.fn(); const fetchSpy = vi.fn(() => Promise.resolve(new Response())); 
    window.fbq = fbq as unknown as typeof window.fbq; vi.stubGlobal("fetch", fetchSpy);
    setTrackerContext({ session: "s", src: null, zip: null, lang: "en", step: "zip" });
    setInternalDevice(true);
    pushEvent("generate_lead"); metaTrack("Lead", {}, "res-1"); metaReady(); track("page_leave");
    expect(window.dataLayer).toHaveLength(0);
    expect(fbq).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    setInternalDevice(false);
    pushEvent("generate_lead");
    expect(window.dataLayer).toHaveLength(1);
    vi.unstubAllGlobals();
  });
});
