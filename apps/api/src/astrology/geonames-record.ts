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
  if (timezone && !/^[A-Za-z_+-]+(?:\/[A-Za-z0-9_+.-]+)+$/.test(timezone)) throw new Error("GeoNames line " + lineNumber + ": timezone is not an IANA-style identifier.");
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

/** Resolve many explicitly reviewed IDs in one pass over the gazetteer. */
export function resolveGeoNamesRecords(contents: string, geonameIds: string[]): Map<string, GeoNamesRecord> {
  const requested = new Set(geonameIds);
  if (requested.size !== geonameIds.length) throw new Error("Requested GeoNames IDs must be unique.");
  for (const id of requested) {
    if (!/^\d{1,20}$/.test(id) || /^0+$/.test(id)) throw new Error("A positive GeoNames ID is required.");
  }
  const matches = new Map<string, GeoNamesRecord>();
  const lines = contents.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    if (!lines[index]) continue;
    const fields = lines[index].split("\t");
    const id = fields[0];
    if (!requested.has(id)) continue;
    if (matches.has(id)) throw new Error("GeoNames dataset contains duplicate ID " + id + ".");
    matches.set(id, parseGeoNamesRecord(lines[index], index + 1));
  }
  return matches;
}

/** Resolve a single explicitly reviewed ID from a GeoNames text dataset. */
export function resolveGeoNamesRecord(contents: string, geonameId: string): GeoNamesRecord {
  const matches = resolveGeoNamesRecords(contents, [geonameId]);
  const match = matches.get(geonameId);
  if (!match) throw new Error("GeoNames ID " + geonameId + " was not found in the supplied dataset.");
  return match;
}
