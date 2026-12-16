export type BirthLocalityType = "village" | "town" | "city" | "other";
export type LocationSourceProvider = "google_maps" | "openstreetmap" | "government_registry" | "manual_verified" | "geonames";

export interface ResolvedBirthLocationInput {
  localityName?: unknown;
  localityType?: unknown;
  subdistrictName?: unknown;
  districtName?: unknown;
  stateProvinceName?: unknown;
  countryName?: unknown;
  countryCode?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  elevationMeters?: unknown;
  timeZone?: unknown;
  sourceProvider?: unknown;
  sourcePlaceId?: unknown;
  administrativeHierarchy?: unknown;
}

export interface ResolvedBirthLocation {
  localityName: string;
  localityType: BirthLocalityType;
  subdistrictName: string | null;
  districtName: string;
  stateProvinceName: string;
  countryName: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  elevationMeters: number;
  timeZone: string;
  sourceProvider: LocationSourceProvider;
  sourcePlaceId: string;
  administrativeHierarchy: Array<{ level: string; name: string; code?: string }>;
  displayLabel: string;
}

function requiredText(value: unknown, field: string, max = 120): string {
  if (typeof value !== "string" || value.trim().length < 2 || value.trim().length > max) {
    throw new TypeError(`${field} is required and must be between 2 and ${max} characters.`);
  }
  return value.trim().replace(/\s+/g, " ");
}

function normalizedName(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
}

/**
 * Validates a fully-resolved place, not a free-text city name.
 * Every canonical hierarchy component must agree with its structured field.
 * Geographic coordinate/timezone truth still requires an independently checked
 * authoritative gazetteer or boundary dataset; syntax alone cannot establish it.
 */
export function validateResolvedBirthLocation(input: ResolvedBirthLocationInput): ResolvedBirthLocation {
  const localityName = requiredText(input.localityName, "Village/town/city name");
  const districtName = requiredText(input.districtName, "District name");
  const stateProvinceName = requiredText(input.stateProvinceName, "State/province name");
  const countryName = requiredText(input.countryName, "Country name");
  const countryCode = requiredText(input.countryCode, "ISO country code", 3).toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new TypeError("Country code must be ISO 3166-1 alpha-2.");
  const localityTypes: BirthLocalityType[] = ["village", "town", "city", "other"];
  if (typeof input.localityType !== "string" || !localityTypes.includes(input.localityType as BirthLocalityType)) {
    throw new TypeError("Location type must be village, town, city or other.");
  }
  if (typeof input.latitude !== "number" || !Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) {
    throw new TypeError("Latitude must be between -90 and 90 degrees.");
  }
  if (typeof input.longitude !== "number" || !Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    throw new TypeError("Longitude must be between -180 and 180 degrees.");
  }
  // Do not silently turn missing elevation into sea level (0 m).
  // A named locality is calculation-ready only when its elevation has a source-backed value.
  const elevationMeters = input.elevationMeters;
  if (typeof elevationMeters !== "number" || !Number.isFinite(elevationMeters) || elevationMeters < -500 || elevationMeters > 9000) {
    throw new TypeError("A source-backed elevation between -500 and 9000 metres is required.");
  }
  const timeZone = requiredText(input.timeZone, "IANA timezone", 80);
  try {
    new Intl.DateTimeFormat("en", { timeZone }).format(new Date(0));
  } catch {
    throw new TypeError("A valid IANA timezone is required for the selected location.");
  }
  const providers: LocationSourceProvider[] = ["google_maps", "openstreetmap", "government_registry", "manual_verified", "geonames"];
  if (typeof input.sourceProvider !== "string" || !providers.includes(input.sourceProvider as LocationSourceProvider)) {
    throw new TypeError("A supported location source provider is required.");
  }
  if (input.sourceProvider === "manual_verified") {
    throw new TypeError("Manual coordinates require a separate explicitly labelled workflow and cannot be submitted as a named, provider-resolved locality.");
  }
  const sourcePlaceId = requiredText(input.sourcePlaceId, "Source place ID", 300);
  if (!Array.isArray(input.administrativeHierarchy) || input.administrativeHierarchy.length < 4 || input.administrativeHierarchy.length > 12) {
    throw new TypeError("The selected location must include locality, district, state/province and country hierarchy levels.");
  }
  const administrativeHierarchy = input.administrativeHierarchy.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new TypeError(`Invalid administrative hierarchy item ${index + 1}.`);
    const item = entry as Record<string, unknown>;
    const level = requiredText(item.level, "Administrative level", 40).toLowerCase().replace(/[\s-]+/g, "_");
    const name = requiredText(item.name, "Administrative area name");
    if (item.code !== undefined && (typeof item.code !== "string" || item.code.length > 80)) {
      throw new TypeError("Administrative area code must be a short string.");
    }
    return { level, name, ...(typeof item.code === "string" ? { code: item.code } : {}) };
  });

  const subdistrictEntry = administrativeHierarchy.filter((item) => item.level === "subdistrict");
  if (countryCode === "IN" && (subdistrictEntry.length !== 1 || !input.subdistrictName)) {
    throw new TypeError("Indian birth locations require exactly one tehsil/sub-district entry.");
  }
  if (countryCode !== "IN" && subdistrictEntry.length > 1) {
    throw new TypeError("Administrative hierarchy cannot contain duplicate subdistrict entries.");
  }
  const subdistrictName = subdistrictEntry.length === 1 ? requiredText(input.subdistrictName ?? subdistrictEntry[0].name, "Subdistrict name") : null;
  const requiredLevels: Array<[string[], string, string]> = [
    [["locality"], localityName, "locality"],
    ...(subdistrictName ? [[["subdistrict"], subdistrictName, "subdistrict"] as [string[], string, string]] : []),
    [countryCode === "IN" ? ["district"] : ["district", "county", "administrative_area_2", "second_level"], districtName, "district/equivalent"],
    [countryCode === "IN" ? ["state"] : ["state", "province", "region", "administrative_area_1"], stateProvinceName, "state/province/region"],
    [["country"], countryName, "country"],
  ];
  for (const [levels, expectedName, label] of requiredLevels) {
    const matches = administrativeHierarchy.filter((item) => levels.includes(item.level));
    if (matches.length !== 1 || normalizedName(matches[0].name) !== normalizedName(expectedName)) {
      throw new TypeError(`Administrative hierarchy must contain exactly one ${label} entry matching "${expectedName}".`);
    }
  }
  if (administrativeHierarchy[0]?.level !== "locality" || administrativeHierarchy.at(-1)?.level !== "country") {
    throw new TypeError("Administrative hierarchy must be ordered from locality through parent areas to country.");
  }
  if (subdistrictName === null && input.subdistrictName !== undefined && input.subdistrictName !== null && String(input.subdistrictName).trim() !== "") {
    throw new TypeError("Subdistrict name must match an explicit subdistrict hierarchy entry.");
  }
  const countryEntry = administrativeHierarchy.find((item) => item.level === "country");
  if (countryEntry?.code !== undefined && countryEntry.code.toUpperCase() !== countryCode) {
    throw new TypeError("Administrative hierarchy country code must match the ISO country code.");
  }

  const displayLabel = administrativeHierarchy.map((item) => item.name).join(", ");
  return {
    localityName, localityType: input.localityType as BirthLocalityType,
    subdistrictName, districtName, stateProvinceName, countryName, countryCode,
    latitude: input.latitude, longitude: input.longitude, elevationMeters,
    timeZone, sourceProvider: input.sourceProvider as LocationSourceProvider,
    sourcePlaceId, administrativeHierarchy, displayLabel
  };
}
