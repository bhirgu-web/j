import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { ResolvedBirthLocationInput, validateResolvedBirthLocation } from "./location";

function validateEvidenceUrl(value: unknown): string {
  if (typeof value !== "string" || value.length > 500) throw new BadRequestException("HTTPS source evidence URL is required.");
  let url: URL;
  try { url = new URL(value); } catch { throw new BadRequestException("Source evidence must be a valid HTTPS URL."); }
  if (url.protocol !== "https:") throw new BadRequestException("Source evidence must use HTTPS.");
  return url.toString();
}

function validateVerificationChecks(value: unknown): { sourceIdentity: true; administrativeHierarchy: true; coordinates: true; timeZone: true } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new BadRequestException("Explicit verification checks are required for source identity, administrative hierarchy, coordinates and timezone.");
  }
  const checks = value as Record<string, unknown>;
  const required = ["sourceIdentity", "administrativeHierarchy", "coordinates", "timeZone"] as const;
  if (required.some((key) => checks[key] !== true)) {
    throw new BadRequestException("Reviewer must confirm source identity, administrative hierarchy, coordinates and timezone independently.");
  }
  return { sourceIdentity: true, administrativeHierarchy: true, coordinates: true, timeZone: true };
}

function validateCrosswalkReview(input: { sourceProvider?: unknown; importReviewReference?: unknown; crosswalkReviewerId?: unknown; crosswalkReviewedAt?: unknown }) {
  const values = [input.importReviewReference, input.crosswalkReviewerId, input.crosswalkReviewedAt];
  if (input.sourceProvider !== "geonames" && values.every((value) => value === undefined || value === null || value === "")) return null;
  if (values.some((value) => value === undefined || value === null || value === "")) {
    throw new BadRequestException("GeoNames candidates require crosswalk evidence URL, reviewer ID and review timestamp.");
  }
  const reference = validateEvidenceUrl(input.importReviewReference);
  if (typeof input.crosswalkReviewerId !== "string" || input.crosswalkReviewerId.trim().length < 2 || input.crosswalkReviewerId.trim().length > 200) {
    throw new BadRequestException("A valid crosswalk reviewer identifier is required.");
  }
  const timestamp = input.crosswalkReviewedAt;
  const timestampMatch = typeof timestamp === "string" ? /^(\d{4})-(\d{2})-(\d{2})T/.exec(timestamp) : null;
  const calendarDate = timestampMatch
    ? new Date(Date.UTC(Number(timestampMatch[1]), Number(timestampMatch[2]) - 1, Number(timestampMatch[3])))
    : null;
  if (typeof timestamp !== "string" || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(timestamp) || !Number.isFinite(Date.parse(timestamp)) || !calendarDate || calendarDate.toISOString().slice(0, 10) !== timestamp.slice(0, 10)) {
    throw new BadRequestException("Crosswalk review timestamp must be a valid ISO-8601 timestamp with timezone.");
  }
  return { reference, reviewerId: input.crosswalkReviewerId.trim(), reviewedAt: new Date(timestamp).toISOString() };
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

  async getCatalogueStats() {
    const result = await this.database.query(
      `SELECT verification_status AS "verificationStatus",
              source_provider AS "sourceProvider",
              COUNT(*)::int AS count,
              MAX(created_at) AS "latestCreatedAt"
         FROM birth_place_references
        GROUP BY verification_status, source_provider
        ORDER BY verification_status, source_provider`,
    );
    const statuses: Record<string, number> = {};
    const sources: Record<string, number> = {};
    let total = 0;
    let latestCreatedAt: string | null = null;
    for (const row of result.rows) {
      const count = Number(row.count) || 0;
      const status = String(row.verificationStatus ?? "unknown");
      const source = String(row.sourceProvider ?? "unknown");
      statuses[status] = (statuses[status] ?? 0) + count;
      sources[source] = (sources[source] ?? 0) + count;
      total += count;
      const createdAt = row.latestCreatedAt ? new Date(row.latestCreatedAt).toISOString() : null;
      if (createdAt && (!latestCreatedAt || createdAt > latestCreatedAt)) latestCreatedAt = createdAt;
    }
    return {
      total,
      verified: statuses.verified ?? 0,
      pending: (statuses.pending ?? 0) + (statuses.needs_review ?? 0),
      statuses,
      sources,
      latestCreatedAt,
      customerSearchReady: (statuses.verified ?? 0) > 0,
    };
  }

  async listPending() {
    const result = await this.database.query(
      `SELECT id, locality_name AS "localityName", locality_type AS "localityType",
              subdistrict_name AS "subdistrictName", district_name AS "districtName",
              state_province_name AS "stateProvinceName", country_name AS "countryName",
              country_code AS "countryCode", latitude, longitude, elevation_meters AS "elevationMeters",
              time_zone AS "timeZone", source_provider AS "sourceProvider", source_place_id AS "sourcePlaceId",
              administrative_hierarchy AS "administrativeHierarchy", source_evidence_url AS "sourceEvidenceUrl",
              crosswalk_review_reference AS "crosswalkReviewReference",
              crosswalk_reviewer_id AS "crosswalkReviewerId",
              crosswalk_reviewed_at AS "crosswalkReviewedAt",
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

  async submit(actorId: string, input: ResolvedBirthLocationInput & { sourceEvidenceUrl?: unknown; importReviewReference?: unknown; crosswalkReviewerId?: unknown; crosswalkReviewedAt?: unknown }) {
    let place;
    try {
      place = validateResolvedBirthLocation(input);
    } catch (error) {
      if (error instanceof TypeError) throw new BadRequestException(error.message);
      throw error;
    }
    const sourceEvidenceUrl = validateEvidenceUrl(input.sourceEvidenceUrl);
    const crosswalkReview = validateCrosswalkReview(input);
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const inserted = await client.query(
        `INSERT INTO birth_place_references
          (locality_name, locality_type, subdistrict_name, district_name, state_province_name,
           country_name, country_code, administrative_hierarchy, latitude, longitude, elevation_meters,
           time_zone, source_provider, source_place_id, source_evidence_url, crosswalk_review_reference, crosswalk_reviewer_id, crosswalk_reviewed_at, submitted_by_user_id, verification_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'pending')
         RETURNING id`,
        [place.localityName, place.localityType, place.subdistrictName, place.districtName,
         place.stateProvinceName, place.countryName, place.countryCode,
         JSON.stringify(place.administrativeHierarchy), place.latitude, place.longitude,
         place.elevationMeters, place.timeZone, place.sourceProvider, place.sourcePlaceId, sourceEvidenceUrl, crosswalkReview?.reference ?? null, crosswalkReview?.reviewerId ?? null, crosswalkReview?.reviewedAt ?? null, actorId],
      );
      const id = inserted.rows[0].id as string;
      await client.query(
        "INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'location.birth_reference_submitted','birth_place_reference',$2,$3)",
        [actorId, id, JSON.stringify({ sourceProvider: place.sourceProvider, sourcePlaceId: place.sourcePlaceId, crosswalkReview })],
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

  async submitBatch(actorId: string, candidates: unknown) {
    if (!Array.isArray(candidates) || candidates.length < 1 || candidates.length > 100) {
      throw new BadRequestException("Batch must contain between 1 and 100 candidate records.");
    }
    const results: Array<{ index: number; status: "submitted" | "failed"; id?: string; displayLabel?: string; message?: string }> = [];
    for (const [index, candidate] of candidates.entries()) {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
        results.push({ index, status: "failed", message: "Candidate must be a JSON object." });
        continue;
      }
      try {
        const submitted = await this.submit(actorId, candidate as ResolvedBirthLocationInput & {
          sourceEvidenceUrl?: unknown; importReviewReference?: unknown; crosswalkReviewerId?: unknown; crosswalkReviewedAt?: unknown;
        });
        results.push({ index, status: "submitted", id: submitted.id, displayLabel: submitted.displayLabel });
      } catch (error) {
        // Validation and duplicate conflicts are row-level outcomes. Infrastructure,
        // database and unexpected errors must abort the batch so the client can
        // retain this and all later records for a safe retry.
        if (!(error instanceof BadRequestException) && !(error instanceof ConflictException)) throw error;
        results.push({ index, status: "failed", message: error.message });
      }
    }
    const submitted = results.filter((item) => item.status === "submitted").length;
    return { total: results.length, submitted, failed: results.length - submitted, results };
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
