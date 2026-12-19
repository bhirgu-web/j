/**
 * JPL DE441 capture manifest for the historical 1982–83 event set.
 *
 * Intentionally contains no ephemeris roots. Populate only from a preserved
 * Horizons request/response and independently reviewed root refinement.
 * Swiss Moshier screening records remain a separate dataset.
 */
export type De441ReferenceEventKind = "new_moon" | "solar_ingress";

export interface De441CaptureRecord {
  status: "pending_capture" | "captured_pending_review" | "reviewed";
  tdbRoot: string | null;
  ttRoot: string | null;
  ut1Root: string | null;
  utcRoot: string | null;
  rootBracketStartTdb: string | null;
  rootBracketEndTdb: string | null;
  rootResidualArcseconds: number | null;
  solverAndTolerance: string | null;
  horizonsRequest: string | null;
  responseArtifactSha256: string | null;
  ephemerisId: "DE441" | null;
  targetId: string | null;
  centerId: "500@399" | null;
  referencePlaneAndFrame: string | null;
  correctionModel: string | null;
  timeScaleConversionSource: string | null;
  deltaTAndEopVersion: string | null;
  leapSecondTableVersion: string | null;
  lahiriDefinitionVersion: string | null;
  reviewer: string | null;
  reviewedAtUtc: string | null;
}

export interface De441ReferenceEvent {
  eventId: string;
  kind: De441ReferenceEventKind;
  eventDefinition: string;
  targetRashiBoundary: string | null;
  capture: De441CaptureRecord;
}

const pendingCapture: De441CaptureRecord = {
  status: "pending_capture",
  tdbRoot: null,
  ttRoot: null,
  ut1Root: null,
  utcRoot: null,
  rootBracketStartTdb: null,
  rootBracketEndTdb: null,
  rootResidualArcseconds: null,
  solverAndTolerance: null,
  horizonsRequest: null,
  responseArtifactSha256: null,
  ephemerisId: null,
  targetId: null,
  centerId: null,
  referencePlaneAndFrame: null,
  correctionModel: null,
  timeScaleConversionSource: null,
  deltaTAndEopVersion: null,
  leapSecondTableVersion: null,
  lahiriDefinitionVersion: null,
  reviewer: null,
  reviewedAtUtc: null,
};

const eventDefinitions: readonly Omit<De441ReferenceEvent, "capture">[] = [
  { eventId: "new-moon-1982-12-15", kind: "new_moon", eventDefinition: "Geocentric apparent ecliptic longitude difference Moon minus Sun crosses 0 degrees.", targetRashiBoundary: null },
  { eventId: "solar-ingress-dhanu-1982-12-15", kind: "solar_ingress", eventDefinition: "Geocentric apparent Sun Lahiri sidereal longitude crosses the Dhanu boundary.", targetRashiBoundary: "Dhanu (240 degrees)" },
  { eventId: "new-moon-1983-01-14", kind: "new_moon", eventDefinition: "Geocentric apparent ecliptic longitude difference Moon minus Sun crosses 0 degrees.", targetRashiBoundary: null },
  { eventId: "solar-ingress-makara-1983-01-14", kind: "solar_ingress", eventDefinition: "Geocentric apparent Sun Lahiri sidereal longitude crosses the Makara boundary.", targetRashiBoundary: "Makara (270 degrees)" },
  { eventId: "solar-ingress-kumbha-1983-02-12", kind: "solar_ingress", eventDefinition: "Geocentric apparent Sun Lahiri sidereal longitude crosses the Kumbha boundary.", targetRashiBoundary: "Kumbha (300 degrees)" },
  { eventId: "new-moon-1983-02-13", kind: "new_moon", eventDefinition: "Geocentric apparent ecliptic longitude difference Moon minus Sun crosses 0 degrees.", targetRashiBoundary: null },
  { eventId: "new-moon-1983-03-14", kind: "new_moon", eventDefinition: "Geocentric apparent ecliptic longitude difference Moon minus Sun crosses 0 degrees.", targetRashiBoundary: null },
  { eventId: "solar-ingress-meena-1983-03-14", kind: "solar_ingress", eventDefinition: "Geocentric apparent Sun Lahiri sidereal longitude crosses the Meena boundary.", targetRashiBoundary: "Meena (330 degrees)" },
  { eventId: "new-moon-1983-04-13", kind: "new_moon", eventDefinition: "Geocentric apparent ecliptic longitude difference Moon minus Sun crosses 0 degrees.", targetRashiBoundary: null },
  { eventId: "solar-ingress-mesha-1983-04-14", kind: "solar_ingress", eventDefinition: "Geocentric apparent Sun Lahiri sidereal longitude crosses the Mesha boundary.", targetRashiBoundary: "Mesha (0 degrees)" },
];

export const JPL_DE441_HORIZONS_CAPTURE_PROTOCOL = {
  service: "JPL Horizons API",
  ephemeris: "DE441",
  center: "Earth geocenter (500@399)",
  canonicalTimeScale: "TDB",
  eventRootMethod: "Bracket and refine continuous event function; never use daily output row as the root.",
  requiredPreservation: [
    "Exact request URL/parameters and retrieval timestamp",
    "Unmodified response bytes and SHA-256 checksum",
    "Horizons response header and ephemeris identification",
    "Center, target, reference plane, frame/equinox and apparent/geometric correction settings",
    "Root bracket, solver, tolerance and residual",
    "Separate TDB, TT, UT1 and UTC values with conversion provenance",
    "Pinned Delta-T/EOP and leap-second data versions",
    "Versioned Lahiri/Chitrapaksha definition for solar ingress",
  ],
  queryTemplate: "https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='<target>'&CENTER='500@399'&MAKE_EPHEM='YES'&EPHEM_TYPE='VECTORS'&TIME_TYPE='TDB'&START_TIME='<start>'&STOP_TIME='<stop>'&STEP_SIZE='<step>'&REF_PLANE='<explicitly-reviewed-plane>'&VEC_CORR='<explicitly-reviewed-correction>'",
  queryTemplateWarning: "Template only: target, reference plane, correction model and output fields must be reviewed and fixed before capture. Vector samples alone do not constitute event roots.",
  researchOnly: true,
} as const;

export const JPL_DE441_1982_1983_REFERENCE_MANIFEST: readonly De441ReferenceEvent[] =
  eventDefinitions.map(event => ({ ...event, capture: { ...pendingCapture } }));


/**
 * Validates a capture state before a manifest record is promoted.
 * Null UT1/UTC is allowed when the corresponding conversion cannot be
 * supported; the missing scale must remain explicitly unavailable.
 */
export function validateDe441Capture(
  event: De441ReferenceEvent,
): string[] {
  const capture = event.capture;
  const errors: string[] = [];
  const requiredForCapture: (keyof De441CaptureRecord)[] = [
    "tdbRoot",
    "rootBracketStartTdb",
    "rootBracketEndTdb",
    "rootResidualArcseconds",
    "solverAndTolerance",
    "horizonsRequest",
    "responseArtifactSha256",
    "ephemerisId",
    "targetId",
    "centerId",
    "referencePlaneAndFrame",
    "correctionModel",
    "timeScaleConversionSource",
  ];
  const allDataFields: (keyof De441CaptureRecord)[] = [
    ...requiredForCapture,
    "ttRoot",
    "ut1Root",
    "utcRoot",
    "deltaTAndEopVersion",
    "leapSecondTableVersion",
    "lahiriDefinitionVersion",
    "reviewer",
    "reviewedAtUtc",
  ];

  if (capture.status === "pending_capture") {
    for (const field of allDataFields) {
      if (capture[field] !== null) errors.push(`pending capture must not contain ${field}`);
    }
    return errors;
  }

  for (const field of requiredForCapture) {
    if (capture[field] === null || (typeof capture[field] === "string" && capture[field].trim() === "")) {
      errors.push(`capture requires ${field}`);
    }
  }
  if (capture.ephemerisId !== "DE441") errors.push("capture ephemeris must be DE441");
  if (capture.centerId !== "500@399") errors.push("capture center must be Earth geocenter 500@399");
  if (!/^[a-f0-9]{64}$/i.test(capture.responseArtifactSha256 ?? "")) {
    errors.push("capture requires a SHA-256 response checksum");
  }
  if (capture.rootResidualArcseconds !== null &&
      (!Number.isFinite(capture.rootResidualArcseconds) || capture.rootResidualArcseconds < 0)) {
    errors.push("root residual must be a finite non-negative number");
  }
  const parseTdbTimestamp = (value: string): number | null => {
    const pattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/;
    const parts = value.match(pattern);
    if (!parts) return null;
    const milliseconds = Date.parse(value + "Z");
    if (!Number.isFinite(milliseconds)) return null;
    const date = new Date(milliseconds);
    const expected = [
      Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]),
      Number(parts[4]), Number(parts[5]), Number(parts[6]),
      Number((parts[7] ?? "").padEnd(3, "0") || "0"),
    ];
    const actual = [
      date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(),
      date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ];
    return actual.every((part, index) => part === expected[index]) ? milliseconds : null;
  };
  const tdbValues = [
    ["tdbRoot", capture.tdbRoot],
    ["rootBracketStartTdb", capture.rootBracketStartTdb],
    ["rootBracketEndTdb", capture.rootBracketEndTdb],
  ] as const;
  const parsedTdb = new Map<string, number>();
  for (const [field, value] of tdbValues) {
    if (value !== null) {
      const parsed = parseTdbTimestamp(value);
      if (parsed === null) {
        errors.push(`${field} must be a valid timezone-free TDB timestamp with at most millisecond precision`);
      } else {
        parsedTdb.set(field, parsed);
      }
    }
  }
  const bracketStart = parsedTdb.get("rootBracketStartTdb");
  const bracketEnd = parsedTdb.get("rootBracketEndTdb");
  const root = parsedTdb.get("tdbRoot");
  if (bracketStart !== undefined && bracketEnd !== undefined && bracketStart >= bracketEnd) {
    errors.push("TDB root bracket must be strictly ordered");
  }
  if (root !== undefined && bracketStart !== undefined && bracketEnd !== undefined &&
      (root < bracketStart || root > bracketEnd)) {
    errors.push("TDB root must lie inside its recorded bracket");
  }
  if (capture.ttRoot === null) {
    errors.push("capture requires a TT root derived from TDB");
  } else if (parseTdbTimestamp(capture.ttRoot) === null) {
    errors.push("TT root must be a valid timezone-free timestamp with at most millisecond precision");
  }
  if (capture.ut1Root !== null && parseTdbTimestamp(capture.ut1Root) === null) {
    errors.push("UT1 root must be a valid timezone-free timestamp with at most millisecond precision");
  }
  if (capture.utcRoot !== null) {
    const utcPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;
    const parts = capture.utcRoot.match(utcPattern);
    const parsed = Date.parse(capture.utcRoot);
    if (!parts || !Number.isFinite(parsed)) {
      errors.push("UTC root must be a valid UTC ISO timestamp with at most millisecond precision");
    } else {
      const date = new Date(parsed);
      const expected = [
        Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]),
        Number(parts[4]), Number(parts[5]), Number(parts[6]),
        Number((parts[7] ?? "").padEnd(3, "0") || "0"),
      ];
      const actual = [
        date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(),
        date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(),
        date.getUTCMilliseconds(),
      ];
      if (!actual.every((part, index) => part === expected[index])) {
        errors.push("UTC root must contain a valid calendar date and time");
      }
    }
  }
  if (capture.ut1Root !== null && !capture.deltaTAndEopVersion?.trim()) {
    errors.push("UT1 root requires pinned Delta-T/EOP provenance");
  }
  if (capture.utcRoot !== null && !capture.leapSecondTableVersion?.trim()) {
    errors.push("UTC root requires pinned leap-second provenance");
  }
  if (event.kind === "solar_ingress" && !capture.lahiriDefinitionVersion?.trim()) {
    errors.push("solar ingress requires a versioned Lahiri definition");
  }
  if (capture.status === "reviewed") {
    if (capture.reviewer === null || !capture.reviewer.trim()) {
      errors.push("reviewed capture requires reviewer");
    }
    if (capture.reviewedAtUtc === null) {
      errors.push("reviewed capture requires review timestamp");
    } else {
      const reviewTimestampPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;
      const parts = capture.reviewedAtUtc.match(reviewTimestampPattern);
      const parsed = Date.parse(capture.reviewedAtUtc);
      if (!parts || !Number.isFinite(parsed)) {
        errors.push("reviewedAtUtc must be a valid UTC ISO timestamp with at most millisecond precision");
      } else {
        const date = new Date(parsed);
        const expected = [
          Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]),
          Number(parts[4]), Number(parts[5]), Number(parts[6]),
          Number((parts[7] ?? "").padEnd(3, "0") || "0"),
        ];
        const actual = [
          date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(),
          date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(),
          date.getUTCMilliseconds(),
        ];
        if (!actual.every((part, index) => part === expected[index])) {
          errors.push("reviewedAtUtc must contain a valid calendar date and time");
        }
      }
    }
  }
  return errors;
}
