import { describe, expect, it } from "vitest";
import { googleButton, googleLocalPost, slotLabel } from "../../supabase/functions/_shared/social-slots";
import * as mirror from "@/lib/socialSlots";

describe("Google Business Profile post", () => {
  it("sends the saved button with a Tidy founding link only", () => {
    expect(googleButton("alt: x\ncta: BOOK https://jointidy.co/founding?src=gbp-pm")).toEqual({ actionType: "BOOK", url: "https://jointidy.co/founding?src=gbp-pm" });
    expect(googleButton("cta: LEARN_MORE https://evil.example/x")).toEqual({ actionType: "LEARN_MORE", url: "https://jointidy.co/founding?src=gbp" });
    expect(googleButton("cta: CALL")).toEqual({ actionType: "CALL" });
    expect(googleButton(null).actionType).toBe("LEARN_MORE");
  });
  it("builds one photo update and refuses a post without its photo", () => {
    const body = googleLocalPost("Reserva tu lugar de fundador — sin tarjeta: toca el botón de abajo.", "https://jointidy.co/__l5e/assets-v1/a/b.jpg", "cta: LEARN_MORE https://jointidy.co/founding?src=gbp-am");
    expect(body).toMatchObject({ languageCode: "es", topicType: "STANDARD", media: [{ mediaFormat: "PHOTO", sourceUrl: "https://jointidy.co/__l5e/assets-v1/a/b.jpg" }] });
    expect(() => googleLocalPost("Text", null, null)).toThrow();
  });
  it("labels a slot in Miami time", () => {
    expect(slotLabel("google_business", "2026-12-15T17:05:00Z")).toBe("Google Business Profile, Dec 15, 12:05 PM ET");
    expect(mirror.slotLabel).toBe(slotLabel);
  });
});
