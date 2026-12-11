import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "crypto";
import { DatabaseService } from "../database/database.service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type FinanceActor = { id: string };

@Injectable()
export class PanditFinanceService {
  constructor(private readonly db: DatabaseService) {}

  async listAdminSettlements(status?: string) {
    const allowed = new Set(["draft", "pending_review", "approved", "paid", "rejected", "reversed"]);
    if (status && !allowed.has(status)) throw new BadRequestException("Invalid settlement status.");
    const result = await this.db.query(
      `SELECT b.id, b.batch_number AS "batchNumber", b.pandit_profile_id AS "panditProfileId",
              p.public_name AS "panditName", b.currency, b.amount_paise AS "amountPaise",
              b.status, b.prepared_by AS "preparedBy", b.approved_by AS "approvedBy",
              b.paid_recorded_by AS "paidRecordedBy", b.payment_reference AS "paymentReference",
              b.payment_recorded_at AS "paidAt", b.review_reason AS "reviewReason",
              b.created_at AS "createdAt",
              (SELECT count(*)::int FROM pandit_settlement_lines l WHERE l.settlement_batch_id=b.id) AS "lineCount"
         FROM pandit_settlement_batches b
         JOIN pandit_profiles p ON p.id=b.pandit_profile_id
        WHERE ($1::text IS NULL OR b.status=$1)
        ORDER BY b.created_at DESC LIMIT 250`, [status ?? null]);
    return { items: result.rows };
  }

  async listAdminEarnings(status?: string) {
    const allowed = new Set(["policy_pending", "eligible", "held", "settled", "reversed"]);
    if (status && !allowed.has(status)) throw new BadRequestException("Invalid earning status.");
    const result = await this.db.query(
      `SELECT e.id, e.pandit_profile_id AS "panditProfileId", p.public_name AS "panditName",
              e.booking_id AS "bookingId", e.consultation_session_id AS "sessionId",
              e.currency, e.gross_amount_paise AS "grossAmountPaise",
              e.pandit_amount_paise AS "panditAmountPaise", e.policy_version AS "policyVersion",
              e.status, e.hold_reason AS "holdReason", e.created_at AS "createdAt"
         FROM pandit_earning_entries e
         JOIN pandit_profiles p ON p.id = e.pandit_profile_id
        WHERE ($1::text IS NULL OR e.status = $1)
        ORDER BY e.created_at DESC LIMIT 250`, [status ?? null]);
    return { items: result.rows };
  }

  async getAdminEarningDetail(earningEntryId: string) {
    if (!UUID.test(earningEntryId)) throw new BadRequestException("Invalid earning entry ID.");
    const source = await this.db.query(
      `SELECT e.id, e.pandit_profile_id AS "panditProfileId", p.public_name AS "panditName",
              e.booking_id AS "bookingId", e.consultation_session_id AS "sessionId",
              e.currency, e.gross_amount_paise AS "grossAmountPaise",
              e.pandit_amount_paise AS "panditAmountPaise", e.policy_version AS "policyVersion",
              e.status, e.hold_reason AS "holdReason", e.created_at AS "createdAt",
              b.status AS "bookingStatus", b.consultation_mode AS "consultationMode",
              s.status AS "sessionStatus", s.stop_reason AS "stopReason",
              s.rate_snapshot AS "rateSnapshot", s.started_at AS "startedAt",
              s.ended_at AS "endedAt", s.provider_room_id AS "providerRoomId"
         FROM pandit_earning_entries e
         JOIN pandit_profiles p ON p.id=e.pandit_profile_id
         JOIN bookings b ON b.id=e.booking_id
         JOIN consultation_coin_sessions s ON s.id=e.consultation_session_id
        WHERE e.id=$1 LIMIT 1`,
      [earningEntryId],
    );
    const entry = source.rows[0];
    if (!entry) throw new NotFoundException("Earning entry not found.");

    const [debits, events] = await Promise.all([
      this.db.query(
        `SELECT id, amount_coins AS "amountCoins", balance_after AS "balanceAfter",
                created_at AS "createdAt"
           FROM coin_transactions
          WHERE booking_id=$1 AND direction='debit' AND reason='consultation_spend'
          ORDER BY created_at ASC, id ASC`,
        [entry.bookingId],
      ),
      this.db.query(
        `SELECT id, event_type AS "eventType", delivery_status AS "deliveryStatus",
                delivery_attempts AS "deliveryAttempts", created_at AS "createdAt",
                delivered_at AS "deliveredAt"
           FROM consultation_session_events
          WHERE session_id=$1
          ORDER BY created_at ASC, id ASC`,
        [entry.sessionId],
      ),
    ]);

    const reconciliationRequired =
      entry.sessionStatus === "reconciliation_required" ||
      (entry.bookingStatus === "in_progress" && entry.sessionStatus !== "active") ||
      events.rows.some((event) =>
        event.event_type === "billing_error" ||
        (event.event_type === "balance_exhausted" && event.delivery_status !== "delivered"));

    return {
      entry,
      coinDebits: debits.rows,
      sessionEvents: events.rows,
      reconciliationState: reconciliationRequired ? "review_required" : "no_open_reconciliation_flag",
    };
  }

  async auditSettlementCheckerSeparation() {
    const result = await this.db.query<{
      duplicateActorCount: string;
      items: Array<{
        id: string;
        batchNumber: string;
        status: string;
        createdAt: Date;
        violationTypes: string[];
      }>;
      itemsTruncated: boolean;
    }>(
      `WITH matches AS MATERIALIZED (
         SELECT id, batch_number AS "batchNumber", status, created_at AS "createdAt",
                array_remove(ARRAY[
                  CASE WHEN prepared_by = approved_by THEN 'preparer_approver' END,
                  CASE WHEN prepared_by = paid_recorded_by THEN 'preparer_payment_recorder' END,
                  CASE WHEN approved_by = paid_recorded_by THEN 'approver_payment_recorder' END
                ]::text[], NULL) AS "violationTypes"
           FROM pandit_settlement_batches
          WHERE prepared_by = approved_by
             OR prepared_by = paid_recorded_by
             OR approved_by = paid_recorded_by
       ),
       summary AS (
         SELECT count(*)::text AS total FROM matches
       ),
       limited AS (
         SELECT id, "batchNumber", status, "createdAt", "violationTypes"
           FROM matches
          ORDER BY "createdAt" DESC, id
          LIMIT 100
       )
       SELECT summary.total AS "duplicateActorCount",
              COALESCE((SELECT json_agg(limited) FROM limited), '[]'::json) AS items,
              summary.total::bigint > 100 AS "itemsTruncated"
         FROM summary`,
    );
    const row = result.rows[0];
    return {
      auditedAt: new Date().toISOString(),
      duplicateActorCount: Number(row?.duplicateActorCount ?? "0"),
      items: row?.items ?? [],
      itemsTruncated: row?.itemsTruncated ?? false,
    };
  }

  async listMyFinance(userId: string) {
    const profile = await this.db.query<{ id: string }>(
      "SELECT id FROM pandit_profiles WHERE user_id = $1", [userId]);
    if (!profile.rows[0]) throw new NotFoundException("Pandit profile not found.");
    const profileId = profile.rows[0].id;
    const [earnings, settlements] = await Promise.all([
      this.db.query(
        `SELECT id, booking_id AS "bookingId", consultation_session_id AS "sessionId",
                currency, pandit_amount_paise AS "amountPaise", status, created_at AS "createdAt"
           FROM pandit_earning_entries WHERE pandit_profile_id = $1
          ORDER BY created_at DESC LIMIT 250`, [profileId]),
      this.db.query(
        `SELECT id, batch_number AS "batchNumber", currency, amount_paise AS "amountPaise",
                status, payment_reference AS "paymentReference",
                payment_recorded_at AS "paidAt", created_at AS "createdAt"
           FROM pandit_settlement_batches WHERE pandit_profile_id = $1 AND status <> 'draft'
          ORDER BY created_at DESC LIMIT 100`, [profileId]),
    ]);
    return { earnings: earnings.rows, settlements: settlements.rows };
  }

  async createDraft(actor: FinanceActor, input: { panditProfileId?: unknown; earningEntryIds?: unknown }) {
    const profileId = input.panditProfileId;
    const ids = input.earningEntryIds;
    if (typeof profileId !== "string" || !UUID.test(profileId)) throw new BadRequestException("A valid Pandit profile is required.");
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100 ||
        ids.some((id) => typeof id !== "string" || !UUID.test(id)) ||
        new Set(ids).size !== ids.length) {
      throw new BadRequestException("Provide 1–100 unique earning entry IDs.");
    }

    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const locked = await client.query(
        `SELECT id, pandit_profile_id, pandit_amount_paise, status
           FROM pandit_earning_entries
          WHERE id = ANY($1::uuid[])
          ORDER BY id FOR UPDATE`, [ids]);
      if (locked.rows.length !== ids.length ||
          locked.rows.some((row) => row.pandit_profile_id !== profileId ||
            row.status !== "eligible" || row.pandit_amount_paise === null ||
            BigInt(row.pandit_amount_paise) <= 0n)) {
        throw new ConflictException("All selected entries must be eligible, valued, unpaid and belong to the same Pandit.");
      }
      const amount = locked.rows.reduce((sum, row) => sum + BigInt(row.pandit_amount_paise), 0n);
      if (amount <= 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new BadRequestException("Settlement total is outside the supported safe range.");
      }
      const batchId = randomUUID();
      const batchNumber = `KPFJ-SET-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${batchId.slice(0, 8).toUpperCase()}`;
      await client.query(
        `INSERT INTO pandit_settlement_batches
           (id, batch_number, pandit_profile_id, amount_paise, prepared_by, status)
         VALUES ($1,$2,$3,$4,$5,'draft')`,
        [batchId, batchNumber, profileId, amount.toString(), actor.id]);
      for (const row of locked.rows) {
        await client.query(
          `INSERT INTO pandit_settlement_lines(settlement_batch_id, earning_entry_id, amount_paise)
           VALUES ($1,$2,$3)`, [batchId, row.id, row.pandit_amount_paise]);
      }
      await client.query(
        `INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, metadata)
         VALUES ($1,'pandit_settlement.draft_created','pandit_settlement_batch',$2,$3::jsonb)`,
        [actor.id, batchId, JSON.stringify({ batchNumber, amountPaise: amount.toString(), earningEntryCount: ids.length })]);
      await client.query("COMMIT");
      return { id: batchId, batchNumber, amountPaise: amount.toString(), currency: "INR", status: "draft" };
    } catch (error) {
      await client.query("ROLLBACK");
      if ((error as { code?: string })?.code === "23505") throw new ConflictException("One or more earning entries are already included in a settlement.");
      throw error;
    } finally {
      client.release();
    }
  }

  async submitDraft(actor: FinanceActor, batchId: string) {
    if (!UUID.test(batchId)) throw new BadRequestException("Invalid settlement ID.");
    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const locked = await client.query(
        "SELECT id, prepared_by, status, batch_number AS \"batchNumber\", amount_paise AS \"amountPaise\" FROM pandit_settlement_batches WHERE id=$1 FOR UPDATE",
        [batchId]);
      const batch = locked.rows[0];
      if (!batch) throw new NotFoundException("Settlement not found.");
      if (batch.prepared_by !== actor.id) throw new ForbiddenException("Only the settlement preparer can submit this draft.");
      if (batch.status !== "draft") throw new ConflictException("Only a draft settlement can be submitted.");
      await client.query(
        "UPDATE pandit_settlement_batches SET status='pending_review', updated_at=now() WHERE id=$1",
        [batchId]);
      await client.query(
        `INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, metadata)
         VALUES ($1,'pandit_settlement.submitted','pandit_settlement_batch',$2,'{}'::jsonb)`, [actor.id, batchId]);
      await client.query("COMMIT");
      return { id: batchId, batchNumber: batch.batchNumber, amountPaise: batch.amountPaise, status: "pending_review" };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async review(actor: FinanceActor, batchId: string, decision: unknown, reason: unknown) {
    if (!UUID.test(batchId)) throw new BadRequestException("Invalid settlement ID.");
    if (decision !== "approve" && decision !== "reject") throw new BadRequestException("Decision must be approve or reject.");
    const note = typeof reason === "string" ? reason.trim() : "";
    if (note.length < 3 || note.length > 500) throw new BadRequestException("A review reason of 3–500 characters is required.");
    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const locked = await client.query(
        "SELECT id, prepared_by, approved_by, status FROM pandit_settlement_batches WHERE id=$1 FOR UPDATE", [batchId]);
      const batch = locked.rows[0];
      if (!batch) throw new NotFoundException("Settlement not found.");
      if (batch.prepared_by === actor.id) throw new ForbiddenException("The settlement preparer cannot approve their own batch.");
      if (batch.status !== "pending_review") throw new ConflictException("Settlement is not awaiting review.");
      const next = decision === "approve" ? "approved" : "rejected";
      await client.query(
        `UPDATE pandit_settlement_batches SET status=$2, approved_by=$3, review_reason=$4, updated_at=now()
          WHERE id=$1`, [batchId, next, decision === "approve" ? actor.id : null, note]);
      if (decision === "reject") {
        await client.query(
          "UPDATE pandit_settlement_lines SET released_at=now() WHERE settlement_batch_id=$1 AND released_at IS NULL", [batchId]);
      }
      if (decision === "approve") {
        const eligible = await client.query(
          `SELECT e.id FROM pandit_settlement_lines l
            JOIN pandit_earning_entries e ON e.id=l.earning_entry_id
           WHERE l.settlement_batch_id=$1 AND e.status='eligible'
             AND e.pandit_amount_paise=l.amount_paise
           ORDER BY e.id FOR UPDATE OF e`, [batchId]);
        const expected = await client.query("SELECT count(*)::int AS count FROM pandit_settlement_lines WHERE settlement_batch_id=$1", [batchId]);
        if (eligible.rows.length !== expected.rows[0].count) throw new ConflictException("One or more earning entries are no longer eligible.");
      }
      await client.query(
        `INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, metadata)
         VALUES ($1,$2,'pandit_settlement_batch',$3,$4::jsonb)`,
        [actor.id, `pandit_settlement.${next}`, batchId, JSON.stringify({ reason: note })]);
      await client.query("COMMIT");
      return { id: batchId, status: next };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async recordPayment(actor: FinanceActor, batchId: string, input: { paymentReference?: unknown; paidAt?: unknown }) {
    if (!UUID.test(batchId)) throw new BadRequestException("Invalid settlement ID.");
    const reference = typeof input.paymentReference === "string" ? input.paymentReference.trim() : "";
    if (!reference || reference.length > 120 || /[\r\n]/.test(reference)) throw new BadRequestException("A valid external payment reference is required.");
    const paidAt = input.paidAt === undefined ? new Date() : new Date(String(input.paidAt));
    if (Number.isNaN(paidAt.getTime()) || paidAt.getTime() > Date.now() + 5 * 60 * 1000) throw new BadRequestException("Invalid payment date.");
    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const locked = await client.query(
        "SELECT id, prepared_by, approved_by, status FROM pandit_settlement_batches WHERE id=$1 FOR UPDATE", [batchId]);
      const batch = locked.rows[0];
      if (!batch) throw new NotFoundException("Settlement not found.");
      if (batch.prepared_by === actor.id) throw new ForbiddenException("The settlement preparer cannot record payment for their own batch.");
      if (batch.approved_by === actor.id) throw new ForbiddenException("The settlement approver cannot record payment for the same batch.");
      if (batch.status !== "approved") throw new ConflictException("Only an approved settlement can be marked paid.");
      const lines = await client.query(
        "SELECT earning_entry_id, amount_paise FROM pandit_settlement_lines WHERE settlement_batch_id=$1 ORDER BY earning_entry_id FOR UPDATE", [batchId]);
      if (!lines.rows.length) throw new ConflictException("Settlement has no earning lines.");
      const ids = lines.rows.map((line: { earning_entry_id: string }) => line.earning_entry_id);
      const updated = await client.query(
        `UPDATE pandit_earning_entries SET status='settled', updated_at=now()
          WHERE id = ANY($1::uuid[]) AND status='eligible'
          RETURNING id`, [ids]);
      if (updated.rows.length !== ids.length) throw new ConflictException("Settlement entries are no longer eligible.");
      await client.query(
        `UPDATE pandit_settlement_batches SET status='paid', paid_recorded_by=$2,
          payment_reference=$3, payment_recorded_at=$4, updated_at=now() WHERE id=$1`,
        [batchId, actor.id, reference, paidAt.toISOString()]);
      await client.query(
        `INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, metadata)
         VALUES ($1,'pandit_settlement.paid','pandit_settlement_batch',$2,$3::jsonb)`,
        [actor.id, batchId, JSON.stringify({ paymentReference: reference, paymentRecordedAt: paidAt.toISOString() })]);
      await client.query("COMMIT");
      return { id: batchId, status: "paid", paymentReference: reference, paidAt: paidAt.toISOString() };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
