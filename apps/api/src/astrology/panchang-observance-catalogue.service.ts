import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import { AstrologyRole, KnowledgeAction, validateKnowledgeAuditEvent } from "./knowledge-access.policy";
import { PanchangObservanceEntry, validatePanchangObservanceEntry } from "./panchang-observance.registry";

export interface KnowledgeCatalogueActor { id: string; role: AstrologyRole; }

@Injectable()
export class PanchangObservanceCatalogueService {
  constructor(private readonly database: DatabaseService) {}

  async create(entryInput: PanchangObservanceEntry, actorId: string): Promise<PanchangObservanceEntry> {
    const entry = validatePanchangObservanceEntry(entryInput);
    if (entry.releaseStatus !== "research_only") {
      throw new BadRequestException("New catalogue versions must begin in research_only status; review and approval require separate audited actions.");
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

  private nextPatchVersion(version: string): string {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
    if (!match) throw new BadRequestException("Stored catalogue version is invalid.");
    const patch = Number(match[3]);
    if (!Number.isSafeInteger(patch) || patch >= Number.MAX_SAFE_INTEGER) {
      throw new BadRequestException("Catalogue version cannot be incremented safely.");
    }
    return `${match[1]}.${match[2]}.${patch + 1}`;
  }

  private async transition(
    observanceId: string,
    version: string,
    actor: KnowledgeCatalogueActor,
    action: Extract<KnowledgeAction, "rule:review" | "rule:approve">,
    sourceReferenceIds: string[],
  ): Promise<PanchangObservanceEntry> {
    if (!observanceId?.trim() || !version?.trim()) throw new BadRequestException("Observance ID and version are required.");
    if (!Array.isArray(sourceReferenceIds) || sourceReferenceIds.length === 0 ||
        sourceReferenceIds.some((value) => typeof value !== "string" || !value.trim() || value.length > 160) ||
        new Set(sourceReferenceIds).size !== sourceReferenceIds.length) {
      throw new BadRequestException("At least one unique, valid source reference is required.");
    }
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [observanceId]);
      const selected = await client.query<{ entry: PanchangObservanceEntry; created_by: string }>(
        "SELECT entry, created_by FROM panchang_observance_catalogue WHERE observance_id = $1 AND version = $2 FOR SHARE",
        [observanceId, version],
      );
      const row = selected.rows[0];
      if (!row) throw new NotFoundException("Panchang observance version was not found.");
      const current = validatePanchangObservanceEntry(row.entry);
      if (row.created_by === actor.id) throw new BadRequestException("The catalogue creator cannot review or approve their own entry.");
      const nextVersion = this.nextPatchVersion(current.version);
      const now = new Date().toISOString();
      let next: PanchangObservanceEntry;
      if (action === "rule:review") {
        if (current.releaseStatus !== "research_only") {
          throw new ConflictException("Only research_only entries can enter practitioner review.");
        }
        next = validatePanchangObservanceEntry({
          ...current, version: nextVersion, releaseStatus: "practitioner_review",
          sourceReferenceIds: [...sourceReferenceIds], reviewerId: actor.id, reviewedAtUtc: now, approvedBy: null, approvedAtUtc: null,
        });
      } else {
        if (actor.role !== "super_admin") throw new BadRequestException("Only Super Admin can approve catalogue entries.");
        if (current.releaseStatus !== "practitioner_review" || !current.reviewerId || !current.reviewedAtUtc) {
          throw new ConflictException("Only a reviewed entry can be approved.");
        }
        if (current.reviewerId === actor.id) throw new BadRequestException("The reviewer cannot approve the same catalogue entry.");
        next = validatePanchangObservanceEntry({
          ...current, version: nextVersion, releaseStatus: "approved",
          sourceReferenceIds: [...new Set([...current.sourceReferenceIds, ...sourceReferenceIds])],
          approvedBy: actor.id, approvedAtUtc: now,
        });
      }
      await client.query(
        `INSERT INTO panchang_observance_catalogue
          (observance_id, version, profile_kind, region_codes, release_status,
           source_reference_ids, entry, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)`,
        [next.observanceId, next.version, next.profileKind, [...next.regionCodes],
          next.releaseStatus, [...next.sourceReferenceIds], JSON.stringify(next), actor.id],
      );
      const event = validateKnowledgeAuditEvent({
        eventId: randomUUID(), occurredAtUtc: now, actorId: actor.id, actorRole: actor.role,
        action, targetType: "catalogue", targetId: observanceId, targetVersion: nextVersion,
        outcome: "completed", reason: action === "rule:review"
          ? "Created immutable practitioner-review version."
          : "Created immutable approved version after independent review.",
        correlationId: randomUUID(),
      });
      await client.query(
        `INSERT INTO astrology_knowledge_audit_events
          (event_id, occurred_at_utc, actor_id, actor_role, action, target_type,
           target_id, target_version, outcome, reason, correlation_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [event.eventId, event.occurredAtUtc, event.actorId, event.actorRole, event.action,
          event.targetType, event.targetId, event.targetVersion ?? null, event.outcome,
          event.reason, event.correlationId],
      );
      await client.query("COMMIT");
      return next;
    } catch (error) {
      await client.query("ROLLBACK");
      if ((error as { code?: string })?.code === "23505") {
        throw new ConflictException("A concurrent catalogue transition created this version. Reload and retry.");
      }
      throw error;
    } finally {
      client.release();
    }
  }

  review(observanceId: string, version: string, actor: KnowledgeCatalogueActor, sourceReferenceIds: string[]) {
    return this.transition(observanceId, version, actor, "rule:review", sourceReferenceIds);
  }

  approve(observanceId: string, version: string, actor: KnowledgeCatalogueActor, sourceReferenceIds: string[]) {
    return this.transition(observanceId, version, actor, "rule:approve", sourceReferenceIds);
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
