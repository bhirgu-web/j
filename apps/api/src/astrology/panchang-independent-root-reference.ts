/**
 * Independent historical screening roots for the 1982–83 lunar-month chain.
 *
 * These are a pinned Swiss Ephemeris Moshier run, NOT DE441 and NOT release
 * certification. calc_ut returns UT; the recorded UT1 values were represented
 * as UTC labels for the earlier screening comparison. Do not interpret the
 * labels as rigorously converted UTC instants or one-second truth data.
 */
export type IndependentRootEventKind = "new_moon" | "solar_ingress";

export interface IndependentRootReference {
  eventId: string;
  kind: IndependentRootEventKind;
  /** UT1 value represented as an ISO timestamp; not a rigorously converted UTC instant. */
  referenceUt1LabelledUtc: string;
  publishedCandidateUtc: string;
  deltaSecondsFromPublishedCandidate: number;
  convention: string;
  researchOnly: true;
}

export const SWISS_MOSEPH_1982_1983_REFERENCE_MODEL = {
  ephemeris: "Swiss Ephemeris",
  version: "2.10.03",
  flags: ["SEFLG_MOSEPH"],
  calculationApi: "swe_calc_ut / calc_ut",
  timeScale: "UT (UT1 approximation)",
  utcHandling: "UT1-labelled-as-UTC for screening; no rigorous UT1-to-UTC correction",
  coordinates: "geocentric apparent ecliptic longitude",
  newMoonConvention: "tropical geocentric apparent Moon longitude minus Sun longitude = 0 degrees",
  solarIngressConvention: "geocentric apparent Sun longitude minus Lahiri sidereal target = 0 degrees",
  siderealMode: "SE_SIDM_LAHIRI",
  rootSolver: "Brent; candidate bracket +/-0.15 day; tolerance 1e-10 Julian day",
  limitations: [
    "Moshier analytical ephemeris, not JPL DE441",
    "UT1 is approximated as UTC in the displayed timestamps",
    "Published event candidates may use different rounding and ephemeris conventions",
    "Research comparison only; not a release accuracy certification",
  ],
} as const;

export const SWISS_MOSEPH_1982_1983_REFERENCE_ROOTS: readonly IndependentRootReference[] = [
  { eventId: "new-moon-1982-12-15", kind: "new_moon", referenceUt1LabelledUtc: "1982-12-15T09:18:02.803Z", publishedCandidateUtc: "1982-12-15T09:18:04Z", deltaSecondsFromPublishedCandidate: -1.20, convention: "tropical geocentric apparent conjunction", researchOnly: true },
  { eventId: "solar-ingress-dhanu-1982-12-15", kind: "solar_ingress", referenceUt1LabelledUtc: "1982-12-15T22:07:43.061Z", publishedCandidateUtc: "1982-12-15T22:08:00Z", deltaSecondsFromPublishedCandidate: -16.94, convention: "Lahiri sidereal solar ingress", researchOnly: true },
  { eventId: "new-moon-1983-01-14", kind: "new_moon", referenceUt1LabelledUtc: "1983-01-14T05:07:46.469Z", publishedCandidateUtc: "1983-01-14T05:08:00Z", deltaSecondsFromPublishedCandidate: -13.53, convention: "tropical geocentric apparent conjunction", researchOnly: true },
  { eventId: "solar-ingress-makara-1983-01-14", kind: "solar_ingress", referenceUt1LabelledUtc: "1983-01-14T08:50:41.673Z", publishedCandidateUtc: "1983-01-14T08:51:00Z", deltaSecondsFromPublishedCandidate: -18.33, convention: "Lahiri sidereal solar ingress", researchOnly: true },
  { eventId: "solar-ingress-kumbha-1983-02-12", kind: "solar_ingress", referenceUt1LabelledUtc: "1983-02-12T21:50:33.857Z", publishedCandidateUtc: "1983-02-12T21:51:00Z", deltaSecondsFromPublishedCandidate: -26.14, convention: "Lahiri sidereal solar ingress", researchOnly: true },
  { eventId: "new-moon-1983-02-13", kind: "new_moon", referenceUt1LabelledUtc: "1983-02-13T00:31:50.571Z", publishedCandidateUtc: "1983-02-13T00:32:00Z", deltaSecondsFromPublishedCandidate: -9.43, convention: "tropical geocentric apparent conjunction", researchOnly: true },
  { eventId: "new-moon-1983-03-14", kind: "new_moon", referenceUt1LabelledUtc: "1983-03-14T17:43:26.148Z", publishedCandidateUtc: "1983-03-14T17:43:26Z", deltaSecondsFromPublishedCandidate: 0.15, convention: "tropical geocentric apparent conjunction", researchOnly: true },
  { eventId: "solar-ingress-meena-1983-03-14", kind: "solar_ingress", referenceUt1LabelledUtc: "1983-03-14T18:44:56.402Z", publishedCandidateUtc: "1983-03-14T18:45:00Z", deltaSecondsFromPublishedCandidate: -3.60, convention: "Lahiri sidereal solar ingress", researchOnly: true },
  { eventId: "new-moon-1983-04-13", kind: "new_moon", referenceUt1LabelledUtc: "1983-04-13T07:58:17.333Z", publishedCandidateUtc: "1983-04-13T07:58:19Z", deltaSecondsFromPublishedCandidate: -1.67, convention: "tropical geocentric apparent conjunction", researchOnly: true },
  { eventId: "solar-ingress-mesha-1983-04-14", kind: "solar_ingress", referenceUt1LabelledUtc: "1983-04-14T03:16:27.698Z", publishedCandidateUtc: "1983-04-14T03:16:00Z", deltaSecondsFromPublishedCandidate: 27.70, convention: "Lahiri sidereal solar ingress", researchOnly: true },
] as const;
