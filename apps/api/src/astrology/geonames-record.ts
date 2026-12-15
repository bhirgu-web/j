/**
 * GeoNames allCountries.txt record parser.
 * GeoNames columns follow the published 19-column tab-separated format.
 * This resolves a reviewed ID to source metadata only; it does not approve a
 * birth location or assert independent accuracy of elevation/timezone.
 */
export interface GeoNamesRecord {
  geonameId: string;
  name: string;
  asciiName: string;
  alternateNames: string[];
  latitude: number;
  longitude: number;
  featureClass: string;
  featureCode: string;
  countryCode: string;
  admin1Code: string;
  admin2Code: string;
  population: number;
  elevationMeters: number | null;
  demMeters: number | null;
  timezone: string;
  modificationDate: string;
}

function optionalInteger(value: string, label: string, line: number, allowNegative = false): number | null {
  if (!value) return null;
  if (!(allowNegative ? /^-?\d+$/.test(value) : /^\d+$/.test(value))) throw new Error("GeoNames line " + line + ": " + label + " must be an integer.");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error("GeoNames line " + line + ": " + label + " exceeds safe integer range.");
  return parsed;
}

/** Parse and validate one GeoNames allCountries.txt line. */
export function parseGeoNamesRecord(lineText: string, lineNumber = 1): GeoNamesRecord {
  const fields = lineText.replace(/\r$/, "").split("\t");
  if (fields.length !== 19) throw new Error("GeoNames line " + lineNumber + ": expected 19 tab-separated columns.");
  const [geonameId, name, asciiName, alternateNames, latitudeText, longitudeText,
    featureClass, featureCode, countryCode, , admin1Code, admin2Code, , ,
    populationText, elevationText, demText, timezone, modificationDate] = fields;
  if (!/^\d{1,20}$/.test(geonameId) || /^0+$/.test(geonameId)) throw new Error("GeoNames line " + lineNumber + ": invalid numeric GeoNames ID.");
  if (!name.trim() || !asciiName.trim()) throw new Error("GeoNames line " + lineNumber + ": name and ASCII name are required.");
  const latitude = Number(latitudeText), longitude = Number(longitudeText);
  if (!latitudeText || !longitudeText || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error("GeoNames line " + lineNumber + ": coordinates are missing or out of range.");
  }
  if (!/^[A-Z]$/.test(featureClass) || !/^[A-Z0-9]{2,5}$/.test(featureCode)) throw new Error("GeoNames line " + lineNumber + ": invalid feature class/code.");
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new Error("GeoNames line " + lineNumber + ": invalid country code.");
  const population = optionalInteger(populationText, "population", lineNumber) ?? 0;
  const elevationMeters = optionalInteger(elevationText, "elevation", lineNumber);
  const demMeters = optionalInteger(demText, "DEM", lineNumber, true);
  if (timezone) {
    if (!/^[A-Za-z_+-]+(?:\/[A-Za-z0-9_+.-]+)+$/.test(timezone)) {
      throw new Error("GeoNames line " + lineNumber + ": timezone is not an IANA-style identifier.");
    }
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    } catch {
      throw new Error("GeoNames line " + lineNumber + ": timezone is not recognized by the runtime IANA timezone database.");
    }
  }
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(modificationDate);
  if (!dateParts) throw new Error("GeoNames line " + lineNumber + ": invalid modification date.");
  const date = new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3])));
  if (date.getUTCFullYear() !== Number(dateParts[1]) || date.getUTCMonth() !== Number(dateParts[2]) - 1 ||
      date.getUTCDate() !== Number(dateParts[3])) {
    throw new Error("GeoNames line " + lineNumber + ": invalid modification date.");
  }
  return {
    geonameId, name, asciiName, alternateNames: alternateNames ? alternateNames.split(",").filter(Boolean) : [],
    latitude, longitude, featureClass, featureCode, countryCode, admin1Code, admin2Code,
    population, elevationMeters, demMeters, timezone, modificationDate,
  };
}

/** Resolve requested IDs from an iterable, allowing readline/stream input without loading allCountries into memory. */
export function resolveGeoNamesRecordsFromLines(lines: Iterable<string>, geonameIds: string[]): Map<string, GeoNamesRecord> {
  const requested = new Set(geonameIds);
  if (requested.size !== geonameIds.length) throw new Error("Requested GeoNames IDs must be unique.");
  for (const id of requested) {
    if (!/^\d{1,20}$/.test(id) || /^0+$/.test(id)) throw new Error("A positive GeoNames ID is required.");
  }
  const matches = new Map<string, GeoNamesRecord>();
  let lineNumber = 0;
  for (const rawLine of lines) {
    lineNumber++;
    const line = rawLine.replace(/\r$/, "");
    if (!line) continue;
    const id = line.split("\t", 1)[0];
    if (!requested.has(id)) continue;
    if (matches.has(id)) throw new Error("GeoNames dataset contains duplicate ID " + id + ".");
    matches.set(id, parseGeoNamesRecord(line, lineNumber));
  }
  return matches;
}

/** Resolve requested IDs from an async line source such as Node readline over a file stream. */
export async function resolveGeoNamesRecordsFromAsyncLines(lines: AsyncIterable<string>, geonameIds: string[]): Promise<Map<string, GeoNamesRecord>> {
  const requested = new Set(geonameIds);
  if (requested.size !== geonameIds.length) throw new Error("Requested GeoNames IDs must be unique.");
  for (const id of requested) {
    if (!/^\d{1,20}$/.test(id) || /^0+$/.test(id)) throw new Error("A positive GeoNames ID is required.");
  }
  const matches = new Map<string, GeoNamesRecord>();
  let lineNumber = 0;
  for await (const rawLine of lines) {
    lineNumber++;
    const line = rawLine.replace(/\r$/, "");
    if (!line) continue;
    const id = line.split("\t", 1)[0];
    if (!requested.has(id)) continue;
    if (matches.has(id)) throw new Error("GeoNames dataset contains duplicate ID " + id + ".");
    matches.set(id, parseGeoNamesRecord(line, lineNumber));
  }
  return matches;
}

/** Resolve many explicitly reviewed IDs in one pass over an in-memory text sample. */
export function resolveGeoNamesRecords(contents: string, geonameIds: string[]): Map<string, GeoNamesRecord> {
  return resolveGeoNamesRecordsFromLines(contents.split(/\r?\n/), geonameIds);
}

/** Resolve a single explicitly reviewed ID from a GeoNames text dataset. */
export function resolveGeoNamesRecord(contents: string, geonameId: string): GeoNamesRecord {
  const matches = resolveGeoNamesRecords(contents, [geonameId]);
  const match = matches.get(geonameId);
  if (!match) throw new Error("GeoNames ID " + geonameId + " was not found in the supplied dataset.");
  return match;
}
