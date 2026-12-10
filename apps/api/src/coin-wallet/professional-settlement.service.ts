import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "crypto";
import { DatabaseService } from "../database/database.service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROVIDERS = new Set(["pandit", "jyotishi"]);
type Actor = { id: string };

@Injectable()
export class ProfessionalSettlementService {
  constructor(private readonly db: DatabaseService) {}

  async createDraft(actor: Actor, input: { providerType?: unknown; professionalProfileId?: unknown; earningEntryIds?: unknown }) {
    const providerType = input.providerType;
    const profileId = input.professionalProfileId;
    const ids = input.earningEntryIds;
    if (typeof providerType !== "string" || !PROVIDERS.has(providerType)) throw new BadRequestException("A valid providerType (pandit or jyotishi) is required.");
    if (typeof profileId !== "string" || !UUID.test(profileId)) throw new BadRequestException("A valid professionalProfileId is required.");
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100 || ids.some((id) => typeof id !== "string" || !UUID.test(id)) || new Set(ids).size !== ids.length) {
      throw new BadRequestException("Provide 1–100 unique earningEntryIds.");
    }
    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const pandit = providerType === "pandit" ? profileId : null;
      const jyotishi = providerType === "jyotishi" ? profileId : null;
      const locked = await client.query(
        `SELECT id, provider_type, pandit_profile_id, jyotishi_profile_id, professional_amount_paise, status
           FROM professional_earning_entries
          WHERE id = ANY($1::uuid[])
          ORDER BY id FOR UPDATE`, [ids]);
      if (locked.rows.length !== ids.length || locked.rows.some((row) =>
        row.provider_type !== providerType || row.pandit_profile_id !== pandit ||
        row.jyotishi_profile_id !== jyotishi || row.status !== "eligible" ||
        row.professional_amount_paise === null || BigInt(row.professional_amount_paise) <= 0n)) {
        throw new ConflictException("Selected entries must be eligible, fully valued, unsettled and belong to the same professional.");
      }
      const amount = locked.rows.reduce((sum, row) => sum + BigInt(row.professional_amount_paise), 0n);
      if (amount <= 0n) throw new BadRequestException("Settlement total must be positive.");
      const batchId = randomUUID();
      const batchNumber = `KPFJ-PRO-${new Date().toISOString().slice(0,10).replace(/-/g,"")}-${batchId.slice(0,8).toUpperCase()}`;
      await client.query(
        `INSERT INTO professional_settlement_batches
          (id,batch_number,provider_type,pandit_profile_id,jyotishi_profile_id,amount_paise,prepared_by,status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'draft')`,
        [batchId,batchNumber,providerType,pandit,jyotishi,amount.toString(),actor.id]);
      for (const row of locked.rows) {
        await client.query(
          "INSERT INTO professional_settlement_lines(settlement_batch_id,earning_entry_id,amount_paise) VALUES($1,$2,$3)",
          [batchId,row.id,row.professional_amount_paise]);
      }
      await client.query(
        "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'professional_settlement.draft_created','professional_settlement_batch',$2,$3::jsonb)",
        [actor.id,batchId,JSON.stringify({batchNumber,providerType,professionalProfileId:profileId,amountPaise:amount.toString(),earningEntryCount:ids.length})]);
      await client.query("COMMIT");
      return {id:batchId,batchNumber,providerType,professionalProfileId:profileId,amountPaise:amount.toString(),currency:"INR",status:"draft"};
    } catch (error) {
      await client.query("ROLLBACK");
      if ((error as {code?:string})?.code === "23505") throw new ConflictException("One or more earning entries are already reserved in another settlement.");
      throw error;
    } finally { client.release(); }
  }

  async submitDraft(actor: Actor, batchId: string) {
    if (!UUID.test(batchId)) throw new BadRequestException("Invalid settlement ID.");
    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const result = await client.query("SELECT id,prepared_by,status,batch_number,amount_paise FROM professional_settlement_batches WHERE id=$1 FOR UPDATE",[batchId]);
      const batch = result.rows[0];
      if (!batch) throw new NotFoundException("Settlement not found.");
      if (batch.prepared_by !== actor.id) throw new ForbiddenException("Only the preparer can submit this draft.");
      if (batch.status !== "draft") throw new ConflictException("Only a draft settlement can be submitted.");
      const lines = await client.query(
        `SELECT e.id,e.status,e.professional_amount_paise,l.amount_paise
           FROM professional_settlement_lines l JOIN professional_earning_entries e ON e.id=l.earning_entry_id
          WHERE l.settlement_batch_id=$1 AND l.released_at IS NULL ORDER BY e.id FOR UPDATE OF e`,[batchId]);
      const lineTotal = lines.rows.reduce((sum, row) => sum + BigInt(row.amount_paise), 0n);
      if (!lines.rows.length || lineTotal !== BigInt(batch.amount_paise) ||
          lines.rows.some((row) => row.status !== "eligible" || row.professional_amount_paise === null || BigInt(row.professional_amount_paise) !== BigInt(row.amount_paise))) {
        throw new ConflictException("Settlement lines are no longer eligible, valued or consistent with the batch total.");
      }
      await client.query("UPDATE professional_settlement_batches SET status='pending_review',updated_at=now() WHERE id=$1",[batchId]);
      await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'professional_settlement.submitted','professional_settlement_batch',$2,'{}'::jsonb)",[actor.id,batchId]);
      await client.query("COMMIT");
      return {id:batchId,status:"pending_review"};
    } catch(error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  }

  async review(actor: Actor, batchId: string, decision: unknown, reason: unknown) {
    if (!UUID.test(batchId)) throw new BadRequestException("Invalid settlement ID.");
    if (decision !== "approve" && decision !== "reject") throw new BadRequestException("Decision must be approve or reject.");
    const note = typeof reason === "string" ? reason.trim() : "";
    if (note.length < 3 || note.length > 500) throw new BadRequestException("A review reason of 3–500 characters is required.");
    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const result = await client.query("SELECT id,prepared_by,status,amount_paise FROM professional_settlement_batches WHERE id=$1 FOR UPDATE",[batchId]);
      const batch = result.rows[0];
      if (!batch) throw new NotFoundException("Settlement not found.");
      if (batch.prepared_by === actor.id) throw new ForbiddenException("The preparer cannot approve their own settlement.");
      if (batch.status !== "pending_review") throw new ConflictException("Settlement is not awaiting review.");
      const lines = await client.query(
        `SELECT e.id,e.status,e.professional_amount_paise,l.amount_paise
           FROM professional_settlement_lines l JOIN professional_earning_entries e ON e.id=l.earning_entry_id
          WHERE l.settlement_batch_id=$1 AND l.released_at IS NULL ORDER BY e.id FOR UPDATE OF e`,[batchId]);
      const lineTotal = lines.rows.reduce((sum, row) => sum + BigInt(row.amount_paise), 0n);
      if (!lines.rows.length || lineTotal !== BigInt(batch.amount_paise)) throw new ConflictException("Settlement lines do not match the batch total.");
      if (decision === "approve" && lines.rows.some((row) => row.status !== "eligible" || row.professional_amount_paise === null || BigInt(row.professional_amount_paise) !== BigInt(row.amount_paise))) {
        throw new ConflictException("One or more earning entries are no longer eligible.");
      }
      const next = decision === "approve" ? "approved" : "rejected";
      await client.query(
        "UPDATE professional_settlement_batches SET status=$2,approved_by=$3,review_reason=$4,updated_at=now() WHERE id=$1",
        [batchId,next,decision === "approve" ? actor.id : null,note]);
      if (decision === "reject") await client.query("UPDATE professional_settlement_lines SET released_at=now() WHERE settlement_batch_id=$1 AND released_at IS NULL",[batchId]);
      await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,$2,'professional_settlement_batch',$3,$4::jsonb)",[actor.id,`professional_settlement.${next}`,batchId,JSON.stringify({reason:note})]);
      await client.query("COMMIT");
      return {id:batchId,status:next};
    } catch(error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  }

  async recordPayment(actor: Actor, batchId: string, input: { paymentReference?: unknown; paidAt?: unknown }) {
    if (!UUID.test(batchId)) throw new BadRequestException("Invalid settlement ID.");
    const reference = typeof input.paymentReference === "string" ? input.paymentReference.trim() : "";
    if (!reference || reference.length > 120 || /[\r\n]/.test(reference)) throw new BadRequestException("A valid external payment reference is required.");
    const paidAt = input.paidAt === undefined ? new Date() : new Date(String(input.paidAt));
    if (Number.isNaN(paidAt.getTime()) || paidAt.getTime() > Date.now() + 5*60*1000) throw new BadRequestException("Invalid payment date.");
    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const result = await client.query("SELECT id,prepared_by,approved_by,status,amount_paise FROM professional_settlement_batches WHERE id=$1 FOR UPDATE",[batchId]);
      const batch = result.rows[0];
      if (!batch) throw new NotFoundException("Settlement not found.");
      if (batch.prepared_by === actor.id || batch.approved_by === actor.id) throw new ForbiddenException("The preparer and approver cannot record payment for this settlement.");
      if (batch.status !== "approved") throw new ConflictException("Only an approved settlement can be marked paid.");
      const lines = await client.query(
        "SELECT earning_entry_id,amount_paise FROM professional_settlement_lines WHERE settlement_batch_id=$1 AND released_at IS NULL ORDER BY earning_entry_id FOR UPDATE",[batchId]);
      const lineTotal = lines.rows.reduce((sum, line) => sum + BigInt(line.amount_paise), 0n);
      if (!lines.rows.length || lineTotal !== BigInt(batch.amount_paise)) throw new ConflictException("Settlement lines do not match the batch total.");
      const ids = lines.rows.map((line) => line.earning_entry_id);
      const updated = await client.query(
        "UPDATE professional_earning_entries SET status='settled',updated_at=now() WHERE id=ANY($1::uuid[]) AND status='eligible' RETURNING id",[ids]);
      if (updated.rows.length !== ids.length) throw new ConflictException("Settlement entries are no longer eligible.");
      await client.query(
        "UPDATE professional_settlement_batches SET status='paid',paid_recorded_by=$2,payment_reference=$3,payment_recorded_at=$4,updated_at=now() WHERE id=$1",
        [batchId,actor.id,reference,paidAt.toISOString()]);
      await client.query("INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'professional_settlement.paid','professional_settlement_batch',$2,$3::jsonb)",[actor.id,batchId,JSON.stringify({paymentReference:reference,paymentRecordedAt:paidAt.toISOString()})]);
      await client.query("COMMIT");
      return {id:batchId,status:"paid",paymentReference:reference,paidAt:paidAt.toISOString()};
    } catch(error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  }
}
