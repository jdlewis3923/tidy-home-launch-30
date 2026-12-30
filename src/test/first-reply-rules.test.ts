import { describe, it, expect } from "vitest";
import { alreadyReplied, forThread, latestText, lsaHold, lsaPhone, metaFirstTurn, metaSkipReason, withSizeRanges, zipIn, type LeadRow } from "../../supabase/functions/_shared/first-reply-rules";

const lead: LeadRow = { id: "1", first_name: "Ana", last_name: "Ruiz", phone: "+13055550101", zip: "33183", source: "meta_lead_form", lang: "es", sms_consent: false, details: { contact_choice: "text", services_answer: "Limpieza de casa" } };
const clear = { smsStopped: false, alreadyMessaged: false, textedRecently: false };

describe("Meta first text permission", () => {
  it("texts a lead who chose text or gave consent", () => {
    expect(metaSkipReason(lead, clear)).toBeNull();
    expect(metaSkipReason({ ...lead, details: { contact_choice: "online", text_consent: true } }, clear)).toBeNull();
  });
  it("never texts without permission", () => {
    expect(metaSkipReason({ ...lead, details: { contact_choice: "online", text_consent: false } }, clear)).toBe("no_text_permission");
    expect(metaSkipReason({ ...lead, details: {} }, clear)).toBe("no_text_permission");
  });
  it("skips test, opted-out, bad-number and already-contacted leads", () => {
    expect(metaSkipReason({ ...lead, first_name: "TEST" }, clear)).toBe("is_test");
    expect(metaSkipReason(lead, { ...clear, smsStopped: true })).toBe("opted_out");
    expect(metaSkipReason({ ...lead, phone: "+1305" }, clear)).toBe("no_valid_phone");
    expect(metaSkipReason(lead, { ...clear, alreadyMessaged: true })).toBe("already_contacted");
    expect(metaSkipReason(lead, { ...clear, textedRecently: true })).toBe("texted_last_30_min");
  });
  it("offers the size ranges once when the size is unknown", () => {
    const out = withSizeRanges("¿Qué tamaño tiene tu casa? — Tidy Customer Care", true);
    expect(out).toMatch(/1,400-2,200, 2,200-3,200, 3,200-4,800/);
    expect(withSizeRanges(out, true)).toBe(out);
  });
  it("opens with the lead's own answers", () => {
    expect(metaFirstTurn(lead)).toMatch(/Ana.*Limpieza de casa.*33183/);
  });
});

describe("LSA messages", () => {
  it("keys the lead by the number in the sender address", () => {
    expect(lsaPhone("Maria <4998599334-abc12@example.com>")).toBe("lsa:4998599334");
    expect(lsaPhone("noreply@example.com")).toBeNull();
  });
  it("reads only the newest message and its ZIP", () => {
    expect(latestText("How much?\n\nOn Mon, Tidy wrote:\n> old")).toBe("How much?");
    expect(zipIn("ID 12345\nZIP code: 33186")).toBe("33186");
  });
  it("does not answer twice", () => {
    expect(alreadyReplied("2026-12-29T15:00:00Z", ["2026-12-29T15:01:00Z"])).toBe(true);
    expect(alreadyReplied("2026-12-29T15:00:00Z", ["2026-12-29T14:00:00Z", null])).toBe(false);
  });
  it("holds everything but sales questions", () => {
    expect(lsaHold("sales", "quoted", false)).toBeNull();
    for (const k of ["complaint", "person_request", "exception_request", "other_service", "unread"]) expect(lsaHold(k, null, false)).toBe(k);
    expect(lsaHold("sales", "booked", false)).toBe("booked");
    expect(lsaHold("sales", null, true)).toBe("opted_out");
  });
  it("never promises a text in a Google thread", () => {
    expect(forThread("Reply YES and we'll text you your full plan. We follow up right here by text.")).not.toMatch(/\btext\b/);
  });
});
