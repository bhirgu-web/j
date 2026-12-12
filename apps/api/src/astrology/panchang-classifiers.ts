import { calculateLinearizedLahiriAyanamsha, classifyTithi } from "./kundli-calculation";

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


const VARA_NAMES = [
  { name: "Ravivara", nameHi: "रविवार" },
  { name: "Somavara", nameHi: "सोमवार" },
  { name: "Mangalavara", nameHi: "मंगलवार" },
  { name: "Budhavara", nameHi: "बुधवार" },
  { name: "Guruvara", nameHi: "गुरुवार" },
  { name: "Shukravara", nameHi: "शुक्रवार" },
  { name: "Shanivara", nameHi: "शनिवार" },
] as const;

export interface VaraClassification {
  /** One-based weekday ordinal: Sunday=1 through Saturday=7. */
  ordinal: number;
  name: (typeof VARA_NAMES)[number]["name"];
  nameHi: (typeof VARA_NAMES)[number]["nameHi"];
}

/**
 * Classifies the traditional weekday (Vara) for a local civil date.
 * Hindu day assignment is anchored to the local sunrise; this helper is
 * called only after sunrise has been successfully calculated for that date.
 */
export function classifyVara(localDate: string): VaraClassification {
  if (typeof localDate !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(localDate)) {
    throw new TypeError("A valid local calendar date in YYYY-MM-DD format is required for Vara.");
  }
  const instant = new Date(`${localDate}T00:00:00.000Z`);
  if (!Number.isFinite(instant.getTime()) || instant.toISOString().slice(0, 10) !== localDate) {
    throw new TypeError("A valid local calendar date in YYYY-MM-DD format is required for Vara.");
  }
  const day = instant.getUTCDay();
  const vara = VARA_NAMES[day];
  return { ordinal: day + 1, ...vara };
}
