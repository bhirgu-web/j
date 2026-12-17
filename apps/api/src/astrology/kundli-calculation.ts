import * as Astronomy from "astronomy-engine";
import { validateCalculationProvenance, type CalculationProvenance } from "./calculation-contract";
import {
  calculateGeocentricTropicalLongitude,
  EphemerisBody,
} from "./astronomy-engine.provider";
import { calculateApparentMotion } from "./apparent-motion";
import { calculateNavamsaResearch } from "./varga-navamsa.research";
import { calculateHoraVargaResearch } from "./varga-hora.research";
import { calculateDrekkanaResearch } from "./varga-drekkana.research";
import { calculateChaturthamsaResearch } from "./varga-chaturthamsa.research";
import { calculateSaptamsaResearch } from "./varga-saptamsa.research";
import { calculateDasamsaResearch } from "./varga-dasamsa.research";
import { calculateDwadasamsaResearch } from "./varga-dwadasamsa.research";
import { calculateShodasamsaResearch } from "./varga-shodasamsa.research";
import { calculateVimsamsaResearch } from "./varga-vimsamsa.research";
import { calculateChaturvimsamsaResearch } from "./varga-chaturvimsamsa.research";
import { calculateBhamsaResearch } from "./varga-bhamsa.research";
import { calculateTrimsamsaResearch } from "./varga-trimsamsa.research";
import { calculateKhavedamsaResearch } from "./varga-khavedamsa.research";
import { calculateAkshavedamsaResearch } from "./varga-akshavedamsa.research";
import { calculateShashtiamsaResearch } from "./varga-shashtiamsa.research";
import { calculateAshtakavargaResearch } from "./ashtakavarga.research";
import { buildKundliChartLayout } from "./kundli-chart-layout";
import { classifyGrahaDignity } from "./graha-dignity.research";
import { calculateGrahaDrishtiResearch } from "./graha-drishti.research";
import { calculateGrahaConjunctionsResearch } from "./graha-conjunctions.research";
import { calculateBhavaLordshipResearch } from "./bhava-lordship.research";
import { calculateNaisargikaBalaResearch } from "./shadbala-naisargika.research";
import { buildShadbalaReadinessResearch } from "./shadbala-readiness.research";
import { calculateVimshottariActivePeriods } from "./vimshottari-active-periods";
import { calculateVimshottariBirthPreview } from "./vimshottari-birth-preview";

export const KUNDLI_ENGINE_VERSION = "0.1.0-research";
export const AYANAMSHA_ALGORITHM = "lahiri-linearized-mean-j2000-tt-v2";
export const HOUSE_SYSTEM = "whole-sign";

const RASHIS = [
  { code: "mesha", nameHi: "मेष", nameEn: "Aries" },
  { code: "vrishabha", nameHi: "वृषभ", nameEn: "Taurus" },
  { code: "mithuna", nameHi: "मिथुन", nameEn: "Gemini" },
  { code: "karka", nameHi: "कर्क", nameEn: "Cancer" },
  { code: "simha", nameHi: "सिंह", nameEn: "Leo" },
  { code: "kanya", nameHi: "कन्या", nameEn: "Virgo" },
  { code: "tula", nameHi: "तुला", nameEn: "Libra" },
  { code: "vrishchika", nameHi: "वृश्चिक", nameEn: "Scorpio" },
  { code: "dhanu", nameHi: "धनु", nameEn: "Sagittarius" },
  { code: "makara", nameHi: "मकर", nameEn: "Capricorn" },
  { code: "kumbha", nameHi: "कुम्भ", nameEn: "Aquarius" },
  { code: "meena", nameHi: "मीन", nameEn: "Pisces" },
] as const;

const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni",
  "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha",
  "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha",
  "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada",
  "Uttara Bhadrapada", "Revati",
] as const;

const SIGN_LORDS = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"] as const;
const NAKSHATRA_LORDS = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"] as const;

const TITHIS = [
  "Pratipada", "Dvitiya", "Tritiya", "Chaturthi", "Panchami",
  "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
  "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima",
] as const;

export interface KundliResearchInput {
  utcInstant: string;
  latitude: number;
  longitude: number;
  runtimeVersions?: { node: string | null; icu: string | null; timeZoneDatabase: string | null };
  /** Optional, explicitly resolved source-backed birth metadata. */
  provenance?: CalculationProvenance;
}

export interface SiderealCoordinate {
  longitudeDegrees: number;
  sign: (typeof RASHIS)[number];
  degreesInSign: number;
  nakshatra: string;
  nakshatraIndex: number;
  nakshatraLord: (typeof NAKSHATRA_LORDS)[number];
  signLord: (typeof SIGN_LORDS)[number];
  degreesMinutesSeconds: { degrees: number; minutes: number; seconds: number };
  pada: number;
}

type KundliPlanet = SiderealCoordinate & {
  dignity?: ReturnType<typeof classifyGrahaDignity>;
  naisargikaBala?: ReturnType<typeof calculateNaisargikaBalaResearch>;
  shadbalaReadiness?: ReturnType<typeof buildShadbalaReadinessResearch>;
  navamsa: ReturnType<typeof calculateNavamsaResearch>;
  hora: ReturnType<typeof calculateHoraVargaResearch>;
  drekkana: ReturnType<typeof calculateDrekkanaResearch>;
  chaturthamsa: ReturnType<typeof calculateChaturthamsaResearch>;
  saptamsa: ReturnType<typeof calculateSaptamsaResearch>;
  dasamsa: ReturnType<typeof calculateDasamsaResearch>;
  dwadasamsa: ReturnType<typeof calculateDwadasamsaResearch>;
  shodasamsa: ReturnType<typeof calculateShodasamsaResearch>;
  vimsamsa: ReturnType<typeof calculateVimsamsaResearch>;
  chaturvimsamsa: ReturnType<typeof calculateChaturvimsamsaResearch>;
  bhamsa: ReturnType<typeof calculateBhamsaResearch>;
  trimsamsa: ReturnType<typeof calculateTrimsamsaResearch>;
  khavedamsa: ReturnType<typeof calculateKhavedamsaResearch>;
  akshavedamsa: ReturnType<typeof calculateAkshavedamsaResearch>;
  shashtiamsa: ReturnType<typeof calculateShashtiamsaResearch>;
  body: EphemerisBody | "rahu" | "ketu";
  motion: "direct" | "retrograde" | "stationary" | "node";
  dailyMotionDegrees?: number;
  wholeSignHouse: number;
};

export interface KundliResearchPreview {
  releaseStatus: "research_only";
  /** Present only when caller supplies and validates original birth provenance. */
  calculationProvenance?: CalculationProvenance;
  engineVersion: string;
  provider: "astronomy-engine";
  providerVersion: "2.1.19";
  runtimeVersions: { node: string | null; icu: string | null; timeZoneDatabase: string | null };
  utcInstant: string;
  coordinates: { latitude: number; longitude: number };
  settings: {
    zodiac: "sidereal";
    ayanamsha: typeof AYANAMSHA_ALGORITHM;
    houseSystem: typeof HOUSE_SYSTEM;
    lunarNode: "mean";
    positionOrigin: "geocentric";
  };
  ayanamshaDegrees: number;
  ascendant: SiderealCoordinate & { navamsa: ReturnType<typeof calculateNavamsaResearch>; hora: ReturnType<typeof calculateHoraVargaResearch>; drekkana: ReturnType<typeof calculateDrekkanaResearch>; chaturthamsa: ReturnType<typeof calculateChaturthamsaResearch>; saptamsa: ReturnType<typeof calculateSaptamsaResearch>; dasamsa: ReturnType<typeof calculateDasamsaResearch>; dwadasamsa: ReturnType<typeof calculateDwadasamsaResearch>; shodasamsa: ReturnType<typeof calculateShodasamsaResearch>; vimsamsa: ReturnType<typeof calculateVimsamsaResearch>; chaturvimsamsa: ReturnType<typeof calculateChaturvimsamsaResearch>; bhamsa: ReturnType<typeof calculateBhamsaResearch>; trimsamsa: ReturnType<typeof calculateTrimsamsaResearch>; khavedamsa: ReturnType<typeof calculateKhavedamsaResearch>; akshavedamsa: ReturnType<typeof calculateAkshavedamsaResearch>; shashtiamsa: ReturnType<typeof calculateShashtiamsaResearch>; wholeSignHouse: 1 };
  planets: KundliPlanet[];
  ashtakavarga: ReturnType<typeof calculateAshtakavargaResearch>;
  chartLayouts: {
    northIndian: ReturnType<typeof buildKundliChartLayout>;
    southIndian: ReturnType<typeof buildKundliChartLayout>;
  };
  vargaChartLayouts: Record<string, {
    northIndian: ReturnType<typeof buildKundliChartLayout>;
    southIndian: ReturnType<typeof buildKundliChartLayout>;
    alternateNorthIndian?: ReturnType<typeof buildKundliChartLayout>;
    alternateSouthIndian?: ReturnType<typeof buildKundliChartLayout>;
  }>;
  grahaDrishti: ReturnType<typeof calculateGrahaDrishtiResearch>;
  grahaConjunctions: ReturnType<typeof calculateGrahaConjunctionsResearch>;
  bhavaLordship: ReturnType<typeof calculateBhavaLordshipResearch>;
  vimshottariAtBirth: ReturnType<typeof calculateVimshottariActivePeriods>;
  vimshottariBirthTimeline: ReturnType<typeof calculateVimshottariBirthPreview>;
  tithi: {
    paksha: "Shukla" | "Krishna";
    number: number;
    name: string;
    elongationDegrees: number;
  };
  limitations: string[];
}


type VargaChartDivision = 1 | 2 | 3 | 4 | 7 | 9 | 10 | 12 | 16 | 20 | 24 | 27 | 30 | 40 | 45 | 60;

function getVargaChartCoordinate(
  position: SiderealCoordinate & Record<string, unknown>,
  division: VargaChartDivision,
  d60Convention: "bphs" | "natal" = "bphs",
): { signIndex: number; longitudeDegrees: number } {
  if (division === 1) {
    return {
      signIndex: Math.floor(position.longitudeDegrees / 30),
      longitudeDegrees: position.longitudeDegrees,
    };
  }
  const keys: Record<Exclude<VargaChartDivision, 1 | 60>, [string, string]> = {
    2: ["horaSign", "horaDegree"],
    3: ["drekkanaSign", "drekkanaDegree"],
    4: ["chaturthamsaSign", "chaturthamsaDegree"],
    7: ["saptamsaSign", "saptamsaDegree"],
    9: ["navamsaSign", "navamsaDegree"],
    10: ["dasamsaSign", "dasamsaDegree"],
    12: ["dwadasamsaSign", "dwadasamsaDegree"],
    16: ["shodasamsaSign", "shodasamsaDegree"],
    20: ["vimsamsaSign", "vimsamsaDegree"],
    24: ["chaturvimsamsaSign", "chaturvimsamsaDegree"],
    27: ["bhamsaSign", "bhamsaDegree"],
    30: ["trimsamsaSign", "trimsamsaDegree"],
    40: ["khavedamsaSign", "khavedamsaDegree"],
    45: ["akshavedamsaSign", "akshavedamsaDegree"],
  };
  const signKey = division === 60
    ? (d60Convention === "bphs" ? "bphsLiteralAriesSign" : "natalSignCountSign")
    : keys[division][0];
  const degreeKey = division === 60 ? "segmentDegree" : keys[division][1];
  const sourceKey = ({
    2:"hora",3:"drekkana",4:"chaturthamsa",7:"saptamsa",9:"navamsa",10:"dasamsa",
    12:"dwadasamsa",16:"shodasamsa",20:"vimsamsa",24:"chaturvimsamsa",27:"bhamsa",
    30:"trimsamsa",40:"khavedamsa",45:"akshavedamsa",60:"shashtiamsa",
  } as Record<number,string>)[division];
  const value = position[sourceKey] as Record<string, unknown> | undefined;
  const sign = value?.[signKey];
  const degree = value?.[degreeKey];
  if (!Number.isInteger(sign) || Number(sign) < 1 || Number(sign) > 12 ||
      !Number.isFinite(degree) || Number(degree) < 0 || Number(degree) >= 30) {
    throw new TypeError("Missing or invalid D" + division + " chart coordinate (" + signKey + ").");
  }
  const signIndex = Number(sign) - 1;
  return { signIndex, longitudeDegrees: signIndex * 30 + Number(degree) };
}

function normalizeDegrees(value: number): number {
  return ((value % 360) + 360) % 360;
}

function julianDateTerrestrialTime(instant: Date): number {
  // Astronomy Engine converts the supplied UTC instant to its TT time scale.
  // The mean Lahiri reference and precession model are evaluated in TT.
  return Astronomy.MakeTime(instant).tt + 2451545.0;
}

/**
 * Preliminary linearized mean Lahiri/Chitrapaksha reference in TT.
 * This is deliberately versioned and research-only; it must be replaced or
 * validated against authoritative dated fixtures before customer release.
 */
export function calculateLinearizedLahiriAyanamsha(instant: Date): number {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError("A valid UTC instant is required for ayanamsha.");
  }
  const yearsFromJ2000 = (julianDateTerrestrialTime(instant) - 2451545.0) / 365.25;
  const j2000ReferenceDegrees = 23 + 51 / 60 + 25.532 / 3600;
  const annualPrecessionDegrees = 50.290966 / 3600;
  return j2000ReferenceDegrees + yearsFromJ2000 * annualPrecessionDegrees;
}

/** Classifies a normalized sidereal longitude into Rashi, Nakshatra and Pada. */
export function classifySiderealCoordinate(longitude: number): SiderealCoordinate {
  if (!Number.isFinite(longitude)) {
    throw new TypeError("Sidereal longitude must be a finite number.");
  }
  const normalized = normalizeDegrees(longitude);
  const signIndex = Math.floor(normalized / 30);
  const degreesInSign = normalized - signIndex * 30;
  // Classify all 108 equal Pada segments in one scaled operation. Computing
  // Nakshatra and Pada with separate floating-point divisions can misclassify
  // mathematically exact boundaries by one segment due to rounding.
  // Add a sub-nanodegree guard so mathematically exact boundaries produced
  // by 360/108 arithmetic do not fall into the preceding segment due to IEEE-754
  // representation. The regression probes are 1e-8 degrees away, well outside
  // this guard, so genuine just-before/just-after classification is preserved.
  const padaSegmentIndex = Math.min(107, Math.floor((normalized * 108 + 1e-10) / 360));
  const nakshatraIndex = Math.floor(padaSegmentIndex / 4);
  const pada = (padaSegmentIndex % 4) + 1;
  // Round to the nearest arc-second, but keep the displayed coordinate inside
  // its classified sign. Values within half an arc-second of 30° must not
  // render as 30°00'00" in the preceding Rashi.
  const totalArcSeconds = Math.min(107999, Math.round(degreesInSign * 3600));
  const dmsDegrees = Math.floor(totalArcSeconds / 3600);
  const dmsMinutes = Math.floor((totalArcSeconds - dmsDegrees * 3600) / 60);
  const dmsSeconds = totalArcSeconds - dmsDegrees * 3600 - dmsMinutes * 60;
  return {
    longitudeDegrees: normalized,
    sign: RASHIS[signIndex],
    degreesInSign,
    nakshatra: NAKSHATRAS[nakshatraIndex],
    nakshatraIndex: nakshatraIndex + 1,
    nakshatraLord: NAKSHATRA_LORDS[nakshatraIndex % NAKSHATRA_LORDS.length],
    signLord: SIGN_LORDS[signIndex],
    degreesMinutesSeconds: { degrees: dmsDegrees, minutes: dmsMinutes, seconds: dmsSeconds },
    pada,
  };
}


/** Classifies a geocentric Moon-Sun elongation into one of 30 equal 12° tithis. */
export function classifyTithi(elongation: number): {
  paksha: "Shukla" | "Krishna";
  number: number;
  name: string;
  elongationDegrees: number;
} {
  if (!Number.isFinite(elongation)) {
    throw new TypeError("Moon-Sun elongation must be a finite number.");
  }
  const elongationDegrees = normalizeDegrees(elongation);
  // Tiny floating-point guard preserves exact mathematical 12° boundaries;
  // probes 1e-8° away remain outside this guard.
  const tithiIndex = Math.min(29, Math.floor((elongationDegrees + 1e-12) / 12));
  const paksha = tithiIndex < 15 ? "Shukla" : "Krishna";
  const number = (tithiIndex % 15) + 1;
  const name = number === 15 ? (paksha === "Shukla" ? "Purnima" : "Amavasya") : TITHIS[number - 1];
  return { paksha, number, name, elongationDegrees };
}

function calculateMeanNodeLongitude(instant: Date): number {
  const t = (julianDateTerrestrialTime(instant) - 2451545.0) / 36525;
  return normalizeDegrees(
    125.04452 - 1934.136261 * t + 0.0020708 * t * t + (t * t * t) / 450000,
  );
}

/**
 * Calculates the eastern intersection of the local horizon and true ecliptic.
 * The result is tropical longitude and is converted to sidereal by the caller.
 */
export function calculateTropicalAscendant(
  instant: Date,
  latitude: number,
  longitude: number,
): number {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new TypeError("A valid UTC instant is required for Lagna.");
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new TypeError("Latitude must be between -90 and 90 degrees.");
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new TypeError("Longitude must be between -180 and 180 degrees.");
  }

  const gastHours = Astronomy.SiderealTime(instant);
  const localSiderealAngle = (gastHours * 15 + longitude) * Math.PI / 180;
  const latitudeRadians = latitude * Math.PI / 180;
  const obliquityRadians = Astronomy.e_tilt(Astronomy.MakeTime(instant)).tobl * Math.PI / 180;

  const cosLat = Math.cos(latitudeRadians);
  const sinLat = Math.sin(latitudeRadians);
  const cosTheta = Math.cos(localSiderealAngle);
  const sinTheta = Math.sin(localSiderealAngle);
  const sinEpsilon = Math.sin(obliquityRadians);
  const cosEpsilon = Math.cos(obliquityRadians);

  // Ecliptic-plane normal crossed with the local zenith gives the horizon
  // intersection. This orientation selects the eastern (rising) intersection.
  const x = -sinEpsilon * sinLat - cosEpsilon * cosLat * sinTheta;
  const y = cosEpsilon * cosLat * cosTheta;
  const z = sinEpsilon * cosLat * cosTheta;

  const eclipticX = x;
  const eclipticY = y * cosEpsilon + z * sinEpsilon;
  return normalizeDegrees(Math.atan2(eclipticY, eclipticX) * 180 / Math.PI);
}

/** Returns the whole-sign Bhava number for zero-based sidereal sign indices. */
export function calculateWholeSignHouse(planetSignIndex: number, ascendantSignIndex: number): number {
  if (!Number.isInteger(planetSignIndex) || planetSignIndex < 0 || planetSignIndex > 11) {
    throw new RangeError("Planet sign index must be an integer from 0 to 11.");
  }
  if (!Number.isInteger(ascendantSignIndex) || ascendantSignIndex < 0 || ascendantSignIndex > 11) {
    throw new RangeError("Ascendant sign index must be an integer from 0 to 11.");
  }
  return ((planetSignIndex - ascendantSignIndex + 12) % 12) + 1;
}

export function calculateKundliResearchPreview(input: KundliResearchInput): KundliResearchPreview {
  if (!input || typeof input.utcInstant !== "string") {
    throw new TypeError("A validated UTC birth instant is required.");
  }
  const instant = new Date(input.utcInstant);
  if (!Number.isFinite(instant.getTime()) || instant.toISOString() !== input.utcInstant) {
    throw new TypeError("UTC instant must be a valid ISO-8601 timestamp ending in Z.");
  }
  if (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) {
    throw new TypeError("Latitude must be between -90 and 90 degrees.");
  }
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    throw new TypeError("Longitude must be between -180 and 180 degrees.");
  }

  if (input.provenance !== undefined) {
    const provenance = validateCalculationProvenance(input.provenance);
    if (provenance.profile.domain !== "kundli" || provenance.utcInstant !== input.utcInstant ||
        provenance.location.latitude !== input.latitude || provenance.location.longitude !== input.longitude) {
      throw new TypeError("Kundli provenance must match the calculation instant and resolved coordinates exactly.");
    }
  }

  const ayanamshaDegrees = calculateLinearizedLahiriAyanamsha(instant);
  const tropicalAscendant = calculateTropicalAscendant(instant, input.latitude, input.longitude);
  const ascendant = classifySiderealCoordinate(tropicalAscendant - ayanamshaDegrees);
  const ascendantSignIndex = Math.floor(ascendant.longitudeDegrees / 30);

  const bodies: EphemerisBody[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"];
  const planets: KundliPlanet[] = bodies.map((body) => {
    const tropical = calculateGeocentricTropicalLongitude(body, instant);
    const position = classifySiderealCoordinate(tropical.longitudeDegrees - ayanamshaDegrees);
    const motion = body === "sun" || body === "moon"
      ? { status: "direct" as const, dailyMotionDegrees: undefined }
      : calculateApparentMotion(body, instant);
    return {
      ...position,
      navamsa: calculateNavamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      hora: calculateHoraVargaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      drekkana: calculateDrekkanaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      chaturthamsa: calculateChaturthamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      saptamsa: calculateSaptamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      dasamsa: calculateDasamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      dwadasamsa: calculateDwadasamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      shodasamsa: calculateShodasamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      vimsamsa: calculateVimsamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      chaturvimsamsa: calculateChaturvimsamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      bhamsa: calculateBhamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      trimsamsa: calculateTrimsamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      khavedamsa: calculateKhavedamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      akshavedamsa: calculateAkshavedamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      shashtiamsa: calculateShashtiamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      body,
      dignity: classifyGrahaDignity(body, Math.floor(position.longitudeDegrees / 30)),
      naisargikaBala: calculateNaisargikaBalaResearch(body),
      shadbalaReadiness: buildShadbalaReadinessResearch(body),
      motion: motion.status,
      ...(motion.dailyMotionDegrees === undefined ? {} : { dailyMotionDegrees: motion.dailyMotionDegrees }),
      wholeSignHouse: calculateWholeSignHouse(Math.floor(position.longitudeDegrees / 30), ascendantSignIndex),
    };
  });

  const rahuLongitude = normalizeDegrees(calculateMeanNodeLongitude(instant) - ayanamshaDegrees);
  const ketuLongitude = normalizeDegrees(rahuLongitude + 180);
  for (const [body, longitude] of [["rahu", rahuLongitude], ["ketu", ketuLongitude]] as const) {
    const position = classifySiderealCoordinate(longitude);
    planets.push({
      ...position,
      navamsa: calculateNavamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      hora: calculateHoraVargaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      drekkana: calculateDrekkanaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      chaturthamsa: calculateChaturthamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      saptamsa: calculateSaptamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      dasamsa: calculateDasamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      dwadasamsa: calculateDwadasamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      shodasamsa: calculateShodasamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      vimsamsa: calculateVimsamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      chaturvimsamsa: calculateChaturvimsamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      bhamsa: calculateBhamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      trimsamsa: calculateTrimsamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      khavedamsa: calculateKhavedamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      akshavedamsa: calculateAkshavedamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      shashtiamsa: calculateShashtiamsaResearch(Math.floor(position.longitudeDegrees / 30) + 1, position.degreesInSign),
      body,
      motion: "node",
      wholeSignHouse: calculateWholeSignHouse(Math.floor(position.longitudeDegrees / 30), ascendantSignIndex),
    });
  }

  const requiredClassical = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"] as const;
  const classicalSigns = Object.fromEntries(requiredClassical.map((body) => {
    const placement = planets.find((planet) => planet.body === body);
    if (!placement) throw new Error("Missing classical planet placement: " + body);
    return [body, Math.floor(placement.longitudeDegrees / 30)];
  })) as Record<(typeof requiredClassical)[number], number>;
  const ashtakavarga = calculateAshtakavargaResearch({
    signs: { ...classicalSigns, lagna: ascendantSignIndex },
  });
  const chartPlacements = [
    { id: "Lagna", signIndex: ascendantSignIndex, longitudeDegrees: ascendant.longitudeDegrees },
    ...planets.map((planet) => ({
      id: planet.body,
      signIndex: Math.floor(planet.longitudeDegrees / 30),
      longitudeDegrees: planet.longitudeDegrees,
    })),
  ];
  const chartLayouts = {
    northIndian: buildKundliChartLayout("north_indian", ascendantSignIndex, chartPlacements),
    southIndian: buildKundliChartLayout("south_indian", ascendantSignIndex, chartPlacements),
  };
  const vargaChartLayouts = Object.fromEntries(
    ([1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60] as const).map((division) => {
      const buildForConvention = (d60Convention: "bphs" | "natal" = "bphs") => {
        const positions = [
          { id: "Lagna", position: {
            ...ascendant,
            hora: calculateHoraVargaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            drekkana: calculateDrekkanaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            chaturthamsa: calculateChaturthamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            saptamsa: calculateSaptamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            navamsa: calculateNavamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            dasamsa: calculateDasamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            dwadasamsa: calculateDwadasamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            shodasamsa: calculateShodasamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            vimsamsa: calculateVimsamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            chaturvimsamsa: calculateChaturvimsamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            bhamsa: calculateBhamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            trimsamsa: calculateTrimsamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            khavedamsa: calculateKhavedamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            akshavedamsa: calculateAkshavedamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
            shashtiamsa: calculateShashtiamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
          } as unknown as SiderealCoordinate & Record<string, unknown> },
          ...planets.map((planet) => ({ id: planet.body, position: planet as unknown as SiderealCoordinate & Record<string, unknown> })),
        ].map(({ id, position }) => {
          const coordinate = getVargaChartCoordinate(position, division, d60Convention);
          return { id, ...coordinate };
        });
        const lagnaSignIndex = positions[0].signIndex;
        return {
          northIndian: buildKundliChartLayout("north_indian", lagnaSignIndex, positions),
          southIndian: buildKundliChartLayout("south_indian", lagnaSignIndex, positions),
        };
      };
      const primary = buildForConvention("bphs");
      return [String(division), division === 60
        ? { ...primary, alternateNorthIndian: buildForConvention("natal").northIndian, alternateSouthIndian: buildForConvention("natal").southIndian }
        : primary];
    }),
  ) as KundliResearchPreview["vargaChartLayouts"];
  const grahaDrishti = calculateGrahaDrishtiResearch(
    planets.filter((planet) => planet.body !== "rahu" && planet.body !== "ketu").map((planet) => ({
      planet: planet.body as "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn",
      signIndex: Math.floor(planet.longitudeDegrees / 30),
    })),
    ascendantSignIndex,
  );
  const grahaConjunctions = calculateGrahaConjunctionsResearch(
    planets.map((planet) => ({ graha: planet.body, longitudeDegrees: planet.longitudeDegrees })),
    ascendantSignIndex,
  );
  const bhavaLordship = calculateBhavaLordshipResearch(
    ascendantSignIndex,
    planets.map((planet) => ({ graha: planet.body, longitudeDegrees: planet.longitudeDegrees })),
  );

  const sun = planets.find((planet) => planet.body === "sun");
  const moon = planets.find((planet) => planet.body === "moon");
  if (!sun || !moon) throw new Error("Sun and Moon positions are required for tithi.");
  const tithi = classifyTithi(moon.longitudeDegrees - sun.longitudeDegrees);
  const { elongationDegrees } = tithi;
  const vimshottariAtBirth = calculateVimshottariActivePeriods({
    birthUtc: instant.toISOString(),
    siderealMoonLongitudeDegrees: moon.longitudeDegrees,
    atUtc: instant.toISOString(),
  });
  const vimshottariBirthTimeline = calculateVimshottariBirthPreview({
    birthUtc: instant.toISOString(),
    siderealMoonLongitudeDegrees: moon.longitudeDegrees,
  });

  return {
    releaseStatus: "research_only",
    ...(input.provenance === undefined ? {} : { calculationProvenance: input.provenance }),
    engineVersion: KUNDLI_ENGINE_VERSION,
    provider: "astronomy-engine",
    providerVersion: "2.1.19",
    runtimeVersions: input.runtimeVersions ?? {
      node: process.versions.node ?? null,
      icu: process.versions.icu ?? null,
      timeZoneDatabase: process.versions.tz ?? null,
    },
    utcInstant: instant.toISOString(),
    coordinates: { latitude: input.latitude, longitude: input.longitude },
    settings: {
      zodiac: "sidereal",
      ayanamsha: AYANAMSHA_ALGORITHM,
      houseSystem: HOUSE_SYSTEM,
      lunarNode: "mean",
      positionOrigin: "geocentric",
    },
    ayanamshaDegrees,
    ascendant: {
      ...ascendant,
      navamsa: calculateNavamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      hora: calculateHoraVargaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      drekkana: calculateDrekkanaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      chaturthamsa: calculateChaturthamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      saptamsa: calculateSaptamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      dasamsa: calculateDasamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      dwadasamsa: calculateDwadasamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      shodasamsa: calculateShodasamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      vimsamsa: calculateVimsamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      chaturvimsamsa: calculateChaturvimsamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      bhamsa: calculateBhamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      trimsamsa: calculateTrimsamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      khavedamsa: calculateKhavedamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      akshavedamsa: calculateAkshavedamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      shashtiamsa: calculateShashtiamsaResearch(Math.floor(ascendant.longitudeDegrees / 30) + 1, ascendant.degreesInSign),
      wholeSignHouse: 1,
    },
    planets,
    ashtakavarga,
    chartLayouts,
    vargaChartLayouts,
    grahaDrishti,
    grahaConjunctions,
    bhavaLordship,
    vimshottariAtBirth,
    vimshottariBirthTimeline,
    tithi,
    limitations: [
      "Research preview only; not enabled for customer-facing Kundli reports.",
      "Linearized Lahiri/Chitrapaksha ayanamsha requires independent dated reference fixtures.",
      "Mean lunar nodes are used; true-node output is not implemented.",
      "Whole-sign houses are explicit; other bhava systems are not implemented.",
      "Nakshatra, pada, Lagna and planetary boundaries require independent golden-fixture review.",
      "Research-only Parashari D2 Hora, D3 Drekkana, D4 Chaturthamsa, D7 Saptamsa, D9 Navamsa, D10 Dasamsa, D12 Dwadasamsa, D16 Shodasamsa, D20 Vimsamsa, D24 Chaturvimsamsa, D27 Bhamsa, D30 Trimsamsa, D40 Khavedamsa and D45 Akshavedamsa mappings are included as research-only conventions; D60 Shashtiamsa is included as a dual-convention research mapping with birth-time sensitivity warnings.",
      "Astronomical provider output requires cross-checking against independent ephemeris references.",
    ],
  };
}
