import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export interface HorizonsAngleSample {
  /** Calendar fields in TDB; no timezone suffix is permitted. */
  tdb: string;
  /** Geocentric angle in degrees. */
  angleDegrees: number;
}

export interface HorizonsCaptureInput {
  captureMode: "offline-preserved-response";
  reviewedConfiguration: boolean;
  eventId: string;
  eventKind: "new_moon" | "solar_ingress";
  ephemerisId: "DE441";
  targetId: string;
  centerId: "500@399";
  referencePlaneAndFrame: string;
  correctionModel: string;
  requestUrl: string;
  retrievedAtUtc: string;
  responseHeader: string;
  rawResponseBase64: string;
  responseSha256: string;
  angleConvention: string;
  targetAngleDegrees: number;
  samples: HorizonsAngleSample[];
}

export interface RefinedSampleRoot {
  eventId: string;
  method: "linear interpolation between preserved samples";
  tdbRoot: string;
  bracketStartTdb: string;
  bracketEndTdb: string;
  bracketWidthSeconds: number;
  interpolationFraction: number;
  angularResidualAtInterpolatedRootDegrees: 0;
  responseSha256: string;
  limitations: string[];
}

const TDB_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?$/;

// Linear interpolation is only a coarse inspection aid. Reject wide brackets
// so daily (or similarly coarse) Horizons rows cannot masquerade as event roots.
const MAX_LINEAR_ROOT_BRACKET_SECONDS = 60 * 60;

function tdbMilliseconds(value: string): number {
  if (!TDB_PATTERN.test(value)) throw new Error("TDB sample must be timezone-free ISO calendar text.");
  const milliseconds = Date.parse(value + "Z");
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString().slice(0, 19) !== value.slice(0, 19)) {
    throw new Error("Invalid TDB sample calendar value.");
  }
  return milliseconds;
}

function unwrapNear(previous: number, current: number): number {
  let value = current;
  while (value - previous > 180) value -= 360;
  while (value - previous < -180) value += 360;
  return value;
}

export function refineHorizonsSampleRoot(input: HorizonsCaptureInput): RefinedSampleRoot {
  if (input.captureMode !== "offline-preserved-response" || input.reviewedConfiguration !== true) {
    throw new Error("Only explicitly reviewed, offline-preserved captures may be processed.");
  }
  if (input.ephemerisId !== "DE441" || input.centerId !== "500@399") {
    throw new Error("Capture must identify DE441 and Earth geocenter 500@399.");
  }
  for (const [name, value] of Object.entries({
    eventId: input.eventId, targetId: input.targetId, referencePlaneAndFrame: input.referencePlaneAndFrame,
    correctionModel: input.correctionModel, requestUrl: input.requestUrl,
    responseHeader: input.responseHeader, angleConvention: input.angleConvention,
  })) {
    if (!value.trim()) throw new Error(name + " is required.");
  }
  if (!Number.isFinite(Date.parse(input.retrievedAtUtc)) || !/(Z|[+-]\d{2}:\d{2})$/.test(input.retrievedAtUtc)) {
    throw new Error("retrievedAtUtc must be an offset-aware timestamp.");
  }
  const responseBytes = Buffer.from(input.rawResponseBase64, "base64");
  if (!responseBytes.length) throw new Error("Preserved raw response bytes are required.");
  const checksum = createHash("sha256").update(responseBytes).digest("hex");
  if (checksum.toLowerCase() !== input.responseSha256.toLowerCase()) {
    throw new Error("Preserved response SHA-256 checksum mismatch.");
  }
  if (input.samples.length < 2) throw new Error("At least two ordered angle samples are required.");
  if (!Number.isFinite(input.targetAngleDegrees)) throw new Error("Target angle must be finite.");

  const points: Array<{ time: number; angle: number }> = [];
  for (const sample of input.samples) {
    if (!Number.isFinite(sample.angleDegrees)) throw new Error("Sample angle must be finite.");
    const time = tdbMilliseconds(sample.tdb);
    if (points.length && time <= points[points.length - 1].time) {
      throw new Error("TDB samples must be strictly increasing.");
    }
    const angle = points.length
      ? unwrapNear(points[points.length - 1].angle, sample.angleDegrees)
      : sample.angleDegrees;
    points.push({ time, angle });
  }
  // Put the requested angle on the same unwrapped 360-degree branch as the samples.
  // This is essential for a 0-degree ingress sampled across the 359 -> 0 wrap.
  const target = input.targetAngleDegrees + 360 * Math.round(
    (points[0].angle - input.targetAngleDegrees) / 360,
  );
  const candidates: Array<{ left: typeof points[number]; right: typeof points[number] }> = [];
  const exactHits = points
    .map((point, index) => ({ point, index }))
    .filter(({ point }) => point.angle === target);

  // An exact sample is one root, not two crossings in the intervals on either side.
  for (const { index } of exactHits) {
    const leftIndex = index > 0 ? index - 1 : index;
    const rightIndex = index > 0 ? index : index + 1;
    candidates.push({ left: points[leftIndex], right: points[rightIndex] });
  }

  // Only strict sign changes are added here; endpoint hits were handled above.
  for (let i = 0; i < points.length - 1; i++) {
    const leftValue = points[i].angle - target;
    const rightValue = points[i + 1].angle - target;
    if (leftValue * rightValue < 0) {
      candidates.push({ left: points[i], right: points[i + 1] });
    }
  }
  if (candidates.length !== 1) {
    throw new Error("Expected exactly one target crossing in the supplied sample window; found " + candidates.length + ".");
  }
  const { left, right } = candidates[0];
  const fraction = (target - left.angle) / (right.angle - left.angle);
  const rootMs = left.time + fraction * (right.time - left.time);
  const widthSeconds = (right.time - left.time) / 1000;
  if (widthSeconds > MAX_LINEAR_ROOT_BRACKET_SECONDS) {
    throw new Error("Linear sample-root inspection requires a bracket no wider than one hour; use finer samples and an iterative ephemeris solver.");
  }
  const rootIso = new Date(rootMs).toISOString().replace(/Z$/, "");
  const startIso = new Date(left.time).toISOString().replace(/Z$/, "");
  const endIso = new Date(right.time).toISOString().replace(/Z$/, "");
  return {
    eventId: input.eventId,
    method: "linear interpolation between preserved samples",
    tdbRoot: rootIso,
    bracketStartTdb: startIso,
    bracketEndTdb: endIso,
    bracketWidthSeconds: widthSeconds,
    interpolationFraction: fraction,
    angularResidualAtInterpolatedRootDegrees: 0,
    responseSha256: checksum,
    limitations: [
      "This is linear interpolation, not an iterative ephemeris root solve.",
      "A zero interpolated residual is algebraic and is not an independent accuracy estimate.",
      "Input samples must already share one reviewed center, frame, plane, correction model and angle convention.",
      "No TT, UT1 or UTC conversion is performed.",
      "Solar ingress requires a separately versioned Lahiri transformation before samples are supplied.",
      "Do not promote this result to a reviewed DE441 reference or production Panchang result.",
    ],
  };
}


export async function readHorizonsCaptureFile(path: string): Promise<HorizonsCaptureInput> {
  return JSON.parse(await readFile(path, "utf8")) as HorizonsCaptureInput;
}

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Usage: pnpm --filter @karma-phal/api horizons:sample-root <capture.json>");
  const result = refineHorizonsSampleRoot(await readHorizonsCaptureFile(path));
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}

if (process.argv[1]?.endsWith("panchang-de441-horizons-capture.ts")) {
  main().catch(error => {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + "\n");
    process.exitCode = 1;
  });
}
