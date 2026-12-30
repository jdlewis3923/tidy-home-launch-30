// Reads the facts a price depends on from a conversation (no prices, no math), then the quote engine prices them.
import { vendorFetch } from "./http.ts";
import { quote, type QuoteFacts, type Quote } from "./quote-engine.ts";

const PROMPT = `Extract ONLY the facts a home-service price depends on from this conversation. Do not calculate or guess prices.
Return JSON: {"zip": "5-digit service ZIP or null", "services": ["cleaning"|"lawn"|"car"], "home_sqft": number|null, "bedrooms": number|null, "bathrooms": number|null (half baths as .5),
"cleaning_cadence": "monthly"|"biweekly"|"weekly"|null, "lawn_sqft": number|null (grass only), "lawn_size": 1|2|3|null (only if they picked small/standard/large),
"lawn_cadence": "monthly"|"biweekly"|"weekly"|null, "vehicle": "sedan"|"coupe"|"suv"|"crossover"|"truck"|"suv3row"|"van"|null}
home_sqft only from square feet the customer gave; if they picked a range use its top number ("under 1,400" = 1400, "1,400-2,200" = 2200). NEVER turn bedrooms into square feet.
Use the customer's own statements (and context Tidy already has). "Every 2 weeks"/"cada 2 semanas" = biweekly; "once a month" = monthly. null when not stated.`;

export async function extractFacts(apiKey: string, conversation: string): Promise<QuoteFacts | null> {
  try {
    const r = await vendorFetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "google/gemini-3.1-flash-lite", response_format: { type: "json_object" }, messages: [{ role: "system", content: PROMPT }, { role: "user", content: conversation.slice(-12000) }] }),
    });
    if (!r.ok) return null;
    const raw = (await r.json())?.choices?.[0]?.message?.content ?? "";
    const m = String(raw).match(/\{[\s\S]*\}/);
    if (!m) return null;
    const o = JSON.parse(m[0]);
    const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
    const cad = (v: unknown) => (["monthly", "biweekly", "weekly"].includes(String(v)) ? (String(v) as QuoteFacts["cleaning_cadence"]) : null);
    return {
      zip: typeof o.zip === "string" && /^\d{5}$/.test(o.zip) ? o.zip : null,
      services: Array.isArray(o.services) ? o.services.filter((s: string) => ["cleaning", "lawn", "car"].includes(s)) : [],
      home_sqft: num(o.home_sqft), bedrooms: num(o.bedrooms), bathrooms: num(o.bathrooms),
      cleaning_cadence: cad(o.cleaning_cadence), lawn_sqft: num(o.lawn_sqft),
      lawn_size: [1, 2, 3].includes(Number(o.lawn_size)) ? (Number(o.lawn_size) as 1 | 2 | 3) : null,
      lawn_cadence: cad(o.lawn_cadence),
      vehicle: ["sedan", "coupe", "suv", "crossover", "truck", "suv3row", "van"].includes(o.vehicle) ? o.vehicle : null,
      founding_eligible: Date.now() < Date.parse("2027-01-11T05:00:00Z"),
    };
  } catch {
    return null;
  }
}

export async function quoteConversation(apiKey: string, conversation: string): Promise<{ facts: QuoteFacts | null; quote: Quote | null }> {
  const facts = await extractFacts(apiKey, conversation);
  return { facts, quote: facts ? quote(facts) : null };
}
