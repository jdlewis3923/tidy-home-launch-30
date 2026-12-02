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
