import { describe, it, expect } from "vitest";
import { openOrFounding } from "@/lib/pageVisibility";

describe("openOrFounding", () => {
  it("sends an off page to /founding with the same query", () => {
    expect(openOrFounding("/signup?src=hanger-ref&lang=es", () => false)).toBe("/founding?src=hanger-ref&lang=es");
  });
  it("keeps an open page unchanged", () => {
    expect(openOrFounding("/signup?src=x", () => true)).toBe("/signup?src=x");
  });
  it("off page without a query goes to bare /founding", () => {
    expect(openOrFounding("/signup", () => false)).toBe("/founding");
  });
});

import { memberPathOpen } from "@/lib/pageVisibility";
describe("memberPathOpen", () => {
  it("opens dashboard and payment return pages to signed-in users", () => {
    for (const p of ["/dashboard", "/dashboard/plan", "/checkout/success", "/welcome"]) expect(memberPathOpen(p, true)).toBe(true);
  });
  it("never opens them to signed-out visitors", () => {
    expect(memberPathOpen("/dashboard", false)).toBe(false);
  });
  it("does not open other pages", () => {
    expect(memberPathOpen("/house-cleaning", true)).toBe(false);
  });
});
