import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { ResolvedBirthLocationInput, validateResolvedBirthLocation } from "./location";

function validateEvidenceUrl(value: unknown): string {
  if (typeof value !== "string" || value.length > 500) throw new BadRequestException("HTTPS source evidence URL is required.");
  let url: URL;
  try { url = new URL(value); } catch { throw new BadRequestException("Source evidence must be a valid HTTPS URL."); }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password) {
    throw new BadRequestException("Source evidence must use credential-free HTTPS with a valid hostname.");
  }
  return url.toString();
}

function validateVerificationChecks(value: unknown): { sourceIdentity: true; administrativeHierarchy: true; coordinates: true; elevation: true; timeZone: true } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new BadRequestException("Explicit verification checks are required for source identity, administrative hierarchy, coordinates, elevation and timezone.");
  }
  const checks = value as Record<string, unknown>;
  const required = ["sourceIdentity", "administrativeHierarchy", "coordinates", "elevation", "timeZone"] as const;
  if (required.some((key) => checks[key] !== true)) {
    throw new BadRequestException("Reviewer must confirm source identity, administrative hierarchy, coordinates, elevation and timezone independently.");
  }
  return { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, elevation: true, timeZone: true };
}

function validateReviewNotes(value: unknown): string {
  if (typeof value !== "string" || value.trim().length < 20 || value.trim().length > 2000) {
    throw new BadRequestException("Verification notes must contain 20 to 2000 characters.");
  }
  return value.trim();
}

@Injectable()
export class BirthLocationAdminService {
  constructor(private readonly database: DatabaseService) {}

  async listPending() {
    const result = await this.database.query(
      `SELECT id, locality_name AS "localityName", locality_type AS "localityType",
              subdistrict_name AS "subdistrictName", district_name AS "districtName",
              state_province_name AS "stateProvinceName", country_name AS "countryName",
              country_code AS "countryCode", latitude, longitude, elevation_meters AS "elevationMeters",
              time_zone AS "timeZone", source_provider AS "sourceProvider", source_place_id AS "sourcePlaceId",
              source_dataset_version AS "sourceDatasetVersion", source_dataset_license AS "sourceDatasetLicense",
              administrative_hierarchy AS "administrativeHierarchy", source_evidence_url AS "sourceEvidenceUrl",
              submitted_by_user_id AS "submittedByUserId", created_at AS "createdAt"
         FROM birth_place_references
        WHERE verification_status IN ('pending','needs_review')
        ORDER BY created_at ASC
        LIMIT 100`,
    );
    return result.rows.map((row) => ({
      ...row,
      displayLabel: Array.isArray(row.administrativeHierarchy) ? row.administrativeHierarchy.map((item: { name: string }) => item.name).join(", ") : [row.localityName, row.subdistrictName, row.districtName, row.stateProvinceName, row.countryName].filter(Boolean).join(", "),
    }));
  }

  async submit(actorId: string, input: ResolvedBirthLocationInput & { sourceEvidenceUrl?: unknown }) {
    let place;
    try {
      place = validateResolvedBirthLocation(input);
    } catch (error) {
      if (error instanceof TypeError) throw new BadRequestException(error.message);
      throw error;
    }
    const sourceEvidenceUrl = validateEvidenceUrl(input.sourceEvidenceUrl);
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const inserted = await client.query(
        `INSERT INTO birth_place_references
          (locality_name, locality_type, subdistrict_name, district_name, state_province_name,
           country_name, country_code, administrative_hierarchy, latitude, longitude, elevation_meters,
           time_zone, source_provider, source_place_id, source_evidence_url, submitted_by_user_id, verification_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16,'pending')
         RETURNING id`,
        [place.localityName, place.localityType, place.subdistrictName, place.districtName,
         place.stateProvinceName, place.countryName, place.countryCode,
         JSON.stringify(place.administrativeHierarchy), place.latitude, place.longitude,
         place.elevationMeters, place.timeZone, place.sourceProvider, place.sourcePlaceId, sourceEvidenceUrl, actorId],
      );
      const id = inserted.rows[0].id as string;
      await client.query(
        "INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'location.birth_reference_submitted','birth_place_reference',$2,$3)",
        [actorId, id, JSON.stringify({ sourceProvider: place.sourceProvider, sourcePlaceId: place.sourcePlaceId })],
      );
      await client.query("COMMIT");
      return { id, verificationStatus: "pending", displayLabel: place.displayLabel };
    } catch (error) {
      await client.query("ROLLBACK");
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
        throw new ConflictException("This provider place ID has already been submitted.");
      }
      throw error;
    } finally {
      client.release();
    }
  }


  async addReviewedAlias(actorId: string, placeId: string, input: { aliasText?: unknown; languageCode?: unknown; sourceReference?: unknown }) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(placeId)) {
      throw new BadRequestException("A valid birth location reference ID is required.");
    }
    if (typeof input.aliasText !== "string") throw new BadRequestException("Alternate place name is required.");
    const aliasText = input.aliasText.trim().replace(/\s+/g, " ");
    if (aliasText.length < 2 || aliasText.length > 160) throw new BadRequestException("Alternate place name must contain 2 to 160 characters.");
    if (typeof input.languageCode !== "string" || !/^[a-z]{2,3}(-[A-Z]{2})?$/.test(input.languageCode.trim())) {
      throw new BadRequestException("Language code must be a supported lowercase language tag, optionally with uppercase region.");
    }
    if (typeof input.sourceReference !== "string" || input.sourceReference.trim().length < 2 || input.sourceReference.trim().length > 500) {
      throw new BadRequestException("Alias source reference must contain 2 to 500 characters.");
    }
    const languageCode = input.languageCode.trim();
    const sourceReference = input.sourceReference.trim();
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const place = await client.query(
        "SELECT id FROM birth_place_references WHERE id = $1 AND verification_status = 'verified' FOR UPDATE",
        [placeId],
      );
      if (!place.rowCount) throw new NotFoundException("Only an independently verified place can receive a searchable alias.");
      const inserted = await client.query(
        `INSERT INTO birth_place_aliases (birth_place_id, alias_text, language_code, source_reference, reviewed_by_user_id, reviewed_at)
         VALUES ($1,$2,$3,$4,$5,now())
         RETURNING id`,
        [placeId, aliasText, languageCode, sourceReference, actorId],
      );
      await client.query(
        "INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'location.birth_alias_reviewed','birth_place_reference',$2,$3)",
        [actorId, placeId, JSON.stringify({ aliasId: inserted.rows[0].id, aliasText, languageCode, sourceReference })],
      );
      await client.query("COMMIT");
      return { id: inserted.rows[0].id, birthPlaceId: placeId, aliasText, languageCode, reviewedBy: actorId, reviewStatus: "reviewed" };
    } catch (error) {
      await client.query("ROLLBACK");
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
        throw new ConflictException("This alternate name is already registered for the selected place and language.");
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async verify(actorId: string, id: string, input: { verificationNotes?: unknown; verificationChecks?: unknown }) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new BadRequestException("A valid birth location reference ID is required.");
    }
    const notes = validateReviewNotes(input.verificationNotes);
    const verificationChecks = validateVerificationChecks(input.verificationChecks);
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const updated = await client.query(
        `UPDATE birth_place_references
            SET verification_status = 'verified', verified_by_user_id = $2,
                verified_at = now(), verification_notes = $3, verification_checklist = $4::jsonb, updated_at = now()
          WHERE id = $1 AND verification_status IN ('pending','needs_review')
            AND submitted_by_user_id IS DISTINCT FROM $2
            AND source_evidence_url ~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#]|$)'
            AND latitude BETWEEN -90 AND 90
            AND longitude BETWEEN -180 AND 180
            AND elevation_meters BETWEEN -500 AND 9000
            AND NULLIF(BTRIM(time_zone), '') IS NOT NULL
          RETURNING id, locality_name, subdistrict_name, district_name, state_province_name, country_name, administrative_hierarchy`,
        [id, actorId, notes, JSON.stringify(verificationChecks)],
      );
      if (!updated.rowCount) throw new NotFoundException("Pending location not found, already reviewed, or cannot be verified by its submitter.");
      await client.query(
        "INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'location.birth_reference_verified','birth_place_reference',$2,$3)",
        [actorId, id, JSON.stringify({ verificationNotes: notes, verificationChecks })],
      );
      await client.query("COMMIT");
      const row = updated.rows[0];
      return {
        id: row.id,
        verificationStatus: "verified",
        displayLabel: Array.isArray(row.administrative_hierarchy) ? row.administrative_hierarchy.map((item: { name: string }) => item.name).join(", ") : [row.locality_name, row.subdistrict_name, row.district_name, row.state_province_name, row.country_name].filter(Boolean).join(", "),
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
