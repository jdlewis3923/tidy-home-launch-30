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
};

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

type Raw = { ok?: boolean; found?: boolean; exact?: boolean; confidence?: number; living_sqft?: number | null; baths?: number | null; turf_sqft?: number | null; lot_sqft?: number | null; folio?: string | null; parcel_url?: string | null; condo?: boolean };

export function toEstimate(raw: Raw | null | undefined, street: string, zip: string, now = new Date()): AddressEstimate | null {
  if (!raw?.ok || !raw.found) return null;
  const living = raw.living_sqft ?? null, turf = raw.turf_sqft ?? null;
  if (!living && !turf) return null;
  return {
    source: 'miami_dade_property_appraiser', street, zip, exact: !!raw.exact, confidence: raw.confidence ?? 0,
    living_sqft: living, baths: raw.baths ?? null, turf_sqft: turf, lot_sqft: raw.lot_sqft ?? null,
    folio: raw.folio ?? null, parcel_url: raw.parcel_url ?? null, condo: !!raw.condo, estimated_at: now.toISOString(),
    cleaning_range: cleaningRangeFromSqFt(living), cleaning_baths: bathOption(raw.baths ?? null), lawn_size: lawnSizeFromTurf(turf),
  };
}

export const ESTIMATE_NOTE = {
  en: 'Estimated from county records, we confirm before anything is charged.',
  es: 'Estimado con registros del condado; lo confirmamos antes de cualquier cobro.',
};
