/** Shared, explicit calendar-year policy for research-only Vimshottari calculations. */
export const DEFAULT_VIMSHOTTARI_YEAR_LENGTH_DAYS = 365.25;
export const VIMSHOTTARI_YEAR_LENGTH_OPTIONS = [360, 365.25] as const;
export type VimshottariYearLengthDays = number;

/** Resolve and validate the selected convention. 365.25 remains the compatibility default. */
export function resolveVimshottariYearLengthDays(value?: number): number {
  const resolved = value ?? DEFAULT_VIMSHOTTARI_YEAR_LENGTH_DAYS;
  if (!Number.isFinite(resolved) || resolved < 300 || resolved > 400) {
    throw new RangeError("Vimshottari yearLengthDays must be a finite value between 300 and 400.");
  }
  return resolved;
}
