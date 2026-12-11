import { calculatePanchangAtLocalSunrise, type PanchangSunrisePreview } from "./panchang-sunrise";

/**
 * The Rashtriya Panchang uses the adopted central station for the daily
 * sunrise-based assignment of Panchang limbs. This is intentionally a
 * separate profile from a user's local-sunrise Panchang preview.
 *
 * Coordinates and timezone follow the published central-station convention:
 * 82°30′ E, 23°11′ N, Indian Standard Time.
 */
export const RASHTRIYA_PANCHANG_PROFILE = {
  id: "rashtriya-panchang-central-station-v1",
  name: "Rashtriya Panchang (central station)",
  latitude: 23 + 11 / 60,
  longitude: 82.5,
  timeZone: "Asia/Kolkata",
  sunriseAssignment: "central_station_sunrise",
} as const;

export interface RashtriyaPanchangPreview {
  releaseStatus: "research_only";
  profile: typeof RASHTRIYA_PANCHANG_PROFILE;
  localDate: string;
  calculation: PanchangSunrisePreview;
  limitations: string[];
}

/**
 * Calculates a research-only daily Panchang preview using the Rashtriya
 * Panchang central-station sunrise assignment. Do not substitute this for
 * local-sunrise Panchang, nor label it edition-certified without comparison
 * against the matching official annual edition.
 */
export function calculateRashtriyaPanchangAtCentralStation(localDate: string): RashtriyaPanchangPreview {
  const calculation = calculatePanchangAtLocalSunrise({
    localDate,
    timeZone: RASHTRIYA_PANCHANG_PROFILE.timeZone,
    latitude: RASHTRIYA_PANCHANG_PROFILE.latitude,
    longitude: RASHTRIYA_PANCHANG_PROFILE.longitude,
  });

  return {
    releaseStatus: "research_only",
    profile: RASHTRIYA_PANCHANG_PROFILE,
    localDate,
    calculation,
    limitations: [
      "Daily limb assignment uses the Rashtriya Panchang central-station sunrise, not the customer's local sunrise.",
      "Research preview only; annual-edition values and the published IAE ayanamsha convention still require independent verification.",
      "The underlying ephemeris, mean Lahiri approximation, and sunrise model retain their documented research-only limitations.",
    ],
  };
}
