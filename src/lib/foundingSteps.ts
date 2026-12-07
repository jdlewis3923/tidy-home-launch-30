/** Founding wizard step order and the rule for which steps a visitor may open. */
export const FOUNDING_STEPS = ['zip', 'services', 'sizes', 'price', 'reserve'] as const;
export type FoundingStep = (typeof FOUNDING_STEPS)[number];

/** Furthest step index a visitor may open: the first step whose own answers are still incomplete. */
export function furthestOpenStep(valid: { zip: boolean; services: boolean; sizes: boolean; price: boolean }): number {
  const order = [valid.zip, valid.services, valid.sizes, valid.price];
  const firstIncomplete = order.findIndex(ok => !ok);
  return firstIncomplete === -1 ? FOUNDING_STEPS.length - 1 : firstIncomplete;
}

/** A tap on the step indicator moves only to a different step that is already unlocked. */
export function canOpenStep(target: number, current: number, furthest: number): boolean {
  return Number.isInteger(target) && target >= 0 && target < FOUNDING_STEPS.length && target !== current && target <= furthest;
}

/** Address-bar marker for a step; the first step keeps the plain page address. */
export const stepHash = (index: number) => (index > 0 ? `#step-${FOUNDING_STEPS[index]}` : '');
