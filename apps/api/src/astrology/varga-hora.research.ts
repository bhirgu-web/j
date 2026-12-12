/**
 * Research-only Parashari D2 Hora mapping.
 * Odd signs: first 15 degrees -> Leo (Sun), second -> Cancer (Moon).
 * Even signs: first 15 degrees -> Cancer (Moon), second -> Leo (Sun).
 * The within-half longitude is scaled linearly to 0..30 degrees.
 * No alternate Hora traditions are silently mixed into this profile.
 */
export const HORA_VARGA_ALGORITHM = "parashari-d2-odd-sun-even-moon-half-sign-v1";
export const HORA_VARGA_RELEASE_STATUS = "research_only" as const;
export const HORA_VARGA_HALF_SIGN_DEGREES = 15;

export interface HoraVargaResearchResult {
  algorithm: typeof HORA_VARGA_ALGORITHM;
  releaseStatus: typeof HORA_VARGA_RELEASE_STATUS;
  rashiSign: number;
  rashiDegree: number;
  segment: "first" | "second";
  horaSign: 4 | 5;
  horaDegree: number;
  horaLord: "Moon" | "Sun";
  convention: "odd-first-sun-even-first-moon";
}

export function calculateHoraVargaResearch(
  rashiSign: number,
  rashiDegree: number,
): HoraVargaResearchResult {
  if (!Number.isInteger(rashiSign) || rashiSign < 1 || rashiSign > 12) {
    throw new RangeError("Rashi sign must be an integer from 1 to 12.");
  }
  if (!Number.isFinite(rashiDegree) || rashiDegree < 0 || rashiDegree >= 30) {
    throw new RangeError("Rashi degree must be in the half-open interval [0, 30).");
  }
  const oddSign = rashiSign % 2 === 1;
  const firstHalf = rashiDegree < HORA_VARGA_HALF_SIGN_DEGREES;
  const sunHora = oddSign ? firstHalf : !firstHalf;
  const offset = firstHalf ? rashiDegree : rashiDegree - HORA_VARGA_HALF_SIGN_DEGREES;
  return {
    algorithm: HORA_VARGA_ALGORITHM,
    releaseStatus: HORA_VARGA_RELEASE_STATUS,
    rashiSign,
    rashiDegree,
    segment: firstHalf ? "first" : "second",
    horaSign: sunHora ? 5 : 4,
    horaDegree: offset * 2,
    horaLord: sunHora ? "Sun" : "Moon",
    convention: "odd-first-sun-even-first-moon",
  };
}
