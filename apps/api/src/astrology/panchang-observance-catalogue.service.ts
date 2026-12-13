import { ConflictException, Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import {
  PanchangObservanceEntry,
  validatePanchangObservanceEntry,
} from "./panchang-observance.registry";

@Injectable()
export class PanchangObservanceCatalogueService {
  constructor(private readonly database: DatabaseService) {}

  async create(entryInput: PanchangObservanceEntry, actorId: string): Promise<PanchangObservanceEntry> {
    const entry = validatePanchangObservanceEntry(entryInput);
    if (entry.releaseStatus !== "research_only" && entry.releaseStatus !== "practitioner_review") {
      throw new BadRequestException("New catalogue entries must begin in research_only or practitioner_review status.");
    }
    if (entry.reviewerId || entry.reviewedAtUtc) {
      throw new BadRequestException("Review metadata must be added through the review workflow.");
    }
    try {
      await this.database.query(
        `INSERT INTO panchang_observance_catalogue
          (observance_id, version, profile_kind, region_codes, release_status,
           source_reference_ids, entry, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)`,
        [entry.observanceId, entry.version, entry.profileKind, [...entry.regionCodes],
          entry.releaseStatus, [...entry.sourceReferenceIds], JSON.stringify(entry), actorId],
      );
      return entry;
    } catch (error) {
      if ((error as { code?: string })?.code === "23505") {
        throw new ConflictException("This observance ID and version already exist.");
      }
      throw error;
    }
  }

  async list(filters: { profileKind?: string; regionCode?: string } = {}): Promise<PanchangObservanceEntry[]> {
    if (filters.profileKind && !["local_location", "rashtriya_central_station"].includes(filters.profileKind)) {
      throw new BadRequestException("Unsupported Panchang profile kind.");
    }
    if (filters.regionCode && !/^[A-Z]{2}(?:-[A-Z0-9]{1,8})?$/.test(filters.regionCode)) {
      throw new BadRequestException("Invalid region code.");
    }
    const result = await this.database.query<{ entry: PanchangObservanceEntry }>(
      `SELECT entry FROM panchang_observance_catalogue
       WHERE ($1::text IS NULL OR profile_kind = $1)
         AND ($2::text IS NULL OR $2 = ANY(region_codes))
       ORDER BY observance_id ASC, version DESC`,
      [filters.profileKind ?? null, filters.regionCode ?? null],
    );
    return result.rows.map((row) => validatePanchangObservanceEntry(row.entry));
  }

  async get(observanceId: string, version: string): Promise<PanchangObservanceEntry> {
    const result = await this.database.query<{ entry: PanchangObservanceEntry }>(
      "SELECT entry FROM panchang_observance_catalogue WHERE observance_id = $1 AND version = $2",
      [observanceId, version],
    );
    if (!result.rows[0]) throw new NotFoundException("Panchang observance version was not found.");
    return validatePanchangObservanceEntry(result.rows[0].entry);
  }
}
