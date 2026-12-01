import { describe, expect, it } from "vitest";
import { offPageTarget } from "@/lib/pageVisibility";

// A switched-off homepage must send visitors to the founding offer; every other
// off page keeps the coming-soon screen.
describe("off-page routing for non-admins", () => {
  it("sends the switched-off homepage to /founding", () => {
    expect(offPageTarget("/")).toBe("/founding");
    expect(offPageTarget("")).toBe("/founding");
  });

  it("keeps coming-soon on every other off page", () => {
    expect(offPageTarget("/house-cleaning")).toBe("coming-soon");
    expect(offPageTarget("/lawn-care")).toBe("coming-soon");
    expect(offPageTarget("/car-detailing")).toBe("coming-soon");
    expect(offPageTarget("/bundle")).toBe("coming-soon");
    expect(offPageTarget("/terms")).toBe("coming-soon");
  });

  it("never redirects /founding to itself (no loop)", () => {
    expect(offPageTarget("/founding")).toBe("coming-soon");
    expect(offPageTarget("/founding/")).toBe("coming-soon");
  });
});
