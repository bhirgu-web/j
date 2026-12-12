/**
 * Parashari Navamsa (D9) sign mapping for a sidereal longitude.
 *
 * Sign sequence starts from:
 * - movable signs: the same sign;
 * - fixed signs: the ninth sign from the sign;
 * - dual signs: the fifth sign from the sign.
 *
 * This maps the nine 3°20′ divisions of each D1 sign into D9 signs.
 * It does not select an ayanamsha or certify the input longitude.
 */
export const NAVAMSA_ALGORITHM = "parashari-navamsa-ninefold-sign-start-v1";

export interface NavamsaCoordinate {
  rashiSignIndex: number;
  navamsaPart: number;
  navamsaSignIndex: number;
  degreesInNavamsaSign: number;
}

function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
}

export function calculateNavamsaCoordinate(siderealLongitudeDegrees: number): NavamsaCoordinate {
  if (!Number.isFinite(siderealLongitudeDegrees)) {
    throw new TypeError("Sidereal longitude must be finite.");
  }
  const longitude = normalizeDegrees(siderealLongitudeDegrees);
  const rashiSignIndex = Math.floor(longitude / 30);
  const degreesInRashi = longitude - rashiSignIndex * 30;
  const scaledPart = degreesInRashi / (30 / 9);
  // Guard exact 3°20′ boundaries against IEEE-754 representation noise.
  const navamsaPartIndex = Math.min(8, Math.floor(scaledPart + 1e-12));
  const modality = rashiSignIndex % 3;
  const startSignIndex = modality === 0
    ? rashiSignIndex
    : modality === 1
      ? (rashiSignIndex + 8) % 12
      : (rashiSignIndex + 4) % 12;
  return {
    rashiSignIndex,
    navamsaPart: navamsaPartIndex + 1,
    navamsaSignIndex: (startSignIndex + navamsaPartIndex) % 12,
    degreesInNavamsaSign: Math.max(0, (scaledPart - navamsaPartIndex) * 30),
  };
}
