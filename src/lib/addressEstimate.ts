/**
 * Address-first sizing: county-records square footage → the same size bands the wizard uses.
 * Bands come from pricing-canon; this module never prices anything.
 */
import { CLEANING_BANDS, sizeFromTurfSqFt, type CleaningSize, type SizeSelection } from './pricing-canon';

export type AddressEstimate = {
  source: 'miami_dade_property_appraiser'; street: string; zip: string; exact: boolean; confidence: number;
  living_sqft: number | null; baths: number | null; turf_sqft: number | null; lot_sqft: number | null;
  folio: string | null; parcel_url: string | null; condo: boolean; estimated_at: string;
  cleaning_range: CleaningSize | 'quote' | null; cleaning_baths: string | null; lawn_size: SizeSelection | null;
  /** Grass only. 'aerial' = measured on the county aerial photo; 'formula' = county footprint fallback. */
  turf_method?: 'aerial' | 'formula' | null; turf_confidence?: number | null; turf_low_sqft?: number | null; turf_high_sqft?: number | null;
  turf_ask?: boolean; turf_options?: Record<TurfCheck, number> | null; turf_check?: TurfCheck | null;
};
export type TurfCheck = 'mostly_grass' | 'some_patio' | 'mostly_patio';
export const TURF_CHECKS: { key: TurfCheck; en: string; es: string }[] = [
  { key: 'mostly_grass', en: 'Mostly grass', es: 'Casi todo grama' },
  { key: 'some_patio', en: 'Some patio or pavers', es: 'Algo de terraza o adoquines' },
  { key: 'mostly_patio', en: 'Mostly patio or pavers', es: 'Casi toda terraza o adoquines' },
];
export const TURF_CHECK_QUESTION = { en: 'Quick check: what is your yard like?', es: 'Una pregunta rápida: ¿cómo es tu terreno?' };
/** The visitor's answer picks one of the server's own options (never above its range) and re-bands the lawn. */
export function withTurfCheck(estimate: AddressEstimate, answer: TurfCheck): AddressEstimate {
  const sqft = estimate.turf_options?.[answer];
  if (!sqft) return estimate;
  return { ...estimate, turf_sqft: sqft, turf_check: answer, lawn_size: lawnSizeFromTurf(sqft) };
}

export const BATH_OPTIONS = ['1', '2', '2.5', '3', '3.5', '4', '5', '5.5', '6', '6.5', '7'];

export function cleaningRangeFromSqFt(sqft: number | null): CleaningSize | 'quote' | null {
  if (!sqft || sqft <= 0) return null;
  return (CLEANING_BANDS.find(band => sqft <= band.maxSqFt)?.size as CleaningSize | undefined) ?? 'quote';
}
/** County bath count → the smallest bathroom choice that covers it. */
export function bathOption(baths: number | null): string | null {
  if (!baths || baths <= 0) return null;
  return BATH_OPTIONS.find(option => Number(option) >= baths) ?? '7';
}
export function lawnSizeFromTurf(sqft: number | null): SizeSelection | null {
  return sqft && sqft > 0 ? sizeFromTurfSqFt(sqft) : null;
}

type Raw = { ok?: boolean; found?: boolean; exact?: boolean; confidence?: number; living_sqft?: number | null; baths?: number | null; turf_sqft?: number | null; lot_sqft?: number | null; folio?: string | null; parcel_url?: string | null; condo?: boolean; turf_method?: 'aerial' | 'formula' | null; turf_confidence?: number | null; turf_low_sqft?: number | null; turf_high_sqft?: number | null; turf_ask?: boolean; turf_options?: Record<TurfCheck, number> | null };

export function toEstimate(raw: Raw | null | undefined, street: string, zip: string, now = new Date()): AddressEstimate | null {
  if (!raw?.ok || !raw.found) return null;
  const living = raw.living_sqft ?? null, turf = raw.turf_sqft ?? null;
  if (!living && !turf) return null;
  return {
    source: 'miami_dade_property_appraiser', street, zip, exact: !!raw.exact, confidence: raw.confidence ?? 0,
    living_sqft: living, baths: raw.baths ?? null, turf_sqft: turf, lot_sqft: raw.lot_sqft ?? null,
    folio: raw.folio ?? null, parcel_url: raw.parcel_url ?? null, condo: !!raw.condo, estimated_at: now.toISOString(),
    cleaning_range: cleaningRangeFromSqFt(living), cleaning_baths: bathOption(raw.baths ?? null), lawn_size: lawnSizeFromTurf(turf),
    turf_method: turf ? raw.turf_method ?? 'formula' : null, turf_confidence: raw.turf_confidence ?? null, turf_low_sqft: raw.turf_low_sqft ?? null, turf_high_sqft: raw.turf_high_sqft ?? null,
    turf_ask: !!turf && !!raw.turf_ask && !!raw.turf_options, turf_options: raw.turf_options ?? null, turf_check: null,
  };
}

export const ESTIMATE_NOTE = {
  en: 'Estimated from county records, we confirm before anything is charged.',
  es: 'Estimado con registros del condado; lo confirmamos antes de cualquier cobro.',
};
