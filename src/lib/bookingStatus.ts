// Owner-facing labels (Book now, Dec 21 2026). The stored statuses (reserved / invited / converted) are unchanged.
export const BOOKING_STATUS_LABEL: Record<string, string> = {
  reserved: "Booked",
  invited: "Card link sent",
  converted: "Card confirmed",
  canceled: "Canceled",
};
export const bookingStatusLabel = (status: string | null | undefined) => BOOKING_STATUS_LABEL[String(status ?? "")] ?? String(status ?? "—");

export type FirstCharge = { first_charge_deferred: boolean; card_confirmed_at: string | null; first_charge_at: string | null; first_charge_hold: string | null };
const HOLD: Record<string, string> = { low_rating: "first visit rated 3 or lower", redo_requested: "redo requested within 24 hours", released: "released, charges on the next hourly check" };
/** One line on where a member's first charge stands; '' when the plan was charged at confirm. */
export function firstChargeLine(c: FirstCharge | null | undefined): string {
  if (!c?.first_charge_deferred) return "";
  if (c.first_charge_at) return `First charge taken ${new Date(c.first_charge_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })}`;
  if (c.first_charge_hold) return `First charge on hold: ${HOLD[c.first_charge_hold] ?? c.first_charge_hold}`;
  return "First charge waits for the first completed visit";
}
/** True when the owner can release a held first charge. */
export const firstChargeHeld = (c: FirstCharge | null | undefined) => !!c?.first_charge_deferred && !c.first_charge_at && !!c.first_charge_hold && c.first_charge_hold !== "released";
