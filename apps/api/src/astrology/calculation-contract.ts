/**
 * Shared, immutable calculation metadata for Kundli and Panchang.
 *
 * This module records the conventions and provenance of a calculation. It does
 * not calculate astronomical values or certify a provider's accuracy.
 */
export type CalculationDomain = "kundli" | "panchang";
export type CalculationReleaseStatus = "research_only" | "practitioner_review" | "approved" | "enabled" | "deprecated";
export type PanchangProfileKind = "local_location" | "rashtriya_central_station";

export interface LocalCivilInput {
  date: string;
  time: string;
  timeZone: string;
  /** Resolved offset at the input instant, in seconds east of UTC. */
  utcOffsetSeconds: number;
}

export interface CalculationLocation {
  latitude: number;
  longitude: number;
  elevationMeters: number;
  sourceProvider: string;
  sourceReference: string;
}

export interface CalculationProfile {
  domain: CalculationDomain;
  profileId: string;
  profileVersion: string;
  releaseStatus: CalculationReleaseStatus;
  /** Required for Panchang; intentionally absent for Kundli profiles. */
  panchangKind?: PanchangProfileKind;
}

export interface CalculationConventions {
  zodiac?: "tropical" | "sidereal";
  ayanamsha?: string;
  ayanamshaVersion?: string;
  lunarNode?: "mean" | "true" | "not_applicable";
  houseSystem?: string;
  calendarRuleSet?: string;
  boundaryPolicy: string;
  roundingPolicy: string;
}

export interface CalculationProvenance {
  calculationId: string;
  schemaVersion: "1.0.0";
  calculationVersion: string;
  profile: CalculationProfile;
  /** Canonical UTC instant in ISO-8601 form, ending in Z. */
  utcInstant: string;
  /** Original wall-clock input, retained for reproducibility and display. */
  localInput: LocalCivilInput;
  location: CalculationLocation;
  provider: {
    name: string;
    version: string;
  };
  conventions: CalculationConventions;
  warnings: readonly string[];
  limitations: readonly string[];
  generatedAtUtc: string;
}

export class CalculationContractError extends TypeError {
  constructor(message: string) {
    super(message);
    this.name = "CalculationContractError";
  }
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 200) {
    throw new CalculationContractError(`${field} is required.`);
  }
  return value.trim();
}

function isCanonicalUtc(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

/**
 * Validates the shared provenance envelope before it is persisted or attached
 * to a report. It deliberately does not silently supply missing coordinates,
 * timezones, profile identifiers, provider versions or calculation settings.
 */
export function validateCalculationProvenance(input: CalculationProvenance): CalculationProvenance {
  if (!input || typeof input !== "object") {
    throw new CalculationContractError("Calculation provenance is required.");
  }
  requiredText(input.calculationId, "Calculation ID");
  requiredText(input.calculationVersion, "Calculation version");
  if (input.schemaVersion !== "1.0.0") {
    throw new CalculationContractError("Unsupported calculation metadata schema version.");
  }
  if (!input.profile || !["kundli", "panchang"].includes(input.profile.domain)) {
    throw new CalculationContractError("A supported calculation domain is required.");
  }
  requiredText(input.profile.profileId, "Profile ID");
  requiredText(input.profile.profileVersion, "Profile version");
  if (!["research_only", "practitioner_review", "approved", "enabled", "deprecated"].includes(input.profile.releaseStatus)) {
    throw new CalculationContractError("A valid release status is required.");
  }
  if (input.profile.domain === "panchang" && !["local_location", "rashtriya_central_station"].includes(input.profile.panchangKind ?? "")) {
    throw new CalculationContractError("Panchang calculations must declare either local_location or rashtriya_central_station profile kind.");
  }
  if (input.profile.domain === "kundli" && input.profile.panchangKind !== undefined) {
    throw new CalculationContractError("Kundli profiles cannot declare a Panchang profile kind.");
  }
  if (!isCanonicalUtc(input.utcInstant)) {
    throw new CalculationContractError("Calculation instant must be a canonical ISO-8601 UTC timestamp.");
  }
  if (!input.localInput || typeof input.localInput !== "object") {
    throw new CalculationContractError("Original local civil-time input is required.");
  }
  const localDate = requiredText(input.localInput.date, "Local input date");
  const localTime = requiredText(input.localInput.time, "Local input time");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate) || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(localTime)) {
    throw new CalculationContractError("Local input date/time must use YYYY-MM-DD and HH:mm[:ss] formats.");
  }
  const timeZone = requiredText(input.localInput.timeZone, "IANA timezone");
  let localFormatter: Intl.DateTimeFormat;
  try {
    localFormatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  } catch {
    throw new CalculationContractError("Local input must use a valid IANA timezone.");
  }
  if (!Number.isInteger(input.localInput.utcOffsetSeconds) || Math.abs(input.localInput.utcOffsetSeconds) > 86400) {
    throw new CalculationContractError("Resolved UTC offset must be an integer number of seconds within one day.");
  }
  const instant = new Date(input.utcInstant);
  const parts = localFormatter.formatToParts(instant);
  const part = (key: string) => parts.find((entry) => entry.type === key)?.value ?? "";
  const resolvedDate = `${part("year")}-${part("month")}-${part("day")}`;
  const resolvedTime = `${part("hour")}:${part("minute")}:${part("second")}`;
  const expectedTime = localTime.length === 5 ? localTime + ":00" : localTime;
  if (resolvedDate !== localDate || resolvedTime !== expectedTime) {
    throw new CalculationContractError("Local civil input does not match the supplied UTC instant in the declared IANA timezone.");
  }
  const utcAsLocal = Date.UTC(Number(part("year")), Number(part("month")) - 1, Number(part("day")), Number(part("hour")), Number(part("minute")), Number(part("second")));
  // LocalCivilInput is second-precision; ignore UTC fractional milliseconds when deriving its offset.
  const instantAtSecondPrecision = Math.floor(instant.getTime() / 1000) * 1000;
  const actualOffsetSeconds = (utcAsLocal - instantAtSecondPrecision) / 1000;
  if (actualOffsetSeconds !== input.localInput.utcOffsetSeconds) {
    throw new CalculationContractError("Resolved UTC offset does not match the IANA timezone rules at the supplied instant.");
  }
  if (!input.location || typeof input.location !== "object") {
    throw new CalculationContractError("Resolved calculation location and its provenance are required.");
  }
  if (!Number.isFinite(input.location.latitude) || input.location.latitude < -90 || input.location.latitude > 90) {
    throw new CalculationContractError("Latitude must be between -90 and 90 degrees.");
  }
  if (!Number.isFinite(input.location.longitude) || input.location.longitude < -180 || input.location.longitude > 180) {
    throw new CalculationContractError("Longitude must be between -180 and 180 degrees.");
  }
  if (!Number.isFinite(input.location.elevationMeters) || input.location.elevationMeters < -500 || input.location.elevationMeters > 9000) {
    throw new CalculationContractError("Elevation must be between -500 and 9000 metres.");
  }
  requiredText(input.location.sourceProvider, "Location source provider");
  requiredText(input.location.sourceReference, "Location source reference");
  requiredText(input.provider?.name, "Calculation provider");
  requiredText(input.provider?.version, "Calculation provider version");
  if (!input.conventions || typeof input.conventions !== "object") {
    throw new CalculationContractError("Calculation conventions are required.");
  }
  if (input.conventions.zodiac !== undefined && !["tropical", "sidereal"].includes(input.conventions.zodiac)) {
    throw new CalculationContractError("Zodiac convention must be tropical or sidereal.");
  }
  if (input.conventions.lunarNode !== undefined && !["mean", "true", "not_applicable"].includes(input.conventions.lunarNode)) {
    throw new CalculationContractError("Lunar-node convention must be mean, true or not_applicable.");
  }
  for (const [field, value] of [
    ["Ayanamsha", input.conventions.ayanamsha],
    ["Ayanamsha version", input.conventions.ayanamshaVersion],
    ["House system", input.conventions.houseSystem],
    ["Calendar rule set", input.conventions.calendarRuleSet],
  ] as const) {
    if (value !== undefined) requiredText(value, field);
  }
  requiredText(input.conventions.boundaryPolicy, "Boundary policy");
  requiredText(input.conventions.roundingPolicy, "Rounding policy");
  if (!Array.isArray(input.warnings) || !Array.isArray(input.limitations)) {
    throw new CalculationContractError("Warnings and limitations must be explicit arrays (empty when none apply).");
  }
  for (const [field, entries] of [["warnings", input.warnings], ["limitations", input.limitations]] as const) {
    if (entries.length > 100) {
      throw new CalculationContractError(`${field} must contain at most 100 entries.`);
    }
    for (const entry of entries) {
      if (typeof entry !== "string" || entry.trim().length === 0 || entry.length > 1000) {
        throw new CalculationContractError(`${field} entries must be non-empty strings of at most 1000 characters.`);
      }
    }
  }
  if (!isCanonicalUtc(input.generatedAtUtc)) {
    throw new CalculationContractError("Generated-at value must be a canonical ISO-8601 UTC timestamp.");
  }
  return input;
}
