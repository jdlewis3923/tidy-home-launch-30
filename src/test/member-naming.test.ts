import { describe, expect, it } from "vitest";
import { memberNaming } from "../../supabase/functions/_shared/member-naming";

const page = (body: string, lang = "en") => `<html lang="${lang}"><head><title>Your Pro</title><style>.a{}</style></head><body>${body}</body></html>`;

describe("Tidy Pro naming in stored member emails", () => {
  it("names the first mention only and leaves the head alone", () => {
    const out = memberNaming(page("<p>We'll confirm your Pro and day.</p><p>Your Pro arrives in uniform.</p>"));
    expect(out).toContain("<title>Your Pro</title>");
    expect(out).toContain("confirm your Tidy Pro and day");
    expect(out).toContain("<p>Your Pro arrives in uniform.</p>");
  });
  it("uses Pro de Tidy in Spanish", () => {
    expect(memberNaming(page("<p>Confirmaremos tu Pro y tu día. El mismo Pro en cada visita.</p>", "es"))).toContain("tu Pro de Tidy y tu día. El mismo Pro en cada visita.");
  });
  it("retires vetted, crew and professional, and keeps merge fields", () => {
    const out = memberNaming(page("<h2>Same Crew</h2><p>Every Tidy Pro is background-checked and vetted. {{ params.pro_name }}</p><p>A background-checked professional shows up.</p>"));
    expect(out).not.toMatch(/vetted|Crew|professional/);
    expect(out).toContain("{{ params.pro_name }}");
    expect(out).toContain("A background-checked Tidy Pro shows up.");
  });
  it("does not rename a message that already says Tidy Pro, or a Pro Partner", () => {
    const a = page("<p>Meet your Tidy Pro.</p><p>Your Pro is ready.</p>");
    expect(memberNaming(a)).toBe(a);
    expect(memberNaming(page("<p>You're a Pro Partner.</p>"))).toContain("a Pro Partner");
  });
});
