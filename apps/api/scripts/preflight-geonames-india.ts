import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

type GeoNamesSummary = {
  rows: number;
  uniqueIds: number;
  countryCodes: Record<string, number>;
  populatedPlaces: number;
  populatedPlacesWithCoordinates: number;
  populatedPlacesWithElevation: number;
  populatedPlacesWithDem: number;
  populatedPlacesWithElevationOrDem: number;
  populatedPlacesWithTimezone: number;
  populatedPlacesReadyForCandidateReview: number;
  missingCoordinates: number;
  invalidCoordinates: number;
  missingElevation: number;
  invalidElevation: number;
  missingElevationAndDem: number;
  invalidElevationAndDem: number;
  missingTimezone: number;
  invalidTimezone: number;
  featureCodes: Record<string, number>;
};

function validTimezone(value: string): boolean {
  if (!/^[A-Za-z_+-]+(?:\/[A-Za-z0-9_+.-]+)+$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

export function validateGeoNamesSourceMetadata(sourceUrl: string, releaseDate: string): void {
  let parsedUrl: URL;
  try { parsedUrl = new URL(sourceUrl); } catch { throw new Error("--source-url must be a valid HTTPS URL."); }
  if (parsedUrl.protocol !== "https:") throw new Error("--source-url must use HTTPS.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(releaseDate) || !Number.isFinite(Date.parse(`${releaseDate}T00:00:00Z`)) || new Date(`${releaseDate}T00:00:00Z`).toISOString().slice(0, 10) !== releaseDate) {
    throw new Error("--release-date must be a valid YYYY-MM-DD date.");
  }
}

export function inspectGeoNamesIndiaExtract(text: string): GeoNamesSummary {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (!lines.length) throw new Error("GeoNames extract contains no data rows.");
  const ids = new Set<string>();
  const countryCodes: Record<string, number> = {};
  const featureCodes: Record<string, number> = {};
  let populatedPlaces = 0;
  let populatedPlacesWithCoordinates = 0;
  let populatedPlacesWithElevation = 0;
  let populatedPlacesWithDem = 0;
  let populatedPlacesWithElevationOrDem = 0;
  let populatedPlacesWithTimezone = 0;
  let populatedPlacesReadyForCandidateReview = 0;
  let missingCoordinates = 0, invalidCoordinates = 0;
  let missingElevation = 0, invalidElevation = 0;
  let missingElevationAndDem = 0, invalidElevationAndDem = 0;
  let missingTimezone = 0, invalidTimezone = 0;

  for (const [index, line] of lines.entries()) {
    const fields = line.split("\t");
    if (fields.length !== 19) {
      throw new Error(`GeoNames row ${index + 1} has ${fields.length} columns; expected 19.`);
    }
    const id = fields[0].trim();
    if (!/^\d+$/.test(id)) throw new Error(`GeoNames row ${index + 1} has an invalid numeric place ID.`);
    if (ids.has(id)) throw new Error(`GeoNames extract contains duplicate place ID "${id}".`);
    ids.add(id);

    const country = fields[8].trim();
    if (country !== "IN") throw new Error(`GeoNames row ${index + 1} has country code "${country}"; expected IN.`);
    countryCodes[country] = (countryCodes[country] ?? 0) + 1;
    if (fields[6].trim() !== "P") continue;

    populatedPlaces++;
    const feature = fields[7].trim() || "(blank)";
    featureCodes[feature] = (featureCodes[feature] ?? 0) + 1;

    const latText = fields[4].trim(), lonText = fields[5].trim();
    const hasCoordinates = Boolean(latText && lonText);
    const latitude = Number(latText), longitude = Number(lonText);
    const coordinatesValid = hasCoordinates && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
      && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
    if (!hasCoordinates) missingCoordinates++;
    else if (!coordinatesValid) invalidCoordinates++;
    if (coordinatesValid) populatedPlacesWithCoordinates++;

    const elevationText = fields[15].trim();
    const elevation = Number(elevationText);
    const elevationValid = Boolean(elevationText) && Number.isFinite(elevation) && elevation >= -500 && elevation <= 9000;
    if (!elevationText) missingElevation++;
    else if (!elevationValid) invalidElevation++;
    if (elevationValid) populatedPlacesWithElevation++;
    const demText = fields[16].trim();
    const dem = Number(demText);
    const demValid = Boolean(demText) && Number.isFinite(dem) && dem >= -500 && dem <= 9000;
    if (demValid) populatedPlacesWithDem++;
    if (elevationValid || demValid) populatedPlacesWithElevationOrDem++;
    if (!elevationValid && !demValid) {
      if (!elevationText && !demText) missingElevationAndDem++;
      else invalidElevationAndDem++;
    }

    const timezone = fields[17].trim();
    const timezoneValid = validTimezone(timezone);
    if (!timezone) missingTimezone++;
    else if (!timezoneValid) invalidTimezone++;
    if (timezoneValid) populatedPlacesWithTimezone++;

    if (coordinatesValid && (elevationValid || demValid) && timezoneValid) populatedPlacesReadyForCandidateReview++;
  }

  return {
    rows: lines.length,
    uniqueIds: ids.size,
    countryCodes,
    populatedPlaces,
    populatedPlacesWithCoordinates,
    populatedPlacesWithElevation,
    populatedPlacesWithDem,
    populatedPlacesWithElevationOrDem,
    populatedPlacesWithTimezone,
    populatedPlacesReadyForCandidateReview,
    missingCoordinates,
    invalidCoordinates,
    missingElevation,
    invalidElevation,
    missingElevationAndDem,
    invalidElevationAndDem,
    missingTimezone,
    invalidTimezone,
    featureCodes,
  };
}

function arg(name: string): string {
  const index = process.argv.indexOf(name);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing required argument ${name}`);
  return process.argv[index + 1];
}

async function main() {
  const input = arg("--geonames");
  const sourceUrl = arg("--source-url");
  const releaseDate = arg("--release-date");
  validateGeoNamesSourceMetadata(sourceUrl, releaseDate);
  const sourceText = await readFile(input, "utf8");
  const summary = inspectGeoNamesIndiaExtract(sourceText);
  console.log(JSON.stringify({
    ...summary,
    source: input,
    sourceUrl,
    releaseDate,
    sha256: createHash("sha256").update(sourceText, "utf8").digest("hex"),
    mode: "read-only source preflight; no LGD matching, candidate generation, database connection or writes",
    note: "Readiness counts indicate source-field coverage only; they do not verify locality identity or crosswalk evidence.",
  }, null, 2));
}

if (process.argv[1]?.endsWith("preflight-geonames-india.ts")) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
