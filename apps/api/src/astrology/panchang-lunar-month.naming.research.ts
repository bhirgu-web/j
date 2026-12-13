/**
 * Research-only lunar month naming adapter.
 *
 * It requires the caller to provide the sidereal solar sign at the full moon
 * within the relevant lunation and a reviewed 12-sign naming convention.
 * It does not calculate the full moon or decide regional observance dates.
 */
export const PANCHANG_LUNAR_MONTH_NAMING_ALGORITHM = "panchang-lunar-month-full-moon-sign-profile-research-v1";
export const PANCHANG_LUNAR_MONTH_NAMING_RELEASE_STATUS = "research_only" as const;

export type PanchangLunarMonthSystem = "amanta" | "purnimanta";
export interface LunarMonthName {
  solarSignIndex: number;
  nameEn: string;
  nameHi: string;
}
export interface LunarMonthNamingConvention {
  conventionId: string;
  sourceReferenceIds: readonly string[];
  namesByFullMoonSolarSign: readonly LunarMonthName[];
  /** The profile explains how it treats full-moon solar-sign month naming. */
  namingBasis: string;
}
export interface PanchangLunarMonthNamingInput {
  monthSystem: PanchangLunarMonthSystem;
  /** Sidereal solar sign at the full moon associated with this lunation: Aries=0 ... Pisces=11. */
  fullMoonSolarSignIndex: number;
  /** Number of sidereal solar ingresses strictly inside the lunation. */
  solarIngressCount: number;
  /** Sign indices entered at those ingress instants, in chronological order. */
  solarIngressSignIndices: readonly number[];
  convention: LunarMonthNamingConvention;
}

function text(value: unknown, field: string, max = 240): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new TypeError(field + " must be a non-empty bounded string.");
  }
  return value.trim();
}
function validateConvention(convention: LunarMonthNamingConvention): void {
  if (!convention || typeof convention !== "object") throw new TypeError("A lunar month naming convention is required.");
  text(convention.conventionId, "conventionId", 160);
  text(convention.namingBasis, "namingBasis", 500);
  if (!Array.isArray(convention.sourceReferenceIds) || convention.sourceReferenceIds.length === 0 ||
      convention.sourceReferenceIds.some((id) => typeof id !== "string" || !id.trim() || id.length > 160)) {
    throw new TypeError("A lunar month convention requires source reference IDs.");
  }
  if (new Set(convention.sourceReferenceIds).size !== convention.sourceReferenceIds.length) {
    throw new TypeError("Lunar month source reference IDs must be unique.");
  }
  if (!Array.isArray(convention.namesByFullMoonSolarSign) || convention.namesByFullMoonSolarSign.length !== 12) {
    throw new RangeError("The naming convention must provide exactly 12 solar-sign month names.");
  }
  const seen = new Set<number>();
  for (const item of convention.namesByFullMoonSolarSign) {
    if (!item || !Number.isInteger(item.solarSignIndex) || item.solarSignIndex < 0 ||
        item.solarSignIndex > 11 || seen.has(item.solarSignIndex)) {
      throw new RangeError("Month-name mapping must contain each solar sign index 0 through 11 exactly once.");
    }
    text(item.nameEn, "month name English");
    text(item.nameHi, "month name Hindi");
    seen.add(item.solarSignIndex);
  }
  if (seen.size !== 12) throw new RangeError("Month-name mapping must cover all 12 solar signs.");
}

/** Assigns a research candidate from explicit astronomical inputs and a selected naming profile. */
export function resolvePanchangLunarMonthNamingResearch(input: PanchangLunarMonthNamingInput) {
  if (!input || !["amanta", "purnimanta"].includes(input.monthSystem)) {
    throw new RangeError("monthSystem must be amanta or purnimanta.");
  }
  if (!Number.isInteger(input.fullMoonSolarSignIndex) ||
      input.fullMoonSolarSignIndex < 0 || input.fullMoonSolarSignIndex > 11) {
    throw new RangeError("fullMoonSolarSignIndex must be 0 through 11.");
  }
  if (!Number.isInteger(input.solarIngressCount) || input.solarIngressCount < 0 || input.solarIngressCount > 2) {
    throw new RangeError("solarIngressCount must be 0, 1 or 2; larger counts require review.");
  }
  if (!Array.isArray(input.solarIngressSignIndices) ||
      input.solarIngressSignIndices.length !== input.solarIngressCount ||
      input.solarIngressSignIndices.some((index) => !Number.isInteger(index) || index < 0 || index > 11)) {
    throw new TypeError("solarIngressSignIndices must match the ingress count and contain sign indices 0 through 11.");
  }
  validateConvention(input.convention);
  const month = input.convention.namesByFullMoonSolarSign.find(
    (item) => item.solarSignIndex === input.fullMoonSolarSignIndex,
  );
  if (!month) throw new RangeError("No month name is mapped to the supplied full-moon solar sign.");
  const intercalationStatus = input.solarIngressCount === 0
    ? "adhika_candidate" as const
    : input.solarIngressCount === 2
      ? "kshaya_candidate" as const
      : "regular_candidate" as const;
  return {
    algorithm: PANCHANG_LUNAR_MONTH_NAMING_ALGORITHM,
    releaseStatus: PANCHANG_LUNAR_MONTH_NAMING_RELEASE_STATUS,
    monthSystem: input.monthSystem,
    monthNameEn: month.nameEn.trim(),
    monthNameHi: month.nameHi.trim(),
    fullMoonSolarSignIndex: input.fullMoonSolarSignIndex,
    solarIngressCount: input.solarIngressCount,
    solarIngressSignIndices: [...input.solarIngressSignIndices],
    intercalationStatus,
    conventionId: input.convention.conventionId.trim(),
    namingBasis: input.convention.namingBasis.trim(),
    sourceReferenceIds: [...input.convention.sourceReferenceIds],
    limitations: [
      "The caller supplies the full-moon instant's sidereal solar sign; this adapter does not calculate the full moon.",
      "Amanta/Purnimanta boundary dates and regional observance rules must be calculated separately by the selected calendar profile.",
      "Adhika/Kshaya are candidates based on ingress count; the exact skipped/inserted month interpretation requires reviewed regional rules.",
      "Research-only; no customer-facing month name is approved by this adapter.",
    ],
  };
}
