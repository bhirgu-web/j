export type BirthPlaceLocalityType = "other";

/** GeoNames PPL feature codes do not prove a village/town/city classification. */
export function classifyGeoNamesLocalityType(_featureCode: string): BirthPlaceLocalityType {
  return "other";
}
