import { describe, expect, it } from "vitest";
import { quote, askForNeeds, unverifiedAmounts, type QuoteFacts } from "../../supabase/functions/_shared/quote-engine";
import { bookOptions, CHAT_SMS_CONSENT, linkMonthly, outOfAreaReply, outOfAreaZip, quoteReleaseAt, quoteText, withNextStep } from "../../supabase/functions/_shared/chat-next-step";
import { callbackTier, metaCallback, verifiedPrices } from "../../supabase/functions/_shared/callback-rules";
import { lintReply } from "../../supabase/functions/_shared/reply-lint";
import { CHAT_SMS_CONSENT as SITE_CONSENT } from "@/lib/chatNextStep";
import { parseFoundingLink } from "@/lib/foundingLink";
import { cleaningSizeFromRange, CLEANING_MONTHLY } from "@/lib/pricing-canon";

const home = (o: Partial<QuoteFacts>): QuoteFacts => ({ zip: "33183", services: ["cleaning"], ...o });

describe("cleaning size rules (owner, Dec 30 2026)", () => {
  it("sizes by square feet at both sides of every limit", () => {
    const at = (sqft: number) => quote(home({ home_sqft: sqft, bathrooms: 1 })).lines[0]?.size_name;
    expect([1400, 1401, 2200, 2201, 3200, 3201, 4800, 4801, 7000].map(at)).toEqual(["Size 1", "Size 2", "Size 2", "Size 3", "Size 3", "Estate", "Estate", "Estate Plus", "Estate Plus"]);
  });
  it("bedrooms alone never give a size: asks square feet and bathrooms", () => {
    const q = quote(home({ bedrooms: 3, cleaning_cadence: "monthly" }));
    expect(q.lines).toEqual([]);
    expect(q.needs).toEqual(["approximate home size in sq ft", "number of bathrooms"]);
    expect(unverifiedAmounts("Your 3-bedroom is $189/month", q)).toEqual([189]);
    expect(unverifiedAmounts("Cleaning starts at $139/month", q)).toEqual([]);
    expect(askForNeeds(q.needs, "en")).toMatch(/size of your home in sq ft and how many bathrooms/);
    expect(askForNeeds(q.needs, "es")).toMatch(/pies cuadrados.* y cuántos baños/);
  });
  it("too many bathrooms moves up one size: 3,000 sq ft with 4 baths is Estate, 3.5 stays Size 3", () => {
    expect(quote(home({ home_sqft: 3000, bathrooms: 4 })).lines[0].size_name).toBe("Estate");
    expect(quote(home({ home_sqft: 3000, bathrooms: 3.5 })).lines[0].size_name).toBe("Size 3");
  });
  it("$348 every 2 weeks is about $161 a visit, never $174; weekly uses 52 visits", () => {
    const q = quote(home({ home_sqft: 1800, bathrooms: 2 }));
    expect(q.lines[0].options.map((o) => [o.monthly, o.per_visit_approx])).toEqual([[189, 189], [348, 161], [620, 143]]);
    expect(unverifiedAmounts("about $174 per visit", q)).toEqual([174]);
  });
});

describe("booking links open the quoted plan at the quoted price", () => {
  it("matches what /founding computes, including homes moved up by bathrooms", () => {
    for (const [sqft, baths] of [[1300, 2], [1300, 3], [1800, 1.5], [2500, 4], [2500, 4.5], [3000, 4], [4000, 5.5]]) {
      const f = home({ home_sqft: sqft, bathrooms: baths, cleaning_cadence: "biweekly" }), q = quote(f);
      const [o] = bookOptions(q, f, false);
      const link = parseFoundingLink(new URL(o.url).searchParams, ["33183"])!;
      expect(CLEANING_MONTHLY[cleaningSizeFromRange(link.cleaningRange!, Number(link.baths)) as 1][link.cadence.cleaning!]).toBe(q.monthly_total);
      expect(o.monthly).toBe(q.monthly_total);
    }
  });
  it("offers each frequency when none was chosen, and no price when the size is not confirmed", () => {
    const f = home({ services: ["lawn"], lawn_size: 1 });
    expect(bookOptions(quote(f), f, false).map((o) => o.monthly)).toEqual([45, 82, 148]);
    const open = home({ services: ["lawn"] });
    const [o] = bookOptions(quote(open), open, false);
    expect(o.monthly).toBeNull();
    expect(linkMonthly(o.url)).toBeNull();
    expect(o.url).toContain("zip=33183&svc=l");
  });
  it("offers nothing outside the area", () => {
    const f = home({ zip: "33157", home_sqft: 1800, bathrooms: 2 });
    expect(bookOptions(quote(f), f, false)).toEqual([]);
  });
});

describe("out of area comes before any question", () => {
  it("names the ZIP and offers the interest list", () => {
    const f = home({ zip: "33157", services: [] });
    expect(outOfAreaZip(quote(f), f, "33157")).toBe("33157");
    expect(outOfAreaZip(null, null, "33157")).toBe("33157");
    expect(outOfAreaZip(quote(home({})), home({}), "33183")).toBeNull();
    for (const es of [false, true]) { expect(outOfAreaReply("33157", es)).toContain("33157"); expect(lintReply(outOfAreaReply("33157", es), "web")).toEqual([]); }
  });
});

describe("the quote text", () => {
  it("carries the engine price, the link and STOP in both languages, within the text limit", () => {
    const f = home({ services: ["cleaning", "lawn"], home_sqft: 1800, bathrooms: 2, cleaning_cadence: "biweekly", lawn_size: 1, lawn_cadence: "biweekly" }), q = quote(f);
    for (const es of [false, true]) {
      const t = quoteText(q, f, es, true);
      expect(t).toContain("$430"); expect(t).toContain("$380"); expect(t).toContain("STOP"); expect(t).toContain("https://jointidy.co/founding?zip=33183");
      expect(lintReply(t, "sms")).toEqual([]);
    }
    expect(quoteText(q, f, false, false)).not.toContain("$50");
  });
  it("is held outside texting hours and never goes out before 9 AM ET", () => {
    const et = (d: Date) => d.toLocaleString("sv-SE", { timeZone: "America/New_York" }).slice(0, 16);
    expect(et(quoteReleaseAt(new Date("2026-12-31T01:30:00Z")))).toBe("2026-12-31 09:00"); // 8:30 PM Wed
    expect(et(quoteReleaseAt(new Date("2026-12-31T13:20:00Z")))).toBe("2026-12-31 09:00"); // 8:20 AM Thu
    expect(et(quoteReleaseAt(new Date("2026-12-31T16:00:00Z")))).toBe("2026-12-31 11:00");
    expect(et(quoteReleaseAt(new Date("2027-01-03T16:00:00Z")))).toBe("2027-01-04 09:00"); // Sunday
  });
  it("records the wording the visitor saw", () => expect(SITE_CONSENT).toEqual(CHAT_SMS_CONSENT));
  it("replaces the text-message close with one next step", () => {
    const r = withNextStep("Your plan is $45/month. Would you like Tidy to start your membership? Reply YES and we'll text you your full plan to review before anything is set up. Nothing is charged today.\n— Tidy Customer Care", false);
    expect(r).not.toMatch(/Reply YES/);
    expect(r).toMatch(/^Your plan is \$45\/month\.\n\nWhat works for you\?/);
    expect(r.match(/Tidy Customer Care$/g)).toHaveLength(1);
  });
});

describe("Spanish callbacks to the owner", () => {
  const lead = (d: Record<string, unknown>, lang = "es") => ({ lang, sms_consent: false, details: d });
  it("alerts for phone-only and call requests, not for people who may be texted or chose online", () => {
    expect(metaCallback(lead({}))).toBe("phone_only");
    expect(metaCallback(lead({ contact_choice: "call" }))).toBe("asked_for_call");
    expect(metaCallback(lead({ contact_choice: "text", text_consent: true }))).toBeNull();
    expect(metaCallback(lead({ contact_choice: "online", text_consent: false }))).toBeNull();
    expect(metaCallback(lead({ contact_choice: "call" }, "en"))).toBeNull();
  });
  it("is urgent 9 AM to 8 PM ET only", () => {
    expect(["13:59", "14:00"].map((t) => callbackTier(new Date(`2026-12-31T${t}:00Z`)))).toEqual(["digest", "urgent"]);
    expect([0, 1].map((h) => callbackTier(new Date(`2026-12-31T0${h}:30:00Z`)))).toEqual(["urgent", "digest"]);
  });
  it("lists every frequency for the confirmed size, or the starting price and what to ask", () => {
    expect(verifiedPrices(home({ home_sqft: 3200, bathrooms: 4 }))[0]).toContain("Estate: $425 once a month, $782 every 2 weeks, $1,396 weekly");
    expect(verifiedPrices(home({ bedrooms: 3 })).join(" ")).toMatch(/size not confirmed.*\$139.*Ask: approximate home size in sq ft; number of bathrooms/);
  });
});
