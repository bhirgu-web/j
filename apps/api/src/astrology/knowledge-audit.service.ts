import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { KnowledgeAuditEvent, validateKnowledgeAuditEvent } from "./knowledge-access.policy";

/** Durable append-only audit writer. This service intentionally exposes no update/delete API. */
@Injectable()
export class KnowledgeAuditService {
  constructor(private readonly database: DatabaseService) {}

  async append(event: KnowledgeAuditEvent): Promise<void> {
    const valid = validateKnowledgeAuditEvent(event);
    await this.database.query(
      `INSERT INTO astrology_knowledge_audit_events
        (event_id, occurred_at_utc, actor_id, actor_role, action, target_type,
         target_id, target_version, outcome, reason, correlation_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        valid.eventId,
        valid.occurredAtUtc,
        valid.actorId,
        valid.actorRole,
        valid.action,
        valid.targetType,
        valid.targetId,
        valid.targetVersion ?? null,
        valid.outcome,
        valid.reason,
        valid.correlationId,
      ],
    );
  }
}
