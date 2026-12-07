import { REFERENCE_IMAGES } from "@/lib/orientation-reference";
import { ORIENTATION_COPY, ORIENTATION_SECTIONS, type OrientationBlock } from "@/lib/orientation";

export const ORIENTATION_TONES = ["blue", "yellow", "white", "charcoal"] as const;
const referenceKeys = ["ARRIVAL-R","ARRIVAL-W","K1-R","K1-W","K2-R","K2-W","B1-R","B1-W","B2-R","B2-W","F1-R","F1-W","F2-R","F2-W","L1-R","L1-W","L2-R","L2-W","L3-R","L3-W","L4-R","L4-W","C1-R","C1-W","C2-R","C2-W","C3-R","C3-W","C4-R","C4-W"];
const referenceImage = (i: number): string | undefined => REFERENCE_IMAGES[i] ?? undefined;
/** Comparison photos only. Uniform, kit, cover and Pro pictures were removed (they showed polos); those slides are graphic until real photos arrive. */
export const orientationImage = (name: string): string | undefined => referenceKeys.includes(name) ? referenceImage(12 + referenceKeys.indexOf(name)) : undefined;
const photoAssignments: Record<string, number[]> = {
  "Our standard":[1], "Five readiness gates":[4], "Insurance":[5], "Insurance wording":[6], "Screening and privacy":[7],
};
const compositions: Record<string, string> = {
  "Deep Clean add-on":"steps", "Deep Clean pay and time":"pay", "Deep Clean work rules":"steps",
  "Welcome to TIDY": "opener", "Our standard": "pillars", "Independent contractor relationship": "relationship",
  "Five readiness gates": "gates", "Insurance": "coverage", "Insurance wording": "quote", "Screening and privacy": "philosophy",
  "Your kit": "kit", "Your badge": "badge", "Your territory": "territory", "Pay per completed visit": "pay",
  "Additional earnings": "stat", "The visit": "timeline", "Cleaning scope": "steps", "Cleaning add-ons": "boundary",
  "Lawn scope": "steps", "Car care scope": "steps", "Your photo record": "steps",
  "Escalation": "steps", "The 48-hour standard": "stat", "Boundaries": "boundary", "Communication": "message",
  "Scenario: no access": "scenario-graphic", "Scenario: extra request": "scenario-graphic", "Scenario: damage or safety concern": "alert",
  "Your first assignment": "finale", "At the door": "steps", "Lawn and car care pay": "pay", "More ways you're paid": "steps", "Getting your insurance": "steps",
  "Your vest and magnets": "steps", "Your shift notes": "steps", "The Visit Report": "steps", "Member changes": "steps", "Your route": "steps", "Weather and routes": "steps", "What members are promised": "steps", "Member care and first visits": "steps", "Quarterly deep clean": "steps",
  "Scheduling": "steps", "Rain days and commitments": "steps", "Estate Plus and larger homes": "pay", "Home bigger than booked": "editorial", "Estate Plus team visits": "steps", "Cleaning add-on pay": "pay", "Lawn add-on pay": "pay",
};
export function orientationVisual(block: OrientationBlock, sectionId: string, index: number) {
  const sectionIndex = ORIENTATION_SECTIONS.findIndex(s => s.id === sectionId);
  const offset = ORIENTATION_SECTIONS.slice(0, sectionIndex).reduce((n, s) => n + ORIENTATION_COPY[s.id].length, 0);
  const number = offset + index;
  const stat = block.title === "Five readiness gates" ? "05" : block.title === "Additional earnings" ? "40%" : block.title === "The 48-hour standard" ? "48h" : undefined;
  const layout = block.pair ? "comparison" : compositions[block.title] ?? "editorial";
  // No fallback photograph: conceptual slides use graphics, never recycled pictures.
  const references = (photoAssignments[block.title] ?? []).map(referenceImage).filter((src): src is string => !!src);
  const image: string | undefined = undefined; // single feature photos all showed polos; removed until real photos arrive
  const tone = block.pair || ["Independent contractor relationship","Your kit","Insurance wording","Screening and privacy"].includes(block.title) ? "white" : ["Welcome to TIDY","Our standard","Five readiness gates"].includes(block.title) ? "charcoal" : ["Insurance","Communication","Your first assignment"].includes(block.title) ? "blue" : ORIENTATION_TONES[number % 4];
  return { tone, layout, stat, image, references, number };
}
export const orientationSegments = (text: string) => text.match(/(?:[^.!?]|[.!?](?=\S))+(?:[.!?]+[”"]?|$)/g)?.map(s => s.trim()).filter(Boolean) ?? [text];