import { calculateLinearizedLahiriAyanamsha, classifyTithi, classifySiderealCoordinate } from "./kundli-calculation";

const KARANA_NAMES = [
  "Kimstughna",
  "Bava",
  "Balava",
  "Kaulava",
  "Taitila",
  "Garaja",
  "Vanija",
  "Vishti",
  "Shakuni",
  "Chatushpada",
  "Naga",
] as const;

const YOGA_NAMES = [
  "Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana",
  "Atiganda", "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi",
  "Dhruva", "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata",
  "Variyana", "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha",
  "Shukla", "Brahma", "Indra", "Vaidhriti",
] as const;

function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
}

export interface KaranaClassification {
  /** One-based half-tithi ordinal in the 60-part lunar cycle. */
  ordinal: number;
  name: (typeof KARANA_NAMES)[number];
  tithiHalf: "first" | "second";
  elongationDegrees: number;
}

export interface YogaClassification {
  ordinal: number;
  name: (typeof YOGA_NAMES)[number];
  sumOfSiderealLongitudesDegrees: number;
}

/**
 * Classifies the half-tithi (6-degree Moon-Sun elongation segment) into one
 * of the 60 traditional karana positions. The first and final four positions
 * use fixed karanas; the seven movable karanas repeat eight times.
 */
export function classifyKarana(elongation: number): KaranaClassification {
  if (!Number.isFinite(elongation)) {
    throw new TypeError("Moon-Sun elongation must be a finite number.");
  }
  const elongationDegrees = normalizeDegrees(elongation);
  const index = Math.min(59, Math.floor((elongationDegrees + 1e-12) / 6));
  let name: (typeof KARANA_NAMES)[number];
  if (index === 0) name = "Kimstughna";
  else if (index <= 56) name = KARANA_NAMES[1 + ((index - 1) % 7)];
  else name = KARANA_NAMES[8 + (index - 57)];

  return {
    ordinal: index + 1,
    name,
    tithiHalf: index % 2 === 0 ? "first" : "second",
    elongationDegrees,
  };
}

/**
 * Classifies Nitya Yoga from the sum of geocentric sidereal Sun and Moon
 * longitudes, divided into 27 equal 13°20' segments.
 */
export function classifyNityaYoga(
  sunTropicalLongitude: number,
  moonTropicalLongitude: number,
  instant: Date,
): YogaClassification {
  if (!Number.isFinite(sunTropicalLongitude) || !Number.isFinite(moonTropicalLongitude)) {
    throw new TypeError("Sun and Moon longitudes must be finite numbers.");
  }
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError("A valid instant is required for the ayanamsha.");
  }
  const ayanamsha = calculateLinearizedLahiriAyanamsha(instant);
  const sum = normalizeDegrees(sunTropicalLongitude + moonTropicalLongitude - 2 * ayanamsha);
  const index = Math.min(26, Math.floor((sum * 27 + 1e-10) / 360));
  return {
    ordinal: index + 1,
    name: YOGA_NAMES[index],
    sumOfSiderealLongitudesDegrees: sum,
  };
}

/** Small pure helper shared by Panchang output and boundary tests. */
export function classifyPanchangTithi(elongation: number): ReturnType<typeof classifyTithi> {
  return classifyTithi(elongation);
}

const NAKSHATRA_LORDS = [
  { name: "Ketu", nameHi: "केतु" },
  { name: "Venus", nameHi: "शुक्र" },
  { name: "Sun", nameHi: "सूर्य" },
  { name: "Moon", nameHi: "चन्द्र" },
  { name: "Mars", nameHi: "मंगल" },
  { name: "Rahu", nameHi: "राहु" },
  { name: "Jupiter", nameHi: "गुरु" },
  { name: "Saturn", nameHi: "शनि" },
  { name: "Mercury", nameHi: "बुध" },
] as const;

export interface NakshatraPadaClassification {
  ordinal: number;
  name: string;
  pada: number;
  lord: (typeof NAKSHATRA_LORDS)[number]["name"];
  lordHi: (typeof NAKSHATRA_LORDS)[number]["nameHi"];
  siderealMoonLongitudeDegrees: number;
}

/** Classifies the Moon's sidereal longitude into one of 27 nakshatras and four padas. */
export function classifyNakshatraPada(
  moonTropicalLongitude: number,
  instant: Date,
): NakshatraPadaClassification {
  if (!Number.isFinite(moonTropicalLongitude)) {
    throw new TypeError("Moon longitude must be a finite number.");
  }
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError("A valid instant is required for nakshatra ayanamsha.");
  }
  const ayanamsha = calculateLinearizedLahiriAyanamsha(instant);
  const sidereal = normalizeDegrees(moonTropicalLongitude - ayanamsha);
  const coordinate = classifySiderealCoordinate(sidereal);
  return {
    ordinal: coordinate.nakshatraIndex,
    name: coordinate.nakshatra,
    pada: coordinate.pada,
    lord: NAKSHATRA_LORDS[(coordinate.nakshatraIndex - 1) % 9].name,
    lordHi: NAKSHATRA_LORDS[(coordinate.nakshatraIndex - 1) % 9].nameHi,
    siderealMoonLongitudeDegrees: sidereal,
  };
}
