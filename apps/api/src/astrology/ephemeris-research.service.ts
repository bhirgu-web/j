import { BadRequestException, Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

const SOURCES = [
  { code: "NASA_JPL", name: "NASA/JPL Development Ephemeris", versions: ["DE440", "DE441"], status: "reference_only", liveCalculation: false, url: "https://ssd.jpl.nasa.gov/planets/eph_export.html" },
  { code: "IMD_IAE", name: "Indian Astronomical Ephemeris (IMD/PAC)", versions: ["annual_publication"], status: "reference_only", liveCalculation: false, url: "https://mausam.imd.gov.in/" },
] as const;
const PLANETS = new Set(["sun","moon","mercury","venus","earth","mars","jupiter","saturn","uranus","neptune","pluto"]);

type Observation = { source: "NASA_JPL" | "IMD_IAE"; version: string; referenceUrl: string; planets: Record<string, number> };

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
      notice: "Sources are registered for research comparison only. No live provider calculation or official endorsement is implied.",
      sources: SOURCES,
    };
  }

  async compare(actorId: string, input: {
    epochJulianDate?: unknown; timeScale?: unknown; coordinateOrigin?: unknown;
    latitude?: unknown; longitude?: unknown; elevationMeters?: unknown;
    locationReferenceId?: unknown; frame?: unknown; longitudeType?: unknown; ayanamsha?: unknown;
    jplVersion?: unknown; indianVersion?: unknown; observations?: unknown; notes?: unknown;
  }) {
    if (typeof input.epochJulianDate !== "number" || !Number.isFinite(input.epochJulianDate) || input.epochJulianDate < 1000000 || input.epochJulianDate > 3000000) {
      throw new BadRequestException("A valid Julian Date (JD) epoch is required.");
    }
    if (!["UTC","TT","TDB"].includes(String(input.timeScale))) throw new BadRequestException("A supported time scale (UTC, TT or TDB) is required.");
    if (!["geocentric","topocentric"].includes(String(input.coordinateOrigin))) throw new BadRequestException("Coordinate origin must be geocentric or topocentric.");
    if (!["tropical","sidereal"].includes(String(input.frame))) throw new BadRequestException("Frame must be tropical or sidereal.");
    if (!["apparent","astrometric","geometric"].includes(String(input.longitudeType))) throw new BadRequestException("Longitude type must be apparent, astrometric or geometric.");
    if (input.frame === "sidereal" && (typeof input.ayanamsha !== "string" || input.ayanamsha.trim().length < 2 || input.ayanamsha.length > 80)) {
      throw new BadRequestException("Sidereal comparisons must name the ayanamsha explicitly.");
    }
    const topocentric = input.coordinateOrigin === "topocentric";
    if (input.locationReferenceId !== undefined && (typeof input.locationReferenceId !== "string" || !/^[0-9a-f-]{36}$/i.test(input.locationReferenceId))) {
      throw new BadRequestException("Location reference ID must be a UUID.");
    }
    if (topocentric && !input.locationReferenceId) {
      throw new BadRequestException("Topocentric comparison requires a verified birth-place reference.");
    }
    let resolvedLatitude: number | null = null;
    let resolvedLongitude: number | null = null;
    let resolvedElevation: number | null = null;
    if (input.locationReferenceId !== undefined) {
      const place = await this.database.query<{ latitude: number; longitude: number; elevation_meters: number }>(
        "SELECT latitude,longitude,elevation_meters FROM birth_place_references WHERE id=$1 AND verification_status='verified'",
        [input.locationReferenceId],
      );
      if (!place.rows[0]) throw new BadRequestException("Research location must be an existing verified birth-place reference.");
      resolvedLatitude = Number(place.rows[0].latitude);
      resolvedLongitude = Number(place.rows[0].longitude);
      resolvedElevation = Number(place.rows[0].elevation_meters);
    }
    const jplVersion = String(input.jplVersion ?? "");
    const indianVersion = String(input.indianVersion ?? "");
    if (!["DE440","DE441"].includes(jplVersion)) throw new BadRequestException("NASA/JPL version must be DE440 or DE441.");
    if (indianVersion.length < 2 || indianVersion.length > 80) throw new BadRequestException("Indian Ephemeris edition/version is required.");
    if (!Array.isArray(input.observations) || input.observations.length !== 2) throw new BadRequestException("Exactly two source observations are required.");
    const observations = input.observations as Observation[];
    const jpl = observations.find((item) => item?.source === "NASA_JPL");
    const indian = observations.find((item) => item?.source === "IMD_IAE");
    if (!jpl || !indian || jpl.version !== jplVersion || indian.version !== indianVersion) throw new BadRequestException("Provide one matching NASA_JPL and one IMD_IAE observation with declared versions.");
    for (const source of [jpl,indian]) {
      let reference: URL;
      try { reference = new URL(source.referenceUrl); } catch { throw new BadRequestException("Each source observation requires its original evidence URL."); }
      if (reference.protocol !== "https:") throw new BadRequestException("Source evidence URLs must use HTTPS.");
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
      NASA_JPL: { version: jplVersion, referenceUrl: jpl.referenceUrl, planets: jplPlanets },
      IMD_IAE: { version: indianVersion, referenceUrl: indian.referenceUrl, planets: indianPlanets },
    };
    const saved = await this.database.query<{ id: string; created_at: string }>(
      `INSERT INTO ephemeris_research_comparisons
        (epoch_julian_date,time_scale,coordinate_origin,latitude,longitude,elevation_meters,location_reference_id,
         frame,longitude_type,ayanamsha,jpl_ephemeris_id,jpl_ephemeris_version,indian_ephemeris_id,indian_ephemeris_version,
         observations,angular_differences,notes,created_by_user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'NASA_JPL',$11,'IMD_IAE',$12,$13::jsonb,$14::jsonb,$15,$16)
       RETURNING id,created_at`,
      [input.epochJulianDate,input.timeScale,input.coordinateOrigin,topocentric?resolvedLatitude:null,topocentric?resolvedLongitude:null,
       topocentric?resolvedElevation:null,input.locationReferenceId??null,input.frame,input.longitudeType,
       input.frame==="sidereal"?String(input.ayanamsha).trim():null,jplVersion,indianVersion,JSON.stringify(payload),
       JSON.stringify(differences),notes,actorId],
    );
    await this.database.query(
      "INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'research.ephemeris_comparison_created','ephemeris_research_comparison',$2,$3)",
      [actorId, saved.rows[0].id, JSON.stringify({ jplVersion, indianVersion, frame: input.frame, timeScale: input.timeScale })],
    );
    return { id: saved.rows[0].id, epochJulianDate: input.epochJulianDate, timeScale: input.timeScale,
      coordinateOrigin: input.coordinateOrigin, frame: input.frame, longitudeType: input.longitudeType, ayanamsha: input.frame==="sidereal"?input.ayanamsha:null,
      observations: payload, differences, createdAt: saved.rows[0].created_at,
      calculationPerformed: false, provenanceRequired: true };
  }

  async list(actorId?: string, limit = 50) {
    const safeLimit = Number.isInteger(limit) ? Math.min(100, Math.max(1, limit)) : 50;
    const result = await this.database.query(
      `SELECT id,epoch_julian_date AS "epochJulianDate",time_scale AS "timeScale",coordinate_origin AS "coordinateOrigin",
              latitude,longitude,elevation_meters AS "elevationMeters",frame,longitude_type AS "longitudeType",ayanamsha,
              jpl_ephemeris_version AS "jplVersion",indian_ephemeris_version AS "indianVersion",
              angular_differences AS differences,notes,created_by_user_id AS "createdByUserId",created_at AS "createdAt"
         FROM ephemeris_research_comparisons
        ${actorId ? "WHERE created_by_user_id = $1" : ""}
        ORDER BY created_at DESC LIMIT $${actorId ? "2" : "1"}`,
      actorId ? [actorId,safeLimit] : [safeLimit],
    );
    return result.rows;
  }
}
