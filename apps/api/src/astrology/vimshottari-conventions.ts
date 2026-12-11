/** Shared, explicit calendar-year policy for research-only Vimshottari calculations. */
export const DEFAULT_VIMSHOTTARI_YEAR_LENGTH_DAYS = 365.25;
/**
 * Candidate year-length conventions for comparative research.
 * Supporting a value does not endorse it as universally traditional.
 */
export const VIMSHOTTARI_YEAR_LENGTH_OPTIONS = [
  360,
  365.25,
  365.2425,
  365.25636,
] as const;
export type VimshottariYearLengthDays = (typeof VIMSHOTTARI_YEAR_LENGTH_OPTIONS)[number];

/** Resolve the selected convention. 365.25 remains the backward-compatible default. */
export function resolveVimshottariYearLengthDays(value?: number): VimshottariYearLengthDays {
  const resolved = value ?? DEFAULT_VIMSHOTTARI_YEAR_LENGTH_DAYS;
  if (!VIMSHOTTARI_YEAR_LENGTH_OPTIONS.some((option) => option === resolved)) {
    throw new RangeError(
      "Vimshottari yearLengthDays must be one of the supported values: 360, 365.25, 365.2425 or 365.25636.",
    );
  }
  return resolved as VimshottariYearLengthDays;
}
