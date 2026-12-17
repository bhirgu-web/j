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
      `SELECT id, locality_name AS "localityName", locality_type AS "localityType",
              subdistrict_name AS "subdistrictName", district_name AS "districtName",
              state_province_name AS "stateProvinceName", country_name AS "countryName",
              country_code AS "countryCode", latitude, longitude, elevation_meters AS "elevationMeters",
              time_zone AS "timeZone", source_provider AS "sourceProvider", source_place_id AS "sourcePlaceId",
              administrative_hierarchy AS "administrativeHierarchy"
         FROM birth_place_references
        WHERE verification_status = 'verified'
          AND ($2::char(2) IS NULL OR country_code = $2)
          AND ($3::text IS NULL OR lower(district_name) = lower($3))
          AND (locality_name ILIKE $1 ESCAPE E'\\\\'
            OR subdistrict_name ILIKE $1 ESCAPE E'\\\\'
            OR district_name ILIKE $1 ESCAPE E'\\\\'
            OR state_province_name ILIKE $1 ESCAPE E'\\\\')
        ORDER BY CASE WHEN lower(locality_name) = lower($4) THEN 0
                  WHEN starts_with(lower(locality_name), lower($4)) THEN 1
                  ELSE 2 END,
                 locality_name, subdistrict_name, district_name, state_province_name
        LIMIT $5`,
      [pattern, countryCode, district, query, requestedLimit],
    );
    let catalogueReady = result.rows.length > 0;
    if (!catalogueReady) {
      const readiness = await this.database.query(
        `SELECT COUNT(*)::int AS count
           FROM birth_place_references
          WHERE verification_status = 'verified'
            AND ($1::char(2) IS NULL OR country_code = $1)`,
        [countryCode],
      );
      catalogueReady = Number(readiness.rows[0]?.count ?? 0) > 0;
    }
    return {
      query,
      catalogueReady,
      results: result.rows.map((row) => ({
        ...row,
        displayLabel: Array.isArray(row.administrativeHierarchy) ? row.administrativeHierarchy.map((item: { name: string }) => item.name).join(", ") : [row.localityName, row.subdistrictName, row.districtName, row.stateProvinceName, row.countryName].filter(Boolean).join(", "),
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
