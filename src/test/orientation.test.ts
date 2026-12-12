import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { PHONE_DISPLAY } from "@/lib/landing";
import { ORIENTATION_APP_SCREENS, ORIENTATION_APP_SCREENSHOTS } from "@/lib/orientation-app";
import { CAR_CARE_BLOCKS, CONNECTEAM_BLOCKS, PRO_CALL_LINE, ORIENTATION_COPY, ORIENTATION_SECTIONS, carCareLive, orientationCopyForService, orientationService, stageNumber } from "@/lib/orientation";
import { orientationCopyWithScope } from "@/lib/orientation-scope";
import scopeRows from "./fixtures/service-scope-2026-12-08.json";
import { ADDON_CATALOG } from "@/lib/addon-catalog";
import { orientationSegments } from "@/lib/orientation-design";

/** The live add-on list as the admin deck receives it (40% Pro pay loaded). */
const catalog = [
  { addon_key: "deep_clean", price_cents: 14900, size_prices: { 1: 14900, 2: 17900, 3: 21900, 4: 28900, 5: 38900 }, added_minutes: { 1: 90, 2: 120, 3: 150, 4: 180, 5: 180 }, estate_bundle_only: false, pro_pay_pct: 40 },
  ...ADDON_CATALOG.map(a => ({ addon_key: a.key, price_cents: a.price * 100, size_prices: a.sizePrices ? Object.fromEntries([...a.sizePrices, a.sizePrices[3] * 1.5].map((p, i) => [i + 1, p * 100])) : {}, added_minutes: {}, estate_bundle_only: false, pro_pay_pct: 40 })),
];
import { orientationSlides } from "@/components/pro/orientation/OrientationSlide";
import { orientationVisual, orientationImage } from "@/lib/orientation-design";
import { ORIENTATION_STANDARDS } from "@/lib/orientation-standards";

describe("orientation preview preserves content and stage gates", () => {
  it("keeps exactly four sections and the specified gates", () => {
    expect(ORIENTATION_SECTIONS).toHaveLength(4);
    expect(ORIENTATION_SECTIONS.map(s => s.min)).toEqual([4, 6, 6, 7]);
    expect(stageNumber("unknown")).toBe(0);
  });
  it("only includes slides belonging to unlocked sections", () => {
    for (const [stage, count] of [["applied", 0], ["proof", 0], ["agreement", 1], ["background", 3], ["insured", 4]] as const) {
      const sections = ORIENTATION_SECTIONS.filter(s => stageNumber(stage) >= s.min);
      expect(sections).toHaveLength(count);
      expect(orientationSlides(sections).every(s => s.section.min <= stageNumber(stage))).toBe(true);
    }
  });
  it("uses the exact bilingual source blocks without changing content", () => {
    const slides = orientationSlides(ORIENTATION_SECTIONS);
    expect(slides).toHaveLength(47);
    for (const slide of slides) {
      expect(slide.block).toBe(ORIENTATION_COPY[slide.section.id][slide.index]);
      expect(slide.block.title && slide.block.esTitle).toBeTruthy();
      if (!["Cleaning scope", "Lawn scope"].includes(slide.block.title)) expect(slide.block.body && slide.block.es).toBeTruthy();
    }
    expect(slides.filter(s => s.block.pair).map(s => s.block.pair)).toEqual(["K1", "K2", "B1", "B2", "F1", "F2", "L1", "L2", "L3", "L4"]);
    const titles = slides.map(s => s.block.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const gone of ["Our standard", "Getting your insurance", "Insurance wording", "Your vest and magnets", "Your badge", "Scheduling", "Your route", "Weather and routes", "At the door", "Your photo record", "Escalation", "Communication", "When to call Tidy", "Your shift notes", "The Visit Report", "Schedule and route", "Lawn and car care pay", "Car care scope", "Car care pay"]) expect(titles).not.toContain(gone);
    for (const kept of ["Welcome to TIDY", "Insurance", "Your kit", "Your schedule", "Rain days and commitments", "The visit", "The Visit Report closes the visit", "When to call vs. message", "Member changes", "Lawn care pay"]) expect(titles).toContain(kept);
  });
  it("uses graphic layouts where pictures showed shirts: no cover, kit, badge or Pro photos", () => {
    const slides = orientationSlides(ORIENTATION_SECTIONS);
    const visuals = slides.map(s => orientationVisual(s.block, s.section.id, s.index));
    expect(new Set(visuals.map(v => v.tone)).size).toBe(4);
    expect(visuals[0].layout).toBe("opener");
    for (const layout of ["opener", "relationship", "gates", "coverage", "kit", "comparison", "timeline", "philosophy", "steps", "pay"]) {
      expect(visuals.some(v => v.layout === layout)).toBe(true);
    }
    expect(visuals.every(v => v.image === undefined)).toBe(true);
    for (const title of ["Welcome to TIDY", "Your kit", "When to call vs. message", "Cleaning scope", "Lawn scope", "The Visit Report closes the visit", "Scenario: no access", "The visit", "Independent contractor relationship"]) {
      const i = slides.findIndex(s => s.block.title === title);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(visuals[i].references).toHaveLength(0);
      expect(slides[i].block.image).toBeUndefined();
      expect(slides[i].block.pair).toBeUndefined();
    }
    // Real photos only (Dec 7 2026): comparison slides carry text standards, no generated pictures.
    for (const s of slides) if (s.block.pair) { expect(orientationImage(`${s.block.pair}-R`)).toBeUndefined(); expect(orientationImage(`${s.block.pair}-W`)).toBeUndefined(); }
    const pictures = visuals.flatMap(v => v.references);
    expect(pictures.every(Boolean)).toBe(true);
    expect(new Set(pictures).size).toBe(pictures.length);
    expect(pictures.join(" ")).not.toMatch(/welcome|kit|portrait|ARRIVAL|magnet|ref-0[134]|ref-09|ref-1[012]|photo-record|no-access/);
    for (let i = 1; i <= 6; i++) expect(orientationImage(`PRO-${i}`)).toBeUndefined();
  });
  it("includes bilingual acceptance and rework instructions for every comparison shown", () => {
    const pairs = orientationSlides(ORIENTATION_SECTIONS).filter(s => s.block.pair);
    expect(pairs).toHaveLength(10);
    expect(Object.keys(ORIENTATION_STANDARDS)).toHaveLength(14);
    for (const { block } of pairs) {
      if (!block.pair) throw new Error("Comparison requires a pair");
      const directions = ORIENTATION_STANDARDS[block.pair];
      for (const text of Object.values(directions)) expect(text.length).toBeGreaterThan(40);
    }
  });
});
describe("orientation policy copy", () => {
  const all = Object.values(ORIENTATION_COPY).flat().map(b => `${b.body} ${b.es}`).join(" ");
  it("uses square-foot cleaning pay and current rules", () => {
    for (const v of ["$56", "$76", "$112", "$170", "$238", "$119", "$255 / $357", "(305) 240-4465", "2121 Biscayne Blvd #1562"]) expect(all).toContain(v);
    expect(all).not.toMatch(/bedroom|dormitorio/i);
  });
  it("car care is out of the deck while paused; its Dec 3 2026 rates wait behind the flag", () => {
    expect(carCareLive).toBe(false);
    const titles = Object.values(ORIENTATION_COPY).flat().map(b => `${b.title} ${b.esTitle}`).join(" ");
    expect(titles).not.toMatch(/car care|cuidado del auto|wheels|ruedas/i);
    expect(Object.values(ORIENTATION_COPY).flat().some(b => b.service === "car" || /^C\d$/.test(b.pair ?? ""))).toBe(false);
    expect(all).not.toMatch(/car wash|full detail|lavado de auto|Cleaning and car care|Limpieza y auto/i);
    expect(CAR_CARE_BLOCKS.pay[0].body).toBe("Car wash: $22 / $26 / $34 for a sedan / SUV / truck, 3-row or van. Full detail: $100 / $115 / $160.");
    expect(CAR_CARE_BLOCKS.job.map(b => b.pair ?? b.title)).toEqual(["Car care scope", "C1", "C2", "C3", "C4"]);
    expect(JSON.stringify(CAR_CARE_BLOCKS)).not.toMatch(/\$16 \/ \$20 \/ \$26|\$78 \/ \$88 \/ \$115/);
  });
  it("carries the Dec 7 uniform, pay, policy and work-flow rules in both languages", () => {
    for (const v of ["$18 small, $26 standard, $40 large", "40% of the visit price", "still pay you the full 40%", "every Friday", "+10% on everything at 50+ visits, a 4.8+ rating and 60+ days", "$25: one per member, ever", "$50 a month for your first 3 months", "50% of the visit rate", "one paid redo per member every 60 days",
      "over your own clothes", "within 7 days of leaving Tidy, or $50 per vest", "clipped to the vest", "Car door magnets are required", "wait 15 minutes", "Same Pro every visit", "never do it",
      "100-item", "released once the visit is assigned", "10-question Visit Report", "Notes for next visit", "Issue found?", "Before and after photos are required", "member's water and power", "1099",
      "son obligatorios durante el trabajo", "$50 por chaleco", "Reporte de visita de 10 preguntas", "El mismo Pro en cada visita", "el agua y la electricidad del miembro"]) expect(all).toContain(v);
    expect(all).not.toMatch(/employee|emplead|optional|opcional/i);
  });
});

describe("Dec 8 trim: merged slides keep every fact, in both languages", () => {
  const block = (title: string) => { const b = Object.values(ORIENTATION_COPY).flat().find(x => x.title === title); if (!b) throw new Error(title); return b; };
  const has = (title: string, en: string[], es: string[]) => { for (const v of en) expect(block(title).body).toContain(v); for (const v of es) expect(block(title).es).toContain(v); };
  it("first assignment and 48-hour wording", () => {
    has("Your first assignment", ["First member visits begin Monday, January 11. Tidy confirms your exact first date in your Connecteam schedule. Car care is paused for now; Tidy will tell you before it starts.", "Confirm the service, date, arrival window"], ["Las primeras visitas de los miembros empiezan el lunes 11 de enero. Tidy confirma tu fecha exacta en tu horario de Connecteam. El cuidado del auto está en pausa por ahora; Tidy te avisará antes de que comience."]);
    has("The 48-hour standard", ["required and unpaid, and Tidy is notified"], ["sin pago, y Tidy recibe un aviso"]);
    expect(Object.values(ORIENTATION_COPY).flat().map(b => `${b.body} ${b.es}`).join(" ")).not.toMatch(/owner-alerted|alerta al dueño|soft start|main launch|arranque inicial|lanzamiento principal/);
  });
  it("Welcome, Insurance and Your kit", () => {
    has("Welcome to TIDY", ["Your reputation starts at the doorstep", "Reliable:", "Respectful:", "Thorough:"], ["Confiable:", "Respetuoso:", "Minucioso:"]);
    has("Insurance", ["$1,000,000 per occurrence and $2,000,000 aggregate", "Tidy Home Concierge LLC, 2121 Biscayne Blvd #1562, Miami, FL 33137", "NEXT Insurance, Thimble or Hiscox: about $25–60 a month", "“house cleaning” or “lawn care / landscaping”", "Ask your insurer: “", "30 and 7 days before it expires; if it expires, new visits pause", "$50 a month back for your first 3 months", "Do not begin a paid visit before coverage is approved"],
      ["NEXT Insurance, Thimble o Hiscox", "Pídele a tu aseguradora: “", "30 y 7 días antes del vencimiento", "$50 al mes durante tus primeros 3 meses", "No comiences una visita pagada"]);
    has("Your kit", ["Cleaning: 2 navy Tidy vests", "Lawn: 2 hi-vis Tidy vests", "over your own clothes", "No names on vests", "first name, last initial and TIDY Pro number", "clipped to the vest and visible at the door", "Car door magnets are required", "within 7 days of leaving Tidy, or $50 per vest"],
      ["Limpieza: 2 chalecos azul marino", "Grama: 2 chalecos de alta visibilidad", "no llevan nombres", "inicial de tu apellido", "a la vista en la puerta", "son obligatorios durante el trabajo", "$50 por chaleco"]);
  });
  it("schedule, rain, visit, report, calling Tidy and member changes", () => {
    has("Your schedule", ["8–10 AM, 11 AM–1 PM and 2–4 PM, one home per window", "Estate homes take two windows; rain doesn't change cleaning visits", "Lawn days are assigned by street", "5:45 PM the evening before; Monday's route on Saturday", "Google Maps", "booked add-ons and shift notes", "from Tidy's 100-item list", "pets, parking, surfaces and preferences", "released once the visit is assigned to you", "what was written for next time", "Changes show up automatically"], ["5:45 PM", "el sábado", "Google Maps", "lista de 100 tareas", "mascotas, estacionamiento, superficies y preferencias", "se muestran cuando la visita se te asigna", "lo que se anotó para la próxima", "Los días de grama se asignan por calle", "una casa por horario"]);
    has("Rain days and commitments", ["Friday catch-up day", "within 48 hours", "Tropical storm or hurricane warnings pause all visits until it's safe", "at least 24 hours ahead"], ["tormenta tropical o huracán pausan todas las visitas"]);
    has("The visit", ["introduce yourself, verify the address and booked service, protect floors and confirm access instructions", "complete the Visit Report before you leave"], ["preséntate, verifica la dirección y el servicio contratado, protege los pisos y confirma las instrucciones de acceso"]);
    has("The Visit Report closes the visit", ["10-question Visit Report", "before you leave", "isn't complete until the report is in", "paid on Friday", "Before and after photos are required on every visit", "“Notes for next visit”: write what the next visit needs to know", "“Issue found?”: answer Yes for damage, an access problem or out-of-scope work, with a photo", "recorded only at check-in and check-out", "no people, personal documents, house numbers, license plates or security details"], ["se pagan el viernes", "con una foto", "solo al hacer check-in y check-out", "sin personas, documentos personales, números de vivienda, placas de vehículos ni información de seguridad"]);
    has("When to call vs. message", ["Call (305) 240-4465 right away", "running more than 15 minutes late", "Message in Connecteam chat: anything that can wait a few hours", "call 911 first, then (305) 240-4465", "stop that part of the work and document it", "brief, factual and respectful"], ["Llama al (305) 240-4465 de inmediato", "llama primero al 911", "detén esa parte del trabajo"]);
    has("Member changes", ["48+ hours' notice comes off your route; that visit isn't paid", "A cancellation under 24 hours pays you 50%", "Reschedules appear in Connecteam", "Pauses of up to 60 days come off your route"], ["sale de tu ruta; esa visita no se paga", "te paga el 50%", "aparecen en Connecteam", "Las pausas de hasta 60 días salen de tu ruta"]);
    expect(block("Member changes").body).not.toMatch(/same week|7 days before or after/);
  });
  it("step slides pair each English sentence with its Spanish one", async () => {
    const { orientationSegments } = await import("@/lib/orientation-design");
    for (const s of orientationSlides(ORIENTATION_SECTIONS)) {
      if (!["steps", "pay"].includes(orientationVisual(s.block, s.section.id, s.index).layout) || !s.block.body) continue;
      expect([s.block.title, orientationSegments(s.block.es).length]).toEqual([s.block.title, orientationSegments(s.block.body).length]);
    }
  });
});

describe("a Pro sees only the slides for their service", () => {
  const titles = (service: string | null) => orientationSlides(ORIENTATION_SECTIONS, orientationCopyForService(ORIENTATION_COPY, orientationService(service))).map(s => s.block.pair ?? s.block.title);
  const cleaningOnly = ["Pay per completed visit", "Estate Plus and larger homes", "Estate Plus team visits", "Cleaning scope", "Home bigger than booked", "K1", "K2", "B1", "B2", "F1", "F2", "Cleaning add-ons", "Cleaning add-on pay"];
  const lawnOnly = ["Lawn care pay", "Lawn scope", "Lawn add-on pay", "L1", "L2", "L3", "L4"];
  it("cleaning Pro: 40 slides, no lawn slides", () => {
    const t = titles("cleaning");
    expect(t).toHaveLength(40);
    for (const x of cleaningOnly) expect(t).toContain(x);
    for (const x of lawnOnly) expect(t).not.toContain(x);
  });
  it("lawn Pro: 34 slides, no cleaning slides", () => {
    const t = titles("lawn");
    expect(t).toHaveLength(34);
    for (const x of lawnOnly) expect(t).toContain(x);
    for (const x of cleaningOnly) expect(t).not.toContain(x);
  });
  it("no service on the Pro record shows everything; everyone sees the shared slides", () => {
    expect(titles(null)).toHaveLength(47);
    expect(titles("")).toHaveLength(47);
    const shared = titles(null).filter(x => ![...cleaningOnly, ...lawnOnly].includes(x));
    expect(shared).toHaveLength(27);
    for (const s of ["cleaning", "lawn", "car_care"]) for (const x of shared) expect(titles(s)).toContain(x);
  });
  it("scope pages built from the live scope follow the same service", () => {
    const copy = orientationCopyWithScope(scopeRows as never, catalog as never);
    const lawn = orientationCopyForService(copy, "lawn")["on-the-job"].map(b => `${b.title} ${b.body}`).join(" ");
    const cleaning = orientationCopyForService(copy, "cleaning")["on-the-job"].map(b => `${b.title} ${b.body}`).join(" ");
    expect(lawn).toContain("Light leaves on the lawn are mulched in with every cut"); expect(lawn).not.toMatch(/Cleaning scope:|Deep Clean/);
    expect(cleaning).toContain("baseboards dusted and wiped"); expect(cleaning).toContain("Deep Clean"); expect(cleaning).not.toContain("Lawn scope:");
  });
});

describe("Dec 8: condensed scope pages", () => {
  const pages = (service: "cleaning" | "lawn", cat: unknown = catalog) => orientationCopyForService(orientationCopyWithScope(scopeRows as never, cat as never), service)["on-the-job"].filter(b => /scope: /.test(b.title));
  it("cleaning has at most four pages and lawn two", () => {
    expect(pages("cleaning").map(b => b.title)).toEqual(["Cleaning scope: Included", "Cleaning scope: Not included", "Cleaning scope: Add-ons and Pro pay", "Cleaning scope: Customer must"]);
    expect(pages("lawn").map(b => b.title)).toEqual(["Lawn scope: Included and not included", "Lawn scope: Add-ons and Pro pay"]);
  });
  it("the whole deck is 43 slides for a cleaning Pro and 35 for a lawn Pro", () => {
    const count = (service: "cleaning" | "lawn") => Object.values(orientationCopyForService(orientationCopyWithScope(scopeRows as never, catalog as never), service)).flat().length;
    expect(count("cleaning")).toBe(43);
    expect(count("lawn")).toBe(35);
  });
  it("every page reads in both languages with matching tiles, six at most", () => {
    for (const b of [...pages("cleaning"), ...pages("lawn")]) {
      expect(orientationSegments(b.es)).toHaveLength(orientationSegments(b.body).length);
      expect(orientationSegments(b.body).length).toBeLessThanOrEqual(6);
      expect(b.esTitle).not.toBe(b.title);
    }
  });
  it("no active scope line is dropped", () => {
    const all = [...pages("cleaning"), ...pages("lawn")].map(b => b.body).join(" ");
    for (const r of (scopeRows as { service: string; active: boolean; text_en: string }[]).filter(r => r.active && ["cleaning", "lawn"].includes(r.service))) {
      expect(all).toContain(r.text_en.trim().replace(/\.$/, "").replace(/([.!?])\s+/g, "; "));
    }
  });
  it("add-on lines carry 40% Pro pay, by home size where the price steps up", () => {
    const addons = pages("cleaning")[2].body;
    expect(addons).toContain("Inside Oven $45 → Pro $18");
    expect(addons).toContain("Interior Windows (glass, sills, tracks) from $55 → Pro $22 / $30 / $40 / $56 / $84");
    expect(addons).toContain("Laundry: wash, dry & fold, one load $30 → Pro $12");
    expect(addons).toContain("→ Pro $59.60 / $71.60 / $87.60 / $115.60 / $155.60 per team; +90–180 min");
    expect(pages("lawn")[1].body).toContain("Leaf & Debris Cleanup — beds and heavy buildup $55 → Pro $22");
  });
  it("without loaded Pro pay no amount is shown, never $0", () => {
    const addons = pages("cleaning", catalog.map(a => ({ ...a, pro_pay_pct: 0 })))[2].body;
    expect(addons).not.toContain("→ Pro");
    expect(addons).not.toContain("$0");
  });
});

describe("W-9 is asked once", () => {
  it("readiness slide points the W-9 to Connecteam on signing day, in both languages", async () => {
    const { readFileSync } = await import("node:fs");
    const copy = readFileSync("src/lib/orientation.ts", "utf8");
    expect(copy).toContain("Your W-9 is signed in Connecteam on signing day.");
    expect(copy).toContain("Tu W-9 se firma en Connecteam el día de la firma.");
    expect(copy).not.toMatch(/no paper W-9|tax info goes to Stripe|datos fiscales van a Stripe/i);
  });
});

describe("Dec 8: Your app, Connecteam, and the Pro call line", () => {
  const blocks = Object.values(ORIENTATION_COPY).flat();
  const titles = ["Your work app: Connecteam", "Your schedule", "Check in, check out", "The Visit Report closes the visit", "Chat, documents and updates", "What you can and can't do in the app", "When to call vs. message"];
  it("seven slides sit right after Your kit, before The visit, for every service", () => {
    expect(CONNECTEAM_BLOCKS.map(b => b.title)).toEqual(titles);
    for (const service of [null, "cleaning", "lawn"] as const) {
      const deck = Object.values(orientationCopyForService(ORIENTATION_COPY, service)).flat().map(b => b.title);
      const kit = deck.indexOf("Your kit");
      expect(deck.slice(kit + 1, kit + 8)).toEqual(titles);
      expect(deck.indexOf("The visit")).toBeGreaterThan(kit + 7);
    }
    expect(CONNECTEAM_BLOCKS.every(b => !b.service && b.esTitle && b.body && b.es)).toBe(true);
  });
  it("uses phone diagrams and the two-column layout, with a slot for real screenshots", () => {
    const layout = (b: typeof blocks[number]) => orientationVisual(b, "before-you-work", 0).layout;
    expect(CONNECTEAM_BLOCKS.map(layout)).toEqual(["app", "app", "app", "app", "app", "columns", "columns"]);
    for (const b of CONNECTEAM_BLOCKS.slice(0, 5)) { expect(ORIENTATION_APP_SCREENS[b.screen!].length).toBeGreaterThan(0); expect(b.points!.every(p => p[0] && p[1])).toBe(true); }
    expect(ORIENTATION_APP_SCREENS.home[1]).toMatchObject({ kind: "tiles", items: [["calendar", "Schedule", "Horario"], ["report", "Visit Report", "Reporte de visita"], ["chat", "Chat", "Chat"], ["documents", "Documents", "Documentos"], ["updates", "Updates", "Avisos"]] });
    expect(JSON.stringify(ORIENTATION_APP_SCREENS)).not.toMatch(/connecteam/i);
    expect(ORIENTATION_APP_SCREENSHOTS).toEqual({});
    const can = CONNECTEAM_BLOCKS[5].columns!;
    expect(can.map(c => [c.tone, c.items.length])).toEqual([["yes", 7], ["no", 5]]);
  });
  it("Pros use only Connecteam: Jobber is named once, as Tidy's office system", () => {
    const all = blocks.map(b => `${b.body} ${b.es}`).join(" ");
    expect(all.match(/Jobber/g)).toHaveLength(2);
    expect(all).toContain("Jobber is Tidy's office system; you never need it.");
    expect(all).not.toMatch(/Pro app|app Pro/);
    expect(all).toContain("Pay isn't shown in Connecteam");
    expect(CONNECTEAM_BLOCKS.map(b => b.es).join(" ")).not.toMatch(/\busted\b/i);
  });
  it("Pro copy carries only (305) 240-4465", () => {
    expect(PRO_CALL_LINE).toBe("(305) 240-4465");
    const all = [...blocks, ...CAR_CARE_BLOCKS.pay, ...CAR_CARE_BLOCKS.job].map(b => `${b.title} ${b.esTitle} ${b.body} ${b.es}`).join(" ");
    expect(all).not.toMatch(/829.?1141/);
    for (const title of ["Rain days and commitments", "Scenario: no access", "Check in, check out", "When to call vs. message"]) expect(blocks.find(b => b.title === title)!.body).toContain(PRO_CALL_LINE);
  });
  it("(305) 240-4465 never reaches a customer page, email, text or ad", () => {
    // Pro orientation copy, internal owner routing and tests are the only places the number may live.
    const allowed = ["src/lib/orientation.ts", "supabase/functions/AGENTS.md", "supabase/functions/signing-day/index.ts", "supabase/functions/call-back/index.ts", "supabase/functions/_shared/notification-routing.ts",
      "src/pages/pro/ProLogin.tsx", "supabase/functions/reservation-submit/index.ts"]; // last two: owner sign-in check and test-row match, never displayed;
    // Pro-facing surfaces (Dec 9): Pro emails, the Pro sign-in and agreement pages, Pro messages and the Pro lawn-size card.
    const proFacing = ["src/pages/ProRetired.tsx", "src/pages/ContractSign.tsx", "src/components/pro/ProLawnJobSize.tsx", "src/pages/pro/ProMessages.tsx", "src/components/pro/orientation/noBreak.tsx",
      "supabase/functions/pro-pay/index.ts", "supabase/functions/_shared/paperwork-email.ts", "supabase/functions/_shared/templates/contractor-welcome-t1.html"];
    for (const f of proFacing) if (!f.endsWith("noBreak.tsx")) { const text = readFileSync(f, "utf8"); expect([f, /829.?1141/.test(text)]).toEqual([f, false]); expect([f, /240\D{0,3}4465/.test(text)]).toEqual([f, true]); }
    allowed.push(...proFacing);
    const found: string[] = [];
    const walk = (dir: string) => { for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = `${dir}/${e.name}`;
      if (e.isDirectory()) { if (!["node_modules", "test", "assets", "migrations"].includes(e.name)) walk(path); continue; }
      if (!/\.(tsx?|html|json|txt|md|css|js|mjs)$/.test(e.name) || /\.test\.tsx?$/.test(e.name)) continue;
      if (/240\D{0,3}4465/.test(readFileSync(path, "utf8"))) found.push(path);
    } };
    for (const dir of ["src", "supabase/functions", "public"]) walk(dir);
    if (/240\D{0,3}4465/.test(readFileSync("index.html", "utf8"))) found.push("index.html");
    expect(found.filter(f => !allowed.includes(f))).toEqual([]);
    expect(PHONE_DISPLAY).toBe("(786) 829-1141");
  });
});
