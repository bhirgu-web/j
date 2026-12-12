import {
  CalculationDomain,
  CalculationProfile,
  PanchangProfileKind,
} from "./calculation-contract";

export interface RegisteredCalculationProfile extends CalculationProfile {
  displayName: string;
  description: string;
  conventions: Readonly<{
    zodiac?: "tropical" | "sidereal";
    ayanamsha?: string;
    ayanamshaVersion?: string;
    lunarNode?: "mean" | "true" | "not_applicable";
    houseSystem?: string;
    calendarRuleSet?: string;
    boundaryPolicy: string;
    roundingPolicy: string;
  }>;
  limitations: readonly string[];
}

/**
 * Explicit, versioned profile catalogue. Entries remain research-only until
 * separately reviewed and approved; registration is not runtime activation.
 */
const PROFILES: readonly RegisteredCalculationProfile[] = Object.freeze([
  {
    domain: "kundli",
    profileId: "kundli-lahiri-research",
    profileVersion: "1.0.0",
    releaseStatus: "research_only",
    displayName: "Kundli — Lahiri research profile",
    description: "Research profile only; its ayanamsha implementation is not certified as the official IAE Lahiri model.",
    conventions: {
      zodiac: "sidereal",
      ayanamsha: "lahiri-linearized-mean-j2000-tt-v2",
      ayanamshaVersion: "research-v2",
      lunarNode: "mean",
      houseSystem: "whole-sign",
      boundaryPolicy: "exact-boundary-policy-required",
      roundingPolicy: "retain-full-precision-internally",
    },
    limitations: ["Not practitioner-approved.", "Ayanamsha implementation is a research approximation."],
  },
  {
    domain: "panchang",
    profileId: "panchang-local-location-research",
    profileVersion: "1.0.0",
    releaseStatus: "research_only",
    panchangKind: "local_location" satisfies PanchangProfileKind,
    displayName: "Panchang — local location",
    description: "Location-specific Panchang profile; requires an explicitly resolved place and timezone.",
    conventions: {
      zodiac: "sidereal",
      ayanamsha: "lahiri-research",
      ayanamshaVersion: "research-v1",
      lunarNode: "not_applicable",
      calendarRuleSet: "local-location-research-v1",
      boundaryPolicy: "transition-instant-inclusive-next-period",
      roundingPolicy: "retain-full-precision-internally",
    },
    limitations: ["Research-only; local observance rules require regional review."],
  },
  {
    domain: "panchang",
    profileId: "panchang-rashtriya-central-station-research",
    profileVersion: "1.0.0",
    releaseStatus: "research_only",
    panchangKind: "rashtriya_central_station",
    displayName: "Rashtriya Panchang — Central Station reference",
    description: "Separate national reference profile; must not be substituted for a local-location Panchang.",
    conventions: {
      zodiac: "sidereal",
      ayanamsha: "rashtriya-rule-set-pending-verification",
      ayanamshaVersion: "pending",
      lunarNode: "not_applicable",
      calendarRuleSet: "rashtriya-panchang-research-v1",
      boundaryPolicy: "official-rule-reference-required",
      roundingPolicy: "retain-full-precision-internally",
    },
    limitations: ["Research-only; official rule-by-rule implementation and validation remain pending."],
  },
]);

function profileKey(domain: CalculationDomain, profileId: string, profileVersion: string): string {
  return domain + ":" + profileId + "@" + profileVersion;
}

const PROFILE_INDEX = new Map<string, RegisteredCalculationProfile>();
for (const profile of PROFILES) {
  const key = profileKey(profile.domain, profile.profileId, profile.profileVersion);
  if (PROFILE_INDEX.has(key)) {
    throw new TypeError(`Duplicate calculation profile registration: ${key}`);
  }
  PROFILE_INDEX.set(key, profile);
}

export function listCalculationProfiles(domain?: CalculationDomain): readonly RegisteredCalculationProfile[] {
  return PROFILES.filter((profile) => domain === undefined || profile.domain === domain);
}

export function findCalculationProfile(
  domain: CalculationDomain,
  profileId: string,
  profileVersion: string,
): RegisteredCalculationProfile | undefined {
  return PROFILE_INDEX.get(profileKey(domain, profileId, profileVersion));
}

/** Creates the metadata value expected by the calculation contract. */
export function toCalculationProfile(profile: RegisteredCalculationProfile): CalculationProfile {
  return {
    domain: profile.domain,
    profileId: profile.profileId,
    profileVersion: profile.profileVersion,
    releaseStatus: profile.releaseStatus,
    ...(profile.panchangKind === undefined ? {} : { panchangKind: profile.panchangKind }),
  };
}
