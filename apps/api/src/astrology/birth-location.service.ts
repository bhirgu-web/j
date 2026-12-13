import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

const MAX_RESULTS = 20;
const MIN_QUERY_LENGTH = 2;

export interface BirthLocationSearchInput {
  q?: unknown;
  countryCode?: unknown;
  district?: unknown;
  limit?: unknown;
}

@Injectable()
export class BirthLocationService {
  constructor(private readonly database: DatabaseService) {}

  async search(input: BirthLocationSearchInput) {
    if (typeof input.q !== "string") throw new BadRequestException("Search text is required.");
    const query = input.q.trim().replace(/\s+/g, " ");
    if (query.length < MIN_QUERY_LENGTH || query.length > 100) {
      throw new BadRequestException("Search text must be between 2 and 100 characters.");
    }
    const countryCode = input.countryCode === undefined ? null : String(input.countryCode).trim().toUpperCase();
    if (countryCode !== null && !/^[A-Z]{2}$/.test(countryCode)) {
      throw new BadRequestException("Country filter must be an ISO 3166-1 alpha-2 code.");
    }
    const district = input.district === undefined ? null : String(input.district).trim();
    if (district !== null && (district.length < 2 || district.length > 120)) {
      throw new BadRequestException("District filter must be between 2 and 120 characters.");
    }
    const requestedLimit = input.limit === undefined ? 10 : Number(input.limit);
    if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > MAX_RESULTS) {
      throw new BadRequestException(`Result limit must be between 1 and ${MAX_RESULTS}.`);
    }
    const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
    const result = await this.database.query(
      `SELECT p.id, p.locality_name AS "localityName", p.locality_type AS "localityType",
              p.subdistrict_name AS "subdistrictName", p.district_name AS "districtName",
              p.state_province_name AS "stateProvinceName", p.country_name AS "countryName",
              p.country_code AS "countryCode", p.latitude, p.longitude, p.elevation_meters AS "elevationMeters",
              p.time_zone AS "timeZone", p.source_provider AS "sourceProvider", p.source_place_id AS "sourcePlaceId",
              p.administrative_hierarchy AS "administrativeHierarchy"
         FROM birth_place_references p
        WHERE p.verification_status = 'verified'
          AND ($2::char(2) IS NULL OR p.country_code = $2)
          AND ($3::text IS NULL OR lower(p.district_name) = lower($3))
          AND (p.locality_name ILIKE $1 ESCAPE E'\\\\'
            OR p.subdistrict_name ILIKE $1 ESCAPE E'\\\\'
            OR p.district_name ILIKE $1 ESCAPE E'\\\\'
            OR p.state_province_name ILIKE $1 ESCAPE E'\\\\'
            OR p.country_name ILIKE $1 ESCAPE E'\\\\'
            OR EXISTS (
              SELECT 1 FROM birth_place_aliases a
               WHERE a.birth_place_id = p.id
                 AND a.reviewed_by_user_id IS NOT NULL
                 AND a.reviewed_at IS NOT NULL
                 AND a.alias_text ILIKE $1 ESCAPE E'\\\\'
            ))
        ORDER BY CASE WHEN lower(p.locality_name) = lower($4) THEN 0 ELSE 1 END,
                 p.locality_name, p.subdistrict_name, p.district_name, p.state_province_name
        LIMIT $5`,
      [pattern, countryCode, district, query, requestedLimit],
    );
    const directory = await this.database.query(
      `SELECT id, village_name AS "localityName", village_name_local AS "localityNameLocal",
              subdistrict_name AS "subdistrictName", district_name AS "districtName",
              state_name AS "stateProvinceName", 'India' AS "countryName", 'IN' AS "countryCode",
              village_code AS "sourcePlaceId", village_status AS "villageStatus",
              state_code AS "stateCode", district_code AS "districtCode", subdistrict_code AS "subdistrictCode",
              dataset_version AS "datasetVersion"
         FROM birth_place_directory
        WHERE ($2::text IS NULL OR lower(district_name) = lower($2))
          AND (lower(village_name) LIKE lower($1) ESCAPE E'\\\\'
            OR (village_name_local IS NOT NULL AND lower(village_name_local) LIKE lower($1) ESCAPE E'\\\\')
            OR lower(subdistrict_name) LIKE lower($1) ESCAPE E'\\\\'
            OR lower(district_name) LIKE lower($1) ESCAPE E'\\\\'
            OR lower(state_name) LIKE lower($1) ESCAPE E'\\\\')
        ORDER BY CASE WHEN lower(village_name) = lower($3) THEN 0 ELSE 1 END,
                 village_name, district_name, subdistrict_name
        LIMIT $4`,
      [pattern, district, query, requestedLimit],
    );
    const administrative = await this.database.query(
      `SELECT id, unit_type AS "placeType", unit_name AS "localityName",
              unit_name_local AS "localityNameLocal", district_name AS "districtName",
              state_name AS "stateProvinceName", 'India' AS "countryName", 'IN' AS "countryCode",
              unit_code AS "sourcePlaceId", parent_unit_code AS "parentUnitCode",
              dataset_version AS "datasetVersion"
         FROM birth_place_admin_units
        WHERE ($2::text IS NULL OR lower(district_name) = lower($2) OR (unit_type = 'district' AND lower(unit_name) = lower($2)))
          AND (lower(unit_name) LIKE lower($1) ESCAPE E'\\\\'
            OR (unit_name_local IS NOT NULL AND lower(unit_name_local) LIKE lower($1) ESCAPE E'\\\\')
            OR lower(COALESCE(district_name,'')) LIKE lower($1) ESCAPE E'\\\\'
            OR lower(state_name) LIKE lower($1) ESCAPE E'\\\\')
        ORDER BY CASE WHEN lower(unit_name) = lower($3) THEN 0 ELSE 1 END,
                 CASE unit_type WHEN 'district' THEN 0 WHEN 'local_body' THEN 1 ELSE 2 END,
                 unit_name
        LIMIT $4`,
      [pattern, district, query, requestedLimit],
    );
    return {
      query,
      results: result.rows.map((row) => ({
        ...row,
        displayLabel: Array.isArray(row.administrativeHierarchy) ? row.administrativeHierarchy.map((item: { name: string }) => item.name).join(", ") : [row.localityName, row.subdistrictName, row.districtName, row.stateProvinceName, row.countryName].filter(Boolean).join(", "),
      })),
      directoryMatches: directory.rows.map((row) => ({
        ...row,
        displayLabel: [row.localityName, row.subdistrictName, row.districtName, row.stateProvinceName, row.countryName].filter(Boolean).join(", "),
        verificationStatus: "administrative_only" as const,
        calculationReady: false as const,
        coordinateStatus: "not_provided_by_lgd" as const,
      })),
      administrativeMatches: administrative.rows.map((row) => ({
        ...row,
        placeType: row.placeType as "district" | "subdistrict" | "local_body",
        displayLabel: [row.localityName, row.districtName, row.stateProvinceName, row.countryName].filter(Boolean).join(", "),
        verificationStatus: "administrative_only" as const,
        calculationReady: false as const,
        coordinateStatus: "not_provided_by_lgd" as const,
      })),
      requiresExplicitSelection: true,
    };
  }

  async getVerifiedById(id: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new BadRequestException("A valid selected place ID is required.");
    }
    const result = await this.database.query(
      `SELECT id, locality_name AS "localityName", locality_type AS "localityType",
              subdistrict_name AS "subdistrictName", district_name AS "districtName",
              state_province_name AS "stateProvinceName", country_name AS "countryName",
              country_code AS "countryCode", latitude, longitude, elevation_meters AS "elevationMeters",
              time_zone AS "timeZone", source_provider AS "sourceProvider", source_place_id AS "sourcePlaceId",
              administrative_hierarchy AS "administrativeHierarchy", verification_status AS "verificationStatus",
              verified_at AS "verifiedAt"
         FROM birth_place_references
        WHERE id = $1 AND verification_status = 'verified'`,
      [id],
    );
    const place = result.rows[0];
    if (!place) throw new NotFoundException("Verified birth location was not found. Search and select another result.");
    return {
      ...place,
      displayLabel: Array.isArray(place.administrativeHierarchy) ? place.administrativeHierarchy.map((item: { name: string }) => item.name).join(", ") : [place.localityName, place.subdistrictName, place.districtName, place.stateProvinceName, place.countryName].filter(Boolean).join(", "),
    };
  }
}
