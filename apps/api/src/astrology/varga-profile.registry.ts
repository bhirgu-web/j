/**
 * Research-only catalogue for the sixteen requested Shodashavarga charts.
 *
 * Mapping implementation and tradition approval are tracked separately.
 * D2, D3, D4, D7 and D9 research algorithms are registered but remain non-approved and disabled.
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
  mappingConventionId: string | null;
  sourceReferenceIds: readonly string[];
  reviewerId: string | null;
  limitations: readonly string[];
}

const COMMON_LIMITATIONS = [
  "No divisional longitude mapping is implemented by this catalogue entry.",
  "Do not present a chart as calculated until a versioned, source-backed mapping is approved.",
  "Boundary behavior, sign parity, starting-sign rules and rounding must be tested per division.",
] as const;

const PROFILES: readonly VargaProfile[] = SHODASHAVARGA.map((item) => {
  const isRashi = item.division === 1;
  const isNavamsa = item.division === 9;
  const isHora = item.division === 2;
  const isDrekkana = item.division === 3;
  const isChaturthamsa = item.division === 4;
  const isSaptamsa = item.division === 7;
  const isDasamsa = item.division === 10;
  const isDwadasamsa = item.division === 12;
  const isShodasamsa = item.division === 16;
  const isVimsamsa = item.division === 20;
  const isChaturvimsamsa = item.division === 24;
  const isBhamsa = item.division === 27;
  const isTrimsamsa = item.division === 30;
  const isKhavedamsa = item.division === 40;
  const isAkshavedamsa = item.division === 45;
  const isShashtiamsa = item.division === 60;
  const isImplemented = isRashi || isNavamsa || isHora || isDrekkana || isChaturthamsa || isSaptamsa || isDasamsa || isDwadasamsa || isShodasamsa || isVimsamsa || isChaturvimsamsa || isBhamsa || isTrimsamsa || isKhavedamsa || isAkshavedamsa || isShashtiamsa;
  return {
    ...item,
    status: "research_only",
    mappingStatus: isImplemented ? "implemented" : "not_implemented",
    mappingConventionId: isRashi
      ? "d1-rashi-identity-mapping-research-v1"
      : isNavamsa
      ? "parashari-navamsa-nine-equal-segments-v1"
      : isHora ? "parashari-d2-odd-sun-even-moon-half-sign-v1"
      : isDrekkana ? "parashari-d3-same-fifth-ninth-equal-decans-v1"
      : isChaturthamsa ? "parashari-d4-same-fourth-seventh-tenth-equal-quarters-v1"
      : isSaptamsa ? "parashari-d7-odd-self-even-seventh-seven-equal-parts-v1"
      : isDasamsa ? "parashari-d10-odd-self-even-ninth-ten-equal-parts-v1"
      : isDwadasamsa ? "parashari-d12-same-sign-twelve-equal-parts-v1"
      : isShodasamsa ? "parashari-d16-movable-aries-fixed-leo-dual-sagittarius-sixteen-equal-parts-v1"
      : isVimsamsa ? "parashari-d20-movable-aries-fixed-sagittarius-dual-leo-twenty-equal-parts-v1"
      : isChaturvimsamsa ? "parashari-d24-odd-leo-even-cancer-twenty-four-equal-parts-v1"
      : isBhamsa ? "parashari-d27-element-fire-aries-earth-cancer-air-libra-water-capricorn-27-equal-parts-v1"
      : isTrimsamsa ? "parashari-d30-odd-even-unequal-five-lord-segments-v1"
      : isKhavedamsa ? "parashari-d40-odd-aries-even-libra-forty-equal-parts-v1"
      : isAkshavedamsa ? "parashari-d45-movable-aries-fixed-leo-dual-sagittarius-45-equal-parts-v1"
      : isShashtiamsa ? "bphs-d60-dual-convention-explicit-research-v1" : null,
    sourceReferenceIds: [],
    reviewerId: null,
    limitations: isRashi
      ? [
          "Research-only D1 identity mapping: supplied sidereal longitude is preserved without divisional redistribution.",
          "Accuracy depends on the upstream ephemeris, ayanamsha and birth-time provenance; not approved for authoritative customer reports.",
        ]
      : isNavamsa
      ? [
          "Research-only Parashari Navamsa implementation; source edition and practitioner approval are not yet recorded.",
          "Not enabled for customer-facing charts or reports.",
          "Birth-time sensitivity and downstream planetary-position provenance must be preserved.",
        ]
      : isDrekkana
        ? [
            "Research-only Parashari D3 mapping: first decanate to same sign, second to fifth sign, third to ninth sign.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isChaturthamsa
        ? [
            "Research-only Parashari D4 mapping: four equal quarters map to the same, fourth, seventh and tenth signs.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isSaptamsa
        ? [
            "Research-only Parashari D7 mapping: seven equal portions; odd signs count from self and even signs from the seventh sign.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isDasamsa
        ? [
            "Research-only Parashari D10 mapping: ten equal 3-degree portions; odd signs count from self and even signs from the ninth sign.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isDwadasamsa
        ? [
            "Research-only Parashari D12 mapping: twelve equal 2-degree-30-minute portions counted zodiacally from the natal sign.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isShodasamsa
        ? [
            "Research-only D16 mapping: sixteen equal portions; movable signs start from Aries, fixed signs from Leo and dual signs from Sagittarius.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isVimsamsa
        ? [
            "Research-only D20 mapping: twenty equal 1-degree-30-minute portions; movable signs start from Aries, fixed signs from Sagittarius and dual signs from Leo.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isChaturvimsamsa
        ? [
            "Research-only D24 mapping: twenty-four equal 1-degree-15-minute portions; odd signs start from Leo and even signs from Cancer.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isBhamsa
        ? [
            "Research-only D27 mapping: twenty-seven equal portions; fire starts from Aries, earth from Cancer, air from Libra and water from Capricorn.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isKhavedamsa
        ? [
            "Research-only D40 mapping: forty equal portions; odd signs start Aries and even signs start Libra.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isShashtiamsa
        ? [
            "Research-only D60 mapping returns both the literal Aries-based BPHS reading and natal-sign-count software reading; conventions can disagree.",
            "D60 is highly birth-time sensitive. Source interpretation and practitioner approval are pending; not enabled for authoritative customer reports.",
          ]
        : isAkshavedamsa
        ? [
            "Research-only D45 mapping: forty-five equal portions; movable signs start Aries, fixed signs Leo and dual signs Sagittarius.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isTrimsamsa
        ? [
            "Research-only D30 mapping: odd signs use 5/5/8/7/5-degree Mars-Saturn-Jupiter-Mercury-Venus segments; even signs use 5/7/8/5/5-degree Venus-Mercury-Jupiter-Saturn-Mars segments.",
            "Source edition and practitioner approval are not yet recorded; not enabled for customer-facing charts or reports.",
          ]
        : isHora
        ? [
            "Research-only Parashari D2 Hora mapping; source edition and practitioner approval are not yet recorded.",
            "Odd signs map first half to Leo/Sun and second half to Cancer/Moon; even signs reverse the order.",
            "Not enabled for customer-facing charts or reports.",
          ]
        : [...COMMON_LIMITATIONS],
  };
});

export function listVargaProfiles(): readonly VargaProfile[] {
  return PROFILES;
}

export function getVargaProfile(division: number): VargaProfile | undefined {
  if (!Number.isInteger(division)) return undefined;
  return PROFILES.find((profile) => profile.division === division);
}

export function isVargaProfileApproved(profile: VargaProfile | null | undefined): boolean {
  if (!profile || (profile.status !== "approved" && profile.status !== "enabled") ||
      profile.mappingStatus !== "verified" ||
      typeof profile.mappingConventionId !== "string" ||
      !profile.mappingConventionId.trim() ||
      typeof profile.reviewerId !== "string" ||
      !profile.reviewerId.trim() ||
      !Array.isArray(profile.sourceReferenceIds) ||
      profile.sourceReferenceIds.length === 0) {
    return false;
  }
  if (!profile.sourceReferenceIds.every(
    (sourceId) => typeof sourceId === "string" &&
      sourceId.trim().length > 0 && sourceId.length <= 160,
  )) {
    return false;
  }
  const normalizedSourceIds = profile.sourceReferenceIds.map((sourceId) => sourceId.trim());
  return new Set(normalizedSourceIds).size === normalizedSourceIds.length;
}

export function isVargaMappingApproved(division: number): boolean {
  return isVargaProfileApproved(getVargaProfile(division));
}
