import { BadRequestException, Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

const SOURCES = [
  { code: "NASA_JPL", name: "NASA/JPL Horizons", versions: ["JPL_HORIZONS_CURRENT", "DE440", "DE441"], status: "live_observation_available", liveCalculation: false, liveObservation: true, url: "https://ssd-api.jpl.nasa.gov/doc/horizons.html" },
  { code: "IMD_IAE", name: "Indian Astronomical Ephemeris (IMD/PAC)", versions: ["IAE-2027"], status: "manual_verified_import", liveCalculation: false, liveObservation: false, url: "https://mausam.imd.gov.in/responsive/indianAstronomicalEphemeris.php" },
] as const;
const PLANETS = new Set(["sun","moon","mercury","venus","mars","jupiter","saturn","uranus","neptune","pluto"]);
const JPL_BODIES = [
  { name: "sun", id: "10" }, { name: "moon", id: "301" }, { name: "mercury", id: "199" },
  { name: "venus", id: "299" }, { name: "mars", id: "499" }, { name: "jupiter", id: "599" },
  { name: "saturn", id: "699" }, { name: "uranus", id: "799" }, { name: "neptune", id: "899" },
  { name: "pluto", id: "999" },
] as const;
const JPL_HORIZONS_URL = "https://ssd.jpl.nasa.gov/api/horizons.api";

export function parseHorizonsLongitude(responseText: string, bodyName: string): number {
  const start = responseText.indexOf("$$SOE");
  const end = responseText.indexOf("$$EOE", start + 5);
  if (start < 0 || end < 0) throw new BadRequestException("JPL Horizons returned no ephemeris row for " + bodyName + ".");
  const row = responseText.slice(start + 5, end).split(/\r?\n/).map((line) => line.trim()).find(Boolean);
  if (!row) throw new BadRequestException("JPL Horizons returned an empty ephemeris row for " + bodyName + ".");
  const values = row.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[Ee][-+]?\d+)?/g)?.map(Number) ?? [];
  if (values.length < 3) throw new BadRequestException("JPL Horizons longitude could not be parsed for " + bodyName + ".");
  const longitude = values[values.length - 2];
  const latitude = values[values.length - 1];
  if (!Number.isFinite(longitude) || longitude < 0 || longitude >= 360 || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new BadRequestException("JPL Horizons returned invalid ecliptic coordinates for " + bodyName + ".");
  }
  return Number(longitude.toFixed(9));
}

type Observation = {
  source: "NASA_JPL" | "IMD_IAE"; version: string; referenceUrl: string; planets: Record<string, number>;
  epochJulianDate?: number; timeScale?: string; coordinateOrigin?: string; locationReferenceId?: string;
  frame?: string; referenceEpoch?: string; longitudeType?: string; sourcePage?: number; sourceTable?: string; providerApiVersions?: string[];
};

function normalizeLongitude(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value >= 360) {
    throw new BadRequestException(`Longitude for ${name} must be a finite value in [0, 360).`);
  }
  return value;
}
function signedAngularDifference(a: number, b: number): number {
  return ((a - b + 540) % 360) - 180;
}

@Injectable()
export class EphemerisResearchService {
  constructor(private readonly database: DatabaseService) {}

  getSources() {
    return {
      researchOnly: true,
      notice: "JPL Horizons live apparent tropical observations are available. IMD/PAC Indian Astronomical Ephemeris observations require verified source import and matching metadata. No official endorsement is implied.",
      sources: SOURCES,
    };
  }

  async searchVerifiedLocations(queryValue: unknown) {
    if (typeof queryValue !== "string") throw new BadRequestException("Enter a place name to search.");
    const query = queryValue.trim().replace(/\s+/g, " ");
    if (query.length < 2 || query.length > 100) throw new BadRequestException("Place search must be between 2 and 100 characters.");
    const result = await this.database.query(
      "SELECT id,locality_name AS \"localityName\",subdistrict_name AS \"subdistrictName\", " +
      "district_name AS \"districtName\",state_province_name AS \"stateProvinceName\", " +
      "country_name AS \"countryName\",latitude,longitude,elevation_meters AS \"elevationMeters\" " +
      "FROM birth_place_references WHERE verification_status='verified' " +
      "AND (strpos(lower(locality_name),lower($1))>0 OR strpos(lower(district_name),lower($1))>0 " +
      "OR strpos(lower(state_province_name),lower($1))>0) " +
      "ORDER BY CASE WHEN lower(locality_name)=lower($1) THEN 0 ELSE 1 END,locality_name,district_name LIMIT 20",
      [query],
    );
    return result.rows.map((row) => ({
      ...row,
      displayLabel: [row.localityName,row.subdistrictName,row.districtName,row.stateProvinceName,row.countryName].filter(Boolean).join(", "),
    }));
  }

  async fetchJplObservation(input: { epochJulianDate?: unknown; timeScale?: unknown; coordinateOrigin?: unknown; locationReferenceId?: unknown }) {
    const epochJulianDate = Number(input.epochJulianDate);
    if (!Number.isFinite(epochJulianDate) || epochJulianDate < 1000000 || epochJulianDate > 3000000) {
      throw new BadRequestException("A valid Julian Date (JD) epoch is required.");
    }
    if (!["UT","UTC","TT"].includes(String(input.timeScale))) {
      throw new BadRequestException("JPL observer ephemerides support UTC/UT or TT input time scales; TDB is not supported by this observer-table request.");
    }
    if (!["geocentric","topocentric"].includes(String(input.coordinateOrigin))) {
      throw new BadRequestException("Coordinate origin must be geocentric or topocentric.");
    }
    if (typeof input.locationReferenceId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.locationReferenceId)) {
      throw new BadRequestException("Select a verified birth place before requesting JPL observations.");
    }
    const place = await this.database.query<{latitude:number;longitude:number;elevation_meters:number}>(
      "SELECT latitude,longitude,elevation_meters FROM birth_place_references WHERE id=$1 AND verification_status='verified'",
      [input.locationReferenceId],
    );
    const selected = place.rows[0];
    if (!selected || !Number.isFinite(Number(selected.latitude)) || !Number.isFinite(Number(selected.longitude))) {
      throw new BadRequestException("Selected verified place has no usable coordinates.");
    }
    if (input.coordinateOrigin === "topocentric" && selected.elevation_meters === null) {
      throw new BadRequestException("Topocentric JPL observations require a verified elevation for the selected place.");
    }
    const elevation = selected.elevation_meters === null ? 0 : Number(selected.elevation_meters);
    if (!Number.isFinite(elevation)) throw new BadRequestException("Selected verified place has invalid elevation.");
    const center = input.coordinateOrigin === "topocentric" ? "coord" : "geo";
    const siteCoordinates = center === "coord" ? [Number(selected.longitude),Number(selected.latitude),elevation / 1000].join(",") : null;
    const planets: Record<string,number> = {};
    const providerApiVersions = new Set<string>();
    for (let index=0; index<JPL_BODIES.length; index+=2) {
      const batch = JPL_BODIES.slice(index,index+2);
      const results = await Promise.all(batch.map(async (body) => {
        const params = new URLSearchParams({
          format:"json", COMMAND:"'"+body.id+"'", OBJ_DATA:"'NO'", MAKE_EPHEM:"'YES'", EPHEM_TYPE:"'OBSERVER'",
          CENTER:"'"+center+"'", COORD_TYPE:"'GEODETIC'", TLIST:"'"+String(epochJulianDate)+"'", TLIST_TYPE:"'JD'", TIME_TYPE:input.timeScale==="TT"?"'TT'":"'UT'",
          QUANTITIES:"'31'", ANG_FORMAT:"'DEG'", CAL_FORMAT:"'JD'", CSV_FORMAT:"'YES'",
        });
        if (siteCoordinates) params.set("SITE_COORD","'"+siteCoordinates+"'");
        const url = JPL_HORIZONS_URL+"?"+params.toString();
        let response: Response;
        try { response = await fetch(url,{method:"GET",headers:{Accept:"application/json"},signal:AbortSignal.timeout(20000),cache:"no-store"}); }
        catch { throw new BadRequestException(`JPL Horizons request failed for ${body.name}; retry later.`); }
        if (!response.ok) throw new BadRequestException(`JPL Horizons returned HTTP ${response.status} for ${body.name}.`);
        const payload = await response.json() as {result?:string;error?:string;signature?:{version?:string;source?:string}};
        if (payload.error || typeof payload.result !== "string" || payload.signature?.source !== "NASA/JPL Horizons API") {
          throw new BadRequestException(payload.error ?? `JPL Horizons returned an invalid or unverified API response for ${body.name}.`);
        }
        return {name:body.name,longitude:parseHorizonsLongitude(payload.result,body.name),apiVersion:payload.signature?.version ?? "unknown"};
      }));
      for (const item of results) { planets[item.name]=item.longitude; providerApiVersions.add(item.apiVersion); }
    }
    const observation = {
      source:"NASA_JPL",version:"JPL_HORIZONS_CURRENT",referenceUrl:JPL_HORIZONS_URL,
      planets,
      providerApiVersions:[...providerApiVersions],
    };
    return {
      epochJulianDate,timeScale:input.timeScale,coordinateOrigin:input.coordinateOrigin,
      locationReferenceId:input.locationReferenceId,
      selectedPlace:{latitude:Number(selected.latitude),longitude:Number(selected.longitude),elevationMeters:elevation},
      frame:"tropical",referenceEpoch:"ECLIPTIC_OF_DATE_IAU76_80",longitudeType:"apparent",source:"NASA/JPL Horizons",
      sourceVersion:"JPL_HORIZONS_CURRENT",providerApiVersions:[...providerApiVersions],quantity:"31 (observer-centered apparent ecliptic longitude/latitude)",
      observation:{...observation,epochJulianDate,timeScale:input.timeScale,coordinateOrigin:input.coordinateOrigin,locationReferenceId:input.locationReferenceId,frame:"tropical",referenceEpoch:"ECLIPTIC_OF_DATE_IAU76_80",longitudeType:"apparent",providerApiVersions:[...providerApiVersions]},
      planetCount:Object.keys(planets).length,
      provenance:"Live response from the official JPL Horizons API. Horizons selects its current underlying planetary solution; this endpoint does not pin a DE440 or DE441 kernel.",
    };
  }

  async compare(actorId: string, input: {
    epochJulianDate?: unknown; timeScale?: unknown; coordinateOrigin?: unknown;
    latitude?: unknown; longitude?: unknown; elevationMeters?: unknown;
    locationReferenceId?: unknown; frame?: unknown; referenceEpoch?: unknown; longitudeType?: unknown; ayanamsha?: unknown;
    jplVersion?: unknown; indianVersion?: unknown; observations?: unknown; notes?: unknown;
  }) {
    if (typeof input.epochJulianDate !== "number" || !Number.isFinite(input.epochJulianDate) || input.epochJulianDate < 1000000 || input.epochJulianDate > 3000000) {
      throw new BadRequestException("A valid Julian Date (JD) epoch is required.");
    }
    if (!["UT","UTC","TT","TDB"].includes(String(input.timeScale))) throw new BadRequestException("A supported time scale (UT, UTC, TT or TDB) is required.");
    const topocentric = input.coordinateOrigin === "topocentric";
    if (!["geocentric","topocentric"].includes(String(input.coordinateOrigin))) throw new BadRequestException("Coordinate origin must be geocentric or topocentric.");
    if (!["tropical","sidereal"].includes(String(input.frame))) throw new BadRequestException("Frame must be tropical or sidereal.");
    if (!["J2000.5","ECLIPTIC_OF_DATE_IAU76_80"].includes(String(input.referenceEpoch))) throw new BadRequestException("Select a supported reference epoch.");

    if (!["apparent","astrometric","geometric"].includes(String(input.longitudeType))) throw new BadRequestException("Longitude type must be apparent, astrometric or geometric.");
    if (input.frame === "sidereal" && (typeof input.ayanamsha !== "string" || input.ayanamsha.trim().length < 2 || input.ayanamsha.length > 80)) {
      throw new BadRequestException("Sidereal comparisons must name the ayanamsha explicitly.");
    }
    if (typeof input.locationReferenceId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.locationReferenceId)) {
      throw new BadRequestException("Select a verified birth place for every research comparison.");
    }
    const place = await this.database.query<{ latitude: number; longitude: number; elevation_meters: number | null }>(
      "SELECT latitude,longitude,elevation_meters FROM birth_place_references WHERE id=$1 AND verification_status='verified'",
      [input.locationReferenceId],
    );
    if (!place.rows[0] || !Number.isFinite(Number(place.rows[0].latitude)) || !Number.isFinite(Number(place.rows[0].longitude))) {
      throw new BadRequestException("Research location must be an existing verified place with coordinates.");
    }
    const resolvedLatitude = Number(place.rows[0].latitude);
    const resolvedLongitude = Number(place.rows[0].longitude);
    if (topocentric && place.rows[0].elevation_meters === null) throw new BadRequestException("Topocentric comparison requires verified place elevation.");
    const resolvedElevation = place.rows[0].elevation_meters === null ? 0 : Number(place.rows[0].elevation_meters);
    if (!Number.isFinite(resolvedElevation)) throw new BadRequestException("Research location has invalid elevation.");
    const jplVersion = String(input.jplVersion ?? "");
    const indianVersion = String(input.indianVersion ?? "");
    if (!["DE440","DE441","JPL_HORIZONS_CURRENT"].includes(jplVersion)) throw new BadRequestException("NASA/JPL version must be DE440, DE441 or JPL_HORIZONS_CURRENT.");
    if (jplVersion === "JPL_HORIZONS_CURRENT" && input.referenceEpoch !== "ECLIPTIC_OF_DATE_IAU76_80") {
      throw new BadRequestException("JPL Horizons quantity 31 is referenced to the IAU76/80 ecliptic of date. A J2000.5 comparison requires a separately validated frame transformation.");
    }
    if (jplVersion === "JPL_HORIZONS_CURRENT" && (input.frame !== "tropical" || input.longitudeType !== "apparent")) {
      throw new BadRequestException("JPL Horizons live observer longitudes are tropical and apparent; compare them in that same convention. Sidereal conversion requires a separately validated ayanamsha engine.");
    }
    if (indianVersion.length < 2 || indianVersion.length > 80) throw new BadRequestException("Indian Ephemeris edition/version is required.");
    if (indianVersion.startsWith("IAE-") && input.coordinateOrigin !== "geocentric") {
      throw new BadRequestException("The annual Indian Astronomical Ephemeris comparison is geocentric. Keep the selected birth place for local chart context; do not compare it against topocentric JPL values.");
    }
    if (!Array.isArray(input.observations) || input.observations.length !== 2) throw new BadRequestException("Exactly two source observations are required.");
    const observations = input.observations as Observation[];
    const jpl = observations.find((item) => item?.source === "NASA_JPL");
    const indian = observations.find((item) => item?.source === "IMD_IAE");
    if (!jpl || !indian || jpl.version !== jplVersion || indian.version !== indianVersion) throw new BadRequestException("Provide one matching NASA_JPL and one IMD_IAE observation with declared versions.");
    if (!Number.isInteger(indian.sourcePage) || Number(indian.sourcePage) < 1 || Number(indian.sourcePage) > 1000 ||
        typeof indian.sourceTable !== "string" || indian.sourceTable.trim().length < 5 || indian.sourceTable.trim().length > 200) {
      throw new BadRequestException("IAE observations must include the printed source page and exact table heading for auditability.");
    }
    for (const source of [jpl,indian]) {
      if (source.epochJulianDate !== input.epochJulianDate || source.timeScale !== input.timeScale ||
          source.coordinateOrigin !== input.coordinateOrigin || source.locationReferenceId !== input.locationReferenceId ||
          source.frame !== input.frame || source.referenceEpoch !== input.referenceEpoch || source.longitudeType !== input.longitudeType) {
        throw new BadRequestException("Both source observations must match the selected epoch, time scale, verified place, coordinate origin, frame, reference epoch and longitude convention.");
      }
    }
    for (const source of [jpl,indian]) {
      let reference: URL;
      try { reference = new URL(source.referenceUrl); } catch { throw new BadRequestException("Each source observation requires its original evidence URL."); }
      if (reference.protocol !== "https:") throw new BadRequestException("Source evidence URLs must use HTTPS.");
      const allowedHosts = source.source === "NASA_JPL" ? ["ssd.jpl.nasa.gov"] : ["mausam.imd.gov.in","packolkata.imd.gov.in"];
      if (!allowedHosts.includes(reference.hostname.toLowerCase())) throw new BadRequestException("Source evidence must link to the official JPL or IMD/PAC domain.");
    }
    const normalizePlanets = (source: Observation) => {
      if (!source.planets || typeof source.planets !== "object" || Array.isArray(source.planets)) throw new BadRequestException("Each source must provide a planet-longitude map.");
      const entries = Object.entries(source.planets);
      if (entries.length < 1 || entries.length > 10) throw new BadRequestException("Each source must include 1 to 10 planetary observations.");
      const result: Record<string, number> = {};
      for (const [planet, value] of entries) {
        if (!PLANETS.has(planet) || result[planet] !== undefined) throw new BadRequestException("Unsupported or duplicate planetary body.");
        result[planet] = normalizeLongitude(value, planet);
      }
      return result;
    };
    const jplPlanets = normalizePlanets(jpl);
    const indianPlanets = normalizePlanets(indian);
    const common = Object.keys(jplPlanets).filter((planet) => indianPlanets[planet] !== undefined);
    if (!common.length || common.length !== Object.keys(jplPlanets).length || common.length !== Object.keys(indianPlanets).length) {
      throw new BadRequestException("Both sources must provide the same planetary bodies.");
    }
    const differences = Object.fromEntries(common.map((planet) => {
      const signedDifferenceDegrees = Number(signedAngularDifference(jplPlanets[planet], indianPlanets[planet]).toFixed(9));
      return [planet, {
        nasaJplLongitude: jplPlanets[planet],
        indianEphemerisLongitude: indianPlanets[planet],
        signedDifferenceDegrees,
        absoluteDifferenceDegrees: Math.abs(signedDifferenceDegrees),
      }];
    }));
    const notes = typeof input.notes === "string" ? input.notes.trim() : "";
    if (notes.length > 4000) throw new BadRequestException("Research notes must be 4000 characters or fewer.");
    const payload = {
      NASA_JPL: { ...jpl, version: jplVersion, planets: jplPlanets },
      IMD_IAE: { ...indian, version: indianVersion, planets: indianPlanets },
    };
    const saved = await this.database.query<{ id: string; created_at: string }>(
      `INSERT INTO ephemeris_research_comparisons
        (epoch_julian_date,time_scale,coordinate_origin,latitude,longitude,elevation_meters,location_reference_id,
         frame,reference_epoch,longitude_type,ayanamsha,jpl_ephemeris_id,jpl_ephemeris_version,indian_ephemeris_id,indian_ephemeris_version,
         observations,angular_differences,notes,created_by_user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'NASA_JPL',$12,'IMD_IAE',$13,$14::jsonb,$15::jsonb,$16,$17)
       RETURNING id,created_at`,
      [input.epochJulianDate,input.timeScale,input.coordinateOrigin,resolvedLatitude,resolvedLongitude,resolvedElevation,input.locationReferenceId,input.frame,input.referenceEpoch,input.longitudeType,
       input.frame==="sidereal"?String(input.ayanamsha).trim():null,jplVersion,indianVersion,JSON.stringify(payload),
       JSON.stringify(differences),notes,actorId],
    );
    await this.database.query(
      "INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'research.ephemeris_comparison_created','ephemeris_research_comparison',$2,$3)",
      [actorId, saved.rows[0].id, JSON.stringify({ jplVersion, indianVersion, frame: input.frame, referenceEpoch: input.referenceEpoch, coordinateOrigin: input.coordinateOrigin, locationReferenceId: input.locationReferenceId, timeScale: input.timeScale })],
    );
    return { id: saved.rows[0].id, epochJulianDate: input.epochJulianDate, timeScale: input.timeScale,
      coordinateOrigin: input.coordinateOrigin, frame: input.frame, longitudeType: input.longitudeType, ayanamsha: input.frame==="sidereal"?input.ayanamsha:null,
      observations: payload, differences, createdAt: saved.rows[0].created_at,
      calculationPerformed: false, provenanceRequired: true };
  }

  async list(actorId?: string, limit = 50) {
    const safeLimit = Number.isInteger(limit) ? Math.min(100, Math.max(1, limit)) : 50;
    const result = await this.database.query(
      `SELECT c.id,c.epoch_julian_date AS "epochJulianDate",c.time_scale AS "timeScale",c.coordinate_origin AS "coordinateOrigin",
              c.latitude,c.longitude,c.elevation_meters AS "elevationMeters",
              concat_ws(', ',p.locality_name,p.subdistrict_name,p.district_name,p.state_province_name,p.country_name) AS "placeLabel",
              c.frame,c.reference_epoch AS "referenceEpoch",c.longitude_type AS "longitudeType",c.ayanamsha,
              c.jpl_ephemeris_version AS "jplVersion",c.indian_ephemeris_version AS "indianVersion",
              c.angular_differences AS differences,c.observations -> 'IMD_IAE' ->> 'sourcePage' AS "indianSourcePage",
              c.observations -> 'IMD_IAE' ->> 'sourceTable' AS "indianSourceTable",
              c.notes,c.created_by_user_id AS "createdByUserId",c.created_at AS "createdAt"
         FROM ephemeris_research_comparisons c
         LEFT JOIN birth_place_references p ON p.id=c.location_reference_id
        ${actorId ? "WHERE c.created_by_user_id = $1" : ""}
        ORDER BY c.created_at DESC LIMIT $${actorId ? "2" : "1"}`,
      actorId ? [actorId,safeLimit] : [safeLimit],
    );
    return result.rows;
  }
}
