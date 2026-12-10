import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

const statuses = new Set(["policy_pending", "eligible", "held", "settled", "reversed"]);
const settlementStatuses = new Set(["draft", "pending_review", "approved", "paid", "rejected", "reversed"]);
const providers = new Set(["pandit", "jyotishi"]);

@Injectable()
export class ProfessionalFinanceReadService {
  constructor(private readonly db: DatabaseService) {}

  private validate(providerType?: string, status?: string) {
    if (providerType && !providers.has(providerType)) throw new BadRequestException("Invalid provider type.");
    if (status && !statuses.has(status) && !settlementStatuses.has(status)) throw new BadRequestException("Invalid finance status.");
  }

  async listEarnings(actorId: string, providerType?: string, status?: string) {
    if (status && !statuses.has(status)) throw new BadRequestException("Invalid earning status.");
    if (providerType && !providers.has(providerType)) throw new BadRequestException("Invalid provider type.");
    const result = await this.db.query(
      `SELECT e.id, e.provider_type AS "providerType",
              CASE WHEN e.provider_type='pandit' THEN e.pandit_profile_id ELSE e.jyotishi_profile_id END AS "professionalProfileId",
              e.pandit_profile_id AS "panditProfileId", pp.public_name AS "panditName",
              e.jyotishi_profile_id AS "jyotishiProfileId", jp.public_name AS "jyotishiName",
              e.booking_id AS "bookingId", e.consultation_session_id AS "sessionId",
              e.currency, e.gross_amount_paise AS "grossAmountPaise",
              e.professional_amount_paise AS "professionalAmountPaise",
              e.platform_commission_paise AS "platformCommissionPaise",
              e.tax_withheld_paise AS "taxWithheldPaise", e.policy_version AS "policyVersion",
              e.status, e.hold_reason AS "holdReason", e.created_at AS "createdAt"
         FROM professional_earning_entries e
         LEFT JOIN pandit_profiles pp ON pp.id=e.pandit_profile_id
         LEFT JOIN jyotishi_profiles jp ON jp.id=e.jyotishi_profile_id
        WHERE ($1::text IS NULL OR e.provider_type=$1)
          AND ($2::text IS NULL OR e.status=$2)
        ORDER BY e.created_at DESC, e.id DESC LIMIT 250`,
      [providerType ?? null, status ?? null],
    );
    await this.db.query(
      "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'admin.professional_earnings_viewed','professional_earning_entry',NULL,$2::jsonb)",
      [actorId, JSON.stringify({ providerType: providerType ?? null, status: status ?? null, rowCount: result.rows.length })],
    );
    return { items: result.rows };
  }

  async getEarning(actorId: string, id: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new BadRequestException("Invalid earning entry ID.");
    }
    const result = await this.db.query(
      `SELECT e.id, e.provider_type AS "providerType",
              e.pandit_profile_id AS "panditProfileId", pp.public_name AS "panditName",
              e.jyotishi_profile_id AS "jyotishiProfileId", jp.public_name AS "jyotishiName",
              e.booking_id AS "bookingId", e.consultation_session_id AS "sessionId",
              e.currency, e.gross_amount_paise AS "grossAmountPaise",
              e.professional_amount_paise AS "professionalAmountPaise",
              e.platform_commission_paise AS "platformCommissionPaise",
              e.tax_withheld_paise AS "taxWithheldPaise", e.policy_version AS "policyVersion",
              e.status, e.hold_reason AS "holdReason", e.created_at AS "createdAt",
              e.updated_at AS "updatedAt"
         FROM professional_earning_entries e
         LEFT JOIN pandit_profiles pp ON pp.id=e.pandit_profile_id
         LEFT JOIN jyotishi_profiles jp ON jp.id=e.jyotishi_profile_id
        WHERE e.id=$1 LIMIT 1`, [id]);
    if (!result.rows[0]) throw new NotFoundException("Professional earning entry not found.");
    await this.db.query(
      "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'admin.professional_earning_detail_viewed','professional_earning_entry',$2,'{}'::jsonb)",
      [actorId, id],
    );
    return { entry: result.rows[0] };
  }

  async listSettlements(actorId: string, providerType?: string, status?: string) {
    if (status && !settlementStatuses.has(status)) throw new BadRequestException("Invalid settlement status.");
    if (providerType && !providers.has(providerType)) throw new BadRequestException("Invalid provider type.");
    const result = await this.db.query(
      `SELECT b.id, b.batch_number AS "batchNumber", b.provider_type AS "providerType",
              b.pandit_profile_id AS "panditProfileId", pp.public_name AS "panditName",
              b.jyotishi_profile_id AS "jyotishiProfileId", jp.public_name AS "jyotishiName",
              b.currency, b.amount_paise AS "amountPaise", b.status,
              b.prepared_by AS "preparedBy", b.approved_by AS "approvedBy",
              b.paid_recorded_by AS "paidRecordedBy", b.payment_reference AS "paymentReference",
              b.payment_recorded_at AS "paidAt", b.review_reason AS "reviewReason",
              b.created_at AS "createdAt",
              (SELECT count(*)::int FROM professional_settlement_lines l WHERE l.settlement_batch_id=b.id) AS "lineCount"
         FROM professional_settlement_batches b
         LEFT JOIN pandit_profiles pp ON pp.id=b.pandit_profile_id
         LEFT JOIN jyotishi_profiles jp ON jp.id=b.jyotishi_profile_id
        WHERE ($1::text IS NULL OR b.provider_type=$1)
          AND ($2::text IS NULL OR b.status=$2)
        ORDER BY b.created_at DESC, b.id DESC LIMIT 250`,
      [providerType ?? null, status ?? null],
    );
    await this.db.query(
      "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'admin.professional_settlements_viewed','professional_settlement_batch',NULL,$2::jsonb)",
      [actorId, JSON.stringify({ providerType: providerType ?? null, status: status ?? null, rowCount: result.rows.length })],
    );
    return { items: result.rows };
  }
}
