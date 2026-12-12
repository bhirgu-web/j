/**
 * Research-only catalogue for the sixteen requested Shodashavarga charts.
 *
 * This registry deliberately does not implement divisional longitude mapping.
 * Each mapping remains blocked until its tradition, source edition, boundary
 * rules and practitioner reviewer are recorded in a separately versioned profile.
 */
export const VARGA_PROFILE_REGISTRY_VERSION = "1.0.0-research";

export const SHODASHAVARGA = [
  { division: 1, name: "Rashi" },
  { division: 2, name: "Hora" },
  { division: 3, name: "Drekkana" },
  { division: 4, name: "Chaturthamsa" },
  { division: 7, name: "Saptamsa" },
  { division: 9, name: "Navamsa" },
  { division: 10, name: "Dasamsa" },
  { division: 12, name: "Dwadasamsa" },
  { division: 16, name: "Shodasamsa" },
  { division: 20, name: "Vimsamsa" },
  { division: 24, name: "Chaturvimsamsa" },
  { division: 27, name: "Bhamsa" },
  { division: 30, name: "Trimsamsa" },
  { division: 40, name: "Khavedamsa" },
  { division: 45, name: "Akshavedamsa" },
  { division: 60, name: "Shashtiamsa" },
] as const;

export type VargaDivision = (typeof SHODASHAVARGA)[number]["division"];
export type VargaProfileStatus = "research_only" | "practitioner_review" | "approved" | "enabled" | "deprecated";

export interface VargaProfile {
  division: VargaDivision;
  name: (typeof SHODASHAVARGA)[number]["name"];
  status: VargaProfileStatus;
  mappingStatus: "not_implemented" | "implemented" | "verified";
  mappingConventionId: null;
  sourceReferenceIds: readonly string[];
  reviewerId: null;
  limitations: readonly string[];
}

const COMMON_LIMITATIONS = [
  "No divisional longitude mapping is implemented by this catalogue entry.",
  "Do not present a chart as calculated until a versioned, source-backed mapping is approved.",
  "Boundary behavior, sign parity, starting-sign rules and rounding must be tested per division.",
] as const;

const PROFILES: readonly VargaProfile[] = SHODASHAVARGA.map((item) => ({
  ...item,
  status: "research_only",
  mappingStatus: "not_implemented",
  mappingConventionId: null,
  sourceReferenceIds: [],
  reviewerId: null,
  limitations: [...COMMON_LIMITATIONS],
}));

export function listVargaProfiles(): readonly VargaProfile[] {
  return PROFILES;
}

export function getVargaProfile(division: number): VargaProfile | undefined {
  if (!Number.isInteger(division)) return undefined;
  return PROFILES.find((profile) => profile.division === division);
}

export function isVargaMappingApproved(division: number): boolean {
  const profile = getVargaProfile(division);
  return Boolean(
    profile &&
    profile.status !== "research_only" &&
    profile.mappingStatus !== "not_implemented" &&
    profile.mappingConventionId &&
    profile.sourceReferenceIds.length > 0 &&
    profile.reviewerId,
  );
}
