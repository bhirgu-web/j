/**
 * Research-only birth-context contract for Shadbala input preparation.
 *
 * This validates reproducibility and temporal context. It does not calculate
 * any Bala component, infer sunrise/sunset, or approve a classical convention.
 */
import {
  validateCalculationProvenance,
  type CalculationProvenance,
} from "./calculation-contract";

export const SHADBALA_INPUT_CONTEXT_VERSION = "shadbala-input-context-v1";
export const SHADBALA_INPUT_CONTEXT_STATUS = "research_only" as const;

export interface ShadbalaSolarEvent {
  utcInstant: string;
  algorithmId: string;
  sourceReferenceIds: string[];
}

export interface ShadbalaBirthInputContext {
  provenance: CalculationProvenance;
  sunrise: ShadbalaSolarEvent;
  sunset: ShadbalaSolarEvent;
}

export type ShadbalaBirthSolarPhase =
  | "before_sunrise"
  | "sunrise_boundary"
  | "daytime"
  | "sunset_boundary"
  | "after_sunset";

export interface ValidatedShadbalaBirthInputContext {
  version: typeof SHADBALA_INPUT_CONTEXT_VERSION;
  releaseStatus: typeof SHADBALA_INPUT_CONTEXT_STATUS;
  birthUtcInstant: string;
  localBirth: CalculationProvenance["localInput"];
  location: CalculationProvenance["location"];
  profileId: string;
  profileVersion: string;
  sunrise: ShadbalaSolarEvent;
  sunset: ShadbalaSolarEvent;
  birthSolarPhase: ShadbalaBirthSolarPhase;
  /** Descriptive solar period only; exact sunrise/sunset boundaries remain unresolved. */
  birthSolarPeriod: "day" | "night" | "boundary_unresolved";
  limitations: string[];
}

function isCanonicalUtc(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

function validateSolarEvent(
  event: ShadbalaSolarEvent,
  name: "sunrise" | "sunset",
  localDate: string,
  timeZone: string,
): ShadbalaSolarEvent {
  if (!event || typeof event !== "object" || Array.isArray(event)) {
    throw new TypeError(name + " event is required.");
  }
  if (!isCanonicalUtc(event.utcInstant)) {
    throw new TypeError(name + " must be a canonical ISO-8601 UTC instant.");
  }
  if (typeof event.algorithmId !== "string" || !event.algorithmId.trim() || event.algorithmId.length > 160) {
    throw new TypeError(name + " requires a bounded algorithm identifier.");
  }
  if (!Array.isArray(event.sourceReferenceIds) || event.sourceReferenceIds.length === 0 || event.sourceReferenceIds.length > 50) {
    throw new TypeError(name + " requires one or more source reference IDs.");
  }
  const refs = event.sourceReferenceIds.map((ref) => {
    if (typeof ref !== "string" || !ref.trim() || ref.length > 200) {
      throw new TypeError(name + " source reference IDs must be non-empty bounded strings.");
    }
    return ref.trim();
  });
  if (new Set(refs).size !== refs.length) {
    throw new TypeError(name + " source reference IDs must be unique.");
  }

  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    });
  } catch {
    throw new TypeError("A valid IANA timezone is required for solar event validation.");
  }
  const parts = formatter.formatToParts(new Date(event.utcInstant));
  const part = (key: string) => parts.find((item) => item.type === key)?.value ?? "";
  const eventDate = part("year") + "-" + part("month") + "-" + part("day");
  if (eventDate !== localDate) {
    throw new RangeError(name + " must fall within the birth local civil date.");
  }
  return {
    utcInstant: event.utcInstant,
    algorithmId: event.algorithmId.trim(),
    sourceReferenceIds: refs,
  };
}

function classifyBirthSolarPhase(
  birthUtcInstant: string,
  sunriseUtcInstant: string,
  sunsetUtcInstant: string,
): ShadbalaBirthSolarPhase {
  const birth = Date.parse(birthUtcInstant);
  const sunrise = Date.parse(sunriseUtcInstant);
  const sunset = Date.parse(sunsetUtcInstant);
  if (birth < sunrise) return "before_sunrise";
  if (birth === sunrise) return "sunrise_boundary";
  if (birth < sunset) return "daytime";
  if (birth === sunset) return "sunset_boundary";
  return "after_sunset";
}

/**
 * Validates the original local birth-time provenance and source-backed local
 * sunrise/sunset events needed before a Kala Bala calculator can be selected.
 */
export function validateShadbalaBirthInputContext(
  input: ShadbalaBirthInputContext,
): ValidatedShadbalaBirthInputContext {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Shadbala birth input context is required.");
  }
  const provenance = validateCalculationProvenance(input.provenance);
  if (provenance.profile.domain !== "kundli") {
    throw new TypeError("Shadbala birth context requires a Kundli calculation profile.");
  }
  const sunrise = validateSolarEvent(
    input.sunrise,
    "sunrise",
    provenance.localInput.date,
    provenance.localInput.timeZone,
  );
  const sunset = validateSolarEvent(
    input.sunset,
    "sunset",
    provenance.localInput.date,
    provenance.localInput.timeZone,
  );
  if (Date.parse(sunrise.utcInstant) >= Date.parse(sunset.utcInstant)) {
    throw new RangeError("Sunrise must occur before sunset for the declared local civil date.");
  }

  return {
    version: SHADBALA_INPUT_CONTEXT_VERSION,
    releaseStatus: SHADBALA_INPUT_CONTEXT_STATUS,
    birthUtcInstant: provenance.utcInstant,
    localBirth: { ...provenance.localInput },
    location: { ...provenance.location },
    profileId: provenance.profile.profileId,
    profileVersion: provenance.profile.profileVersion,
    sunrise,
    sunset,
    birthSolarPhase: classifyBirthSolarPhase(
      provenance.utcInstant,
      sunrise.utcInstant,
      sunset.utcInstant,
    ),
    birthSolarPeriod: (() => {
      const phase = classifyBirthSolarPhase(
        provenance.utcInstant,
        sunrise.utcInstant,
        sunset.utcInstant,
      );
      if (phase === "daytime") return "day" as const;
      if (phase === "before_sunrise" || phase === "after_sunset") return "night" as const;
      return "boundary_unresolved" as const;
    })(),
    limitations: [
      "This contract validates inputs only; it does not calculate Kala Bala or any other Shadbala component.",
      "Sunrise and sunset must be independently calculated and source-backed for the exact birth location and local date.",
      "The descriptive day/night period is derived from supplied sunrise and sunset; exact boundary instants remain unresolved and no Kala Bala score is assigned.",
      "The birth may occur before sunrise or after sunset; no daytime assumption is made.",
      "No classical scoring convention, minimum strength threshold, or practitioner approval is implied.",
      "Research-only; not suitable for customer-facing strength totals.",
    ],
  };
}


/**
 * Adapts validated solar context to the Nathonnata day/night input.
 * Exact sunrise/sunset instants are intentionally rejected until a selected
 * tradition defines their boundary treatment.
 */
export function toNathonnataSolarPeriod(
  context: ValidatedShadbalaBirthInputContext,
): "day" | "night" {
  if (!context || typeof context !== "object" ||
      context.version !== SHADBALA_INPUT_CONTEXT_VERSION ||
      context.releaseStatus !== SHADBALA_INPUT_CONTEXT_STATUS) {
    throw new TypeError("A validated research-only Shadbala birth context is required.");
  }
  const { birthUtcInstant, sunrise, sunset, birthSolarPhase, birthSolarPeriod } = context;
  if (!isCanonicalUtc(birthUtcInstant) ||
      !sunrise || !isCanonicalUtc(sunrise.utcInstant) ||
      !sunset || !isCanonicalUtc(sunset.utcInstant)) {
    throw new TypeError("Nathonnata adapter requires canonical birth, sunrise and sunset UTC instants.");
  }
  if (Date.parse(sunrise.utcInstant) >= Date.parse(sunset.utcInstant)) {
    throw new RangeError("Nathonnata adapter requires sunrise before sunset.");
  }
  const expectedPhase = classifyBirthSolarPhase(
    birthUtcInstant, sunrise.utcInstant, sunset.utcInstant,
  );
  const expectedPeriod = expectedPhase === "daytime" ? "day" :
    expectedPhase === "before_sunrise" || expectedPhase === "after_sunset" ? "night" :
    "boundary_unresolved";
  if (birthSolarPhase !== expectedPhase || birthSolarPeriod !== expectedPeriod) {
    throw new TypeError("Nathonnata adapter rejected inconsistent solar phase metadata.");
  }
  if (birthSolarPeriod === "boundary_unresolved") {
    throw new RangeError("Nathonnata day/night period is unresolved at the exact sunrise/sunset boundary.");
  }
  return birthSolarPeriod;
}
