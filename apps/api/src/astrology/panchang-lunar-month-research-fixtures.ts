/**
 * Historical 1982–83 lunar-month evidence registry.
 *
 * Research data only. Candidate event times are deliberately kept separate
 * from regional calendar labels and are not release-certified ephemeris roots.
 */

export type LunarMonthResearchEventKind = "new_moon" | "solar_ingress";

export type LunarMonthResearchRootStatus =
  | "not_applicable_phase_reference"
  | "not_independently_root_validated"
  | "boundary_sign_inferred_from_daily_samples";

export interface LunarMonthResearchSource {
  title: string;
  url: string;
  publishedPrecision: "one_second" | "one_minute" | "daily_sample" | "civil_date_only";
  note: string;
}

export interface LunarMonthResearchEvent {
  id: string;
  kind: LunarMonthResearchEventKind;
  utcInstant: string;
  /** Mesha=0 ... Meena=11; only present when the event's sign is evidenced. */
  solarRashiIndex?: number;
  /** Rashi entered; only present for solar ingress events. */
  enteredRashiIndex?: number;
  source: LunarMonthResearchSource;
  confidence: "published_phase_time" | "published_minute_candidate" | "inferred_boundary_sign";
  rootValidationStatus: LunarMonthResearchRootStatus;
  researchOnly: true;
}

export interface LunarMonthRegionalLabelEvidence {
  intervalStartUtcDate: string;
  intervalEndUtcDate: string;
  profile: "north_west_india" | "east_india" | "south_west_india";
  renderedLabel: string;
  source: LunarMonthResearchSource;
  /** This is a calendar label, not an astronomical event or calculated output. */
  labelOnly: true;
}

/**
 * Chronological candidate chain from the December 1982 conjunction through
 * the April 1983 conjunction. Secondary Lahiri ingress times remain
 * unverified roots; December's initial solar sign is inferred from daily
 * samples. Do not use as a release-gating ephemeris fixture.
 */
export const LUNAR_MONTH_1982_1983_RESEARCH_EVENTS: readonly LunarMonthResearchEvent[] = [
  {
    id: "new-moon-1982-12-15",
    kind: "new_moon",
    utcInstant: "1982-12-15T09:18:04Z",
    solarRashiIndex: 7,
    source: {
      title: "Astrodienst 1900–2000 UT lunar phase table; Vedic Ephemeris December 1982 Lahiri daily table",
      url: "https://www.astro.com/swisseph/ae/lphase_1900.pdf",
      publishedPrecision: "one_second",
      note: "Phase time from Astrodienst; Vrischika boundary sign is inferred from daily Lahiri samples, not a direct root evaluation.",
    },
    confidence: "inferred_boundary_sign",
    rootValidationStatus: "boundary_sign_inferred_from_daily_samples",
    researchOnly: true,
  },
  {
    id: "solar-ingress-dhanu-1982-12-15",
    kind: "solar_ingress",
    utcInstant: "1982-12-15T22:08:00Z",
    enteredRashiIndex: 8,
    source: {
      title: "Vedic Ephemeris 1982 December Lahiri event table",
      url: "https://vedicephemeris.com/ephemeris/1982/december",
      publishedPrecision: "one_minute",
      note: "Published secondary Lahiri event time; not independently reproduced as a pinned-ephemeris root.",
    },
    confidence: "published_minute_candidate",
    rootValidationStatus: "not_independently_root_validated",
    researchOnly: true,
  },
  {
    id: "new-moon-1983-01-14",
    kind: "new_moon",
    utcInstant: "1983-01-14T05:08:00Z",
    solarRashiIndex: 8,
    source: {
      title: "Government Jiwaji Observatory, Astronomical Ephemeris of Geocentric Places of Planets for 1983",
      url: "https://www.mpssbhopal.org/jiwajipanchang/ASTRONOMICAT%20EPHEMERIS%20OF%20GEOCENTRIC%20PLACES%20OF%20PLANETS%20FOR%201983.pdf",
      publishedPrecision: "one_minute",
      note: "10:38 IST converted to UTC; initial Dhanu sign supported by separate Lahiri daily samples.",
    },
    confidence: "published_minute_candidate",
    rootValidationStatus: "not_independently_root_validated",
    researchOnly: true,
  },
  {
    id: "solar-ingress-makara-1983-01-14",
    kind: "solar_ingress",
    utcInstant: "1983-01-14T08:51:00Z",
    enteredRashiIndex: 9,
    source: {
      title: "Vedic Ephemeris 1983 Lahiri event table",
      url: "https://vedicephemeris.com/ephemeris/1983",
      publishedPrecision: "one_minute",
      note: "Secondary event-table time; DE441 daily samples bracket the transition but do not independently reproduce this root.",
    },
    confidence: "published_minute_candidate",
    rootValidationStatus: "not_independently_root_validated",
    researchOnly: true,
  },
  {
    id: "solar-ingress-kumbha-1983-02-12",
    kind: "solar_ingress",
    utcInstant: "1983-02-12T21:51:00Z",
    enteredRashiIndex: 10,
    source: {
      title: "Vedic Ephemeris 1983 Lahiri event table",
      url: "https://vedicephemeris.com/ephemeris/1983",
      publishedPrecision: "one_minute",
      note: "Secondary event-table time; DE441 daily samples bracket the transition but do not independently reproduce this root.",
    },
    confidence: "published_minute_candidate",
    rootValidationStatus: "not_independently_root_validated",
    researchOnly: true,
  },
  {
    id: "new-moon-1983-02-13",
    kind: "new_moon",
    utcInstant: "1983-02-13T00:32:00Z",
    solarRashiIndex: 10,
    source: {
      title: "Government Jiwaji Observatory, Astronomical Ephemeris of Geocentric Places of Planets for 1983",
      url: "https://www.mpssbhopal.org/jiwajipanchang/ASTRONOMICAT%20EPHEMERIS%20OF%20GEOCENTRIC%20PLACES%20OF%20PLANETS%20FOR%201983.pdf",
      publishedPrecision: "one_minute",
      note: "06:02 IST converted to UTC; Kumbha boundary sign corroborated by separate Lahiri daily samples.",
    },
    confidence: "published_minute_candidate",
    rootValidationStatus: "not_independently_root_validated",
    researchOnly: true,
  },
  {
    id: "new-moon-1983-03-14",
    kind: "new_moon",
    utcInstant: "1983-03-14T17:43:26Z",
    solarRashiIndex: 10,
    source: {
      title: "Astrodienst 1900–2000 UT lunar phase table",
      url: "https://www.astro.com/swisseph/ae/lphase_1900.pdf",
      publishedPrecision: "one_second",
      note: "Phase reference; Kumbha boundary sign must be verified directly with the pinned sidereal ephemeris before release.",
    },
    confidence: "published_phase_time",
    rootValidationStatus: "not_independently_root_validated",
    researchOnly: true,
  },
  {
    id: "solar-ingress-meena-1983-03-14",
    kind: "solar_ingress",
    utcInstant: "1983-03-14T18:45:00Z",
    enteredRashiIndex: 11,
    source: {
      title: "Vedic Ephemeris 1983 March Lahiri event table",
      url: "https://vedicephemeris.com/ephemeris/1983/march",
      publishedPrecision: "one_minute",
      note: "Secondary event-table time; daily DE441 samples bracket the transition only.",
    },
    confidence: "published_minute_candidate",
    rootValidationStatus: "not_independently_root_validated",
    researchOnly: true,
  },
  {
    id: "new-moon-1983-04-13",
    kind: "new_moon",
    utcInstant: "1983-04-13T07:58:19Z",
    solarRashiIndex: 11,
    source: {
      title: "Astrodienst 1900–2000 UT lunar phase table",
      url: "https://www.astro.com/swisseph/ae/lphase_1900.pdf",
      publishedPrecision: "one_second",
      note: "Phase reference; Meena boundary sign requires direct pinned-ephemeris evaluation before release.",
    },
    confidence: "published_phase_time",
    rootValidationStatus: "not_independently_root_validated",
    researchOnly: true,
  },
  {
    id: "solar-ingress-mesha-1983-04-14",
    kind: "solar_ingress",
    utcInstant: "1983-04-14T03:16:00Z",
    enteredRashiIndex: 0,
    source: {
      title: "Vedic Ephemeris 1983 April Lahiri event table",
      url: "https://vedicephemeris.com/ephemeris/1983/april",
      publishedPrecision: "one_minute",
      note: "Secondary event-table time; not independently reproduced as a pinned-ephemeris root.",
    },
    confidence: "published_minute_candidate",
    rootValidationStatus: "not_independently_root_validated",
    researchOnly: true,
  },
] as const;

/**
 * Regional month labels from the historical comparison table. These labels
 * are intentionally not joined to event records or computed by the classifier.
 */
export const LUNAR_MONTH_1982_1983_REGIONAL_LABELS: readonly LunarMonthRegionalLabelEvidence[] = [
  {
    intervalStartUtcDate: "1983-01-14",
    intervalEndUtcDate: "1983-02-13",
    profile: "north_west_india",
    renderedLabel: "Magha (Kshaya)",
    source: {
      title: "Chatterjee & Chakravarty, History of Astronomy in India, Table 9.14",
      url: "https://www.multifaiths.com/pdf/astrononyindia.pdf",
      publishedPrecision: "civil_date_only",
      note: "Historical civil-date interval and regional calendar label; not an exact UTC event source.",
    },
    labelOnly: true,
  },
  {
    intervalStartUtcDate: "1983-02-13",
    intervalEndUtcDate: "1983-03-14",
    profile: "north_west_india",
    renderedLabel: "Phalguna (Adhika)",
    source: {
      title: "Chatterjee & Chakravarty, History of Astronomy in India, Table 9.14",
      url: "https://www.multifaiths.com/pdf/astrononyindia.pdf",
      publishedPrecision: "civil_date_only",
      note: "Historical civil-date interval and regional calendar label; not an exact UTC event source.",
    },
    labelOnly: true,
  },
  {
    intervalStartUtcDate: "1983-03-14",
    intervalEndUtcDate: "1983-04-13",
    profile: "north_west_india",
    renderedLabel: "Phalguna (Shuddha)",
    source: {
      title: "Chatterjee & Chakravarty, History of Astronomy in India, Table 9.14",
      url: "https://www.multifaiths.com/pdf/astrononyindia.pdf",
      publishedPrecision: "civil_date_only",
      note: "Historical civil-date interval and regional calendar label; not an exact UTC event source.",
    },
    labelOnly: true,
  },
] as const;
