// Deno copy of src/lib/addon-overlap.ts (keep in sync; covered by addon-overlap.test.ts).
// One task, one charge. The paid Full Deep Clean (addon_key 'deep_clean') already
// includes these tasks, so they can never be added, bought or gifted on the same
// visit as a Full Deep Clean, in either order. A Full Deep Clean cannot be added to
// the free Quarterly Deep-Clean Upgrade visit either. Mirrors public.addon_overlap_conflict.
export const DEEP_CLEAN_KEY = 'deep_clean';
export const DEEP_CLEAN_INCLUDES = ['inside_oven_clean', 'inside_fridge_clean', 'blinds_shutters', 'fans_fixtures', 'deep_baseboard_scrub', 'wall_door_spots'] as const;
/** Sold per unit (per area, bathroom, bed or sink load): more than one on a visit is more work, not a double charge. */
export const PER_UNIT_ADDONS = ['pantry_closet', 'tile_grout_scrub', 'linen_bed_making', 'dishes_sink_load'] as const;
const perUnit = (k: string) => (PER_UNIT_ADDONS as readonly string[]).includes(k);
const includes = (k: string) => (DEEP_CLEAN_INCLUDES as readonly string[]).includes(k);

export type OverlapConflict = 'addon_duplicate' | 'addon_included_in_deep_clean' | 'deep_clean_covers_selected_addon' | 'deep_clean_on_quarterly_visit' | null;

/** Why `key` can't go on a visit that already has `existing` add-ons, or null when it can. */
export function addonOverlapConflict(key: string, existing: readonly string[], quarterlyVisit = false): OverlapConflict {
  if (existing.includes(key) && !perUnit(key)) return 'addon_duplicate';
  if (key === DEEP_CLEAN_KEY && quarterlyVisit) return 'deep_clean_on_quarterly_visit';
  if (key === DEEP_CLEAN_KEY && existing.some(includes)) return 'deep_clean_covers_selected_addon';
  if (includes(key) && existing.includes(DEEP_CLEAN_KEY)) return 'addon_included_in_deep_clean';
  return null;
}

/** Selecting a Full Deep Clean drops the add-ons it already includes; everything else toggles normally. */
export function toggleAddonSelection(selected: readonly string[], key: string): string[] {
  if (selected.includes(key)) return selected.filter(k => k !== key);
  if (key === DEEP_CLEAN_KEY) return [...selected.filter(k => !includes(k)), key];
  if (includes(key) && selected.includes(DEEP_CLEAN_KEY)) return [...selected];
  return [...selected, key];
}

/** First cart conflict, for checkout validation. */
export function cartOverlapConflict(lines: readonly { addon_name: string; qty?: number }[]): OverlapConflict {
  const keys = lines.flatMap(l => Array.from({ length: Math.max(1, l.qty ?? 1) }, () => l.addon_name));
  for (let i = 0; i < keys.length; i++) { const c = addonOverlapConflict(keys[i], keys.slice(0, i)); if (c) return c; }
  return null;
}

export const OVERLAP_MESSAGE: Record<Exclude<OverlapConflict, null>, [string, string]> = {
  addon_duplicate: ['This add-on is already on this visit.', 'Este servicio adicional ya está en esta visita.'],
  addon_included_in_deep_clean: ['Already included in your Full Deep Clean for this visit.', 'Ya está incluido en tu Limpieza profunda completa de esta visita.'],
  deep_clean_covers_selected_addon: ['Your Full Deep Clean already includes an add-on on this visit. Remove that add-on first so you are never charged twice.', 'Tu Limpieza profunda completa ya incluye un servicio adicional de esta visita. Quita ese adicional primero para que nunca pagues dos veces.'],
  deep_clean_on_quarterly_visit: ['This visit is already your free Quarterly Deep-Clean Upgrade.', 'Esta visita ya es tu Mejora trimestral a limpieza profunda gratis.'],
};
