import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type SubmitCase = {
  paymentId?: unknown; paymentAttemptId?: unknown; consultationTransactionId?: unknown;
  requestedAmountPaise?: unknown; reason?: unknown; evidenceReference?: unknown;
  fundingLinkageEvidence?: unknown;
};
type Decision = { status?: unknown; approvedAmountPaise?: unknown; reviewReason?: unknown };

@Injectable()
export class ExceptionalRefundReviewService {
  constructor(private readonly db: DatabaseService) {}

  async submit(actorId: string, input: SubmitCase, customerId?: string) {
    const paymentId = this.uuid(input.paymentId, "paymentId");
    const attemptId = this.uuid(input.paymentAttemptId, "paymentAttemptId");
    const transactionId = this.uuid(input.consultationTransactionId, "consultationTransactionId");
    const amount = this.amount(input.requestedAmountPaise);
    const reason = this.text(input.reason, "reason", 10, 4000);
    const evidence = this.text(input.evidenceReference, "evidenceReference", 3, 1000);
    const linkage = this.text(input.fundingLinkageEvidence, "fundingLinkageEvidence", 10, 2000);
    const result = await this.db.query(
      `INSERT INTO exceptional_consultation_refund_cases (
        customer_id,payment_id,payment_attempt_id,original_provider,
        original_provider_order_id,original_provider_payment_id,captured_amount_snapshot_paise,
        booking_id,consultation_transaction_id,requested_amount_paise,reason,evidence_reference,
        funding_linkage_evidence,submitted_by
      )
      SELECT p.customer_id,p.id,pa.id,pa.provider,pa.provider_order_id,pa.provider_payment_id,
        p.captured_amount_paise,t.booking_id,t.id,$4,$5,$6,$7,$8
      FROM payments p
      JOIN payment_attempts pa ON pa.id=$2 AND pa.payment_id=p.id
      JOIN inr_wallet_transactions t ON t.id=$3 AND t.customer_id=p.customer_id
      WHERE p.id=$1 AND p.purpose='wallet_topup'
        AND p.status IN ('captured','refund_pending','partially_refunded','refunded')
        AND p.captured_amount_paise IS NOT NULL
        AND pa.status='captured' AND pa.provider_order_id IS NOT NULL AND pa.provider_payment_id IS NOT NULL
        AND t.direction='debit' AND t.reason IN ('consultation_minute','consultation_fixed')
        AND (SELECT COALESCE(SUM(tx.amount_paise),0) FROM inr_wallet_transactions tx
             WHERE tx.customer_id=p.customer_id AND tx.booking_id=t.booking_id
               AND tx.direction='debit' AND tx.reason IN ('consultation_minute','consultation_fixed')) >= $4
        AND ($9::uuid IS NULL OR p.customer_id=$9)
      RETURNING id,status,requested_amount_paise,created_at`,
      [paymentId,attemptId,transactionId,amount,reason,evidence,linkage,actorId,customerId ?? null],
    );
    if (!result.rowCount) throw new BadRequestException("Recharge, captured provider attempt and consultation debit must belong to the same customer; requested amount must not exceed the total consultation debits for the selected booking.");
    return result.rows[0];
  }

  async listCustomerCases(customerId: string) {
    const result = await this.db.query(
      `SELECT c.id,c.status,c.requested_amount_paise,c.approved_amount_paise,c.reason,
        c.review_reason,c.created_at,c.reviewed_at,r.id AS execution_refund_id,
        r.status AS execution_status,r.provider AS execution_provider
       FROM exceptional_consultation_refund_cases c
       LEFT JOIN payment_refunds r ON r.exceptional_case_id=c.id
       WHERE c.customer_id=$1 ORDER BY c.created_at DESC LIMIT 50`,
      [customerId],
    );
    return result.rows.map((row) => ({
      ...row,
      requestedAmountPaise: Number(row.requested_amount_paise),
      requestedAmountRupees: Number(row.requested_amount_paise) / 100,
      approvedAmountPaise: Number(row.approved_amount_paise),
      approvedAmountRupees: Number(row.approved_amount_paise) / 100,
    }));
  }

  async listCustomerSources(customerId: string) {
    const [payments, debits] = await Promise.all([
      this.db.query(
        `SELECT p.id AS payment_id,pa.id AS payment_attempt_id,pa.provider,
          pa.provider_order_id,pa.provider_payment_id,p.captured_amount_paise,
          p.captured_at,p.created_at
         FROM payments p
         JOIN payment_attempts pa ON pa.payment_id=p.id AND pa.status='captured'
         WHERE p.customer_id=$1 AND p.purpose='wallet_topup'
           AND p.status IN ('captured','refund_pending','partially_refunded','refunded')
           AND p.captured_amount_paise IS NOT NULL
         ORDER BY p.captured_at DESC NULLS LAST,p.created_at DESC LIMIT 50`,
        [customerId],
      ),
      this.db.query(
        `SELECT MIN(id::text)::uuid AS id,booking_id,
          SUM(amount_paise)::bigint AS amount_paise,
          CASE WHEN bool_or(reason='consultation_fixed') THEN 'consultation_fixed' ELSE 'consultation_minute' END AS reason,
          MAX(created_at) AS created_at
         FROM inr_wallet_transactions
         WHERE customer_id=$1 AND direction='debit'
           AND reason IN ('consultation_minute','consultation_fixed')
         GROUP BY booking_id
         ORDER BY MAX(created_at) DESC LIMIT 100`,
        [customerId],
      ),
    ]);
    return {
      capturedRecharges: payments.rows.map((row) => ({
        paymentId: row.payment_id, paymentAttemptId: row.payment_attempt_id,
        provider: row.provider, providerOrderId: row.provider_order_id,
        providerPaymentId: row.provider_payment_id,
        capturedAmountPaise: Number(row.captured_amount_paise),
        capturedAmountRupees: Number(row.captured_amount_paise) / 100,
        capturedAt: row.captured_at ?? row.created_at,
      })),
      consultationDebits: debits.rows.map((row) => ({
        transactionId: row.id, bookingId: row.booking_id, amountPaise: Number(row.amount_paise),
        amountRupees: Number(row.amount_paise) / 100, reason: row.reason,
        createdAt: row.created_at,
      })),
    };
  }

  async listAdminQueue() {
    const result = await this.db.query(
      `SELECT c.id,c.status,c.requested_amount_paise,c.reason,c.evidence_reference,
        c.funding_linkage_evidence,c.created_at,u.display_name AS customer_name,
        u.phone_e164 AS customer_phone,c.payment_id,c.original_provider,
        c.original_provider_order_id,c.original_provider_payment_id,
        c.booking_id,c.consultation_transaction_id
       FROM exceptional_consultation_refund_cases c
       JOIN users u ON u.id=c.customer_id
       WHERE c.status='submitted'
       ORDER BY c.created_at ASC LIMIT 200`,
    );
    return result.rows;
  }

  async escalate(actorId: string, id: string) {
    const caseId = this.uuid(id, "caseId");
    const result = await this.db.query(
      `UPDATE exceptional_consultation_refund_cases
       SET status='in_review',updated_by=$2
       WHERE id=$1 AND status='submitted'
       RETURNING id,status,requested_amount_paise,updated_at`,
      [caseId,actorId],
    );
    if (!result.rowCount) throw new NotFoundException("Submitted claim not found or already escalated.");
    return result.rows[0];
  }

  async list() {
    const result = await this.db.query(
      `SELECT c.id,c.status,c.requested_amount_paise,c.approved_amount_paise,c.reason,
        c.evidence_reference,c.funding_linkage_evidence,c.review_reason,c.created_at,c.reviewed_at,
        u.display_name AS customer_name,u.phone_e164 AS customer_phone,
        c.payment_id,c.payment_attempt_id,c.original_provider,c.original_provider_order_id,
        c.original_provider_payment_id,c.captured_amount_snapshot_paise,
        c.booking_id,c.consultation_transaction_id,c.submitted_by,c.reviewed_by,
        r.id AS execution_refund_id,r.status AS execution_status,
        r.provider_refund_id,r.provider AS execution_provider
      FROM exceptional_consultation_refund_cases c
      JOIN users u ON u.id=c.customer_id
      LEFT JOIN payment_refunds r ON r.exceptional_case_id=c.id
      ORDER BY CASE c.status WHEN 'submitted' THEN 0 WHEN 'in_review' THEN 1 ELSE 2 END,
        c.created_at DESC
      LIMIT 200`,
    );
    return result.rows;
  }

  async decide(actorId: string, id: string, input: Decision) {
    const caseId = this.uuid(id, "caseId");
    const status = input.status;
    if (!["in_review","approved","partially_approved","rejected"].includes(String(status))) {
      throw new BadRequestException("Choose in_review, approved, partially_approved or rejected.");
    }
    const amount = input.approvedAmountPaise === undefined ? 0 : this.nonNegativeAmount(input.approvedAmountPaise);
    const reason = status === "in_review" ? null : this.text(input.reviewReason, "reviewReason", 10, 2000);
    if (status === "approved" && amount <= 0) throw new BadRequestException("Approved amount must be positive.");
    if (status === "partially_approved" && amount <= 0) throw new BadRequestException("Partial approval amount must be positive.");
    if (status === "rejected" && amount !== 0) throw new BadRequestException("Rejected cases must have zero approved amount.");
    if (status === "in_review" && amount !== 0) throw new BadRequestException("In-review cases cannot have an approved amount.");
    const result = await this.db.query(
      `UPDATE exceptional_consultation_refund_cases
       SET status=$2,approved_amount_paise=$3,updated_by=$4,
           reviewed_by=CASE WHEN $2='in_review' THEN NULL ELSE $4::uuid END,
           reviewed_at=CASE WHEN $2='in_review' THEN NULL ELSE now() END,
           review_reason=$5
       WHERE id=$1 AND status IN ('submitted','in_review')
       RETURNING id,status,requested_amount_paise,approved_amount_paise,review_reason,reviewed_at`,
      [caseId,status,amount,actorId,reason],
    );
    if (!result.rowCount) throw new NotFoundException("Open exceptional refund case not found.");
    return result.rows[0];
  }

  private uuid(value: unknown, field: string): string {
    if (typeof value !== "string" || !UUID.test(value)) throw new BadRequestException(`${field} must be a valid UUID.`);
    return value;
  }
  private nonNegativeAmount(value: unknown): number {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
      throw new BadRequestException("Amount must be a non-negative integer in paise.");
    }
    return value;
  }
  private amount(value: unknown): number {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
      throw new BadRequestException("Amount must be a positive integer in paise.");
    }
    return value;
  }
  private text(value: unknown, field: string, min: number, max: number): string {
    if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) {
      throw new BadRequestException(`${field} must contain ${min} to ${max} characters.`);
    }
    return value.trim();
  }
}
